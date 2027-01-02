use crate::schema::SCHEMA_VERSION;
use crate::store::{now, storage, SqliteStore};
use bazar_application::AppError;
use bazar_domain::{normalize_party_name, normalize_phone};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use uuid::Uuid;

pub(crate) fn same_path(left: &Path, right: &Path) -> bool {
    let canonical = |path: &Path| {
        std::fs::canonicalize(path).unwrap_or_else(|_| {
            let absolute = if path.is_absolute() {
                path.to_path_buf()
            } else {
                std::env::current_dir()
                    .unwrap_or_else(|_| PathBuf::from("."))
                    .join(path)
            };
            let mut normalized = PathBuf::new();
            for part in absolute.components() {
                match part {
                    std::path::Component::ParentDir => {
                        normalized.pop();
                    }
                    std::path::Component::CurDir => {}
                    other => normalized.push(other.as_os_str()),
                }
            }
            normalized
        })
    };
    canonical(left) == canonical(right)
}

fn replace_file(temporary: &Path, destination: &Path) -> Result<(), AppError> {
    if !destination.exists() {
        return std::fs::rename(temporary, destination).map_err(storage);
    }
    let parent = destination
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .map(|parent| parent.to_path_buf())
        .unwrap_or_else(|| PathBuf::from("."));
    let previous = parent.join(format!(".bazar-ledger-previous-{}", Uuid::new_v4()));
    std::fs::rename(destination, &previous).map_err(storage)?;
    match std::fs::rename(temporary, destination) {
        Ok(()) => {
            let _ = std::fs::remove_file(&previous);
            Ok(())
        }
        Err(error) => {
            let _ = std::fs::rename(&previous, destination);
            Err(storage(error))
        }
    }
}

fn vacuum_into(conn: &Connection, destination: &Path) -> Result<(), AppError> {
    if let Some(parent) = destination.parent() {
        std::fs::create_dir_all(parent).map_err(storage)?;
    }
    if destination.exists() {
        std::fs::remove_file(destination).map_err(storage)?;
    }
    let escaped = destination.to_string_lossy().replace('\'', "''");
    conn.execute_batch(&format!("VACUUM INTO '{escaped}';"))
        .map_err(storage)
}

/// Stay-signed-in sessions never travel in a backup file: remove every
/// session row from a snapshot copy and vacuum so hashes leave the file.
fn strip_sessions(path: &Path) -> Result<(), AppError> {
    let conn = Connection::open(path).map_err(storage)?;
    let exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='auth_sessions'",
            [],
            |row| row.get(0),
        )
        .map_err(storage)?;
    if exists > 0 {
        conn.execute("DELETE FROM auth_sessions", [])
            .map_err(storage)?;
        conn.execute_batch("VACUUM;").map_err(storage)?;
    }
    Ok(())
}

/// Cloud copies never carry photos, login credentials, or unfinished
/// sale drafts: party and receipt/operator/payout photos, app users
/// (password and recovery hashes), sessions, and device-local drafts
/// are removed from the cloud snapshot only. A local backup file
/// keeps photos, login, and drafts, as documented.
fn strip_cloud_private(path: &Path) -> Result<(), AppError> {
    let conn = Connection::open(path).map_err(storage)?;
    for table in [
        "party_photos",
        "receipt_photos",
        "auth_sessions",
        "app_users",
        "sale_draft_lines",
        "sale_drafts",
    ] {
        let exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name=?1",
                rusqlite::params![table],
                |row| row.get(0),
            )
            .map_err(storage)?;
        if exists > 0 {
            conn.execute(&format!("DELETE FROM {table}"), [])
                .map_err(storage)?;
        }
    }
    conn.execute_batch("VACUUM;").map_err(storage)?;
    Ok(())
}

pub fn verify_backup(path: &Path) -> Result<i64, AppError> {
    let conn = Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(storage)?;
    let integrity: String = conn
        .query_row("PRAGMA integrity_check", [], |row| row.get(0))
        .map_err(storage)?;
    if integrity != "ok" {
        return Err(AppError::Validation(format!(
            "backup integrity check failed: {integrity}"
        )));
    }
    let version: i64 = conn
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .map_err(storage)?;
    if version > SCHEMA_VERSION {
        return Err(AppError::Validation(format!(
            "backup schema version {version} is newer than supported {SCHEMA_VERSION}"
        )));
    }
    let tables: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('markets','devices','parties','items','units','price_rules','transactions','transaction_lines','payments','opening_balances','ledger_entries','audit_logs','app_settings')",
            [],
            |row| row.get(0),
        )
        .map_err(storage)?;
    if tables != 13 {
        return Err(AppError::Validation(
            "backup is missing required Bazar Ledger tables".to_string(),
        ));
    }
    Ok(version)
}

