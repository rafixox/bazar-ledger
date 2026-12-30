//! Phase C multi-device sync without a server: each device uploads a
//! snapshot file (`device-<id>.json`) to the owner's own cloud folder
//! and polls the other devices' files. Merge is three-way against a
//! local baseline hash per row: rows changed on one side apply, rows
//! changed on both sides go to the conflict inbox and local data is
//! kept until the owner chooses. Financial rows are never hard
//! deleted by sync; voids and edits travel as row state. Auth,
//! sessions, store profile, and party photos never leave the device.

use std::collections::HashMap;

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

use bazar_application::AppError;

use crate::cloud::sha256_hex;

pub const SYNC_TABLES: &[&str] = &[
    "units",
    "items",
    "item_units",
    "parties",
    "price_rules",
    "transactions",
    "transaction_lines",
    "payments",
    "opening_balances",
    "ledger_entries",
    "arot_settings",
    "item_unit_kg",
    "operator_entries",
    "khajna_payouts",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceSnapshot {
    pub device_id: String,
    pub device_name: String,
    pub revision: i64,
    pub created_at: String,
    /// table -> row id -> column -> value
    pub tables: HashMap<String, HashMap<String, serde_json::Map<String, serde_json::Value>>>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct MergeReport {
    pub applied: usize,
    pub deleted: usize,
    pub conflicts: usize,
    pub from_device: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncConflict {
    pub id: String,
    pub entity_type: String,
    pub entity_id: String,
    pub reason: String,
    pub created_at: String,
}

fn storage(error: impl std::fmt::Display) -> AppError {
    AppError::Storage(error.to_string())
}

fn row_hash(row: &serde_json::Map<String, serde_json::Value>) -> String {
    // Volatile fields never count as a change: market differs per
    // device, timestamps differ for seeded rows.
    let mut normalized = row.clone();
    for field in ["market_id", "device_id", "created_at", "updated_at"] {
        normalized.remove(field);
    }
    sha256_hex(
        serde_json::to_string(&normalized)
            .unwrap_or_default()
            .as_bytes(),
    )
}

fn table_columns(conn: &Connection, table: &str) -> Result<Vec<String>, AppError> {
    let mut stmt = conn
        .prepare(&format!("PRAGMA table_info({table})"))
        .map_err(storage)?;
    let columns = stmt
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(storage)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(storage)?;
    Ok(columns)
}

fn read_table(
    conn: &Connection,
    table: &str,
) -> Result<HashMap<String, serde_json::Map<String, serde_json::Value>>, AppError> {
    let columns = table_columns(conn, table)?;
    let mut stmt = conn
        .prepare(&format!("SELECT {} FROM {table}", columns.join(",")))
        .map_err(storage)?;
    let mut rows = stmt.query([]).map_err(storage)?;
    let mut out = HashMap::new();
    while let Some(row) = rows.next().map_err(storage)? {
        let mut map = serde_json::Map::new();
        for (index, column) in columns.iter().enumerate() {
            let value: rusqlite::types::Value = row.get(index).map_err(storage)?;
            let json = match value {
                rusqlite::types::Value::Null => serde_json::Value::Null,
                rusqlite::types::Value::Integer(number) => serde_json::json!(number),
                rusqlite::types::Value::Real(number) => serde_json::json!(number),
                rusqlite::types::Value::Text(text) => serde_json::json!(text),
                rusqlite::types::Value::Blob(_) => serde_json::Value::Null,
            };
            map.insert(column.clone(), json);
        }
        let id = match map.get("id") {
            Some(serde_json::Value::String(id)) => id.clone(),
            Some(serde_json::Value::Number(number)) => number.to_string(),
            _ => format!(
                "{}:{}",
                map.get("item_id")
                    .and_then(|v| v.as_str())
                    .unwrap_or_default(),
                map.get("unit_id")
                    .and_then(|v| v.as_str())
                    .unwrap_or_default()
            ),
        };
        if !id.is_empty() {
            out.insert(id, map);
        }
    }
    Ok(out)
}

pub fn snapshot(
    conn: &Connection,
    device_id: &str,
    device_name: &str,
) -> Result<DeviceSnapshot, AppError> {
    let mut tables = HashMap::new();
    for table in SYNC_TABLES {
        tables.insert(table.to_string(), read_table(conn, table)?);
    }
    let revision: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(revision),0)+1 FROM device_sync_state",
            [],
            |row| row.get(0),
        )
        .unwrap_or(1);
    Ok(DeviceSnapshot {
        device_id: device_id.to_string(),
        device_name: device_name.to_string(),
        revision,
        created_at: chrono::Utc::now().to_rfc3339(),
        tables,
    })
}

fn baseline(conn: &Connection) -> Result<HashMap<(String, String), String>, AppError> {
    let mut stmt = conn
        .prepare("SELECT entity_type, entity_id, hash FROM device_sync_baseline")
        .map_err(storage)?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
            ))
        })
        .map_err(storage)?;
    let mut out = HashMap::new();
    for row in rows {
        let (entity_type, entity_id, hash) = row.map_err(storage)?;
        out.insert((entity_type, entity_id), hash);
    }
    Ok(out)
}

