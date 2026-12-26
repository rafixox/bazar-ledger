use crate::schema::SCHEMA_VERSION;
use crate::store::{now, storage, SqliteStore};
use bazar_application::AppError;
use rusqlite::{params, Connection, OptionalExtension};
use std::path::{Path, PathBuf};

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
            let conn = Connection::open(&path).map_err(storage)?;
            conn.execute_batch(
                "PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;",
            )
            .map_err(storage)?;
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