pub(crate) fn backup_before_migration(conn: &Connection, path: &Path) -> Result<PathBuf, AppError> {
    let stamp = now().replace([':', '.'], "-");
    let destination = path.with_extension(format!("pre-migration-{stamp}.db"));
    vacuum_into(conn, &destination)?;
    verify_backup(&destination)?;
    Ok(destination)
}

impl SqliteStore {
    pub fn backup_to(&self, destination: &Path) -> Result<String, AppError> {
        if let Some(live) = &self.path {
            if same_path(destination, live) {
                return Err(AppError::Validation(
                    "choose a different file; the backup cannot overwrite the live data file"
                        .to_string(),
                ));
            }
        }
        self.with_conn(|conn| {
            let previous: Option<String> = conn
                .query_row(
                    "SELECT value FROM app_settings WHERE key='last_backup_at'",
                    [],
                    |row| row.get(0),
                )
                .optional()
                .map_err(storage)?;
            let ts = now();
            conn.execute(
                "INSERT INTO app_settings(key,value) VALUES('last_backup_at',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                params![ts],
            )
            .map_err(storage)?;
            let result = vacuum_into(conn, destination)
                .and_then(|()| strip_sessions(destination))
                .and_then(|()| verify_backup(destination).map(|_| ()));
            if let Err(error) = result {
                match &previous {
                    Some(value) => {
                        let _ = conn.execute(
                            "UPDATE app_settings SET value=?1 WHERE key='last_backup_at'",
                            params![value],
                        );
                    }
                    None => {
                        let _ = conn
                            .execute("DELETE FROM app_settings WHERE key='last_backup_at'", []);
                    }
                }
                return Err(error);
            }
            Ok(ts)
        })
    }