fn upsert_row(
    conn: &Connection,
    table: &str,
    row: &serde_json::Map<String, serde_json::Value>,
) -> Result<(), AppError> {
    let columns = table_columns(conn, table)?;
    let present: Vec<&String> = columns
        .iter()
        .filter(|column| row.contains_key(column.as_str()))
        .collect();
    let placeholders: Vec<String> = (1..=present.len()).map(|i| format!("?{i}")).collect();
    let sql = format!(
        "INSERT OR REPLACE INTO {table} ({}) VALUES ({})",
        present
            .iter()
            .map(|column| column.as_str())
            .collect::<Vec<_>>()
            .join(","),
        placeholders.join(",")
    );
    let values: Vec<rusqlite::types::Value> = present
        .iter()
        .map(|column| match &row[column.as_str()] {
            serde_json::Value::Null => rusqlite::types::Value::Null,
            serde_json::Value::Bool(flag) => {
                rusqlite::types::Value::Integer(if *flag { 1 } else { 0 })
            }
            serde_json::Value::Number(number) => number
                .as_i64()
                .map(rusqlite::types::Value::Integer)
                .unwrap_or_else(|| rusqlite::types::Value::Real(number.as_f64().unwrap_or(0.0))),
            serde_json::Value::String(text) => rusqlite::types::Value::Text(text.clone()),
            other => rusqlite::types::Value::Text(other.to_string()),
        })
        .collect();
    conn.execute(&sql, rusqlite::params_from_iter(values))
        .map_err(storage)?;
    Ok(())
}

