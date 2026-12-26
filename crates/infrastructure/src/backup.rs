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
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('parties','transactions','ledger_entries')",
            [],
            |row| row.get(0),
        )
        .map_err(storage)?;
    if tables != 3 {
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
        self.with_conn(|conn| {
            vacuum_into(conn, destination)?;
            verify_backup(destination)?;
            let ts = now();
            conn.execute(
                "INSERT INTO app_settings(key,value) VALUES('last_backup_at',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                params![ts],
            )
            .map_err(storage)?;
            Ok(ts)
        })
    }

    pub fn restore_from(&self, source: &Path) -> Result<PathBuf, AppError> {
        verify_backup(source)?;
        let path = self.path.clone().ok_or_else(|| {
            AppError::Validation("in-memory database cannot be restored".to_string())
        })?;
        let stamp = now().replace([':', '.'], "-");
        let safety = path.with_extension(format!("safety-{stamp}.db"));
        self.backup_to(&safety)?;
        {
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
            std::fs::copy(source, &path).map_err(storage)?;
            let mut conn = Connection::open(&path).map_err(storage)?;
            Self::configure(&conn)?;
            let (market_id, device_id) = Self::migrate(&mut conn, Some(&path))?;
            self.set_identity(market_id, device_id);
            let integrity: String = conn
                .query_row("PRAGMA integrity_check", [], |row| row.get(0))
                .map_err(storage)?;
            if integrity != "ok" {
                return Err(AppError::Storage(format!(
                    "restored database failed integrity check: {integrity}; safety copy at {}",
                    safety.display()
                )));
            }
            let _: Option<String> = conn
                .query_row(
                    "SELECT value FROM app_settings WHERE key='last_backup_at'",
                    [],
                    |row| row.get(0),
                )
                .optional()
                .map_err(storage)?;
            *guard = Some(conn);
        }
        Ok(safety)
    }
}

impl SqliteStore {
    pub fn maybe_auto_backup(
        &self,
        directory: &Path,
        retention: usize,
    ) -> Result<Option<PathBuf>, AppError> {
        let today = chrono::Utc::now().format("%Y-%m-%d").to_string();
        std::fs::create_dir_all(directory).map_err(storage)?;
        let destination = directory.join(format!("auto-{today}.db"));
        if destination.exists() {
            verify_backup(&destination)?;
            return Ok(None);
        }
        self.backup_to(&destination)?;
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

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BackupCounts {
    pub parties: i64,
    pub items: i64,
    pub sales: i64,
    pub payments: i64,
    pub ledger_entries: i64,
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

fn counts(conn: &Connection) -> Result<BackupCounts, AppError> {
    let count = |table: &str| -> Result<i64, AppError> {
        conn.query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |row| {
            row.get(0)
        })
        .map_err(storage)
    };
    Ok(BackupCounts {
        parties: count("parties")?,
        items: count("items")?,
        sales: count("transactions")?,
        payments: count("payments")?,
        ledger_entries: count("ledger_entries")?,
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
        let mut text = String::new();
        entry.read_to_string(&mut text).map_err(storage)?;
        serde_json::from_str(&text)
            .map_err(|error| AppError::Validation(format!("backup manifest is invalid: {error}")))?
    };
    if manifest.format != BACKUP_FORMAT {
        return Err(AppError::Validation(
            "file is not a Bazar Ledger backup".to_string(),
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
        let mut bytes = Vec::new();
        entry.read_to_end(&mut bytes).map_err(storage)?;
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
        let parent = destination
            .parent()
            .filter(|parent| !parent.as_os_str().is_empty())
            .map(|parent| parent.to_path_buf())
            .unwrap_or_else(|| PathBuf::from("."));
        std::fs::create_dir_all(&parent).map_err(storage)?;
        let snapshot = parent.join(format!(".bazar-ledger-snapshot-{}.db", Uuid::new_v4()));
        let result = (|| -> Result<BackupManifest, AppError> {
            self.with_conn(|conn| vacuum_into(conn, &snapshot))?;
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
                    created_at: now(),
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
            if destination.exists() {
                std::fs::remove_file(destination).map_err(storage)?;
            }
            std::fs::rename(&temporary, destination).map_err(storage)?;
            self.with_conn(|conn| {
                conn.execute(
                    "INSERT INTO app_settings(key,value) VALUES('last_backup_at',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                    params![manifest.created_at],
                )
                .map_err(storage)?;
                Ok(())
            })?;
            Ok(manifest)
        })();
        let _ = std::fs::remove_file(&snapshot);
        result
    }

    pub fn preview_backup_file(&self, path: &Path) -> Result<BackupPreview, AppError> {
        let (snapshot, manifest) = extract_backup_database(path)?;
        let extracted = manifest.is_some();
        let result = (|| -> Result<BackupPreview, AppError> {
            let preview = preview_from_snapshot(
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
                if preview.counts != manifest.counts
                    || preview.schema_version != manifest.schema_version
                {
                    return Err(AppError::Validation(
                        "backup manifest does not match the database inside the file".to_string(),
                    ));
                }
            }
            Ok(preview)
        })();
        if extracted {
            let _ = std::fs::remove_file(&snapshot);
        }
        result
    }

    pub fn import_backup_file(&self, path: &Path) -> Result<ImportResult, AppError> {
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