    pub fn restore_from(&self, source: &Path) -> Result<PathBuf, AppError> {
        let path = self.path.clone().ok_or_else(|| {
            AppError::Validation("in-memory database cannot be restored".to_string())
        })?;
        if same_path(source, &path) {
            return Err(AppError::Validation(
                "that file is the live data file; choose a backup file instead".to_string(),
            ));
        }
        verify_backup(source)?;
        let stamp = now().replace([':', '.'], "-");
        let safety = path.with_extension(format!("safety-{stamp}.db"));
        self.backup_to(&safety)?;
        let parent = path
            .parent()
            .map(|parent| parent.to_path_buf())
            .unwrap_or_else(|| PathBuf::from("."));
        let staged = parent.join(format!(".bazar-ledger-restore-{}.db", Uuid::new_v4()));
        let staged_result = (|| -> Result<(Uuid, Uuid), AppError> {
            std::fs::copy(source, &staged).map_err(storage)?;
            let mut conn = Connection::open(&staged).map_err(storage)?;
            Self::configure(&conn)?;
            let (market_id, _source_device) = Self::migrate(&mut conn, None)?;
            // Imported data never brings a live session with it.
            conn.execute("DELETE FROM auth_sessions", [])
                .map_err(storage)?;
            let integrity: String = conn
                .query_row("PRAGMA integrity_check", [], |row| row.get(0))
                .map_err(storage)?;
            if integrity != "ok" {
                return Err(AppError::Validation(format!(
                    "backup integrity check failed: {integrity}"
                )));
            }
            let device_id = Uuid::new_v4();
            conn.execute(
                "INSERT INTO devices(id,market_id,name,created_at) VALUES(?1,?2,'Desktop',?3)",
                params![device_id.to_string(), market_id.to_string(), now()],
            )
            .map_err(storage)?;
            conn.execute(
                "INSERT INTO app_settings(key,value) VALUES('device_id',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                params![device_id.to_string()],
            )
            .map_err(storage)?;
            conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
                .map_err(storage)?;
            drop(conn);
            for suffix in ["-wal", "-shm"] {
                let sidecar = PathBuf::from(format!("{}{suffix}", staged.display()));
                if sidecar.exists() {
                    let _ = std::fs::remove_file(&sidecar);
                }
            }
            Ok((market_id, device_id))
        })();
        let (market_id, device_id) = match staged_result {
            Ok(identity) => identity,
            Err(error) => {
                let _ = std::fs::remove_file(&staged);
                return Err(AppError::Validation(format!(
                    "import was not applied and current data is unchanged: {error}"
                )));
            }
        };
        let rollback = parent.join(format!(".bazar-ledger-rollback-{}.db", Uuid::new_v4()));
        let swap_result = (|| -> Result<(), AppError> {
            let mut guard = self
                .conn
                .lock()
                .map_err(|_| AppError::Storage("database lock poisoned".to_string()))?;
            *guard = None;
            for suffix in ["-wal", "-shm"] {
                let sidecar = PathBuf::from(format!("{}{suffix}", path.display()));
                if sidecar.exists() {
                    std::fs::remove_file(&sidecar).map_err(storage)?;
                }
            }
            std::fs::rename(&path, &rollback).map_err(storage)?;
            if let Err(error) = std::fs::rename(&staged, &path) {
                let _ = std::fs::rename(&rollback, &path);
                return Err(storage(error));
            }
            let reopen = (|| -> Result<(Connection, Uuid, Uuid), AppError> {
                let mut conn = Connection::open(&path).map_err(storage)?;
                Self::configure(&conn)?;
                let identity = Self::migrate(&mut conn, Some(&path))?;
                Ok((conn, identity.0, identity.1))
            })();
            match reopen {
                Ok((conn, reopened_market, reopened_device)) => {
                    self.set_identity(reopened_market, reopened_device);
                    *guard = Some(conn);
                    let _ = std::fs::remove_file(&rollback);
                    Ok(())
                }
                Err(error) => {
                    let _ = std::fs::remove_file(&path);
                    std::fs::rename(&rollback, &path).map_err(storage)?;
                    let mut conn = Connection::open(&path).map_err(storage)?;
                    Self::configure(&conn)?;
                    let identity = Self::migrate(&mut conn, Some(&path))?;
                    self.set_identity(identity.0, identity.1);
                    *guard = Some(conn);
                    Err(AppError::Storage(format!(
                        "restored database could not be opened ({error}); previous data was put back and a safety copy is at {}",
                        safety.display()
                    )))
                }
            }
        })();
        swap_result?;
        self.set_identity(market_id, device_id);
        Ok(safety)
    }
}

impl SqliteStore {
    pub fn maybe_auto_backup(
        &self,
        directory: &Path,
        retention: usize,
    ) -> Result<Option<PathBuf>, AppError> {
        let today = chrono::Local::now().format("%Y-%m-%d").to_string();
        std::fs::create_dir_all(directory).map_err(storage)?;
        let destination = directory.join(format!("auto-{today}.db"));
        let temporary = directory.join(format!(".auto-{}.db", Uuid::new_v4()));
        let result = self.backup_to(&temporary);
        if let Err(error) = result {
            let _ = std::fs::remove_file(&temporary);
            return Err(error);
        }
        replace_file(&temporary, &destination)?;
        let mut backups: Vec<PathBuf> = std::fs::read_dir(directory)
            .map_err(storage)?
            .filter_map(|entry| entry.ok().map(|entry| entry.path()))
            .filter(|path| {
                path.file_name()
                    .and_then(|name| name.to_str())
                    .is_some_and(|name| name.starts_with("auto-") && name.ends_with(".db"))
            })
            .collect();
        backups.sort();
        while backups.len() > retention.max(1) {
            let oldest = backups.remove(0);
            std::fs::remove_file(oldest).map_err(storage)?;
        }
        Ok(Some(destination))
    }
}