/// Three-way merge of a remote snapshot into local tables.
/// Invariants: a row changed on both sides since baseline is never
/// overwritten (conflict inbox, local kept); a row deleted remotely
/// and unchanged locally is deleted locally only for master data
/// tables, never for financial tables; baseline advances only for
/// rows that merged cleanly.
pub fn merge_snapshot(conn: &Connection, remote: &DeviceSnapshot) -> Result<MergeReport, AppError> {
    let base = baseline(conn)?;
    // Same master data created independently on two devices must not
    // duplicate: alias remote unit/item/party ids to local ids by
    // symbol/name, and remap market_id to this device's market.
    let local_market: String = conn
        .query_row("SELECT id FROM markets LIMIT 1", [], |row| row.get(0))
        .unwrap_or_default();
    let local_device: String = conn
        .query_row("SELECT id FROM devices LIMIT 1", [], |row| row.get(0))
        .unwrap_or_default();
    let mut alias: HashMap<String, String> = HashMap::new();
    for (table, key_columns) in [
        ("units", vec!["symbol"]),
        ("items", vec!["name"]),
        ("parties", vec!["kind", "name", "phone"]),
    ] {
        let local_rows = read_table(conn, table)?;
        let remote_rows = remote.tables.get(table).cloned().unwrap_or_default();
        let key = |row: &serde_json::Map<String, serde_json::Value>| {
            key_columns
                .iter()
                .map(|column| {
                    row.get(*column)
                        .and_then(|value| value.as_str())
                        .unwrap_or_default()
                        .trim()
                        .to_lowercase()
                })
                .collect::<Vec<_>>()
                .join("|")
        };
        let mut by_key: HashMap<String, String> = HashMap::new();
        for (id, row) in &local_rows {
            by_key.insert(key(row), id.clone());
        }
        for (id, row) in &remote_rows {
            if local_rows.contains_key(id) {
                continue;
            }
            if let Some(local_id) = by_key.get(&key(row)) {
                alias.insert(id.clone(), local_id.clone());
            }
        }
    }
    let remap = |row: &serde_json::Map<String, serde_json::Value>| {
        let mut row = row.clone();
        if row.contains_key("market_id") {
            row.insert(
                "market_id".to_string(),
                serde_json::json!(local_market.clone()),
            );
        }
        if row.contains_key("device_id") {
            row.insert(
                "device_id".to_string(),
                serde_json::json!(local_device.clone()),
            );
        }
        for field in [
            "item_id",
            "unit_id",
            "wholesaler_id",
            "farmer_id",
            "party_id",
            "merged_into_id",
        ] {
            if let Some(value) = row.get(field).and_then(|value| value.as_str()) {
                if let Some(local_id) = alias.get(value) {
                    row.insert(field.to_string(), serde_json::json!(local_id));
                }
            }
        }
        row
    };
    let mut report = MergeReport {
        from_device: remote.device_name.clone(),
        ..Default::default()
    };
    let now = chrono::Utc::now().to_rfc3339();
    for table in SYNC_TABLES {
        let local = read_table(conn, table)?;
        let remote_rows = remote.tables.get(*table).cloned().unwrap_or_default();
        for (id, remote_row) in &remote_rows {
            if alias.contains_key(id) && ["units", "items", "parties"].contains(table) {
                continue;
            }
            let remote_row = &remap(remote_row);
            let id = &if *table == "item_units" || *table == "item_unit_kg" {
                format!(
                    "{}:{}",
                    remote_row
                        .get("item_id")
                        .and_then(|v| v.as_str())
                        .unwrap_or_default(),
                    remote_row
                        .get("unit_id")
                        .and_then(|v| v.as_str())
                        .unwrap_or_default()
                )
            } else {
                id.clone()
            };
            let remote_hash = row_hash(remote_row);
            let base_hash = base.get(&(table.to_string(), id.clone()));
            match local.get(id) {
                None => {
                    upsert_row(conn, table, remote_row)?;
                    set_baseline(conn, table, id, &remote_hash)?;
                    report.applied += 1;
                }
                Some(local_row) => {
                    let local_hash = row_hash(local_row);
                    if local_hash == remote_hash {
                        set_baseline(conn, table, id, &remote_hash)?;
                    } else if base_hash == Some(&local_hash) {
                        // Only remote changed.
                        upsert_row(conn, table, remote_row)?;
                        set_baseline(conn, table, id, &remote_hash)?;
                        report.applied += 1;
                    } else if base_hash == Some(&remote_hash) {
                        // Only local changed; keep local, baseline stays.
                    } else {
                        // Both changed (or no baseline and rows differ).
                        let conflict_id = uuid::Uuid::new_v4().to_string();
                        conn.execute(
                            "INSERT INTO device_sync_conflicts (id, entity_type, entity_id, reason, local_json, remote_json, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7)",
                            params![
                                conflict_id,
                                table,
                                id,
                                format!("Changed on this device and on {}", remote.device_name),
                                serde_json::to_string(local_row).unwrap_or_default(),
                                serde_json::to_string(remote_row).unwrap_or_default(),
                                now,
                            ],
                        )
                        .map_err(storage)?;
                        report.conflicts += 1;
                    }
                }
            }
        }
        // Remote deletions: master data only, local unchanged.
        if [
            "units",
            "items",
            "item_units",
            "price_rules",
            "item_unit_kg",
        ]
        .contains(table)
        {
            for (id, local_row) in &local {
                if remote_rows.contains_key(id) {
                    continue;
                }
                let local_hash = row_hash(local_row);
                if base.get(&(table.to_string(), id.clone())) == Some(&local_hash) {
                    if *table == "item_units" || *table == "item_unit_kg" {
                        let mut parts = id.splitn(2, ':');
                        let item_id = parts.next().unwrap_or_default();
                        let unit_id = parts.next().unwrap_or_default();
                        conn.execute(
                            &format!("DELETE FROM {table} WHERE item_id=?1 AND unit_id=?2"),
                            params![item_id, unit_id],
                        )
                        .map_err(storage)?;
                    } else {
                        conn.execute(&format!("DELETE FROM {table} WHERE id = ?1"), params![id])
                            .map_err(storage)?;
                    }
                    conn.execute(
                        "DELETE FROM device_sync_baseline WHERE entity_type=?1 AND entity_id=?2",
                        params![table, id],
                    )
                    .map_err(storage)?;
                    report.deleted += 1;
                }
            }
        }
    }
    conn.execute(
        "INSERT INTO device_sync_state (device_id, revision, last_poll_at) VALUES (?1,?2,?3)
         ON CONFLICT(device_id) DO UPDATE SET revision=excluded.revision, last_poll_at=excluded.last_poll_at",
        params![remote.device_id, remote.revision, now],
    )
    .map_err(storage)?;
    Ok(report)
}