pub const BACKUP_FORMAT: &str = "bazar-ledger-backup";
pub const BACKUP_FORMAT_VERSION: i64 = 1;
pub const BACKUP_EXTENSION: &str = "bazarledger";

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct BackupCounts {
    pub parties: i64,
    pub items: i64,
    pub sales: i64,
    pub payments: i64,
    pub ledger_entries: i64,
    #[serde(default)]
    pub farmers: i64,
    #[serde(default)]
    pub wholesalers: i64,
    #[serde(default)]
    pub farmer_payments: i64,
    #[serde(default)]
    pub wholesaler_receipts: i64,
    #[serde(default)]
    pub party_photos: i64,
    #[serde(default)]
    pub receipt_photos: i64,
    #[serde(default)]
    pub operator_entries: i64,
    #[serde(default)]
    pub khajna_payouts: i64,
    #[serde(default)]
    pub sale_drafts: i64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct BackupSummary {
    pub counts: BackupCounts,
    pub turnover: String,
    pub received: String,
    pub paid: String,
    pub farmer_payable: String,
    pub wholesaler_outstanding: String,
    pub first_business_date: Option<String>,
    pub last_business_date: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BackupManifest {
    pub format: String,
    pub format_version: i64,
    pub app_version: String,
    pub schema_version: i64,
    pub created_at: String,
    pub counts: BackupCounts,
    pub database_sha256: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BackupPreview {
    pub path: String,
    pub format: String,
    pub app_version: Option<String>,
    pub schema_version: i64,
    pub created_at: Option<String>,
    pub counts: BackupCounts,
    pub farmer_payable: String,
    pub wholesaler_outstanding: String,
    pub sales_total: String,
    pub duplicate_party_groups: i64,
    pub file_sha256: String,
    #[serde(default)]
    pub summary: BackupSummary,
    #[serde(default)]
    pub current_summary: BackupSummary,
    #[serde(default)]
    pub store_name: Option<String>,
    #[serde(default)]
    pub has_login: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ImportResult {
    pub safety_backup_path: String,
    pub preview: BackupPreview,
}

pub fn default_backup_filename() -> String {
    format!(
        "bazar-ledger-backup-{}.{}",
        chrono::Local::now().format("%Y-%m-%d-%H%M"),
        BACKUP_EXTENSION
    )
}

fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn table_exists(conn: &Connection, table: &str) -> Result<bool, AppError> {
    conn.query_row(
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name=?1",
        rusqlite::params![table],
        |row| row.get::<_, i64>(0),
    )
    .map(|count| count > 0)
    .map_err(storage)
}

fn counts(conn: &Connection) -> Result<BackupCounts, AppError> {
    let count = |table: &str| -> Result<i64, AppError> {
        conn.query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |row| {
            row.get(0)
        })
        .map_err(storage)
    };
    let count_where = |sql: &str| -> Result<i64, AppError> {
        conn.query_row(sql, [], |row| row.get(0)).map_err(storage)
    };
    Ok(BackupCounts {
        parties: count("parties")?,
        items: count("items")?,
        sales: count("transactions")?,
        payments: count("payments")?,
        ledger_entries: count("ledger_entries")?,
        farmers: count_where("SELECT COUNT(*) FROM parties WHERE kind='farmer'")?,
        wholesalers: count_where("SELECT COUNT(*) FROM parties WHERE kind='wholesaler'")?,
        farmer_payments: count_where(
            "SELECT COUNT(*) FROM payments WHERE direction='paid_to_farmer' AND status='posted'",
        )?,
        wholesaler_receipts: count_where(
            "SELECT COUNT(*) FROM payments WHERE direction='received_from_wholesaler' AND status='posted'",
        )?,
        // Older backups (schema < 6) have no photo table.
        party_photos: count_where(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='party_photos'",
        )
        .and_then(|exists| {
            if exists > 0 {
                count("party_photos")
            } else {
                Ok(0)
            }
        })?,
        receipt_photos: count_where(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='receipt_photos'",
        )
        .and_then(|exists| {
            if exists > 0 {
                count("receipt_photos")
            } else {
                Ok(0)
            }
        })?,
        operator_entries: count_where(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='operator_entries'",
        )
        .and_then(|exists| {
            if exists > 0 {
                count("operator_entries")
            } else {
                Ok(0)
            }
        })?,
        khajna_payouts: count_where(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='khajna_payouts'",
        )
        .and_then(|exists| {
            if exists > 0 {
                count("khajna_payouts")
            } else {
                Ok(0)
            }
        })?,
        sale_drafts: count_where(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='sale_drafts'",
        )
        .and_then(|exists| {
            if exists > 0 {
                count("sale_drafts")
            } else {
                Ok(0)
            }
        })?,
    })
}

fn sum_money(conn: &Connection, sql: &str) -> Result<String, AppError> {
    let mut stmt = conn.prepare(sql).map_err(storage)?;
    let rows = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(storage)?;
    let mut total = rust_decimal::Decimal::ZERO;
    for row in rows {
        let value = row.map_err(storage)?;
        total += value
            .parse::<rust_decimal::Decimal>()
            .map_err(|_| AppError::Storage(format!("invalid stored money: {value}")))?;
    }
    Ok(format!("{total:.2}"))
}

fn summary(conn: &Connection) -> Result<BackupSummary, AppError> {
    let date_range: (Option<String>, Option<String>) = conn
        .query_row(
            "SELECT MIN(business_date), MAX(business_date) FROM (
               SELECT business_date FROM transactions
               UNION ALL SELECT business_date FROM payments
               UNION ALL SELECT business_date FROM opening_balances
             )",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .map_err(storage)?;
    Ok(BackupSummary {
        counts: counts(conn)?,
        turnover: sum_money(
            conn,
            "SELECT total FROM transactions WHERE status='posted'",
        )?,
        received: sum_money(
            conn,
            "SELECT amount FROM payments WHERE direction='received_from_wholesaler' AND status='posted'",
        )?,
        paid: sum_money(
            conn,
            "SELECT amount FROM payments WHERE direction='paid_to_farmer' AND status='posted'",
        )?,
        farmer_payable: sum_money(
            conn,
            "SELECT amount FROM ledger_entries WHERE party_kind='farmer'",
        )?,
        wholesaler_outstanding: sum_money(
            conn,
            "SELECT amount FROM ledger_entries WHERE party_kind='wholesaler'",
        )?,
        first_business_date: date_range.0,
        last_business_date: date_range.1,
    })
}

fn duplicate_party_groups(conn: &Connection) -> Result<i64, AppError> {
    let mut stmt = conn
        .prepare("SELECT kind,name,phone FROM parties")
        .map_err(storage)?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, Option<String>>(2)?,
            ))
        })
        .map_err(storage)?;
    let mut groups = std::collections::HashMap::new();
    for row in rows {
        let (kind, name, phone) = row.map_err(storage)?;
        let normalized_phone = normalize_phone(phone.as_deref());
        if normalized_phone.is_empty() {
            continue;
        }
        *groups
            .entry((kind, normalize_party_name(&name), normalized_phone))
            .or_insert(0_i64) += 1;
    }
    Ok(groups.values().filter(|count| **count > 1).count() as i64)
}