fn set_baseline(conn: &Connection, table: &str, id: &str, hash: &str) -> Result<(), AppError> {
    conn.execute(
        "INSERT INTO device_sync_baseline (entity_type, entity_id, hash) VALUES (?1,?2,?3)
         ON CONFLICT(entity_type, entity_id) DO UPDATE SET hash=excluded.hash",
        params![table, id, hash],
    )
    .map_err(storage)?;
    Ok(())
}

/// After this device uploads its snapshot, its own rows become the
/// baseline for the next merge.
pub fn mark_uploaded(conn: &Connection, snapshot: &DeviceSnapshot) -> Result<(), AppError> {
    for (table, rows) in &snapshot.tables {
        for (id, row) in rows {
            set_baseline(conn, table, id, &row_hash(row))?;
        }
    }
    conn.execute(
        "INSERT INTO device_sync_state (device_id, revision, last_poll_at) VALUES (?1,?2,?3)
         ON CONFLICT(device_id) DO UPDATE SET revision=excluded.revision, last_poll_at=excluded.last_poll_at",
        params![snapshot.device_id, snapshot.revision, snapshot.created_at],
    )
    .map_err(storage)?;
    Ok(())
}

pub fn list_conflicts(conn: &Connection) -> Result<Vec<SyncConflict>, AppError> {
    let mut stmt = conn
        .prepare(
            "SELECT id, entity_type, entity_id, reason, created_at FROM device_sync_conflicts WHERE resolved_at IS NULL ORDER BY created_at",
        )
        .map_err(storage)?;
    let rows = stmt
        .query_map([], |row| {
            Ok(SyncConflict {
                id: row.get(0)?,
                entity_type: row.get(1)?,
                entity_id: row.get(2)?,
                reason: row.get(3)?,
                created_at: row.get(4)?,
            })
        })
        .map_err(storage)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(storage)
}

pub fn resolve_conflict(
    conn: &Connection,
    conflict_id: &str,
    keep_remote: bool,
) -> Result<(), AppError> {
    let (table, entity_id, remote_json): (String, String, String) = conn
        .query_row(
            "SELECT entity_type, entity_id, remote_json FROM device_sync_conflicts WHERE id=?1 AND resolved_at IS NULL",
            params![conflict_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .map_err(|_| AppError::Validation("that conflict is already resolved".to_string()))?;
    if keep_remote {
        let row: serde_json::Map<String, serde_json::Value> =
            serde_json::from_str(&remote_json).map_err(storage)?;
        upsert_row(conn, &table, &row)?;
        set_baseline(conn, &table, &entity_id, &row_hash(&row))?;
    } else {
        // Keep local: advance baseline to local so it uploads next.
        let local = read_table(conn, &table)?;
        if let Some(row) = local.get(&entity_id) {
            set_baseline(conn, &table, &entity_id, &row_hash(row))?;
        }
    }
    conn.execute(
        "UPDATE device_sync_conflicts SET resolved_at=?1 WHERE id=?2",
        params![chrono::Utc::now().to_rfc3339(), conflict_id],
    )
    .map_err(storage)?;
    Ok(())
}