fn preview_from_snapshot(
    path: &Path,
    snapshot: &Path,
    format: &str,
    app_version: Option<String>,
    created_at: Option<String>,
) -> Result<BackupPreview, AppError> {
    let schema_version = verify_backup(snapshot)?;
    let conn = Connection::open_with_flags(snapshot, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(storage)?;
    Ok(BackupPreview {
        path: path.display().to_string(),
        format: format.to_string(),
        app_version,
        schema_version,
        created_at,
        counts: counts(&conn)?,
        farmer_payable: sum_money(
            &conn,
            "SELECT amount FROM ledger_entries WHERE party_kind='farmer'",
        )?,
        wholesaler_outstanding: sum_money(
            &conn,
            "SELECT amount FROM ledger_entries WHERE party_kind='wholesaler'",
        )?,
        sales_total: sum_money(
            &conn,
            "SELECT total FROM transactions WHERE status='posted'",
        )?,
        duplicate_party_groups: duplicate_party_groups(&conn)?,
        file_sha256: sha256_hex(&std::fs::read(path).map_err(storage)?),
        summary: summary(&conn)?,
        current_summary: BackupSummary::default(),
        store_name: table_exists(&conn, "store_profile").and_then(|exists| {
            if exists {
                conn.query_row(
                    "SELECT store_name FROM store_profile WHERE id=1",
                    [],
                    |row| row.get(0),
                )
                .optional()
                .map_err(storage)
            } else {
                Ok(None)
            }
        })?,
        has_login: table_exists(&conn, "app_users").and_then(|exists| {
            if exists {
                conn.query_row("SELECT COUNT(*) FROM app_users", [], |row| {
                    row.get::<_, i64>(0)
                })
                .map(|count| count > 0)
                .map_err(storage)
            } else {
                Ok(false)
            }
        })?,
    })
}

fn extract_backup_database(path: &Path) -> Result<(PathBuf, Option<BackupManifest>), AppError> {
    let file = std::fs::File::open(path).map_err(storage)?;
    let mut archive = match zip::ZipArchive::new(file) {
        Ok(archive) => archive,
        Err(_) => return Ok((path.to_path_buf(), None)),
    };
    let manifest: BackupManifest = {
        let mut entry = archive.by_name("manifest.json").map_err(|_| {
            AppError::Validation("backup file is missing manifest.json".to_string())
        })?;
        if entry.size() > 1_000_000 {
            return Err(AppError::Validation(
                "backup manifest is too large".to_string(),
            ));
        }
        let mut text = String::new();
        entry
            .by_ref()
            .take(1_000_001)
            .read_to_string(&mut text)
            .map_err(storage)?;
        serde_json::from_str(&text)
            .map_err(|error| AppError::Validation(format!("backup manifest is invalid: {error}")))?
    };
    if manifest.format != BACKUP_FORMAT {
        return Err(AppError::Validation(
            "file is not a Bazar Ledger backup".to_string(),
        ));
    }
    if manifest.format_version < 1 {
        return Err(AppError::Validation(
            "backup manifest format version is invalid".to_string(),
        ));
    }
    if manifest.format_version > BACKUP_FORMAT_VERSION {
        return Err(AppError::Validation(format!(
            "backup format version {} is newer than supported {BACKUP_FORMAT_VERSION}",
            manifest.format_version
        )));
    }
    if manifest.schema_version > SCHEMA_VERSION {
        return Err(AppError::Validation(format!(
            "backup schema version {} is newer than supported {SCHEMA_VERSION}",
            manifest.schema_version
        )));
    }
    let database_bytes = {
        let mut entry = archive.by_name("database.sqlite").map_err(|_| {
            AppError::Validation("backup file is missing database.sqlite".to_string())
        })?;
        if entry.size() > 1_000_000_000 {
            return Err(AppError::Validation(
                "backup database is too large to import safely".to_string(),
            ));
        }
        let mut bytes = Vec::new();
        entry
            .by_ref()
            .take(1_000_000_001)
            .read_to_end(&mut bytes)
            .map_err(storage)?;
        if bytes.len() > 1_000_000_000 {
            return Err(AppError::Validation(
                "backup database is too large to import safely".to_string(),
            ));
        }
        bytes
    };
    if sha256_hex(&database_bytes) != manifest.database_sha256 {
        return Err(AppError::Validation(
            "backup checksum mismatch; the file is corrupted or was modified".to_string(),
        ));
    }
    let extracted = std::env::temp_dir().join(format!("bazar-import-{}.db", Uuid::new_v4()));
    std::fs::write(&extracted, &database_bytes).map_err(storage)?;
    Ok((extracted, Some(manifest)))
}

impl SqliteStore {
    pub fn export_backup_file(&self, destination: &Path) -> Result<BackupManifest, AppError> {
        self.export_backup_file_inner(destination, false)
    }

    pub fn export_cloud_backup_file(&self, destination: &Path) -> Result<BackupManifest, AppError> {
        self.export_backup_file_inner(destination, true)
    }

    fn export_backup_file_inner(
        &self,
        destination: &Path,
        cloud: bool,
    ) -> Result<BackupManifest, AppError> {
        if let Some(live) = &self.path {
            if same_path(destination, live) {
                return Err(AppError::Validation(
                    "choose a different file; the backup cannot overwrite the live data file"
                        .to_string(),
                ));
            }
        }
        let parent = destination
            .parent()
            .filter(|parent| !parent.as_os_str().is_empty())
            .map(|parent| parent.to_path_buf())
            .unwrap_or_else(|| PathBuf::from("."));
        std::fs::create_dir_all(&parent).map_err(storage)?;
        let snapshot = parent.join(format!(".bazar-ledger-snapshot-{}.db", Uuid::new_v4()));
        let created_at = now();
        let previous_backup: Option<String> = self.with_conn(|conn| {
            let previous: Option<String> = conn
                .query_row(
                    "SELECT value FROM app_settings WHERE key='last_backup_at'",
                    [],
                    |row| row.get(0),
                )
                .optional()
                .map_err(storage)?;
            conn.execute(
                "INSERT INTO app_settings(key,value) VALUES('last_backup_at',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                params![created_at],
            )
            .map_err(storage)?;
            Ok(previous)
        })?;
        let result = (|| -> Result<BackupManifest, AppError> {
            self.with_conn(|conn| vacuum_into(conn, &snapshot))?;
            strip_sessions(&snapshot)?;
            if cloud {
                strip_cloud_private(&snapshot)?;
            }
            let schema_version = verify_backup(&snapshot)?;
            let database_bytes = std::fs::read(&snapshot).map_err(storage)?;
            let manifest = {
                let conn = Connection::open_with_flags(
                    &snapshot,
                    rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
                )
                .map_err(storage)?;
                BackupManifest {
                    format: BACKUP_FORMAT.to_string(),
                    format_version: BACKUP_FORMAT_VERSION,
                    app_version: env!("CARGO_PKG_VERSION").to_string(),
                    schema_version,
                    created_at: created_at.clone(),
                    counts: counts(&conn)?,
                    database_sha256: sha256_hex(&database_bytes),
                }
            };
            let temporary = parent.join(format!(".bazar-ledger-backup-{}.tmp", Uuid::new_v4()));
            {
                let file = std::fs::File::create(&temporary).map_err(storage)?;
                let mut writer = zip::ZipWriter::new(file);
                let options = zip::write::SimpleFileOptions::default()
                    .compression_method(zip::CompressionMethod::Deflated);
                writer
                    .start_file("manifest.json", options)
                    .map_err(storage)?;
                writer
                    .write_all(
                        serde_json::to_string_pretty(&manifest)
                            .map_err(storage)?
                            .as_bytes(),
                    )
                    .map_err(storage)?;
                writer
                    .start_file("database.sqlite", options)
                    .map_err(storage)?;
                writer.write_all(&database_bytes).map_err(storage)?;
                let file = writer.finish().map_err(storage)?;
                file.sync_all().map_err(storage)?;
            }
            replace_file(&temporary, destination)?;
            Ok(manifest)
        })();
        if result.is_err() {
            let _ = self.with_conn(|conn| {
                match &previous_backup {
                    Some(value) => conn.execute(
                        "UPDATE app_settings SET value=?1 WHERE key='last_backup_at'",
                        params![value],
                    ),
                    None => conn.execute("DELETE FROM app_settings WHERE key='last_backup_at'", []),
                }
                .map_err(storage)?;
                Ok(())
            });
        }
        let _ = std::fs::remove_file(&snapshot);
        result
    }

    pub fn preview_backup_file(&self, path: &Path) -> Result<BackupPreview, AppError> {
        let (snapshot, manifest) = extract_backup_database(path)?;
        let extracted = manifest.is_some();
        let result = (|| -> Result<BackupPreview, AppError> {
            let mut preview = preview_from_snapshot(
                path,
                &snapshot,
                if extracted { BACKUP_FORMAT } else { "sqlite" },
                manifest
                    .as_ref()
                    .map(|manifest| manifest.app_version.clone()),
                manifest
                    .as_ref()
                    .map(|manifest| manifest.created_at.clone()),
            )?;
            if let Some(manifest) = &manifest {
                let counts_match = preview.counts.parties == manifest.counts.parties
                    && preview.counts.items == manifest.counts.items
                    && preview.counts.sales == manifest.counts.sales
                    && preview.counts.payments == manifest.counts.payments
                    && preview.counts.ledger_entries == manifest.counts.ledger_entries
                    && (manifest.counts.farmers == 0
                        || preview.counts.farmers == manifest.counts.farmers)
                    && (manifest.counts.wholesalers == 0
                        || preview.counts.wholesalers == manifest.counts.wholesalers);
                if !counts_match || preview.schema_version != manifest.schema_version {
                    return Err(AppError::Validation(
                        "backup manifest does not match the database inside the file".to_string(),
                    ));
                }
            }
            preview.current_summary = self.with_conn(|conn| summary(conn))?;
            Ok(preview)
        })();
        if extracted {
            let _ = std::fs::remove_file(&snapshot);
        }
        result
    }

    pub fn import_backup_file(
        &self,
        path: &Path,
        expected_file_sha256: Option<&str>,
    ) -> Result<ImportResult, AppError> {
        if let Some(expected) = expected_file_sha256 {
            let actual = sha256_hex(&std::fs::read(path).map_err(storage)?);
            if actual != expected {
                return Err(AppError::Validation(
                    "the backup file changed after preview; preview it again before importing"
                        .to_string(),
                ));
            }
        }
        let preview = self.preview_backup_file(path)?;
        let (snapshot, manifest) = extract_backup_database(path)?;
        let extracted = manifest.is_some();
        let result = self.restore_from(&snapshot);
        if extracted {
            let _ = std::fs::remove_file(&snapshot);
        }
        let safety = result?;
        Ok(ImportResult {
            safety_backup_path: safety.display().to_string(),
            preview,
        })
    }
}
