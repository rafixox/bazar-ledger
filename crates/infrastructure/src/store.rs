use crate::schema::{
    MIGRATION_V1, MIGRATION_V10, MIGRATION_V11, MIGRATION_V11_COLUMNS, MIGRATION_V12_COLUMNS,
    MIGRATION_V13, MIGRATION_V2, MIGRATION_V3, MIGRATION_V5, MIGRATION_V6, MIGRATION_V7,
    MIGRATION_V8, MIGRATION_V9, SCHEMA_VERSION,
};
use bazar_application::{
    AppError, ArotSettings, AuthStatus, Dashboard, DayClose, Diagnostics, DueFollowUp,
    DueFollowUpEntry, DuplicateCandidate, DuplicateCheck, ItemActivity, ItemUnitKg, ItemView,
    KhajnaPayout, KhajnaPayoutInput, LedgerDetail, LedgerDetailLine, LedgerEntryView,
    OperatorEntry, OperatorEntryInput, Page, PartyPhoto, PartyProfile, PartyView, PaymentView,
    PriceHistory, PriceHistoryPoint, PriceRuleView, ProfilePriceRule, ProfileTotals,
    ProfitCategoryTotal, ProfitPartyTotal, ProfitReport, SaleDraftInput, SaleDraftLineView,
    SaleDraftView, SaleLineView, SaleView, SetupInput, SetupResult, Store, StoreProfile, UnitView,
};
use bazar_domain::{
    names_are_similar, normalize_party_name, normalize_phone, opening_balance_entry, payment_entry,
    reverse_entry, sale_entries, ChargeBasis, CommissionMode, LedgerEntry, Money, Party, PartyKind,
    Payment, PaymentDirection, PriceRule, Quantity, RecordStatus, Sale, Weight,
};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use rust_decimal::Decimal;
use std::path::{Path, PathBuf};
use std::str::FromStr;
use std::sync::Mutex;
use uuid::Uuid;

type ItemActivityRow = (
    String,
    String,
    String,
    String,
    String,
    String,
    String,
    String,
    Option<String>,
);

type ItemActivityGroup = std::collections::BTreeMap<
    (String, String),
    (
        Decimal,
        Money,
        std::collections::HashSet<String>,
        Weight,
        Money,
    ),
>;

pub struct SqliteStore {
    pub(crate) conn: Mutex<Option<Connection>>,
    pub(crate) path: Option<PathBuf>,
    market_id: Mutex<Uuid>,
    device_id: Mutex<Uuid>,
}

pub(crate) fn now() -> String {
    Utc::now().to_rfc3339()
}

pub(crate) fn storage<E: std::fmt::Display>(error: E) -> AppError {
    AppError::Storage(error.to_string())
}

pub(crate) fn parse_money(value: &str) -> Result<Money, AppError> {
    Decimal::from_str(value)
        .map(Money::new)
        .map_err(|_| AppError::Storage(format!("invalid stored money: {value}")))
}

pub(crate) fn parse_weight(value: &str) -> Result<Weight, AppError> {
    Decimal::from_str(value)
        .map_err(|_| AppError::Storage(format!("invalid stored weight: {value}")))
        .and_then(|decimal| Weight::new(decimal).map_err(AppError::from))
}

pub(crate) fn parse_uuid(value: &str) -> Result<Uuid, AppError> {
    Uuid::parse_str(value).map_err(storage)
}

pub(crate) fn like_pattern(search: &str) -> String {
    let escaped = search
        .to_lowercase()
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_");
    format!("%{escaped}%")
}

impl SqliteStore {
    pub fn open(path: &Path) -> Result<Self, AppError> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(storage)?;
        }
        let mut conn = Connection::open(path).map_err(storage)?;
        Self::configure(&conn)?;
        let (market_id, device_id) = Self::migrate(&mut conn, Some(path))?;
        Ok(Self {
            conn: Mutex::new(Some(conn)),
            path: Some(path.to_path_buf()),
            market_id: Mutex::new(market_id),
            device_id: Mutex::new(device_id),
        })
    }

    pub fn in_memory() -> Result<Self, AppError> {
        let mut conn = Connection::open_in_memory().map_err(storage)?;
        Self::configure(&conn)?;
        let (market_id, device_id) = Self::migrate(&mut conn, None)?;
        Ok(Self {
            conn: Mutex::new(Some(conn)),
            path: None,
            market_id: Mutex::new(market_id),
            device_id: Mutex::new(device_id),
        })
    }

    pub(crate) fn configure(conn: &Connection) -> Result<(), AppError> {
        conn.execute_batch(
            "PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;",
        )
        .map_err(storage)
    }

    pub(crate) fn migrate(
        conn: &mut Connection,
        path: Option<&Path>,
    ) -> Result<(Uuid, Uuid), AppError> {
        let current: i64 = conn
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .map_err(storage)?;
        if current > SCHEMA_VERSION {
            return Err(AppError::Validation(format!(
                "database schema version {current} is newer than this app supports ({SCHEMA_VERSION}); update Bazar Ledger before opening this data file"
            )));
        }
        if current < SCHEMA_VERSION {
            if current > 0 {
                if let Some(path) = path {
                    crate::backup::backup_before_migration(conn, path)?;
                }
            }
            let tx = conn.transaction().map_err(storage)?;
            if current < 1 {
                tx.execute_batch(MIGRATION_V1).map_err(storage)?;
            }
            if current < 2 {
                tx.execute_batch(MIGRATION_V2).map_err(storage)?;
            }
            if current < 3 {
                tx.execute_batch(MIGRATION_V3).map_err(storage)?;
            }
            if current < 4 {
                Self::apply_migration_v4(&tx)?;
                Self::backfill_party_identity(&tx)?;
            }
            if current < 5 {
                tx.execute_batch(MIGRATION_V5).map_err(storage)?;
            }
            if current < 6 {
                tx.execute_batch(MIGRATION_V6).map_err(storage)?;
            }
            if current < 7 {
                tx.execute_batch(MIGRATION_V7).map_err(storage)?;
            }
            if current < 8 {
                tx.execute_batch(MIGRATION_V8).map_err(storage)?;
            }
            if current < 9 {
                tx.execute_batch(MIGRATION_V9).map_err(storage)?;
            }
            if current < 10 {
                tx.execute_batch(MIGRATION_V10).map_err(storage)?;
            }
            if current < 11 {
                Self::apply_migration_v11(&tx)?;
            }
            if current < 12 {
                Self::apply_migration_columns(&tx, MIGRATION_V12_COLUMNS)?;
            }
            if current < 13 {
                tx.execute_batch(MIGRATION_V13).map_err(storage)?;
            }
            tx.execute_batch(&format!("PRAGMA user_version={SCHEMA_VERSION};"))
                .map_err(storage)?;
            tx.commit().map_err(storage)?;
        }
        Self::ensure_party_indexes(conn)?;
        Self::seed(conn)
    }

    fn apply_migration_v11(tx: &Transaction<'_>) -> Result<(), AppError> {
        Self::apply_migration_columns(tx, MIGRATION_V11_COLUMNS)?;
        tx.execute_batch(MIGRATION_V11).map_err(storage)
    }

    fn apply_migration_columns(
        tx: &Transaction<'_>,
        columns: &[(&str, &str, &str)],
    ) -> Result<(), AppError> {
        // Guarded column adds so a database whose user_version was
        // reset (or a partially applied upgrade) migrates again
        // without duplicate-column failure or clobbering snapshots.
        for (table, column, ddl) in columns {
            let mut stmt = tx
                .prepare(&format!("PRAGMA table_info({table})"))
                .map_err(storage)?;
            let existing: Vec<String> = stmt
                .query_map([], |row| row.get::<_, String>(1))
                .map_err(storage)?
                .collect::<Result<_, _>>()
                .map_err(storage)?;
            drop(stmt);
            if !existing.iter().any(|name| name == column) {
                tx.execute_batch(&format!("ALTER TABLE {table} ADD COLUMN {column} {ddl};"))
                    .map_err(storage)?;
            }
        }
        Ok(())
    }

    fn apply_migration_v4(tx: &Transaction<'_>) -> Result<(), AppError> {
        let mut stmt = tx.prepare("PRAGMA table_info(parties)").map_err(storage)?;
        let rows = stmt
            .query_map([], |row| row.get::<_, String>(1))
            .map_err(storage)?;
        let mut columns = Vec::new();
        for row in rows {
            columns.push(row.map_err(storage)?);
        }
        drop(stmt);
        for (column, ddl) in [
            ("code", "ALTER TABLE parties ADD COLUMN code TEXT;"),
            (
                "normalized_name",
                "ALTER TABLE parties ADD COLUMN normalized_name TEXT NOT NULL DEFAULT '';",
            ),
            (
                "normalized_phone",
                "ALTER TABLE parties ADD COLUMN normalized_phone TEXT NOT NULL DEFAULT '';",
            ),
            (
                "merged_into_id",
                "ALTER TABLE parties ADD COLUMN merged_into_id TEXT REFERENCES parties(id);",
            ),
        ] {
            if !columns.iter().any(|existing| existing == column) {
                tx.execute_batch(ddl).map_err(storage)?;
            }
        }
        tx.execute_batch(
            "CREATE INDEX IF NOT EXISTS idx_parties_normalized ON parties(kind, normalized_name, normalized_phone);",
        )
        .map_err(storage)?;
        Ok(())
    }

    fn backfill_party_identity(tx: &Transaction<'_>) -> Result<(), AppError> {
        let mut stmt = tx
            .prepare("SELECT id,kind,name,phone,code FROM parties ORDER BY kind,created_at,id")
            .map_err(storage)?;
        let rows = stmt
            .query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, Option<String>>(3)?,
                    row.get::<_, Option<String>>(4)?,
                ))
            })
            .map_err(storage)?;
        let mut parties = Vec::new();
        for row in rows {
            parties.push(row.map_err(storage)?);
        }
        drop(stmt);
        let mut counters = std::collections::HashMap::new();
        for party in &parties {
            if let Some(code) = &party.4 {
                if let Some(number) = code
                    .split('-')
                    .nth(1)
                    .and_then(|value| value.parse::<i64>().ok())
                {
                    let counter = counters.entry(party.1.clone()).or_insert(0);
                    *counter = (*counter).max(number);
                }
            }
        }
        for (id, kind, name, phone, code) in parties {
            let code = match code {
                Some(code) if !code.trim().is_empty() => code,
                _ => {
                    let counter = counters.entry(kind.clone()).or_insert(0);
                    *counter += 1;
                    format!(
                        "{}-{:04}",
                        if kind == "farmer" { "F" } else { "W" },
                        counter
                    )
                }
            };
            tx.execute(
                "UPDATE parties SET code=?1,normalized_name=?2,normalized_phone=?3 WHERE id=?4",
                params![
                    code,
                    normalize_party_name(&name),
                    normalize_phone(phone.as_deref()),
                    id
                ],
            )
            .map_err(storage)?;
        }
        Ok(())
    }

    fn ensure_party_indexes(conn: &Connection) -> Result<(), AppError> {
        conn.execute_batch(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_parties_code ON parties(market_id,kind,code) WHERE code IS NOT NULL;",
        )
        .map_err(storage)?;
        let duplicate_groups: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM (SELECT 1 FROM parties WHERE normalized_phone<>'' GROUP BY market_id,kind,normalized_name,normalized_phone HAVING COUNT(*)>1)",
                [],
                |row| row.get(0),
            )
            .map_err(storage)?;
        if duplicate_groups == 0 {
            conn.execute_batch(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_parties_exact_duplicate ON parties(market_id,kind,normalized_name,normalized_phone) WHERE normalized_phone<>'';",
            )
            .map_err(storage)?;
        }
        Ok(())
    }

    pub(crate) fn next_party_code(
        tx: &Transaction<'_>,
        market_id: Uuid,
        kind: PartyKind,
    ) -> Result<String, AppError> {
        let mut stmt = tx
            .prepare("SELECT code FROM parties WHERE market_id=?1 AND kind=?2 AND code IS NOT NULL")
            .map_err(storage)?;
        let rows = stmt
            .query_map(params![market_id.to_string(), kind.as_str()], |row| {
                row.get::<_, String>(0)
            })
            .map_err(storage)?;
        let mut highest = 0_i64;
        for row in rows {
            let code = row.map_err(storage)?;
            if let Some(number) = code
                .split('-')
                .nth(1)
                .and_then(|value| value.parse::<i64>().ok())
            {
                highest = highest.max(number);
            }
        }
        Ok(format!(
            "{}-{:04}",
            if kind == PartyKind::Farmer { "F" } else { "W" },
            highest + 1
        ))
    }

    fn seed(conn: &mut Connection) -> Result<(Uuid, Uuid), AppError> {
        let preferred_device: Option<String> = conn
            .query_row(
                "SELECT value FROM app_settings WHERE key='device_id'",
                [],
                |row| row.get(0),
            )
            .optional()
            .map_err(storage)?;
        let existing: Option<(String, String)> = match &preferred_device {
            Some(device_id) => conn
                .query_row(
                    "SELECT m.id, d.id FROM markets m JOIN devices d ON d.market_id=m.id WHERE d.id=?1 LIMIT 1",
                    params![device_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()
                .map_err(storage)?,
            None => None,
        };
        let existing = match existing {
            Some(existing) => Some(existing),
            None => conn
                .query_row(
                    "SELECT m.id, d.id FROM markets m JOIN devices d ON d.market_id=m.id LIMIT 1",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()
                .map_err(storage)?,
        };
        if let Some((market, device)) = existing {
            conn.execute(
                "INSERT INTO app_settings(key,value) VALUES('device_id',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                params![device],
            )
            .map_err(storage)?;
            return Ok((parse_uuid(&market)?, parse_uuid(&device)?));
        }
        let market_id = Uuid::new_v4();
        let device_id = Uuid::new_v4();
        let ts = now();
        let tx = conn.transaction().map_err(storage)?;
        tx.execute(
            "INSERT INTO markets(id,name,timezone,currency,created_at) VALUES(?1,'My Market','Asia/Dhaka','BDT',?2)",
            params![market_id.to_string(), ts],
        )
        .map_err(storage)?;
        tx.execute(
            "INSERT INTO devices(id,market_id,name,created_at) VALUES(?1,?2,'Desktop',?3)",
            params![device_id.to_string(), market_id.to_string(), ts],
        )
        .map_err(storage)?;
        for (name, symbol) in [
            ("Kilogram", "kg"),
            ("Bag", "bag"),
            ("Crate", "crate"),
            ("Piece", "pc"),
            ("Maund", "maund"),
            ("Palla", "palla"),
        ] {
            let unit_id = Uuid::new_v5(
                &Uuid::NAMESPACE_OID,
                format!("bazar-ledger.unit.{symbol}").as_bytes(),
            );
            tx.execute(
                "INSERT INTO units(id,market_id,name,symbol,kg_per_unit,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?6)",
                params![unit_id.to_string(), market_id.to_string(), name, symbol, if symbol == "kg" { Some("1") } else { None }, ts],
            )
            .map_err(storage)?;
        }
        tx.commit().map_err(storage)?;
        Ok((market_id, device_id))
    }

    pub fn market_id(&self) -> Uuid {
        self.market_id
            .lock()
            .map(|guard| *guard)
            .unwrap_or_else(|poisoned| *poisoned.into_inner())
    }
    pub fn device_id(&self) -> Uuid {
        self.device_id
            .lock()
            .map(|guard| *guard)
            .unwrap_or_else(|poisoned| *poisoned.into_inner())
    }
    pub(crate) fn set_identity(&self, market_id: Uuid, device_id: Uuid) {
        if let Ok(mut guard) = self.market_id.lock() {
            *guard = market_id;
        }
        if let Ok(mut guard) = self.device_id.lock() {
            *guard = device_id;
        }
    }
    pub fn device_snapshot(
        &self,
        device_id: &str,
        device_name: &str,
    ) -> Result<crate::device_sync::DeviceSnapshot, AppError> {
        self.with_conn(|conn| crate::device_sync::snapshot(conn, device_id, device_name))
    }

    pub fn device_merge(
        &self,
        remote: &crate::device_sync::DeviceSnapshot,
    ) -> Result<crate::device_sync::MergeReport, AppError> {
        self.with_conn(|conn| crate::device_sync::merge_snapshot(conn, remote))
    }

    pub fn device_mark_uploaded(
        &self,
        snapshot: &crate::device_sync::DeviceSnapshot,
    ) -> Result<(), AppError> {
        self.with_conn(|conn| crate::device_sync::mark_uploaded(conn, snapshot))
    }

    pub fn device_conflicts(&self) -> Result<Vec<crate::device_sync::SyncConflict>, AppError> {
        self.with_conn(|conn| crate::device_sync::list_conflicts(conn))
    }

    pub fn device_resolve_conflict(
        &self,
        conflict_id: &str,
        keep_remote: bool,
    ) -> Result<(), AppError> {
        self.with_conn(|conn| crate::device_sync::resolve_conflict(conn, conflict_id, keep_remote))
    }

    pub fn database_path(&self) -> Option<PathBuf> {
        self.path.clone()
    }

    pub(crate) fn with_conn<T>(
        &self,
        f: impl FnOnce(&mut Connection) -> Result<T, AppError>,
    ) -> Result<T, AppError> {
        let mut guard = self
            .conn
            .lock()
            .map_err(|_| AppError::Storage("database lock poisoned".to_string()))?;
        let conn = guard
            .as_mut()
            .ok_or_else(|| AppError::Storage("database is closed".to_string()))?;
        f(conn)
    }

    fn sale_draft_view(conn: &Connection, id: Uuid) -> Result<SaleDraftView, AppError> {
        type DraftRow = (
            Option<String>,
            Option<String>,
            Option<String>,
            Option<i64>,
            Option<String>,
            Option<String>,
            Option<String>,
            Option<String>,
            Option<i64>,
            Option<String>,
            String,
            String,
            String,
            String,
            String,
        );
        let row: DraftRow = conn
            .query_row(
                "SELECT d.farmer_id,pf.name,pf.code,pf.active,pf.merged_into_id,d.wholesaler_id,pw.name,pw.code,pw.active,pw.merged_into_id,d.business_date,d.note,d.manual_commission,d.created_at,d.updated_at FROM sale_drafts d LEFT JOIN parties pf ON pf.id=d.farmer_id LEFT JOIN parties pw ON pw.id=d.wholesaler_id WHERE d.id=?1",
                params![id.to_string()],
                |row| Ok((
                    row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?,
                    row.get(5)?, row.get(6)?, row.get(7)?, row.get(8)?, row.get(9)?,
                    row.get(10)?, row.get(11)?, row.get(12)?, row.get(13)?, row.get(14)?,
                )),
            )
            .optional()
            .map_err(storage)?
            .ok_or_else(|| AppError::NotFound(format!("sale draft {id}")))?;
        let mut stmt = conn
            .prepare(
                "SELECT l.item_id,i.name,i.active,l.unit_id,u.name,u.active,l.quantity,l.unit_price,l.manual_price FROM sale_draft_lines l LEFT JOIN items i ON i.id=l.item_id LEFT JOIN units u ON u.id=l.unit_id WHERE l.draft_id=?1 ORDER BY l.position",
            )
            .map_err(storage)?;
        let rows = stmt
            .query_map(params![id.to_string()], |row| {
                Ok((
                    row.get::<_, Option<String>>(0)?,
                    row.get::<_, Option<String>>(1)?,
                    row.get::<_, Option<i64>>(2)?,
                    row.get::<_, Option<String>>(3)?,
                    row.get::<_, Option<String>>(4)?,
                    row.get::<_, Option<i64>>(5)?,
                    row.get::<_, String>(6)?,
                    row.get::<_, String>(7)?,
                    row.get::<_, i64>(8)?,
                ))
            })
            .map_err(storage)?;
        let mut lines = Vec::new();
        let mut total = Money::zero();
        for row in rows {
            let (
                item_id,
                item_name,
                item_active,
                unit_id,
                unit_name,
                unit_active,
                quantity,
                unit_price,
                manual_price,
            ) = row.map_err(storage)?;
            if let (Ok(qty), Ok(price)) = (Quantity::parse(&quantity), Money::parse(&unit_price)) {
                if !price.is_negative() {
                    total = total + qty.total(price);
                }
            }
            lines.push(SaleDraftLineView {
                item_id: item_id.as_deref().map(parse_uuid).transpose()?,
                item_name,
                item_active: item_active.unwrap_or(0) != 0,
                unit_id: unit_id.as_deref().map(parse_uuid).transpose()?,
                unit_name,
                unit_active: unit_active.unwrap_or(0) != 0,
                quantity,
                unit_price,
                manual_price: manual_price != 0,
            });
        }
        Ok(SaleDraftView {
            id,
            farmer_id: row.0.as_deref().map(parse_uuid).transpose()?,
            farmer_name: row.1,
            farmer_code: row.2,
            farmer_active: row.3.unwrap_or(0) != 0,
            farmer_merged: row.4.is_some(),
            wholesaler_id: row.5.as_deref().map(parse_uuid).transpose()?,
            wholesaler_name: row.6,
            wholesaler_code: row.7,
            wholesaler_active: row.8.unwrap_or(0) != 0,
            wholesaler_merged: row.9.is_some(),
            business_date: row.10,
            note: row.11,
            manual_commission: row.12,
            lines,
            total,
            created_at: row.13,
            updated_at: row.14,
        })
    }

    fn party_balance(conn: &Connection, party_id: Uuid) -> Result<Money, AppError> {
        let mut stmt = conn
            .prepare("SELECT amount FROM ledger_entries WHERE party_id=?1")
            .map_err(storage)?;
        let rows = stmt
            .query_map(params![party_id.to_string()], |row| row.get::<_, String>(0))
            .map_err(storage)?;
        let mut total = Money::zero();
        for row in rows {
            total = total + parse_money(&row.map_err(storage)?)?;
        }
        Ok(total)
    }

    fn party_view(conn: &Connection, id: Uuid) -> Result<PartyView, AppError> {
        let row = conn
            .query_row(
                "SELECT kind,name,phone,address,active,revision,COALESCE(code,''),merged_into_id,EXISTS(SELECT 1 FROM party_photos WHERE party_id=parties.id),commission_basis,commission_rate FROM parties WHERE id=?1",
                params![id.to_string()],
                |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, Option<String>>(2)?,
                        row.get::<_, Option<String>>(3)?,
                        row.get::<_, i64>(4)?,
                        row.get::<_, i64>(5)?,
                        row.get::<_, String>(6)?,
                        row.get::<_, Option<String>>(7)?,
                        row.get::<_, i64>(8)?,
                        row.get::<_, Option<String>>(9)?,
                        row.get::<_, Option<String>>(10)?,
                    ))
                },
            )
            .optional()
            .map_err(storage)?
            .ok_or_else(|| AppError::NotFound(format!("party {id}")))?;
        Ok(PartyView {
            id,
            code: row.6,
            kind: PartyKind::parse(&row.0)
                .ok_or_else(|| AppError::Storage("invalid party kind".to_string()))?,
            name: row.1,
            phone: row.2,
            address: row.3,
            active: row.4 != 0,
            merged_into_id: row.7.as_deref().map(parse_uuid).transpose()?,
            balance: Self::party_balance(conn, id)?,
            revision: row.5,
            commission_basis: row.9.as_deref().and_then(ChargeBasis::parse),
            commission_rate: row.10,
            has_photo: row.8 != 0,
        })
    }

    pub(crate) fn insert_ledger(
        tx: &Transaction<'_>,
        market_id: Uuid,
        entry: &LedgerEntry,
        business_date: &str,
    ) -> Result<(), AppError> {
        tx.execute(
            "INSERT INTO ledger_entries(id,market_id,party_kind,party_id,source_type,source_id,movement_type,amount,business_date,reversal_of,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)",
            params![
                entry.id.to_string(),
                market_id.to_string(),
                entry.party_kind.as_str(),
                entry.party_id.to_string(),
                entry.source_type,
                entry.source_id.to_string(),
                entry.movement_type,
                entry.amount.to_string(),
                business_date,
                entry.reversal_of.map(|id| id.to_string()),
                now()
            ],
        )
        .map_err(storage)?;
        Ok(())
    }

    pub(crate) fn audit(
        tx: &Transaction<'_>,
        entity_type: &str,
        entity_id: Uuid,
        action: &str,
        after: &serde_json::Value,
        reason: Option<&str>,
        device_id: Uuid,
    ) -> Result<(), AppError> {
        tx.execute(
            "INSERT INTO audit_logs(id,entity_type,entity_id,action,after_json,reason,device_id,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)",
            params![
                Uuid::new_v4().to_string(),
                entity_type,
                entity_id.to_string(),
                action,
                after.to_string(),
                reason,
                device_id.to_string(),
                now()
            ],
        )
        .map_err(storage)?;
        Ok(())
    }

    fn sale_view(conn: &Connection, id: Uuid) -> Result<SaleView, AppError> {
        let row = conn
            .query_row(
                "SELECT t.farmer_id, pf.name, t.wholesaler_id, pw.name, t.business_date, t.created_at, t.total, t.status, t.revision, t.note, pf.code, pw.code, EXISTS(SELECT 1 FROM party_photos WHERE party_id=pf.id), EXISTS(SELECT 1 FROM party_photos WHERE party_id=pw.id), t.total_kg, t.commission_total, t.farmer_net_total, t.khajna_total, t.wholesaler_total, t.commission_override_amount, t.commission_override_reason, t.khajna_basis, t.khajna_rate, t.khajna_recipient_name, t.khajna_recipient_kind, t.commission_mode, t.commission_basis, t.commission_rate, t.commission_source FROM transactions t JOIN parties pf ON pf.id=t.farmer_id JOIN parties pw ON pw.id=t.wholesaler_id WHERE t.id=?1",
                params![id.to_string()],
                |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, String>(3)?,
                        row.get::<_, String>(4)?,
                        row.get::<_, String>(5)?,
                        row.get::<_, String>(6)?,
                        row.get::<_, String>(7)?,
                        row.get::<_, i64>(8)?,
                        row.get::<_, Option<String>>(9)?,
                        row.get::<_, Option<String>>(10)?,
                        row.get::<_, Option<String>>(11)?,
                        row.get::<_, i64>(12)?,
                        row.get::<_, i64>(13)?,
                        row.get::<_, String>(14)?,
                        row.get::<_, String>(15)?,
                        row.get::<_, String>(16)?,
                        row.get::<_, String>(17)?,
                        row.get::<_, String>(18)?,
                        row.get::<_, Option<String>>(19)?,
                        row.get::<_, Option<String>>(20)?,
                        row.get::<_, Option<String>>(21)?,
                        row.get::<_, Option<String>>(22)?,
                        row.get::<_, Option<String>>(23)?,
                        row.get::<_, Option<String>>(24)?,
                        row.get::<_, String>(25)?,
                        row.get::<_, Option<String>>(26)?,
                        row.get::<_, Option<String>>(27)?,
                        row.get::<_, String>(28)?,
                    ))
                },
            )
            .optional()
            .map_err(storage)?
            .ok_or_else(|| AppError::NotFound(format!("sale {id}")))?;
        let mut stmt = conn
            .prepare("SELECT id,item_id,item_name_snapshot,unit_id,unit_name_snapshot,quantity,unit_price,line_total,kg_per_unit,total_kg,commission_amount,commission_basis,commission_rate,commission_source FROM transaction_lines WHERE transaction_id=?1 ORDER BY rowid")
            .map_err(storage)?;
        let rows = stmt
            .query_map(params![id.to_string()], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, String>(5)?,
                    row.get::<_, String>(6)?,
                    row.get::<_, String>(7)?,
                    row.get::<_, Option<String>>(8)?,
                    row.get::<_, String>(9)?,
                    row.get::<_, String>(10)?,
                    row.get::<_, Option<String>>(11)?,
                    row.get::<_, Option<String>>(12)?,
                    row.get::<_, String>(13)?,
                ))
            })
            .map_err(storage)?;
        let mut lines = Vec::new();
        for row in rows {
            let row = row.map_err(storage)?;
            lines.push(SaleLineView {
                id: parse_uuid(&row.0)?,
                item_id: parse_uuid(&row.1)?,
                item_name: row.2,
                unit_id: parse_uuid(&row.3)?,
                unit_name: row.4,
                quantity: Quantity::parse(&row.5)?,
                unit_price: parse_money(&row.6)?,
                line_total: parse_money(&row.7)?,
                kg_per_unit: row.8.as_deref().map(parse_weight).transpose()?,
                total_kg: parse_weight(&row.9)?,
                commission_amount: parse_money(&row.10)?,
                commission_basis: row.11.as_deref().and_then(ChargeBasis::parse),
                commission_rate: row.12,
                commission_source: row.13,
            });
        }
        Ok(SaleView {
            id,
            farmer_id: parse_uuid(&row.0)?,
            farmer_name: row.1,
            farmer_code: row.10,
            wholesaler_id: parse_uuid(&row.2)?,
            wholesaler_name: row.3,
            wholesaler_code: row.11,
            business_date: row.4,
            created_at: row.5,
            total: parse_money(&row.6)?,
            total_kg: parse_weight(&row.14)?,
            commission_mode: CommissionMode::parse(&row.25),
            commission_basis: row.26.as_deref().and_then(ChargeBasis::parse),
            commission_rate: row.27,
            commission_source: row.28,
            commission_total: parse_money(&row.15)?,
            farmer_net_total: parse_money(&row.16)?,
            khajna_total: parse_money(&row.17)?,
            wholesaler_total: parse_money(&row.18)?,
            commission_override_amount: row.19.as_deref().map(parse_money).transpose()?,
            commission_override_reason: row.20,
            khajna_basis: row.21.as_deref().and_then(ChargeBasis::parse),
            khajna_rate: row.22,
            khajna_recipient_name: row.23,
            khajna_recipient_kind: row.24,
            status: if row.7 == "voided" {
                RecordStatus::Voided
            } else {
                RecordStatus::Posted
            },
            revision: row.8,
            note: row.9,
            lines,
            farmer_has_photo: row.12 != 0,
            wholesaler_has_photo: row.13 != 0,
        })
    }

    fn payment_view(conn: &Connection, id: Uuid) -> Result<PaymentView, AppError> {
        let row = conn
            .query_row(
                "SELECT p.party_kind,p.party_id,pt.name,pt.code,p.direction,p.amount,p.method,p.reference,p.business_date,p.created_at,p.status,p.revision,EXISTS(SELECT 1 FROM party_photos WHERE party_id=pt.id) FROM payments p JOIN parties pt ON pt.id=p.party_id WHERE p.id=?1",
                params![id.to_string()],
                |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, Option<String>>(3)?,
                        row.get::<_, String>(4)?,
                        row.get::<_, String>(5)?,
                        row.get::<_, String>(6)?,
                        row.get::<_, Option<String>>(7)?,
                        row.get::<_, String>(8)?,
                        row.get::<_, String>(9)?,
                        row.get::<_, String>(10)?,
                        row.get::<_, i64>(11)?,
                        row.get::<_, i64>(12)?,
                    ))
                },
            )
            .optional()
            .map_err(storage)?
            .ok_or_else(|| AppError::NotFound(format!("payment {id}")))?;
        Ok(PaymentView {
            id,
            party_kind: PartyKind::parse(&row.0)
                .ok_or_else(|| AppError::Storage("invalid party kind".to_string()))?,
            party_id: parse_uuid(&row.1)?,
            party_name: row.2,
            party_code: row.3,
            direction: if row.4 == "paid_to_farmer" {
                PaymentDirection::PaidToFarmer
            } else {
                PaymentDirection::ReceivedFromWholesaler
            },
            amount: parse_money(&row.5)?,
            method: row.6,
            reference: row.7,
            business_date: row.8,
            created_at: row.9,
            status: if row.10 == "voided" {
                RecordStatus::Voided
            } else {
                RecordStatus::Posted
            },
            revision: row.11,
            party_has_photo: row.12 != 0,
        })
    }

    pub(crate) fn ledger_entries_for_source(
        tx: &Transaction<'_>,
        source_type: &str,
        source_id: Uuid,
    ) -> Result<Vec<LedgerEntry>, AppError> {
        let mut stmt = tx
            .prepare("SELECT id,party_kind,party_id,movement_type,amount FROM ledger_entries WHERE source_id=?1 AND reversal_of IS NULL AND id NOT IN (SELECT reversal_of FROM ledger_entries WHERE reversal_of IS NOT NULL)")
            .map_err(storage)?;
        let rows = stmt
            .query_map(params![source_id.to_string()], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                ))
            })
            .map_err(storage)?;
        let mut entries = Vec::new();
        for row in rows {
            let row = row.map_err(storage)?;
            entries.push(LedgerEntry {
                id: parse_uuid(&row.0)?,
                party_kind: PartyKind::parse(&row.1)
                    .ok_or_else(|| AppError::Storage("invalid party kind".to_string()))?,
                party_id: parse_uuid(&row.2)?,
                source_type: source_type.to_string(),
                source_id,
                movement_type: row.3,
                amount: parse_money(&row.4)?,
                reversal_of: None,
            });
        }
        Ok(entries)
    }

    /// Attach the real detail behind each movement so statements and
    /// the profile ledger show items, counterparty, and how money was
    /// paid instead of a bare movement word (audit 2026-12-28).
    fn arot_settings_conn(conn: &Connection) -> Result<ArotSettings, AppError> {
        let row = conn.query_row(
            "SELECT commission_enabled,commission_basis,commission_rate,khajna_enabled,khajna_basis,khajna_rate,khajna_recipient_name,khajna_recipient_kind,revision,commission_mode FROM arot_settings WHERE id=1",
            [],
            |row| Ok((
                row.get::<_, i64>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, i64>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, String>(5)?,
                row.get::<_, String>(6)?,
                row.get::<_, String>(7)?,
                row.get::<_, i64>(8)?,
                row.get::<_, String>(9)?,
            )),
        ).optional().map_err(storage)?;
        Ok(match row {
            Some(row) => ArotSettings {
                commission_mode: CommissionMode::parse(&row.9),
                commission_enabled: row.0 != 0,
                commission_basis: ChargeBasis::parse(&row.1).unwrap_or(ChargeBasis::Percent),
                commission_rate: row.2,
                khajna_enabled: row.3 != 0,
                khajna_basis: ChargeBasis::parse(&row.4).unwrap_or(ChargeBasis::Percent),
                khajna_rate: row.5,
                khajna_recipient_name: row.6,
                khajna_recipient_kind: row.7,
                revision: row.8,
            },
            None => ArotSettings::default(),
        })
    }

    fn item_unit_kg_list(conn: &Connection) -> Result<Vec<ItemUnitKg>, AppError> {
        let mut stmt = conn.prepare(
            "SELECT k.item_id,i.name,k.unit_id,u.name,k.kg_per_unit,k.revision FROM item_unit_kg k JOIN items i ON i.id=k.item_id JOIN units u ON u.id=k.unit_id ORDER BY i.name,u.name",
        ).map_err(storage)?;
        let rows = stmt
            .query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, i64>(5)?,
                ))
            })
            .map_err(storage)?;
        let mut out = Vec::new();
        for row in rows {
            let row = row.map_err(storage)?;
            out.push(ItemUnitKg {
                item_id: parse_uuid(&row.0)?,
                item_name: row.1,
                unit_id: parse_uuid(&row.2)?,
                unit_name: row.3,
                kg_per_unit: row.4,
                revision: row.5,
            });
        }
        Ok(out)
    }

    fn operator_entry_view(conn: &Connection, id: Uuid) -> Result<OperatorEntry, AppError> {
        conn.query_row(
            "SELECT id,kind,category,amount,business_date,method,reference,note,status,void_reason,revision,created_at,updated_at,EXISTS(SELECT 1 FROM receipt_photos WHERE kind='operator_entry' AND target_id=operator_entries.id) FROM operator_entries WHERE id=?1",
            params![id.to_string()],
            |row| Ok((
                row.get::<_, String>(0)?, row.get::<_, String>(1)?, row.get::<_, String>(2)?,
                row.get::<_, String>(3)?, row.get::<_, String>(4)?, row.get::<_, String>(5)?,
                row.get::<_, Option<String>>(6)?, row.get::<_, Option<String>>(7)?,
                row.get::<_, String>(8)?, row.get::<_, Option<String>>(9)?,
                row.get::<_, i64>(10)?, row.get::<_, String>(11)?, row.get::<_, String>(12)?,
                row.get::<_, i64>(13)?,
            )),
        ).optional().map_err(storage)?
            .ok_or_else(|| AppError::NotFound(format!("operator entry {id}")))
            .and_then(|row| Ok(OperatorEntry {
                id: parse_uuid(&row.0)?,
                kind: row.1,
                category: row.2,
                amount: parse_money(&row.3)?,
                business_date: row.4,
                method: row.5,
                reference: row.6,
                note: row.7,
                status: if row.8 == "voided" { RecordStatus::Voided } else { RecordStatus::Posted },
                void_reason: row.9,
                revision: row.10,
                created_at: row.11,
                updated_at: row.12,
                has_photo: row.13 != 0,
            }))
    }

    fn operator_entries_range(
        conn: &Connection,
        from: &str,
        to: &str,
    ) -> Result<Vec<OperatorEntry>, AppError> {
        let mut stmt = conn.prepare(
            "SELECT id FROM operator_entries WHERE business_date BETWEEN ?1 AND ?2 ORDER BY business_date DESC,created_at DESC",
        ).map_err(storage)?;
        let rows = stmt
            .query_map(params![from, to], |row| row.get::<_, String>(0))
            .map_err(storage)?;
        let mut out = Vec::new();
        for row in rows {
            out.push(Self::operator_entry_view(
                conn,
                parse_uuid(&row.map_err(storage)?)?,
            )?);
        }
        Ok(out)
    }

    fn khajna_payout_view(conn: &Connection, id: Uuid) -> Result<KhajnaPayout, AppError> {
        conn.query_row(
            "SELECT id,recipient_name,recipient_kind,amount,business_date,method,reference,note,status,void_reason,revision,created_at,updated_at,EXISTS(SELECT 1 FROM receipt_photos WHERE kind='khajna_payout' AND target_id=khajna_payouts.id) FROM khajna_payouts WHERE id=?1",
            params![id.to_string()],
            |row| Ok((
                row.get::<_, String>(0)?, row.get::<_, String>(1)?, row.get::<_, String>(2)?,
                row.get::<_, String>(3)?, row.get::<_, String>(4)?, row.get::<_, String>(5)?,
                row.get::<_, Option<String>>(6)?, row.get::<_, Option<String>>(7)?,
                row.get::<_, String>(8)?, row.get::<_, Option<String>>(9)?,
                row.get::<_, i64>(10)?, row.get::<_, String>(11)?, row.get::<_, String>(12)?,
                row.get::<_, i64>(13)?,
            )),
        ).optional().map_err(storage)?
            .ok_or_else(|| AppError::NotFound(format!("khajna payout {id}")))
            .and_then(|row| Ok(KhajnaPayout {
                id: parse_uuid(&row.0)?,
                recipient_name: row.1,
                recipient_kind: row.2,
                amount: parse_money(&row.3)?,
                business_date: row.4,
                method: row.5,
                reference: row.6,
                note: row.7,
                status: if row.8 == "voided" { RecordStatus::Voided } else { RecordStatus::Posted },
                void_reason: row.9,
                revision: row.10,
                created_at: row.11,
                updated_at: row.12,
                has_photo: row.13 != 0,
            }))
    }

    fn khajna_payouts_range(
        conn: &Connection,
        from: &str,
        to: &str,
    ) -> Result<Vec<KhajnaPayout>, AppError> {
        let mut stmt = conn.prepare(
            "SELECT id FROM khajna_payouts WHERE business_date BETWEEN ?1 AND ?2 ORDER BY business_date DESC,created_at DESC",
        ).map_err(storage)?;
        let rows = stmt
            .query_map(params![from, to], |row| row.get::<_, String>(0))
            .map_err(storage)?;
        let mut out = Vec::new();
        for row in rows {
            out.push(Self::khajna_payout_view(
                conn,
                parse_uuid(&row.map_err(storage)?)?,
            )?);
        }
        Ok(out)
    }

    /// Khajna collected: allocate saved wholesaler receipts FIFO to
    /// saved sale obligations up to `to`; inside one sale khajna is
    /// allocated before gross so recipient money is secured first.
    /// Returns (charged in range, collected in range, paid in range,
    /// cumulative charged to `to`, cumulative paid to `to`,
    /// cumulative collected to `to`).
    fn khajna_totals(
        conn: &Connection,
        from: &str,
        to: &str,
    ) -> Result<(Money, Money, Money, Money, Money, Money), AppError> {
        let mut sales: Vec<(String, Money, Money)> = Vec::new();
        {
            let mut stmt = conn.prepare(
                "SELECT business_date,total,khajna_total FROM transactions WHERE status='posted' AND business_date<=?1 ORDER BY business_date,created_at,id",
            ).map_err(storage)?;
            let rows = stmt
                .query_map(params![to], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                    ))
                })
                .map_err(storage)?;
            for row in rows {
                let row = row.map_err(storage)?;
                sales.push((row.0, parse_money(&row.1)?, parse_money(&row.2)?));
            }
        }
        let mut receipts: Vec<(String, Money)> = Vec::new();
        {
            let mut stmt = conn.prepare(
                "SELECT business_date,amount FROM payments WHERE status='posted' AND direction='received_from_wholesaler' AND business_date<=?1 ORDER BY business_date,created_at,id",
            ).map_err(storage)?;
            let rows = stmt
                .query_map(params![to], |row| {
                    Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
                })
                .map_err(storage)?;
            for row in rows {
                let row = row.map_err(storage)?;
                receipts.push((row.0, parse_money(&row.1)?));
            }
        }
        // FIFO allocation with a running receipt pool. A receipt can
        // only collect sales saved on or before its own date ordering
        // is approximated by processing sales in order and consuming
        // the pool of receipts dated up to each sale plus later
        // receipts in order; simplest correct total: total receipts
        // allocated sale by sale in sale order.
        let mut pool = receipts.iter().fold(Money::zero(), |acc, r| acc + r.1);
        let mut charged_range = Money::zero();
        let mut collected_range = Money::zero();
        let mut charged_cumulative = Money::zero();
        let mut collected_cumulative = Money::zero();
        for (date, gross, khajna) in &sales {
            charged_cumulative = charged_cumulative + *khajna;
            let obligation = *gross + *khajna;
            let allocated = if pool >= obligation { obligation } else { pool };
            pool = pool - allocated;
            let khajna_collected = if allocated >= *khajna {
                *khajna
            } else {
                allocated
            };
            collected_cumulative = collected_cumulative + khajna_collected;
            if date.as_str() >= from && date.as_str() <= to {
                charged_range = charged_range + *khajna;
                collected_range = collected_range + khajna_collected;
            }
        }
        let paid_range = Self::sum_money(
            conn,
            "SELECT amount FROM khajna_payouts WHERE status='posted' AND business_date BETWEEN ?1 AND ?2",
            params![from, to],
        )?;
        let paid_cumulative = Self::sum_money(
            conn,
            "SELECT amount FROM khajna_payouts WHERE status='posted' AND business_date<=?1",
            params![to],
        )?;
        Ok((
            charged_range,
            collected_range,
            paid_range,
            charged_cumulative,
            paid_cumulative,
            collected_cumulative,
        ))
    }

    fn profit_report_conn(
        conn: &Connection,
        from: &str,
        to: &str,
    ) -> Result<ProfitReport, AppError> {
        let gross_total = Self::sum_money(
            conn,
            "SELECT total FROM transactions WHERE status='posted' AND business_date BETWEEN ?1 AND ?2",
            params![from, to],
        )?;
        let commission_income = Self::sum_money(
            conn,
            "SELECT commission_total FROM transactions WHERE status='posted' AND business_date BETWEEN ?1 AND ?2",
            params![from, to],
        )?;
        let total_kg = Self::sum_weight(
            conn,
            "SELECT total_kg FROM transactions WHERE status='posted' AND business_date BETWEEN ?1 AND ?2",
            params![from, to],
        )?;
        let missing_kg_sale_count: i64 = conn.query_row(
            "SELECT COUNT(DISTINCT t.id) FROM transactions t JOIN transaction_lines l ON l.transaction_id=t.id WHERE t.status='posted' AND t.business_date BETWEEN ?1 AND ?2 AND l.kg_per_unit IS NULL",
            params![from, to],
            |row| row.get(0),
        ).map_err(storage)?;
        let entries = Self::operator_entries_range(conn, from, to)?;
        let mut expenses_total = Money::zero();
        let mut other_income = Money::zero();
        let mut expense_categories: Vec<ProfitCategoryTotal> = Vec::new();
        let mut other_income_categories: Vec<ProfitCategoryTotal> = Vec::new();
        for entry in entries.iter().filter(|e| e.status == RecordStatus::Posted) {
            let (total, categories) = if entry.kind == "expense" {
                (&mut expenses_total, &mut expense_categories)
            } else {
                (&mut other_income, &mut other_income_categories)
            };
            *total = *total + entry.amount;
            if let Some(row) = categories.iter_mut().find(|c| c.category == entry.category) {
                row.total = row.total + entry.amount;
                row.count += 1;
            } else {
                categories.push(ProfitCategoryTotal {
                    category: entry.category.clone(),
                    total: entry.amount,
                    count: 1,
                });
            }
        }
        expense_categories.sort_by_key(|row| std::cmp::Reverse(row.total));
        other_income_categories.sort_by_key(|row| std::cmp::Reverse(row.total));
        let net_profit = commission_income + other_income - expenses_total;
        let average = |amount: Money| -> Option<Money> {
            if total_kg.is_positive() {
                Some(Money::new(amount.decimal() / total_kg.decimal()))
            } else {
                None
            }
        };
        let (
            khajna_charged,
            khajna_collected,
            khajna_paid_out,
            charged_cum,
            paid_cum,
            collected_cum,
        ) = Self::khajna_totals(conn, from, to)?;
        let top_items = Self::item_activity_conn(conn, from, to)?;
        let top_farmers = Self::profit_party_totals(conn, from, to, true)?;
        let top_wholesalers = Self::profit_party_totals(conn, from, to, false)?;
        Ok(ProfitReport {
            from: from.to_string(),
            to: to.to_string(),
            gross_total,
            total_kg,
            missing_kg_sale_count,
            commission_income,
            other_income,
            expenses_total,
            net_profit,
            average_commission_per_kg: average(commission_income),
            average_profit_per_kg: average(net_profit),
            khajna_charged,
            khajna_collected,
            khajna_paid_out,
            khajna_owed: charged_cum - paid_cum,
            khajna_collected_not_paid: collected_cum - paid_cum,
            expense_categories,
            other_income_categories,
            top_items: top_items.into_iter().take(10).collect(),
            top_farmers,
            top_wholesalers,
            operator_entries: entries,
            khajna_payouts: Self::khajna_payouts_range(conn, from, to)?,
        })
    }

    fn profit_party_totals(
        conn: &Connection,
        from: &str,
        to: &str,
        farmer: bool,
    ) -> Result<Vec<ProfitPartyTotal>, AppError> {
        let column = if farmer { "farmer_id" } else { "wholesaler_id" };
        let mut stmt = conn.prepare(&format!(
            "SELECT t.{column},p.name,p.code,t.total,t.commission_total,t.khajna_total,t.total_kg FROM transactions t JOIN parties p ON p.id=t.{column} WHERE t.status='posted' AND t.business_date BETWEEN ?1 AND ?2"
        )).map_err(storage)?;
        let rows = stmt
            .query_map(params![from, to], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, Option<String>>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, String>(5)?,
                    row.get::<_, String>(6)?,
                ))
            })
            .map_err(storage)?;
        let mut out: Vec<ProfitPartyTotal> = Vec::new();
        for row in rows {
            let row = row.map_err(storage)?;
            let id = parse_uuid(&row.0)?;
            if let Some(existing) = out.iter_mut().find(|p| p.party_id == id) {
                existing.gross_total = existing.gross_total + parse_money(&row.3)?;
                existing.commission_total = existing.commission_total + parse_money(&row.4)?;
                existing.khajna_total = existing.khajna_total + parse_money(&row.5)?;
                existing.total_kg = existing.total_kg + parse_weight(&row.6)?;
                existing.sale_count += 1;
            } else {
                out.push(ProfitPartyTotal {
                    party_id: id,
                    party_name: row.1,
                    party_code: row.2,
                    gross_total: parse_money(&row.3)?,
                    commission_total: parse_money(&row.4)?,
                    khajna_total: parse_money(&row.5)?,
                    total_kg: parse_weight(&row.6)?,
                    sale_count: 1,
                });
            }
        }
        out.sort_by_key(|row| std::cmp::Reverse(row.gross_total));
        out.truncate(10);
        Ok(out)
    }

    fn group_item_activity(rows: Vec<ItemActivityRow>) -> Result<Vec<ItemActivity>, AppError> {
        // Item commission must reconcile to the sale header in every
        // mode. Per-product lines already carry their commission;
        // full-sale and manual commission live on the header, so the
        // difference is allocated for reporting only (by kg for a
        // per-kg full sale, otherwise by line gross), with the last
        // line taking the rounding remainder. Stored snapshots stay
        // exactly as charged.
        let mut by_sale: std::collections::BTreeMap<String, Vec<usize>> =
            std::collections::BTreeMap::new();
        for (index, row) in rows.iter().enumerate() {
            by_sale.entry(row.4.clone()).or_default().push(index);
        }
        let mut allocated = vec![Money::zero(); rows.len()];
        for indexes in by_sale.values() {
            let header = parse_money(&rows[indexes[0]].7)?;
            let line_sum = indexes.iter().fold(Money::zero(), |acc, index| {
                acc + parse_money(&rows[*index].6).unwrap_or(Money::zero())
            });
            let difference = header - line_sum;
            let per_kg = rows[indexes[0]].8.as_deref() == Some("per_kg");
            let weights: Vec<Decimal> = indexes
                .iter()
                .map(|index| {
                    let row = &rows[*index];
                    if per_kg {
                        Decimal::from_str(&row.5).unwrap_or(Decimal::ZERO)
                    } else {
                        Decimal::from_str(&row.3).unwrap_or(Decimal::ZERO)
                    }
                })
                .collect();
            let weight_total: Decimal = weights.iter().copied().sum();
            let mut assigned = Money::zero();
            for (position, index) in indexes.iter().enumerate() {
                let line_commission = parse_money(&rows[*index].6)?;
                let share = if position + 1 == indexes.len() {
                    difference - assigned
                } else if weight_total > Decimal::ZERO {
                    Money::new(difference.decimal() * weights[position] / weight_total)
                } else {
                    Money::new(difference.decimal() / Decimal::from(indexes.len() as i64))
                };
                assigned = assigned + share;
                allocated[*index] = line_commission + share;
            }
        }
        let mut grouped: ItemActivityGroup = std::collections::BTreeMap::new();
        for (index, row) in rows.into_iter().enumerate() {
            let quantity = Decimal::from_str(&row.2).map_err(storage)?;
            let entry = grouped.entry((row.0, row.1)).or_insert((
                Decimal::ZERO,
                Money::zero(),
                std::collections::HashSet::new(),
                Weight::zero(),
                Money::zero(),
            ));
            entry.0 += quantity;
            entry.1 = entry.1 + parse_money(&row.3)?;
            entry.2.insert(row.4);
            entry.3 = entry.3 + parse_weight(&row.5)?;
            entry.4 = entry.4 + allocated[index];
        }
        Ok(grouped
            .into_iter()
            .map(
                |(
                    (item_name, unit_name),
                    (quantity, total, sale_ids, total_kg, commission_total),
                )| ItemActivity {
                    item_name,
                    unit_name,
                    quantity: quantity.normalize().to_string(),
                    total,
                    sale_count: sale_ids.len() as i64,
                    total_kg,
                    commission_total,
                },
            )
            .collect())
    }

    fn item_activity_conn(
        conn: &Connection,
        from: &str,
        to: &str,
    ) -> Result<Vec<ItemActivity>, AppError> {
        let mut stmt = conn
            .prepare(
                "SELECT l.item_name_snapshot,l.unit_name_snapshot,l.quantity,l.line_total,l.transaction_id,l.total_kg,l.commission_amount,t.commission_total,t.commission_basis FROM transaction_lines l JOIN transactions t ON t.id=l.transaction_id WHERE t.status='posted' AND t.business_date BETWEEN ?1 AND ?2 ORDER BY t.business_date,t.created_at,t.id,l.rowid",
            )
            .map_err(storage)?;
        let rows = stmt
            .query_map(params![from, to], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, String>(5)?,
                    row.get::<_, String>(6)?,
                    row.get::<_, String>(7)?,
                    row.get::<_, Option<String>>(8)?,
                ))
            })
            .map_err(storage)?;
        let mut collected = Vec::new();
        for row in rows {
            collected.push(row.map_err(storage)?);
        }
        Self::group_item_activity(collected)
    }

    /// Daily price series for one item. Cancelled sales never count;
    /// edited sales carry their current lines, so they count once at
    /// current values. Prices normalize to per kg when a kg weight is
    /// known (saved snapshot first, then today's kg setting for sales
    /// recorded before snapshots existed). When no line can convert,
    /// the series falls back to the most used unit and says so;
    /// other units are excluded, never mixed in silently.
    fn price_history_conn(
        conn: &Connection,
        item_id: Uuid,
        from: &str,
        to: &str,
    ) -> Result<PriceHistory, AppError> {
        let item_name: String = conn
            .query_row(
                "SELECT name FROM items WHERE id=?1",
                params![item_id.to_string()],
                |row| row.get(0),
            )
            .optional()
            .map_err(storage)?
            .ok_or_else(|| AppError::NotFound(format!("item {item_id}")))?;

        // Today's conversion per unit for this item: pack override
        // wins over the unit default, same precedence as sale entry.
        let mut current_kg: std::collections::HashMap<String, Decimal> =
            std::collections::HashMap::new();
        {
            let mut stmt = conn
                .prepare("SELECT id,kg_per_unit FROM units WHERE kg_per_unit IS NOT NULL")
                .map_err(storage)?;
            let rows = stmt
                .query_map([], |row| {
                    Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
                })
                .map_err(storage)?;
            for row in rows {
                let (unit_id, kg) = row.map_err(storage)?;
                if let Ok(kg) = Decimal::from_str(&kg) {
                    if kg > Decimal::ZERO {
                        current_kg.insert(unit_id, kg);
                    }
                }
            }
            let mut stmt = conn
                .prepare("SELECT unit_id,kg_per_unit FROM item_unit_kg WHERE item_id=?1")
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![item_id.to_string()], |row| {
                    Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
                })
                .map_err(storage)?;
            for row in rows {
                let (unit_id, kg) = row.map_err(storage)?;
                if let Ok(kg) = Decimal::from_str(&kg) {
                    if kg > Decimal::ZERO {
                        current_kg.insert(unit_id, kg);
                    }
                }
            }
        }

        struct Line {
            date: String,
            transaction_id: String,
            unit_id: String,
            unit_name: String,
            quantity: Decimal,
            unit_price: Decimal,
            line_total: Decimal,
            kg: Option<Decimal>,
            kg_from_current: bool,
        }
        let mut lines: Vec<Line> = Vec::new();
        {
            let mut stmt = conn
                .prepare(
                    "SELECT t.business_date,l.transaction_id,l.unit_id,l.unit_name_snapshot,l.quantity,l.unit_price,l.line_total,l.kg_per_unit,l.total_kg FROM transaction_lines l JOIN transactions t ON t.id=l.transaction_id WHERE t.status='posted' AND l.item_id=?1 AND t.business_date BETWEEN ?2 AND ?3 ORDER BY t.business_date,t.created_at",
                )
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![item_id.to_string(), from, to], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, String>(3)?,
                        row.get::<_, String>(4)?,
                        row.get::<_, String>(5)?,
                        row.get::<_, String>(6)?,
                        row.get::<_, Option<String>>(7)?,
                        row.get::<_, String>(8)?,
                    ))
                })
                .map_err(storage)?;
            for row in rows {
                let row = row.map_err(storage)?;
                let quantity = Decimal::from_str(&row.4).map_err(storage)?;
                let snapshot_kg = match &row.7 {
                    Some(kg_per_unit) => {
                        let per_unit = Decimal::from_str(kg_per_unit).map_err(storage)?;
                        let total = Decimal::from_str(&row.8).map_err(storage)?;
                        if per_unit > Decimal::ZERO && total > Decimal::ZERO {
                            Some(total)
                        } else {
                            None
                        }
                    }
                    None => None,
                };
                let (kg, kg_from_current) = match snapshot_kg {
                    Some(total) => (Some(total), false),
                    None => match current_kg.get(&row.2) {
                        Some(per_unit) => (Some(quantity * *per_unit), true),
                        None => (None, false),
                    },
                };
                lines.push(Line {
                    date: row.0,
                    transaction_id: row.1,
                    unit_id: row.2,
                    unit_name: row.3,
                    quantity,
                    unit_price: Decimal::from_str(&row.5).map_err(storage)?,
                    line_total: Decimal::from_str(&row.6).map_err(storage)?,
                    kg,
                    kg_from_current,
                });
            }
        }

        let any_kg = lines
            .iter()
            .any(|line| line.kg.is_some_and(|kg| kg > Decimal::ZERO));
        // Fallback unit: most lines, then most recent day.
        let fallback_unit: Option<(String, String)> = if any_kg {
            None
        } else {
            let mut counts: std::collections::HashMap<&str, (usize, &str, &str)> =
                std::collections::HashMap::new();
            for line in &lines {
                let entry = counts.entry(line.unit_id.as_str()).or_insert((
                    0,
                    line.unit_name.as_str(),
                    line.date.as_str(),
                ));
                entry.0 += 1;
                if line.date.as_str() > entry.2 {
                    entry.2 = line.date.as_str();
                }
            }
            counts
                .into_iter()
                .max_by(|a, b| a.1 .0.cmp(&b.1 .0).then_with(|| a.1 .2.cmp(b.1 .2)))
                .map(|(unit_id, (_, unit_name, _))| (unit_id.to_string(), unit_name.to_string()))
        };

        #[derive(Default)]
        struct Day {
            weighted_total: Decimal,
            weight: Decimal,
            lowest: Option<Decimal>,
            highest: Option<Decimal>,
            sale_ids: std::collections::HashSet<String>,
            total_kg: Decimal,
            quantity: Decimal,
            total: Decimal,
        }
        let mut days: std::collections::BTreeMap<String, Day> = std::collections::BTreeMap::new();
        let mut excluded_line_count: i64 = 0;
        let mut current_conversion_line_count: i64 = 0;
        for line in &lines {
            // (price per basis unit, basis weight for the average)
            let normalized: Option<(Decimal, Decimal)> = if any_kg {
                line.kg
                    .filter(|kg| *kg > Decimal::ZERO)
                    .map(|kg| (line.line_total / kg, kg))
            } else if fallback_unit
                .as_ref()
                .is_some_and(|(unit_id, _)| unit_id == &line.unit_id)
            {
                Some((line.unit_price, line.quantity))
            } else {
                None
            };
            let Some((price, weight)) = normalized else {
                excluded_line_count += 1;
                continue;
            };
            if line.kg_from_current {
                current_conversion_line_count += 1;
            }
            let day = days.entry(line.date.clone()).or_default();
            day.weighted_total += line.line_total;
            day.weight += weight;
            day.lowest = Some(day.lowest.map_or(price, |low| low.min(price)));
            day.highest = Some(day.highest.map_or(price, |high| high.max(price)));
            day.sale_ids.insert(line.transaction_id.clone());
            if let Some(kg) = line.kg {
                day.total_kg += kg;
            }
            day.quantity += if any_kg {
                line.kg.unwrap_or(Decimal::ZERO)
            } else {
                line.quantity
            };
            day.total += line.line_total;
        }

        let points = days
            .into_iter()
            .map(|(date, day)| PriceHistoryPoint {
                date,
                average_price: if day.weight > Decimal::ZERO {
                    Money::new(day.weighted_total / day.weight)
                } else {
                    Money::zero()
                },
                lowest_price: Money::new(day.lowest.unwrap_or(Decimal::ZERO)),
                highest_price: Money::new(day.highest.unwrap_or(Decimal::ZERO)),
                sale_count: day.sale_ids.len() as i64,
                total_kg: Weight::new(day.total_kg).unwrap_or_default(),
                quantity: day.quantity.normalize().to_string(),
                total: Money::new(day.total),
            })
            .collect();

        Ok(PriceHistory {
            item_id,
            item_name,
            from: from.to_string(),
            to: to.to_string(),
            basis: if any_kg { "per_kg" } else { "per_unit" }.to_string(),
            unit_id: fallback_unit
                .as_ref()
                .and_then(|(unit_id, _)| Uuid::parse_str(unit_id).ok()),
            unit_name: fallback_unit.map(|(_, unit_name)| unit_name),
            points,
            excluded_line_count,
            current_conversion_line_count,
        })
    }

    fn sum_money(
        conn: &Connection,
        sql: &str,
        params: impl rusqlite::Params,
    ) -> Result<Money, AppError> {
        let mut stmt = conn.prepare(sql).map_err(storage)?;
        let rows = stmt
            .query_map(params, |row| row.get::<_, String>(0))
            .map_err(storage)?;
        let mut total = Money::zero();
        for row in rows {
            total = total + parse_money(&row.map_err(storage)?)?;
        }
        Ok(total)
    }

    fn sum_weight(
        conn: &Connection,
        sql: &str,
        params: impl rusqlite::Params,
    ) -> Result<Weight, AppError> {
        let mut stmt = conn.prepare(sql).map_err(storage)?;
        let rows = stmt
            .query_map(params, |row| row.get::<_, String>(0))
            .map_err(storage)?;
        let mut total = Weight::zero();
        for row in rows {
            total = total + parse_weight(&row.map_err(storage)?)?;
        }
        Ok(total)
    }

    fn enrich_ledger_details(
        conn: &Connection,
        entries: &mut [LedgerEntryView],
    ) -> Result<(), AppError> {
        for entry in entries.iter_mut() {
            let source = entry.source_id.to_string();
            let detail = match entry.source_type.as_str() {
                "sale" => {
                    let row = conn
                        .query_row(
                            "SELECT pf.name,pf.code,pw.name,pw.code,t.note,t.status,t.revision,t.farmer_id,t.total,t.commission_total,t.farmer_net_total,t.khajna_total,t.wholesaler_total,t.total_kg,t.khajna_recipient_name,t.commission_mode,t.commission_basis,t.commission_rate,t.commission_source FROM transactions t JOIN parties pf ON pf.id=t.farmer_id JOIN parties pw ON pw.id=t.wholesaler_id WHERE t.id=?1",
                            params![source],
                            |row| {
                                Ok((
                                    row.get::<_, String>(0)?,
                                    row.get::<_, Option<String>>(1)?,
                                    row.get::<_, String>(2)?,
                                    row.get::<_, Option<String>>(3)?,
                                    row.get::<_, Option<String>>(4)?,
                                    row.get::<_, String>(5)?,
                                    row.get::<_, i64>(6)?,
                                    row.get::<_, String>(7)?,
                                    row.get::<_, String>(8)?,
                                    row.get::<_, String>(9)?,
                                    row.get::<_, String>(10)?,
                                    row.get::<_, String>(11)?,
                                    row.get::<_, String>(12)?,
                                    row.get::<_, String>(13)?,
                                    row.get::<_, Option<String>>(14)?,
                                    row.get::<_, String>(15)?,
                                    row.get::<_, Option<String>>(16)?,
                                    row.get::<_, Option<String>>(17)?,
                                    row.get::<_, String>(18)?,
                                ))
                            },
                        )
                        .optional()
                        .map_err(storage)?;
                    let mut parsed = None;
                    if let Some(row) = &row {
                        parsed = Some((
                            parse_money(&row.8)?,
                            parse_money(&row.9)?,
                            parse_money(&row.10)?,
                            parse_money(&row.11)?,
                            parse_money(&row.12)?,
                            parse_weight(&row.13)?,
                        ));
                    }
                    row.map(
                        |(fname, fcode, wname, wcode, note, status, revision, farmer_id, _, _, _, _, _, _, khajna_recipient_name, commission_mode, commission_basis, commission_rate, commission_source)| {
                            let (name, code) = if farmer_id == entry.party_id.to_string() {
                                (wname, wcode)
                            } else {
                                (fname, fcode)
                            };
                            let (gross, commission, farmer_net, khajna, wholesaler_total, total_kg) =
                                parsed.unwrap_or((Money::zero(), Money::zero(), Money::zero(), Money::zero(), Money::zero(), Weight::zero()));
                            LedgerDetail {
                                counterparty: Some(match code {
                                    Some(code) => format!("{name} ({code})"),
                                    None => name,
                                }),
                                note,
                                edited: revision > 1,
                                cancelled: status == "voided",
                                gross_total: Some(gross),
                                commission_mode: Some(CommissionMode::parse(&commission_mode)),
                                commission_basis: commission_basis
                                    .as_deref()
                                    .and_then(ChargeBasis::parse),
                                commission_rate,
                                commission_source: Some(commission_source),
                                commission_total: Some(commission),
                                farmer_net_total: Some(farmer_net),
                                khajna_total: Some(khajna),
                                wholesaler_total: Some(wholesaler_total),
                                total_kg: Some(total_kg),
                                khajna_recipient_name,
                                ..Default::default()
                            }
                        },
                    )
                }
                "payment" => conn
                    .query_row(
                        "SELECT method,reference,status,revision FROM payments WHERE id=?1",
                        params![source],
                        |row| {
                            Ok((
                                row.get::<_, String>(0)?,
                                row.get::<_, Option<String>>(1)?,
                                row.get::<_, String>(2)?,
                                row.get::<_, i64>(3)?,
                            ))
                        },
                    )
                    .optional()
                    .map_err(storage)?
                    .map(|(method, reference, status, revision)| LedgerDetail {
                        method: Some(method),
                        reference,
                        edited: revision > 1,
                        cancelled: status == "voided",
                        ..Default::default()
                    }),
                "opening_balance" => conn
                    .query_row(
                        "SELECT reference FROM opening_balances WHERE id=?1",
                        params![source],
                        |row| row.get::<_, String>(0),
                    )
                    .optional()
                    .map_err(storage)?
                    .map(|reference| LedgerDetail {
                        reference: if reference.is_empty() || reference == "enrollment" {
                            None
                        } else {
                            Some(reference)
                        },
                        ..Default::default()
                    }),
                _ => None,
            };
            if let Some(mut detail) = detail {
                if entry.source_type == "sale" {
                    let mut stmt = conn
                        .prepare("SELECT item_name_snapshot,quantity,unit_name_snapshot,unit_price,total_kg,commission_amount,commission_basis,commission_rate,commission_source FROM transaction_lines WHERE transaction_id=?1 ORDER BY rowid")
                        .map_err(storage)?;
                    let lines = stmt
                        .query_map(params![source], |row| {
                            Ok((
                                row.get::<_, String>(0)?,
                                row.get::<_, String>(1)?,
                                row.get::<_, String>(2)?,
                                row.get::<_, String>(3)?,
                                row.get::<_, String>(4)?,
                                row.get::<_, String>(5)?,
                                row.get::<_, Option<String>>(6)?,
                                row.get::<_, Option<String>>(7)?,
                                row.get::<_, String>(8)?,
                            ))
                        })
                        .map_err(storage)?;
                    for line in lines {
                        let (
                            item_name,
                            quantity,
                            unit_name,
                            unit_price,
                            total_kg,
                            commission,
                            commission_basis,
                            commission_rate,
                            commission_source,
                        ) = line.map_err(storage)?;
                        detail.lines.push(LedgerDetailLine {
                            item_name,
                            quantity,
                            unit_name,
                            unit_price: parse_money(&unit_price)?,
                            total_kg: parse_weight(&total_kg)?,
                            commission_amount: parse_money(&commission)?,
                            commission_basis: commission_basis
                                .as_deref()
                                .and_then(ChargeBasis::parse),
                            commission_rate,
                            commission_source,
                        });
                    }
                }
                entry.detail = Some(detail);
            }
        }
        Ok(())
    }
}

impl Store for SqliteStore {
    fn enroll_party(
        &self,
        party: Party,
        opening_balance: Option<(Money, String)>,
    ) -> Result<PartyView, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            let ts = now();
            let code = Self::next_party_code(&tx, self.market_id(), party.kind)?;
            let result = tx.execute(
                "INSERT INTO parties(id,market_id,kind,code,name,normalized_name,phone,normalized_phone,address,active,revision,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,1,1,?10,?10)",
                params![
                    party.id.to_string(),
                    self.market_id().to_string(),
                    party.kind.as_str(),
                    code,
                    party.name,
                    normalize_party_name(&party.name),
                    party.phone,
                    normalize_phone(party.phone.as_deref()),
                    party.address,
                    ts
                ],
            );
            if let Err(error) = result {
                if error.to_string().contains("UNIQUE constraint failed") {
                    return Err(AppError::Conflict(
                        "this party is already enrolled with the same name and phone".to_string(),
                    ));
                }
                return Err(storage(error));
            }
            let payload = serde_json::json!({
                "id": party.id, "code": code, "kind": party.kind.as_str(),
                "name": party.name, "phone": party.phone, "address": party.address,
            });
            Self::audit(&tx, "party", party.id, "enrolled", &payload, None, self.device_id())?;
            if let Some((amount, business_date)) = opening_balance {
                let opening_id = Uuid::new_v4();
                tx.execute(
                    "INSERT INTO opening_balances(id,market_id,party_kind,party_id,amount,business_date,reference,revision,device_id,created_at) VALUES(?1,?2,?3,?4,?5,?6,'enrollment',1,?7,?8)",
                    params![
                        opening_id.to_string(),
                        self.market_id().to_string(),
                        party.kind.as_str(),
                        party.id.to_string(),
                        amount.to_string(),
                        business_date,
                        self.device_id().to_string(),
                        ts
                    ],
                )
                .map_err(storage)?;
                let entry = opening_balance_entry(party.kind, party.id, opening_id, amount)?;
                Self::insert_ledger(&tx, self.market_id(), &entry, &business_date)?;
                Self::audit(
                    &tx,
                    "opening_balance",
                    opening_id,
                    "created",
                    &serde_json::json!({"party_id": party.id, "amount": amount.to_string()}),
                    None,
                    self.device_id(),
                )?;
            }
            tx.commit().map_err(storage)?;
            Self::party_view(conn, party.id)
        })
    }

    fn check_party_duplicates(
        &self,
        kind: PartyKind,
        name: &str,
        phone: Option<&str>,
        address: Option<&str>,
        exclude_id: Option<Uuid>,
    ) -> Result<DuplicateCheck, AppError> {
        self.with_conn(|conn| {
            let normalized_name = normalize_party_name(name);
            let normalized_phone = normalize_phone(phone);
            let normalized_address =
                normalize_party_name(address.unwrap_or_default());
            let mut stmt = conn
                .prepare(
                    "SELECT id,kind,name,phone,address,normalized_name,normalized_phone,merged_into_id FROM parties WHERE market_id=?1",
                )
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![self.market_id().to_string()], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, Option<String>>(3)?,
                        row.get::<_, Option<String>>(4)?,
                        row.get::<_, String>(5)?,
                        row.get::<_, String>(6)?,
                        row.get::<_, Option<String>>(7)?,
                    ))
                })
                .map_err(storage)?;
            let mut candidates = Vec::new();
            for row in rows {
                candidates.push(row.map_err(storage)?);
            }
            drop(stmt);
            let mut exact = Vec::new();
            let mut warnings = Vec::new();
            for (
                id,
                row_kind,
                row_name,
                _row_phone,
                row_address,
                row_norm_name,
                row_norm_phone,
                merged_into_id,
            ) in candidates
            {
                let id = parse_uuid(&id)?;
                if Some(id) == exclude_id {
                    continue;
                }
                let same_kind = row_kind == kind.as_str();
                let same_name = !normalized_name.is_empty() && row_norm_name == normalized_name;
                let same_phone =
                    !normalized_phone.is_empty() && row_norm_phone == normalized_phone;
                let same_address = !normalized_address.is_empty()
                    && row_address
                        .as_deref()
                        .is_some_and(|value| normalize_party_name(value) == normalized_address);
                let match_type = if same_kind && same_name && same_phone {
                    Some("exact")
                } else if same_kind && same_name && same_address {
                    Some("same_name_address")
                } else if same_kind && same_name {
                    Some("same_name")
                } else if same_kind && same_phone {
                    Some("same_phone")
                } else if !same_kind && same_phone {
                    Some("other_kind_phone")
                } else if same_kind && names_are_similar(name, &row_name) {
                    Some("similar_name")
                } else {
                    None
                };
                if let Some(match_type) = match_type {
                    let last_activity: Option<String> = conn
                        .query_row(
                            "SELECT MAX(business_date) FROM ledger_entries WHERE party_id=?1",
                            params![merged_into_id.clone().unwrap_or_else(|| id.to_string())],
                            |row| row.get(0),
                        )
                        .map_err(storage)?;
                    let display_id = match &merged_into_id {
                        Some(primary) => parse_uuid(primary)?,
                        None => id,
                    };
                    let candidate = DuplicateCandidate {
                        party: Self::party_view(conn, display_id)?,
                        match_type: match_type.to_string(),
                        last_activity,
                    };
                    if match_type == "exact" {
                        exact.push(candidate);
                    } else {
                        warnings.push(candidate);
                    }
                }
            }
            Ok(DuplicateCheck { exact, warnings })
        })
    }

    fn merge_parties(
        &self,
        primary_id: Uuid,
        duplicate_id: Uuid,
        reason: &str,
    ) -> Result<PartyView, AppError> {
        self.with_conn(|conn| {
            let primary = Self::party_view(conn, primary_id)?;
            let duplicate = Self::party_view(conn, duplicate_id)?;
            if primary.kind != duplicate.kind {
                return Err(AppError::Validation(
                    "only parties of the same kind can be merged".to_string(),
                ));
            }
            if primary.merged_into_id.is_some() || duplicate.merged_into_id.is_some() {
                return Err(AppError::Conflict(
                    "a party that was already merged cannot be merged again".to_string(),
                ));
            }
            if !primary.active {
                return Err(AppError::Validation(format!(
                    "{} is inactive; reactivate the surviving party before merging",
                    primary.name
                )));
            }
            let balance_before = primary.balance + duplicate.balance;
            let tx = conn.transaction().map_err(storage)?;
            let primary_s = primary_id.to_string();
            let duplicate_s = duplicate_id.to_string();
            let party_column = if primary.kind == PartyKind::Farmer {
                "farmer_id"
            } else {
                "wholesaler_id"
            };
            tx.execute(
                &format!("UPDATE transactions SET {party_column}=?1 WHERE {party_column}=?2"),
                params![primary_s, duplicate_s],
            )
            .map_err(storage)?;
            for table in ["payments", "opening_balances", "ledger_entries"] {
                tx.execute(
                    &format!("UPDATE {table} SET party_id=?1 WHERE party_id=?2"),
                    params![primary_s, duplicate_s],
                )
                .map_err(storage)?;
            }
            if primary.kind == PartyKind::Wholesaler {
                tx.execute(
                    "DELETE FROM price_rules WHERE wholesaler_id=?1 AND EXISTS (SELECT 1 FROM price_rules other WHERE other.wholesaler_id=?2 AND other.item_id=price_rules.item_id AND other.unit_id=price_rules.unit_id)",
                    params![duplicate_s, primary_s],
                )
                .map_err(storage)?;
                tx.execute(
                    "UPDATE price_rules SET wholesaler_id=?1 WHERE wholesaler_id=?2",
                    params![primary_s, duplicate_s],
                )
                .map_err(storage)?;
            }
            // Photo: surviving party keeps its own; otherwise the
            // duplicate photo moves over. Never two rows, never orphan.
            tx.execute(
                "UPDATE party_photos SET party_id=?1 WHERE party_id=?2 AND NOT EXISTS (SELECT 1 FROM party_photos WHERE party_id=?1)",
                params![primary_s, duplicate_s],
            )
            .map_err(storage)?;
            tx.execute(
                "DELETE FROM party_photos WHERE party_id=?1",
                params![duplicate_s],
            )
            .map_err(storage)?;
            tx.execute(
                "UPDATE parties SET active=0,merged_into_id=?1,revision=revision+1,updated_at=?2 WHERE id=?3",
                params![primary_s, now(), duplicate_s],
            )
            .map_err(storage)?;
            tx.execute(
                "UPDATE parties SET revision=revision+1,updated_at=?1 WHERE id=?2",
                params![now(), primary_s],
            )
            .map_err(storage)?;
            let payload = serde_json::json!({
                "primary_id": primary_id, "primary_code": primary.code,
                "duplicate_id": duplicate_id, "duplicate_code": duplicate.code,
                "primary_balance_before": primary.balance.to_string(),
                "duplicate_balance_before": duplicate.balance.to_string(),
                "combined_balance": balance_before.to_string(),
            });
            Self::audit(
                &tx,
                "party",
                primary_id,
                "merged_duplicate",
                &payload,
                Some(reason),
                self.device_id(),
            )?;
            Self::audit(
                &tx,
                "party",
                duplicate_id,
                "merged_into",
                &payload,
                Some(reason),
                self.device_id(),
            )?;
            let mut stmt = tx
                .prepare("SELECT amount FROM ledger_entries WHERE party_id=?1")
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![primary_s], |row| row.get::<_, String>(0))
                .map_err(storage)?;
            let mut combined = Money::zero();
            for row in rows {
                combined = combined + parse_money(&row.map_err(storage)?)?;
            }
            drop(stmt);
            if combined != balance_before {
                return Err(AppError::Storage(format!(
                    "merge balance mismatch: expected {balance_before}, got {combined}"
                )));
            }
            tx.commit().map_err(storage)?;
            Self::party_view(conn, primary_id)
        })
    }

    fn update_party(
        &self,
        id: Uuid,
        name: &str,
        phone: Option<String>,
        address: Option<String>,
        active: bool,
    ) -> Result<PartyView, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            let changed = tx
                .execute(
                    "UPDATE parties SET name=?1,normalized_name=?2,phone=?3,normalized_phone=?4,address=?5,active=?6,revision=revision+1,updated_at=?7 WHERE id=?8 AND merged_into_id IS NULL",
                    params![name, normalize_party_name(name), phone, normalize_phone(phone.as_deref()), address, i64::from(active), now(), id.to_string()],
                )
                .map_err(storage)?;
            if changed == 0 {
                let exists: i64 = tx
                    .query_row(
                        "SELECT COUNT(*) FROM parties WHERE id=?1",
                        params![id.to_string()],
                        |row| row.get(0),
                    )
                    .map_err(storage)?;
                if exists > 0 {
                    return Err(AppError::Conflict(
                        "this party was merged into another party and can no longer be edited or reactivated"
                            .to_string(),
                    ));
                }
                return Err(AppError::NotFound(format!("party {id}")));
            }
            let (kind, revision): (String, i64) = tx
                .query_row("SELECT kind,revision FROM parties WHERE id=?1", params![id.to_string()], |row| Ok((row.get(0)?, row.get(1)?)))
                .map_err(storage)?;
            let payload = serde_json::json!({"id": id, "kind": kind, "name": name, "phone": phone, "address": address, "active": active, "revision": revision});
            Self::audit(&tx, "party", id, "updated", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::party_view(conn, id)
        })
    }

    fn list_parties(
        &self,
        kind: Option<PartyKind>,
        search: &str,
    ) -> Result<Vec<PartyView>, AppError> {
        self.with_conn(|conn| {
            let pattern = like_pattern(search);
            let mut balances: std::collections::HashMap<Uuid, Money> =
                std::collections::HashMap::new();
            {
                let mut stmt = conn
                    .prepare("SELECT party_id,amount FROM ledger_entries")
                    .map_err(storage)?;
                let rows = stmt
                    .query_map([], |row| {
                        Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
                    })
                    .map_err(storage)?;
                for row in rows {
                    let row = row.map_err(storage)?;
                    let party_id = parse_uuid(&row.0)?;
                    let entry = balances.entry(party_id).or_insert(Money::zero());
                    *entry = *entry + parse_money(&row.1)?;
                }
            }
            let mut stmt = conn
                .prepare("SELECT id,kind,name,phone,address,active,revision,COALESCE(code,''),merged_into_id,EXISTS(SELECT 1 FROM party_photos WHERE party_id=parties.id),commission_basis,commission_rate FROM parties WHERE (?1 IS NULL OR kind=?1) AND (lower(name) LIKE ?2 ESCAPE '\\' OR lower(COALESCE(code,'')) LIKE ?2 ESCAPE '\\' OR COALESCE(phone,'') LIKE ?2 ESCAPE '\\' OR lower(COALESCE(address,'')) LIKE ?2 ESCAPE '\\') ORDER BY active DESC, name")
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![kind.map(|k| k.as_str()), pattern], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, Option<String>>(3)?,
                        row.get::<_, Option<String>>(4)?,
                        row.get::<_, i64>(5)?,
                        row.get::<_, i64>(6)?,
                        row.get::<_, String>(7)?,
                        row.get::<_, Option<String>>(8)?,
                        row.get::<_, i64>(9)?,
                        row.get::<_, Option<String>>(10)?,
                        row.get::<_, Option<String>>(11)?,
                    ))
                })
                .map_err(storage)?;
            let mut parties = Vec::new();
            for row in rows {
                let row = row.map_err(storage)?;
                let id = parse_uuid(&row.0)?;
                parties.push(PartyView {
                    id,
                    code: row.7,
                    kind: PartyKind::parse(&row.1).ok_or_else(|| {
                        AppError::Storage("invalid party kind".to_string())
                    })?,
                    name: row.2,
                    phone: row.3,
                    address: row.4,
                    active: row.5 != 0,
                    merged_into_id: row.8.as_deref().map(parse_uuid).transpose()?,
                    balance: balances.get(&id).copied().unwrap_or(Money::zero()),
                    revision: row.6,
                    commission_basis: row.10.as_deref().and_then(ChargeBasis::parse),
                    commission_rate: row.11,
                    has_photo: row.9 != 0,
                });
            }
            Ok(parties)
        })
    }

    fn list_parties_page(
        &self,
        kind: Option<PartyKind>,
        search: &str,
        include_inactive: bool,
        limit: i64,
        offset: i64,
    ) -> Result<Page<PartyView>, AppError> {
        self.with_conn(|conn| {
            let pattern = like_pattern(search);
            let kind_str = kind.map(|k| k.as_str());
            let total: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM parties WHERE (?1 IS NULL OR kind=?1) AND (?3 OR active=1) AND (lower(name) LIKE ?2 ESCAPE '\\' OR lower(COALESCE(code,'')) LIKE ?2 ESCAPE '\\' OR COALESCE(phone,'') LIKE ?2 ESCAPE '\\' OR lower(COALESCE(address,'')) LIKE ?2 ESCAPE '\\')",
                    params![kind_str, pattern, include_inactive],
                    |row| row.get(0),
                )
                .map_err(storage)?;
            let mut stmt = conn
                .prepare("SELECT id FROM parties WHERE (?1 IS NULL OR kind=?1) AND (?3 OR active=1) AND (lower(name) LIKE ?2 ESCAPE '\\' OR lower(COALESCE(code,'')) LIKE ?2 ESCAPE '\\' OR COALESCE(phone,'') LIKE ?2 ESCAPE '\\' OR lower(COALESCE(address,'')) LIKE ?2 ESCAPE '\\') ORDER BY active DESC, name LIMIT ?4 OFFSET ?5")
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![kind_str, pattern, include_inactive, limit, offset], |row| {
                    row.get::<_, String>(0)
                })
                .map_err(storage)?;
            let mut ids = Vec::new();
            for row in rows {
                ids.push(parse_uuid(&row.map_err(storage)?)?);
            }
            drop(stmt);
            let items = ids
                .into_iter()
                .map(|id| Self::party_view(conn, id))
                .collect::<Result<Vec<_>, _>>()?;
            Ok(Page { items, total, limit, offset })
        })
    }

    fn get_party(&self, id: Uuid) -> Result<PartyView, AppError> {
        self.with_conn(|conn| Self::party_view(conn, id))
    }

    fn set_party_photo(&self, id: Uuid, bytes: &[u8]) -> Result<PartyView, AppError> {
        // Decode, crop, resize, and compress in Rust; the original
        // file and its EXIF never reach the database.
        let photo = crate::photo::process_party_photo(bytes)?;
        self.with_conn(|conn| {
            let party = Self::party_view(conn, id)?;
            if party.merged_into_id.is_some() {
                return Err(AppError::Conflict(
                    "this party was merged into another party".to_string(),
                ));
            }
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "INSERT INTO party_photos(party_id,mime,width,height,byte_size,sha256,data,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8) ON CONFLICT(party_id) DO UPDATE SET mime=excluded.mime,width=excluded.width,height=excluded.height,byte_size=excluded.byte_size,sha256=excluded.sha256,data=excluded.data,updated_at=excluded.updated_at",
                params![
                    id.to_string(),
                    photo.mime,
                    photo.width,
                    photo.height,
                    photo.data.len() as i64,
                    photo.sha256,
                    photo.data,
                    now()
                ],
            )
            .map_err(storage)?;
            // Audit metadata only, never photo bytes.
            let payload = serde_json::json!({
                "party_id": id, "byte_size": photo.data.len(),
                "width": photo.width, "height": photo.height,
            });
            Self::audit(&tx, "party", id, "photo_set", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::party_view(conn, id)
        })
    }

    fn remove_party_photo(&self, id: Uuid) -> Result<PartyView, AppError> {
        self.with_conn(|conn| {
            Self::party_view(conn, id)?;
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "DELETE FROM party_photos WHERE party_id=?1",
                params![id.to_string()],
            )
            .map_err(storage)?;
            let payload = serde_json::json!({ "party_id": id });
            Self::audit(
                &tx,
                "party",
                id,
                "photo_removed",
                &payload,
                None,
                self.device_id(),
            )?;
            tx.commit().map_err(storage)?;
            Self::party_view(conn, id)
        })
    }

    fn get_party_photo(&self, id: Uuid) -> Result<Option<PartyPhoto>, AppError> {
        self.with_conn(|conn| {
            let row = conn
                .query_row(
                    "SELECT mime,width,height,byte_size,updated_at,data FROM party_photos WHERE party_id=?1",
                    params![id.to_string()],
                    |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, i64>(1)?,
                            row.get::<_, i64>(2)?,
                            row.get::<_, i64>(3)?,
                            row.get::<_, String>(4)?,
                            row.get::<_, Vec<u8>>(5)?,
                        ))
                    },
                )
                .optional()
                .map_err(storage)?;
            Ok(row.map(|(mime, width, height, byte_size, updated_at, data)| PartyPhoto {
                party_id: id,
                data_url: format!("data:{mime};base64,{}", crate::photo::base64_encode(&data)),
                mime,
                width,
                height,
                byte_size,
                updated_at,
            }))
        })
    }

    fn set_receipt_photo(&self, kind: &str, id: Uuid, bytes: &[u8]) -> Result<(), AppError> {
        if !matches!(
            kind,
            "receipt_sale" | "receipt_payment" | "operator_entry" | "khajna_payout"
        ) {
            return Err(AppError::Validation("unknown receipt type".to_string()));
        }
        let photo = crate::photo::process_receipt_photo(bytes)?;
        self.with_conn(|conn| {
            let table = match kind {
                "receipt_sale" => "transactions",
                "receipt_payment" => "payments",
                "operator_entry" => "operator_entries",
                _ => "khajna_payouts",
            };
            let exists: i64 = conn
                .query_row(
                    &format!("SELECT COUNT(*) FROM {table} WHERE id=?1"),
                    params![id.to_string()],
                    |row| row.get(0),
                )
                .map_err(storage)?;
            if exists == 0 {
                return Err(AppError::NotFound("sale or payment not found".to_string()));
            }
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "INSERT INTO receipt_photos(kind,target_id,mime,width,height,byte_size,sha256,data,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9) ON CONFLICT(kind,target_id) DO UPDATE SET mime=excluded.mime,width=excluded.width,height=excluded.height,byte_size=excluded.byte_size,sha256=excluded.sha256,data=excluded.data,updated_at=excluded.updated_at",
                params![kind, id.to_string(), photo.mime, photo.width, photo.height,
                    photo.data.len() as i64, photo.sha256, photo.data, now()],
            ).map_err(storage)?;
            let payload = serde_json::json!({"kind": kind, "target_id": id, "byte_size": photo.data.len()});
            Self::audit(&tx, "receipt_photo", id, "photo_set", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Ok(())
        })
    }

    fn get_receipt_photo(&self, kind: &str, id: Uuid) -> Result<Option<PartyPhoto>, AppError> {
        self.with_conn(|conn| {
            let row = conn.query_row(
                "SELECT mime,width,height,byte_size,updated_at,data FROM receipt_photos WHERE kind=?1 AND target_id=?2",
                params![kind, id.to_string()],
                |row| Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?, row.get::<_, i64>(2)?,
                    row.get::<_, i64>(3)?, row.get::<_, String>(4)?, row.get::<_, Vec<u8>>(5)?)),
            ).optional().map_err(storage)?;
            Ok(row.map(|(mime, width, height, byte_size, updated_at, data)| PartyPhoto {
                party_id: id,
                data_url: format!("data:{mime};base64,{}", crate::photo::base64_encode(&data)),
                mime, width, height, byte_size, updated_at,
            }))
        })
    }

    fn remove_receipt_photo(&self, kind: &str, id: Uuid) -> Result<(), AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "DELETE FROM receipt_photos WHERE kind=?1 AND target_id=?2",
                params![kind, id.to_string()],
            )
            .map_err(storage)?;
            let payload = serde_json::json!({"kind": kind, "target_id": id});
            Self::audit(
                &tx,
                "receipt_photo",
                id,
                "photo_removed",
                &payload,
                None,
                self.device_id(),
            )?;
            tx.commit().map_err(storage)?;
            Ok(())
        })
    }

    fn create_item(&self, name: &str) -> Result<ItemView, AppError> {
        self.with_conn(|conn| {
            let duplicate: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM items WHERE lower(name)=lower(?1)",
                    params![name],
                    |row| row.get(0),
                )
                .map_err(storage)?;
            if duplicate > 0 {
                return Err(AppError::Conflict(format!(
                    "item {name} already exists; use the existing item so price rules and history stay together"
                )));
            }
            let id = Uuid::new_v4();
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "INSERT INTO items(id,market_id,name,created_at,updated_at) VALUES(?1,?2,?3,?4,?4)",
                params![id.to_string(), self.market_id().to_string(), name, now()],
            )
            .map_err(storage)?;
            let payload = serde_json::json!({"id": id, "name": name, "revision": 1});
            Self::audit(&tx, "item", id, "created", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Ok(ItemView {
                id,
                name: name.to_string(),
                active: true,
                revision: 1,
                commission_basis: None,
                commission_rate: None,
            })
        })
    }

    fn update_item(&self, id: Uuid, name: &str, active: bool) -> Result<ItemView, AppError> {
        self.with_conn(|conn| {
            let duplicate: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM items WHERE lower(name)=lower(?1) AND id<>?2",
                    params![name, id.to_string()],
                    |row| row.get(0),
                )
                .map_err(storage)?;
            if duplicate > 0 {
                return Err(AppError::Conflict(format!(
                    "item {name} already exists"
                )));
            }
            let tx = conn.transaction().map_err(storage)?;
            let changed = tx
                .execute(
                    "UPDATE items SET name=?1,active=?2,revision=revision+1,updated_at=?3 WHERE id=?4",
                    params![name, i64::from(active), now(), id.to_string()],
                )
                .map_err(storage)?;
            if changed == 0 {
                return Err(AppError::NotFound(format!("item {id}")));
            }
            let (revision, basis, rate): (i64, Option<String>, Option<String>) = tx
                .query_row("SELECT revision,commission_basis,commission_rate FROM items WHERE id=?1", params![id.to_string()], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))
                .map_err(storage)?;
            let payload = serde_json::json!({"id": id, "name": name, "active": active, "revision": revision});
            Self::audit(&tx, "item", id, "updated", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Ok(ItemView { id, name: name.to_string(), active, revision, commission_basis: basis.as_deref().and_then(ChargeBasis::parse), commission_rate: rate })
        })
    }

    fn list_items(&self, search: &str) -> Result<Vec<ItemView>, AppError> {
        self.with_conn(|conn| {
            let pattern = like_pattern(search);
            let mut stmt = conn
                .prepare("SELECT id,name,active,revision,commission_basis,commission_rate FROM items WHERE lower(name) LIKE ?1 ESCAPE '\\' ORDER BY active DESC,name")
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![pattern], |row| {
                    Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?, row.get::<_, i64>(2)?, row.get::<_, i64>(3)?, row.get::<_, Option<String>>(4)?, row.get::<_, Option<String>>(5)?))
                })
                .map_err(storage)?;
            let mut items = Vec::new();
            for row in rows {
                let row = row.map_err(storage)?;
                items.push(ItemView { id: parse_uuid(&row.0)?, name: row.1, active: row.2 != 0, revision: row.3, commission_basis: row.4.as_deref().and_then(ChargeBasis::parse), commission_rate: row.5 });
            }
            Ok(items)
        })
    }

    fn create_unit(&self, name: &str, symbol: &str) -> Result<UnitView, AppError> {
        self.with_conn(|conn| {
            let duplicate: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM units WHERE lower(name)=lower(?1) OR lower(symbol)=lower(?2)",
                    params![name, symbol],
                    |row| row.get(0),
                )
                .map_err(storage)?;
            if duplicate > 0 {
                return Err(AppError::Conflict(format!(
                    "unit {name} already exists; use the existing unit"
                )));
            }
            let id = Uuid::new_v4();
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "INSERT INTO units(id,market_id,name,symbol,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?5)",
                params![id.to_string(), self.market_id().to_string(), name, symbol, now()],
            )
            .map_err(storage)?;
            let payload = serde_json::json!({"id": id, "name": name, "symbol": symbol, "revision": 1});
            Self::audit(&tx, "unit", id, "created", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Ok(UnitView { id, name: name.to_string(), symbol: symbol.to_string(), active: true, revision: 1, kg_per_unit: None })
        })
    }

    fn update_unit(
        &self,
        id: Uuid,
        name: &str,
        symbol: &str,
        active: bool,
    ) -> Result<UnitView, AppError> {
        self.with_conn(|conn| {
            let duplicate: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM units WHERE (lower(name)=lower(?1) OR lower(symbol)=lower(?2)) AND id<>?3",
                    params![name, symbol, id.to_string()],
                    |row| row.get(0),
                )
                .map_err(storage)?;
            if duplicate > 0 {
                return Err(AppError::Conflict(format!(
                    "unit {name} already exists"
                )));
            }
            let tx = conn.transaction().map_err(storage)?;
            let changed = tx
                .execute(
                    "UPDATE units SET name=?1,symbol=?2,active=?3,revision=revision+1,updated_at=?4 WHERE id=?5",
                    params![name, symbol, i64::from(active), now(), id.to_string()],
                )
                .map_err(storage)?;
            if changed == 0 {
                return Err(AppError::NotFound(format!("unit {id}")));
            }
            let (revision, kg): (i64, Option<String>) = tx
                .query_row("SELECT revision,kg_per_unit FROM units WHERE id=?1", params![id.to_string()], |row| Ok((row.get(0)?, row.get(1)?)))
                .map_err(storage)?;
            let payload = serde_json::json!({"id": id, "name": name, "symbol": symbol, "active": active, "revision": revision});
            Self::audit(&tx, "unit", id, "updated", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Ok(UnitView { id, name: name.to_string(), symbol: symbol.to_string(), active, revision, kg_per_unit: kg })
        })
    }

    fn list_units(&self) -> Result<Vec<UnitView>, AppError> {
        self.with_conn(|conn| {
            let mut stmt = conn
                .prepare(
                    "SELECT id,name,symbol,active,revision,kg_per_unit FROM units ORDER BY active DESC,name",
                )
                .map_err(storage)?;
            let rows = stmt
                .query_map([], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, i64>(3)?,
                        row.get::<_, i64>(4)?,
                        row.get::<_, Option<String>>(5)?,
                    ))
                })
                .map_err(storage)?;
            let mut units = Vec::new();
            for row in rows {
                let row = row.map_err(storage)?;
                units.push(UnitView {
                    id: parse_uuid(&row.0)?,
                    name: row.1,
                    symbol: row.2,
                    active: row.3 != 0,
                    revision: row.4,
                    kg_per_unit: row.5,
                });
            }
            Ok(units)
        })
    }

    fn set_party_commission(
        &self,
        id: Uuid,
        basis: Option<ChargeBasis>,
        rate: Option<String>,
    ) -> Result<PartyView, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            let changed = tx.execute(
                "UPDATE parties SET commission_basis=?1,commission_rate=?2,revision=revision+1,updated_at=?3 WHERE id=?4",
                params![basis.map(|v| v.as_str()), rate, now(), id.to_string()],
            ).map_err(storage)?;
            if changed == 0 {
                return Err(AppError::NotFound(format!("party {id}")));
            }
            let payload = serde_json::json!({"id": id, "commission_basis": basis.map(|v| v.as_str()), "commission_rate": rate});
            Self::audit(&tx, "party", id, "commission_override_updated", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::party_view(conn, id)
        })
    }

    fn set_item_commission(
        &self,
        id: Uuid,
        basis: Option<ChargeBasis>,
        rate: Option<String>,
    ) -> Result<ItemView, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            let changed = tx.execute(
                "UPDATE items SET commission_basis=?1,commission_rate=?2,revision=revision+1,updated_at=?3 WHERE id=?4",
                params![basis.map(|v| v.as_str()), rate, now(), id.to_string()],
            ).map_err(storage)?;
            if changed == 0 {
                return Err(AppError::NotFound(format!("item {id}")));
            }
            let payload = serde_json::json!({"id": id, "commission_basis": basis.map(|v| v.as_str()), "commission_rate": rate});
            Self::audit(&tx, "item", id, "commission_override_updated", &payload, None, self.device_id())?;
            let (name, active, revision): (String, i64, i64) = tx.query_row(
                "SELECT name,active,revision FROM items WHERE id=?1",
                params![id.to_string()],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            ).map_err(storage)?;
            tx.commit().map_err(storage)?;
            Ok(ItemView { id, name, active: active != 0, revision, commission_basis: basis, commission_rate: rate })
        })
    }

    fn set_unit_kg(&self, id: Uuid, kg_per_unit: Option<Weight>) -> Result<UnitView, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            let changed = tx
                .execute(
                    "UPDATE units SET kg_per_unit=?1,revision=revision+1,updated_at=?2 WHERE id=?3",
                    params![kg_per_unit.map(|v| v.to_string()), now(), id.to_string()],
                )
                .map_err(storage)?;
            if changed == 0 {
                return Err(AppError::NotFound(format!("unit {id}")));
            }
            let payload =
                serde_json::json!({"id": id, "kg_per_unit": kg_per_unit.map(|v| v.to_string())});
            Self::audit(
                &tx,
                "unit",
                id,
                "kg_per_unit_updated",
                &payload,
                None,
                self.device_id(),
            )?;
            let (name, symbol, active, revision): (String, String, i64, i64) = tx
                .query_row(
                    "SELECT name,symbol,active,revision FROM units WHERE id=?1",
                    params![id.to_string()],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )
                .map_err(storage)?;
            tx.commit().map_err(storage)?;
            Ok(UnitView {
                id,
                name,
                symbol,
                active: active != 0,
                revision,
                kg_per_unit: kg_per_unit.map(|v| v.to_string()),
            })
        })
    }

    fn arot_settings(&self) -> Result<ArotSettings, AppError> {
        self.with_conn(|conn| Self::arot_settings_conn(conn))
    }

    fn update_arot_settings(&self, settings: ArotSettings) -> Result<ArotSettings, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "INSERT INTO arot_settings(id,commission_mode,commission_enabled,commission_basis,commission_rate,khajna_enabled,khajna_basis,khajna_rate,khajna_recipient_name,khajna_recipient_kind,revision,updated_at) VALUES(1,?1,?2,?3,?4,?5,?6,?7,?8,?9,1,?10) ON CONFLICT(id) DO UPDATE SET commission_mode=excluded.commission_mode,commission_enabled=excluded.commission_enabled,commission_basis=excluded.commission_basis,commission_rate=excluded.commission_rate,khajna_enabled=excluded.khajna_enabled,khajna_basis=excluded.khajna_basis,khajna_rate=excluded.khajna_rate,khajna_recipient_name=excluded.khajna_recipient_name,khajna_recipient_kind=excluded.khajna_recipient_kind,revision=arot_settings.revision+1,updated_at=excluded.updated_at",
                params![
                    settings.commission_mode.as_str(),
                    i64::from(settings.commission_enabled),
                    settings.commission_basis.as_str(),
                    settings.commission_rate,
                    i64::from(settings.khajna_enabled),
                    settings.khajna_basis.as_str(),
                    settings.khajna_rate,
                    settings.khajna_recipient_name,
                    settings.khajna_recipient_kind,
                    now()
                ],
            ).map_err(storage)?;
            let payload = serde_json::to_value(&settings).unwrap_or(serde_json::Value::Null);
            Self::audit(&tx, "arot_settings", Uuid::nil(), "updated", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::arot_settings_conn(conn)
        })
    }

    fn list_item_unit_kg(&self) -> Result<Vec<ItemUnitKg>, AppError> {
        self.with_conn(|conn| Self::item_unit_kg_list(conn))
    }

    fn set_item_unit_kg(
        &self,
        item_id: Uuid,
        unit_id: Uuid,
        kg_per_unit: Weight,
    ) -> Result<ItemUnitKg, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            let ts = now();
            tx.execute(
                "INSERT INTO item_unit_kg(item_id,unit_id,kg_per_unit,revision,created_at,updated_at) VALUES(?1,?2,?3,1,?4,?4) ON CONFLICT(item_id,unit_id) DO UPDATE SET kg_per_unit=excluded.kg_per_unit,revision=item_unit_kg.revision+1,updated_at=excluded.updated_at",
                params![item_id.to_string(), unit_id.to_string(), kg_per_unit.to_string(), ts],
            ).map_err(storage)?;
            tx.execute(
                "INSERT OR IGNORE INTO item_units(item_id,unit_id) VALUES(?1,?2)",
                params![item_id.to_string(), unit_id.to_string()],
            ).map_err(storage)?;
            let payload = serde_json::json!({"item_id": item_id, "unit_id": unit_id, "kg_per_unit": kg_per_unit.to_string()});
            Self::audit(&tx, "item_unit_kg", item_id, "updated", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::item_unit_kg_list(conn)?
                .into_iter()
                .find(|row| row.item_id == item_id && row.unit_id == unit_id)
                .ok_or_else(|| AppError::NotFound("kg weight".to_string()))
        })
    }

    fn delete_item_unit_kg(&self, item_id: Uuid, unit_id: Uuid) -> Result<(), AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "DELETE FROM item_unit_kg WHERE item_id=?1 AND unit_id=?2",
                params![item_id.to_string(), unit_id.to_string()],
            )
            .map_err(storage)?;
            let payload = serde_json::json!({"item_id": item_id, "unit_id": unit_id});
            Self::audit(
                &tx,
                "item_unit_kg",
                item_id,
                "removed",
                &payload,
                None,
                self.device_id(),
            )?;
            tx.commit().map_err(storage)?;
            Ok(())
        })
    }

    fn create_operator_entry(
        &self,
        input: OperatorEntryInput,
        amount: Money,
    ) -> Result<OperatorEntry, AppError> {
        self.with_conn(|conn| {
            let id = Uuid::new_v4();
            let tx = conn.transaction().map_err(storage)?;
            let ts = now();
            tx.execute(
                "INSERT INTO operator_entries(id,market_id,kind,category,amount,business_date,method,reference,note,status,revision,device_id,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,'posted',1,?10,?11,?11)",
                params![id.to_string(), self.market_id().to_string(), input.kind, input.category, amount.to_string(), input.business_date, input.method, input.reference, input.note, self.device_id().to_string(), ts],
            ).map_err(storage)?;
            let payload = serde_json::json!({"id": id, "kind": input.kind, "category": input.category, "amount": amount.to_string(), "business_date": input.business_date});
            Self::audit(&tx, "operator_entry", id, "created", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::operator_entry_view(conn, id)
        })
    }

    fn update_operator_entry(
        &self,
        id: Uuid,
        input: OperatorEntryInput,
        amount: Money,
        reason: &str,
    ) -> Result<OperatorEntry, AppError> {
        self.with_conn(|conn| {
            let before = Self::operator_entry_view(conn, id)?;
            if before.status == RecordStatus::Voided {
                return Err(AppError::Conflict("cancelled entry cannot be edited".to_string()));
            }
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "UPDATE operator_entries SET kind=?1,category=?2,amount=?3,business_date=?4,method=?5,reference=?6,note=?7,revision=revision+1,updated_at=?8 WHERE id=?9",
                params![input.kind, input.category, amount.to_string(), input.business_date, input.method, input.reference, input.note, now(), id.to_string()],
            ).map_err(storage)?;
            let payload = serde_json::json!({"before": serde_json::to_value(&before).unwrap_or(serde_json::Value::Null), "amount": amount.to_string(), "category": input.category});
            Self::audit(&tx, "operator_entry", id, "edited", &payload, Some(reason), self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::operator_entry_view(conn, id)
        })
    }

    fn void_operator_entry(&self, id: Uuid, reason: &str) -> Result<OperatorEntry, AppError> {
        self.with_conn(|conn| {
            let before = Self::operator_entry_view(conn, id)?;
            if before.status == RecordStatus::Voided {
                return Err(AppError::Conflict("entry is already cancelled".to_string()));
            }
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "UPDATE operator_entries SET status='voided',void_reason=?1,revision=revision+1,updated_at=?2 WHERE id=?3",
                params![reason, now(), id.to_string()],
            ).map_err(storage)?;
            let payload = serde_json::json!({"before": serde_json::to_value(&before).unwrap_or(serde_json::Value::Null)});
            Self::audit(&tx, "operator_entry", id, "cancelled", &payload, Some(reason), self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::operator_entry_view(conn, id)
        })
    }

    fn list_operator_entries(&self, from: &str, to: &str) -> Result<Vec<OperatorEntry>, AppError> {
        self.with_conn(|conn| Self::operator_entries_range(conn, from, to))
    }

    fn create_khajna_payout(
        &self,
        input: KhajnaPayoutInput,
        amount: Money,
    ) -> Result<KhajnaPayout, AppError> {
        self.with_conn(|conn| {
            let id = Uuid::new_v4();
            let tx = conn.transaction().map_err(storage)?;
            let ts = now();
            tx.execute(
                "INSERT INTO khajna_payouts(id,market_id,recipient_name,recipient_kind,amount,business_date,method,reference,note,status,revision,device_id,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,'posted',1,?10,?11,?11)",
                params![id.to_string(), self.market_id().to_string(), input.recipient_name, input.recipient_kind, amount.to_string(), input.business_date, input.method, input.reference, input.note, self.device_id().to_string(), ts],
            ).map_err(storage)?;
            let payload = serde_json::json!({"id": id, "recipient_name": input.recipient_name, "amount": amount.to_string(), "business_date": input.business_date});
            Self::audit(&tx, "khajna_payout", id, "created", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::khajna_payout_view(conn, id)
        })
    }

    fn update_khajna_payout(
        &self,
        id: Uuid,
        input: KhajnaPayoutInput,
        amount: Money,
        reason: &str,
    ) -> Result<KhajnaPayout, AppError> {
        self.with_conn(|conn| {
            let before = Self::khajna_payout_view(conn, id)?;
            if before.status == RecordStatus::Voided {
                return Err(AppError::Conflict("cancelled payout cannot be edited".to_string()));
            }
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "UPDATE khajna_payouts SET recipient_name=?1,recipient_kind=?2,amount=?3,business_date=?4,method=?5,reference=?6,note=?7,revision=revision+1,updated_at=?8 WHERE id=?9",
                params![input.recipient_name, input.recipient_kind, amount.to_string(), input.business_date, input.method, input.reference, input.note, now(), id.to_string()],
            ).map_err(storage)?;
            let payload = serde_json::json!({"before": serde_json::to_value(&before).unwrap_or(serde_json::Value::Null), "amount": amount.to_string()});
            Self::audit(&tx, "khajna_payout", id, "edited", &payload, Some(reason), self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::khajna_payout_view(conn, id)
        })
    }

    fn void_khajna_payout(&self, id: Uuid, reason: &str) -> Result<KhajnaPayout, AppError> {
        self.with_conn(|conn| {
            let before = Self::khajna_payout_view(conn, id)?;
            if before.status == RecordStatus::Voided {
                return Err(AppError::Conflict("payout is already cancelled".to_string()));
            }
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "UPDATE khajna_payouts SET status='voided',void_reason=?1,revision=revision+1,updated_at=?2 WHERE id=?3",
                params![reason, now(), id.to_string()],
            ).map_err(storage)?;
            let payload = serde_json::json!({"before": serde_json::to_value(&before).unwrap_or(serde_json::Value::Null)});
            Self::audit(&tx, "khajna_payout", id, "cancelled", &payload, Some(reason), self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::khajna_payout_view(conn, id)
        })
    }

    fn list_khajna_payouts(&self, from: &str, to: &str) -> Result<Vec<KhajnaPayout>, AppError> {
        self.with_conn(|conn| Self::khajna_payouts_range(conn, from, to))
    }

    fn profit_report(&self, from: &str, to: &str) -> Result<ProfitReport, AppError> {
        self.with_conn(|conn| Self::profit_report_conn(conn, from, to))
    }

    fn set_price_rule(
        &self,
        item_id: Uuid,
        unit_id: Uuid,
        wholesaler_id: Option<Uuid>,
        price: Money,
    ) -> Result<PriceRuleView, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            let existing: Option<(String, i64)> = tx
                .query_row(
                    "SELECT id,revision FROM price_rules WHERE item_id=?1 AND unit_id=?2 AND IFNULL(wholesaler_id,'')=IFNULL(?3,'')",
                    params![item_id.to_string(), unit_id.to_string(), wholesaler_id.map(|id| id.to_string())],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()
                .map_err(storage)?;
            let (id, revision) = match existing {
                Some((id, revision)) => {
                    let revision = revision + 1;
                    tx.execute(
                        "UPDATE price_rules SET price=?1,revision=?2,updated_at=?3 WHERE id=?4",
                        params![price.to_string(), revision, now(), id],
                    )
                    .map_err(storage)?;
                    (parse_uuid(&id)?, revision)
                }
                None => {
                    let id = Uuid::new_v4();
                    tx.execute(
                        "INSERT INTO price_rules(id,market_id,item_id,unit_id,wholesaler_id,price,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?7)",
                        params![id.to_string(), self.market_id().to_string(), item_id.to_string(), unit_id.to_string(), wholesaler_id.map(|value| value.to_string()), price.to_string(), now()],
                    )
                    .map_err(storage)?;
                    tx.execute(
                        "INSERT OR IGNORE INTO item_units(item_id,unit_id) VALUES(?1,?2)",
                        params![item_id.to_string(), unit_id.to_string()],
                    )
                    .map_err(storage)?;
                    (id, 1)
                }
            };
            let payload = serde_json::json!({"id": id, "item_id": item_id, "unit_id": unit_id, "wholesaler_id": wholesaler_id, "price": price.to_string(), "revision": revision});
            Self::audit(&tx, "price_rule", id, "set", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Ok(PriceRuleView { id, item_id, unit_id, wholesaler_id, price })
        })
    }

    fn list_price_rules(&self) -> Result<Vec<PriceRuleView>, AppError> {
        Ok(self
            .price_rules()?
            .into_iter()
            .map(|rule| PriceRuleView {
                id: rule.id,
                item_id: rule.item_id,
                unit_id: rule.unit_id,
                wholesaler_id: rule.wholesaler_id,
                price: rule.price,
            })
            .collect())
    }

    fn delete_price_rule(&self, id: Uuid) -> Result<(), AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            let changed = tx
                .execute(
                    "DELETE FROM price_rules WHERE id=?1",
                    params![id.to_string()],
                )
                .map_err(storage)?;
            if changed == 0 {
                return Err(AppError::NotFound(format!("price rule {id}")));
            }
            Self::audit(
                &tx,
                "price_rule",
                id,
                "deleted",
                &serde_json::json!({"id": id}),
                None,
                self.device_id(),
            )?;
            tx.commit().map_err(storage)?;
            Ok(())
        })
    }

    fn price_rules(&self) -> Result<Vec<PriceRule>, AppError> {
        self.with_conn(|conn| {
            let mut stmt = conn
                .prepare("SELECT id,item_id,unit_id,wholesaler_id,price FROM price_rules")
                .map_err(storage)?;
            let rows = stmt
                .query_map([], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, Option<String>>(3)?,
                        row.get::<_, String>(4)?,
                    ))
                })
                .map_err(storage)?;
            let mut rules = Vec::new();
            for row in rows {
                let row = row.map_err(storage)?;
                rules.push(PriceRule {
                    id: parse_uuid(&row.0)?,
                    item_id: parse_uuid(&row.1)?,
                    unit_id: parse_uuid(&row.2)?,
                    wholesaler_id: row.3.as_deref().map(parse_uuid).transpose()?,
                    price: parse_money(&row.4)?,
                });
            }
            Ok(rules)
        })
    }

    fn item_name(&self, id: Uuid) -> Result<String, AppError> {
        self.with_conn(|conn| {
            conn.query_row(
                "SELECT name FROM items WHERE id=?1",
                params![id.to_string()],
                |row| row.get(0),
            )
            .optional()
            .map_err(storage)?
            .ok_or_else(|| AppError::NotFound(format!("item {id}")))
        })
    }

    fn unit_name(&self, id: Uuid) -> Result<String, AppError> {
        self.with_conn(|conn| {
            conn.query_row(
                "SELECT name FROM units WHERE id=?1",
                params![id.to_string()],
                |row| row.get(0),
            )
            .optional()
            .map_err(storage)?
            .ok_or_else(|| AppError::NotFound(format!("unit {id}")))
        })
    }

    fn save_sale_draft(&self, input: SaleDraftInput) -> Result<SaleDraftView, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            let ts = now();
            let id = input.id.unwrap_or_else(Uuid::new_v4);
            if input.id.is_some() {
                let changed = tx
                    .execute(
                        "UPDATE sale_drafts SET farmer_id=?1,wholesaler_id=?2,business_date=?3,note=?4,manual_commission=?5,updated_at=?6 WHERE id=?7",
                        params![
                            input.farmer_id.map(|v| v.to_string()),
                            input.wholesaler_id.map(|v| v.to_string()),
                            input.business_date,
                            input.note,
                            input.manual_commission,
                            ts,
                            id.to_string()
                        ],
                    )
                    .map_err(storage)?;
                if changed == 0 {
                    return Err(AppError::NotFound(format!("sale draft {id}")));
                }
                tx.execute(
                    "DELETE FROM sale_draft_lines WHERE draft_id=?1",
                    params![id.to_string()],
                )
                .map_err(storage)?;
            } else {
                tx.execute(
                    "INSERT INTO sale_drafts(id,market_id,farmer_id,wholesaler_id,business_date,note,manual_commission,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?8)",
                    params![
                        id.to_string(),
                        self.market_id().to_string(),
                        input.farmer_id.map(|v| v.to_string()),
                        input.wholesaler_id.map(|v| v.to_string()),
                        input.business_date,
                        input.note,
                        input.manual_commission,
                        ts
                    ],
                )
                .map_err(storage)?;
            }
            for (position, line) in input.lines.iter().enumerate() {
                tx.execute(
                    "INSERT INTO sale_draft_lines(draft_id,position,item_id,unit_id,quantity,unit_price,manual_price) VALUES(?1,?2,?3,?4,?5,?6,?7)",
                    params![
                        id.to_string(),
                        position as i64,
                        line.item_id.map(|v| v.to_string()),
                        line.unit_id.map(|v| v.to_string()),
                        line.quantity,
                        line.unit_price,
                        if line.manual_price { 1 } else { 0 }
                    ],
                )
                .map_err(storage)?;
            }
            tx.commit().map_err(storage)?;
            Self::sale_draft_view(conn, id)
        })
    }

    fn list_sale_drafts(&self) -> Result<Vec<SaleDraftView>, AppError> {
        self.with_conn(|conn| {
            let mut stmt = conn
                .prepare("SELECT id FROM sale_drafts ORDER BY updated_at DESC, created_at DESC")
                .map_err(storage)?;
            let rows = stmt
                .query_map([], |row| row.get::<_, String>(0))
                .map_err(storage)?;
            let mut drafts = Vec::new();
            for row in rows {
                drafts.push(Self::sale_draft_view(
                    conn,
                    parse_uuid(&row.map_err(storage)?)?,
                )?);
            }
            Ok(drafts)
        })
    }

    fn delete_sale_draft(&self, id: Uuid) -> Result<(), AppError> {
        self.with_conn(|conn| {
            let changed = conn
                .execute(
                    "DELETE FROM sale_drafts WHERE id=?1",
                    params![id.to_string()],
                )
                .map_err(storage)?;
            if changed == 0 {
                return Err(AppError::NotFound(format!("sale draft {id}")));
            }
            Ok(())
        })
    }

    fn get_sale(&self, id: Uuid) -> Result<SaleView, AppError> {
        self.with_conn(|conn| Self::sale_view(conn, id))
    }

    fn post_sale(
        &self,
        sale: Sale,
        business_date: &str,
        note: Option<String>,
    ) -> Result<SaleView, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            let ts = now();
            tx.execute(
                "INSERT INTO transactions(id,market_id,business_date,farmer_id,wholesaler_id,total,status,note,revision,device_id,created_at,updated_at,total_kg,commission_total,farmer_net_total,khajna_total,wholesaler_total,commission_override_amount,commission_override_reason,khajna_basis,khajna_rate,khajna_recipient_name,khajna_recipient_kind,commission_mode,commission_basis,commission_rate,commission_source) VALUES(?1,?2,?3,?4,?5,?6,'posted',?7,1,?8,?9,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24)",
                params![sale.id.to_string(), self.market_id().to_string(), business_date, sale.farmer_id.to_string(), sale.wholesaler_id.to_string(), sale.total.to_string(), note, self.device_id().to_string(), ts, sale.total_kg.to_string(), sale.commission_total.to_string(), sale.farmer_net_total.to_string(), sale.khajna_total.to_string(), sale.wholesaler_total.to_string(), sale.commission_override_amount.map(|v| v.to_string()), sale.commission_override_reason, sale.khajna_basis.map(|v| v.as_str()), sale.khajna_rate, sale.khajna_recipient_name, sale.khajna_recipient_kind, sale.commission_mode.as_str(), sale.commission_basis.map(|v| v.as_str()), sale.commission_rate, sale.commission_source],
            )
            .map_err(storage)?;
            for line in &sale.lines {
                tx.execute(
                    "INSERT INTO transaction_lines(id,transaction_id,item_id,item_name_snapshot,unit_id,unit_name_snapshot,quantity,unit_price,line_total,kg_per_unit,total_kg,commission_amount,commission_basis,commission_rate,commission_source) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15)",
                    params![line.id.to_string(), sale.id.to_string(), line.item_id.to_string(), line.item_name_snapshot, line.unit_id.to_string(), line.unit_name_snapshot, line.quantity.to_string(), line.unit_price.to_string(), line.line_total.to_string(), line.kg_per_unit.map(|v| v.to_string()), line.total_kg.to_string(), line.commission_amount.to_string(), line.commission_basis.map(|v| v.as_str()), line.commission_rate, line.commission_source],
                )
                .map_err(storage)?;
                tx.execute(
                    "INSERT OR IGNORE INTO item_units(item_id,unit_id) VALUES(?1,?2)",
                    params![line.item_id.to_string(), line.unit_id.to_string()],
                )
                .map_err(storage)?;
            }
            for entry in sale_entries(&sale) {
                Self::insert_ledger(&tx, self.market_id(), &entry, business_date)?;
            }
            let payload = serde_json::to_value(&sale).map_err(storage)?;
            Self::audit(&tx, "sale", sale.id, "posted", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::sale_view(conn, sale.id)
        })
    }

    fn list_sales(
        &self,
        business_date: Option<&str>,
        search: &str,
        item_id: Option<Uuid>,
        limit: i64,
        offset: i64,
    ) -> Result<Page<SaleView>, AppError> {
        self.with_conn(|conn| {
            let pattern = like_pattern(search);
            let item_filter = item_id.map(|id| id.to_string());
            let where_clause = "FROM transactions t JOIN parties pf ON pf.id=t.farmer_id JOIN parties pw ON pw.id=t.wholesaler_id WHERE (?1 IS NULL OR t.business_date=?1) AND (lower(pf.name) LIKE ?2 ESCAPE '\\' OR lower(pw.name) LIKE ?2 ESCAPE '\\' OR lower(COALESCE(pf.code,'')) LIKE ?2 ESCAPE '\\' OR lower(COALESCE(pw.code,'')) LIKE ?2 ESCAPE '\\' OR lower(COALESCE(t.note,'')) LIKE ?2 ESCAPE '\\' OR EXISTS (SELECT 1 FROM transaction_lines l WHERE l.transaction_id=t.id AND lower(l.item_name_snapshot) LIKE ?2 ESCAPE '\\')) AND (?3 IS NULL OR EXISTS (SELECT 1 FROM transaction_lines li WHERE li.transaction_id=t.id AND li.item_id=?3))";
            let total: i64 = conn
                .query_row(
                    &format!("SELECT COUNT(*) {where_clause}"),
                    params![business_date, pattern, item_filter],
                    |row| row.get(0),
                )
                .map_err(storage)?;
            let mut stmt = conn
                .prepare(&format!(
                    "SELECT t.id {where_clause} ORDER BY t.business_date DESC, t.created_at DESC, t.id DESC LIMIT ?4 OFFSET ?5"
                ))
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![business_date, pattern, item_filter, limit, offset], |row| {
                    row.get::<_, String>(0)
                })
                .map_err(storage)?;
            let mut ids = Vec::new();
            for row in rows {
                ids.push(parse_uuid(&row.map_err(storage)?)?);
            }
            drop(stmt);
            let items = ids
                .into_iter()
                .map(|id| Self::sale_view(conn, id))
                .collect::<Result<Vec<_>, _>>()?;
            Ok(Page { items, total, limit, offset })
        })
    }

    fn void_sale(&self, id: Uuid, reason: &str) -> Result<SaleView, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            let row: Option<(String, String, i64)> = tx
                .query_row(
                    "SELECT status,business_date,revision FROM transactions WHERE id=?1",
                    params![id.to_string()],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )
                .optional()
                .map_err(storage)?;
            let (status, business_date, revision) =
                row.ok_or_else(|| AppError::NotFound(format!("sale {id}")))?;
            if status == "voided" {
                return Err(bazar_domain::DomainError::AlreadyVoided.into());
            }
            let revision = revision + 1;
            tx.execute(
                "UPDATE transactions SET status='voided',void_reason=?1,revision=?2,updated_at=?3 WHERE id=?4",
                params![reason, revision, now(), id.to_string()],
            )
            .map_err(storage)?;
            for entry in Self::ledger_entries_for_source(&tx, "sale", id)? {
                let reversal = reverse_entry(&entry, "sale_void", id);
                Self::insert_ledger(&tx, self.market_id(), &reversal, &business_date)?;
            }
            let payload = serde_json::json!({"id": id, "status": "voided", "reason": reason, "revision": revision});
            Self::audit(&tx, "sale", id, "voided", &payload, Some(reason), self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::sale_view(conn, id)
        })
    }

    fn edit_sale(
        &self,
        sale: Sale,
        business_date: &str,
        note: Option<String>,
        reason: &str,
    ) -> Result<SaleView, AppError> {
        self.with_conn(|conn| {
            let before = Self::sale_view(conn, sale.id)?;
            if before.status == RecordStatus::Voided {
                return Err(AppError::Conflict("voided sale cannot be edited".to_string()));
            }
            let revision = before.revision + 1;
            let tx = conn.transaction().map_err(storage)?;
            for entry in Self::ledger_entries_for_source(&tx, "sale", sale.id)? {
                let reversal = reverse_entry(&entry, "sale_edit", sale.id);
                Self::insert_ledger(
                    &tx,
                    self.market_id(),
                    &reversal,
                    &before.business_date,
                )?;
            }
            tx.execute(
                "UPDATE transactions SET business_date=?1,farmer_id=?2,wholesaler_id=?3,total=?4,note=?5,revision=?6,updated_at=?7,total_kg=?8,commission_total=?9,farmer_net_total=?10,khajna_total=?11,wholesaler_total=?12,commission_override_amount=?13,commission_override_reason=?14,khajna_basis=?15,khajna_rate=?16,khajna_recipient_name=?17,khajna_recipient_kind=?18,commission_mode=?19,commission_basis=?20,commission_rate=?21,commission_source=?22 WHERE id=?23",
                params![business_date, sale.farmer_id.to_string(), sale.wholesaler_id.to_string(), sale.total.to_string(), note, revision, now(), sale.total_kg.to_string(), sale.commission_total.to_string(), sale.farmer_net_total.to_string(), sale.khajna_total.to_string(), sale.wholesaler_total.to_string(), sale.commission_override_amount.map(|v| v.to_string()), sale.commission_override_reason, sale.khajna_basis.map(|v| v.as_str()), sale.khajna_rate, sale.khajna_recipient_name, sale.khajna_recipient_kind, sale.commission_mode.as_str(), sale.commission_basis.map(|v| v.as_str()), sale.commission_rate, sale.commission_source, sale.id.to_string()],
            )
            .map_err(storage)?;
            tx.execute(
                "DELETE FROM transaction_lines WHERE transaction_id=?1",
                params![sale.id.to_string()],
            )
            .map_err(storage)?;
            for line in &sale.lines {
                tx.execute(
                    "INSERT INTO transaction_lines(id,transaction_id,item_id,item_name_snapshot,unit_id,unit_name_snapshot,quantity,unit_price,line_total,kg_per_unit,total_kg,commission_amount,commission_basis,commission_rate,commission_source) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15)",
                    params![line.id.to_string(), sale.id.to_string(), line.item_id.to_string(), line.item_name_snapshot, line.unit_id.to_string(), line.unit_name_snapshot, line.quantity.to_string(), line.unit_price.to_string(), line.line_total.to_string(), line.kg_per_unit.map(|v| v.to_string()), line.total_kg.to_string(), line.commission_amount.to_string(), line.commission_basis.map(|v| v.as_str()), line.commission_rate, line.commission_source],
                )
                .map_err(storage)?;
            }
            for entry in sale_entries(&sale) {
                Self::insert_ledger(&tx, self.market_id(), &entry, business_date)?;
            }
            tx.execute(
                "INSERT INTO audit_logs(id,entity_type,entity_id,action,before_json,after_json,reason,device_id,created_at) VALUES(?1,'sale',?2,'edited',?3,?4,?5,?6,?7)",
                params![
                    Uuid::new_v4().to_string(),
                    sale.id.to_string(),
                    serde_json::to_string(&before).map_err(storage)?,
                    serde_json::to_string(&sale).map_err(storage)?,
                    reason,
                    self.device_id().to_string(),
                    now()
                ],
            )
            .map_err(storage)?;
            tx.commit().map_err(storage)?;
            Self::sale_view(conn, sale.id)
        })
    }

    fn post_payment(&self, payment: Payment, business_date: &str) -> Result<PaymentView, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "INSERT INTO payments(id,market_id,party_kind,party_id,direction,amount,method,reference,business_date,status,revision,device_id,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,'posted',1,?10,?11,?11)",
                params![payment.id.to_string(), self.market_id().to_string(), payment.party_kind.as_str(), payment.party_id.to_string(), payment.direction.as_str(), payment.amount.to_string(), payment.method, payment.reference, business_date, self.device_id().to_string(), now()],
            )
            .map_err(storage)?;
            Self::insert_ledger(&tx, self.market_id(), &payment_entry(&payment), business_date)?;
            let payload = serde_json::to_value(&payment).map_err(storage)?;
            Self::audit(&tx, "payment", payment.id, "posted", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::payment_view(conn, payment.id)
        })
    }

    fn list_payments(
        &self,
        business_date: Option<&str>,
        search: &str,
        limit: i64,
        offset: i64,
    ) -> Result<Page<PaymentView>, AppError> {
        self.with_conn(|conn| {
            let pattern = like_pattern(search);
            let where_clause = "FROM payments p JOIN parties pa ON pa.id=p.party_id WHERE (?1 IS NULL OR p.business_date=?1) AND (lower(pa.name) LIKE ?2 ESCAPE '\\' OR lower(COALESCE(pa.code,'')) LIKE ?2 ESCAPE '\\' OR lower(p.method) LIKE ?2 ESCAPE '\\' OR lower(COALESCE(p.reference,'')) LIKE ?2 ESCAPE '\\')";
            let total: i64 = conn
                .query_row(
                    &format!("SELECT COUNT(*) {where_clause}"),
                    params![business_date, pattern],
                    |row| row.get(0),
                )
                .map_err(storage)?;
            let mut stmt = conn
                .prepare(&format!(
                    "SELECT p.id {where_clause} ORDER BY p.business_date DESC, p.created_at DESC, p.id DESC LIMIT ?3 OFFSET ?4"
                ))
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![business_date, pattern, limit, offset], |row| {
                    row.get::<_, String>(0)
                })
                .map_err(storage)?;
            let mut ids = Vec::new();
            for row in rows {
                ids.push(parse_uuid(&row.map_err(storage)?)?);
            }
            drop(stmt);
            let items = ids
                .into_iter()
                .map(|id| Self::payment_view(conn, id))
                .collect::<Result<Vec<_>, _>>()?;
            Ok(Page { items, total, limit, offset })
        })
    }

    fn void_payment(&self, id: Uuid, reason: &str) -> Result<PaymentView, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            let row: Option<(String, String, i64)> = tx
                .query_row(
                    "SELECT status,business_date,revision FROM payments WHERE id=?1",
                    params![id.to_string()],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )
                .optional()
                .map_err(storage)?;
            let (status, business_date, revision) =
                row.ok_or_else(|| AppError::NotFound(format!("payment {id}")))?;
            if status == "voided" {
                return Err(bazar_domain::DomainError::AlreadyVoided.into());
            }
            let revision = revision + 1;
            tx.execute(
                "UPDATE payments SET status='voided',void_reason=?1,revision=?2,updated_at=?3 WHERE id=?4",
                params![reason, revision, now(), id.to_string()],
            )
            .map_err(storage)?;
            for entry in Self::ledger_entries_for_source(&tx, "payment", id)? {
                let reversal = reverse_entry(&entry, "payment_void", id);
                Self::insert_ledger(&tx, self.market_id(), &reversal, &business_date)?;
            }
            let payload = serde_json::json!({"id": id, "status": "voided", "reason": reason, "revision": revision});
            Self::audit(&tx, "payment", id, "voided", &payload, Some(reason), self.device_id())?;
            tx.commit().map_err(storage)?;
            Self::payment_view(conn, id)
        })
    }

    fn edit_payment(
        &self,
        id: Uuid,
        amount: Money,
        method: &str,
        reference: Option<String>,
        business_date: &str,
        reason: &str,
    ) -> Result<PaymentView, AppError> {
        self.with_conn(|conn| {
            let before = Self::payment_view(conn, id)?;
            if before.status == RecordStatus::Voided {
                return Err(AppError::Conflict("voided payment cannot be edited".to_string()));
            }
            let revision = before.revision + 1;
            let tx = conn.transaction().map_err(storage)?;
            for entry in Self::ledger_entries_for_source(&tx, "payment", id)? {
                let reversal = reverse_entry(&entry, "payment_edit", id);
                Self::insert_ledger(
                    &tx,
                    self.market_id(),
                    &reversal,
                    &before.business_date,
                )?;
            }
            tx.execute(
                "UPDATE payments SET amount=?1,method=?2,reference=?3,business_date=?4,revision=?5,updated_at=?6 WHERE id=?7",
                params![amount.to_string(), if method.is_empty() { "cash" } else { method }, reference.clone(), business_date, revision, now(), id.to_string()],
            )
            .map_err(storage)?;
            let corrected = Payment {
                id,
                party_kind: before.party_kind,
                party_id: before.party_id,
                direction: before.direction,
                amount,
                method: if method.is_empty() { "cash".to_string() } else { method.to_string() },
                reference,
                status: RecordStatus::Posted,
                revision,
            };
            Self::insert_ledger(&tx, self.market_id(), &payment_entry(&corrected), business_date)?;
            tx.execute(
                "INSERT INTO audit_logs(id,entity_type,entity_id,action,before_json,after_json,reason,device_id,created_at) VALUES(?1,'payment',?2,'edited',?3,?4,?5,?6,?7)",
                params![
                    Uuid::new_v4().to_string(),
                    id.to_string(),
                    serde_json::to_string(&before).map_err(storage)?,
                    serde_json::to_string(&corrected).map_err(storage)?,
                    reason,
                    self.device_id().to_string(),
                    now()
                ],
            )
            .map_err(storage)?;
            tx.commit().map_err(storage)?;
            Self::payment_view(conn, id)
        })
    }

    fn opening_balance(
        &self,
        party_kind: PartyKind,
        party_id: Uuid,
        amount: Money,
        business_date: &str,
        reference: &str,
    ) -> Result<LedgerEntryView, AppError> {
        self.with_conn(|conn| {
            let source_id = Uuid::new_v4();
            let entry = opening_balance_entry(party_kind, party_id, source_id, amount)?;
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "INSERT INTO opening_balances(id,market_id,party_kind,party_id,amount,business_date,reference,device_id,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)",
                params![source_id.to_string(), self.market_id().to_string(), party_kind.as_str(), party_id.to_string(), amount.to_string(), business_date, reference, self.device_id().to_string(), now()],
            )
            .map_err(storage)?;
            Self::insert_ledger(&tx, self.market_id(), &entry, business_date)?;
            let payload = serde_json::json!({"id": source_id, "party_id": party_id, "party_kind": party_kind, "amount": amount.to_string(), "business_date": business_date, "reference": reference, "revision": 1});
            Self::audit(&tx, "opening_balance", source_id, "posted", &payload, None, self.device_id())?;
            tx.commit().map_err(storage)?;
            Ok(LedgerEntryView {
                id: entry.id,
                party_kind,
                party_id,
                source_type: entry.source_type,
                source_id,
                movement_type: entry.movement_type,
                amount: entry.amount,
                business_date: business_date.to_string(),
                created_at: now(),
                reversal_of: None,
                running_balance: Self::party_balance(conn, party_id)?,
                detail: None,
            })
        })
    }

    fn party_ledger(&self, party_id: Uuid) -> Result<Vec<LedgerEntryView>, AppError> {
        self.with_conn(|conn| {
            let mut stmt = conn
                .prepare("SELECT id,party_kind,source_type,source_id,movement_type,amount,business_date,created_at,reversal_of FROM ledger_entries WHERE party_id=?1 ORDER BY business_date,created_at,id")
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![party_id.to_string()], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, String>(3)?,
                        row.get::<_, String>(4)?,
                        row.get::<_, String>(5)?,
                        row.get::<_, String>(6)?,
                        row.get::<_, String>(7)?,
                        row.get::<_, Option<String>>(8)?,
                    ))
                })
                .map_err(storage)?;
            let mut running = Money::zero();
            let mut views = Vec::new();
            for row in rows {
                let row = row.map_err(storage)?;
                let amount = parse_money(&row.5)?;
                running = running + amount;
                views.push(LedgerEntryView {
                    id: parse_uuid(&row.0)?,
                    party_kind: PartyKind::parse(&row.1)
                        .ok_or_else(|| AppError::Storage("invalid party kind".to_string()))?,
                    party_id,
                    source_type: row.2,
                    source_id: parse_uuid(&row.3)?,
                    movement_type: row.4,
                    amount,
                    business_date: row.6,
                    created_at: row.7,
                    reversal_of: row.8.as_deref().map(parse_uuid).transpose()?,
                    running_balance: running,
                    detail: None,
                });
            }
            drop(stmt);
            Self::enrich_ledger_details(conn, &mut views)?;
            Ok(views)
        })
    }

    fn party_ledger_page(
        &self,
        party_id: Uuid,
        limit: i64,
        offset: i64,
    ) -> Result<Page<LedgerEntryView>, AppError> {
        let mut all = self.party_ledger(party_id)?;
        let total = all.len() as i64;
        all.reverse();
        let items = all
            .into_iter()
            .skip(offset.max(0) as usize)
            .take(limit.max(1) as usize)
            .collect();
        Ok(Page {
            items,
            total,
            limit,
            offset,
        })
    }

    fn party_profile(
        &self,
        party_id: Uuid,
        from: Option<&str>,
        to: Option<&str>,
        search: &str,
        limit: i64,
        offset: i64,
    ) -> Result<PartyProfile, AppError> {
        self.with_conn(|conn| {
            let party = Self::party_view(conn, party_id)?;
            let enrolled_at: String = conn
                .query_row(
                    "SELECT created_at FROM parties WHERE id=?1",
                    params![party_id.to_string()],
                    |row| row.get(0),
                )
                .map_err(storage)?;
            let pattern = like_pattern(search);
            let sum_rows = |sql: &str| -> Result<(Money, i64), AppError> {
                let mut stmt = conn.prepare(sql).map_err(storage)?;
                let rows = stmt
                    .query_map(params![party_id.to_string(), from, to], |row| {
                        row.get::<_, String>(0)
                    })
                    .map_err(storage)?;
                let mut total = Money::zero();
                let mut count = 0i64;
                for row in rows {
                    total = total + parse_money(&row.map_err(storage)?)?;
                    count += 1;
                }
                Ok((total, count))
            };
            let party_column = if party.kind == PartyKind::Farmer {
                "farmer_id"
            } else {
                "wholesaler_id"
            };
            let (sales_total, sale_count) = sum_rows(&format!(
                "SELECT total FROM transactions WHERE {party_column}=?1 AND status='posted' AND (?2 IS NULL OR business_date>=?2) AND (?3 IS NULL OR business_date<=?3)"
            ))?;
            let (payments_total, payment_count) = sum_rows(
                "SELECT amount FROM payments WHERE party_id=?1 AND status='posted' AND (?2 IS NULL OR business_date>=?2) AND (?3 IS NULL OR business_date<=?3)",
            )?;
            let (commission_total, _) = sum_rows(&format!(
                "SELECT commission_total FROM transactions WHERE {party_column}=?1 AND status='posted' AND (?2 IS NULL OR business_date>=?2) AND (?3 IS NULL OR business_date<=?3)"
            ))?;
            let (farmer_net_total, _) = sum_rows(&format!(
                "SELECT farmer_net_total FROM transactions WHERE {party_column}=?1 AND status='posted' AND (?2 IS NULL OR business_date>=?2) AND (?3 IS NULL OR business_date<=?3)"
            ))?;
            let (khajna_total, _) = sum_rows(&format!(
                "SELECT khajna_total FROM transactions WHERE {party_column}=?1 AND status='posted' AND (?2 IS NULL OR business_date>=?2) AND (?3 IS NULL OR business_date<=?3)"
            ))?;
            let (wholesaler_total, _) = sum_rows(&format!(
                "SELECT wholesaler_total FROM transactions WHERE {party_column}=?1 AND status='posted' AND (?2 IS NULL OR business_date>=?2) AND (?3 IS NULL OR business_date<=?3)"
            ))?;
            let profile_total_kg = Self::sum_weight(
                conn,
                &format!("SELECT total_kg FROM transactions WHERE {party_column}=?1 AND status='posted' AND (?2 IS NULL OR business_date>=?2) AND (?3 IS NULL OR business_date<=?3)"),
                params![party_id.to_string(), from, to],
            )?;
            let (opening_total, _) = sum_rows(
                "SELECT amount FROM opening_balances WHERE party_id=?1 AND (?2 IS NULL OR business_date>=?2) AND (?3 IS NULL OR business_date<=?3)",
            )?;
            let last_activity: Option<String> = conn
                .query_row(
                    "SELECT MAX(business_date) FROM ledger_entries WHERE party_id=?1",
                    params![party_id.to_string()],
                    |row| row.get(0),
                )
                .map_err(storage)?;

            let fetch_ids = |sql: &str| -> Result<Vec<Uuid>, AppError> {
                let mut stmt = conn.prepare(sql).map_err(storage)?;
                let rows = stmt
                    .query_map(
                        params![party_id.to_string(), from, to, pattern, limit + 1, offset],
                        |row| row.get::<_, String>(0),
                    )
                    .map_err(storage)?;
                let mut ids = Vec::new();
                for row in rows {
                    ids.push(parse_uuid(&row.map_err(storage)?)?);
                }
                Ok(ids)
            };
            let mut sale_ids = fetch_ids(&format!(
                "SELECT t.id FROM transactions t JOIN parties pf ON pf.id=t.farmer_id JOIN parties pw ON pw.id=t.wholesaler_id WHERE t.{party_column}=?1 AND (?2 IS NULL OR t.business_date>=?2) AND (?3 IS NULL OR t.business_date<=?3) AND (lower(pf.name) LIKE ?4 ESCAPE '\\' OR lower(pw.name) LIKE ?4 ESCAPE '\\' OR EXISTS (SELECT 1 FROM transaction_lines l WHERE l.transaction_id=t.id AND lower(l.item_name_snapshot) LIKE ?4 ESCAPE '\\')) ORDER BY t.business_date DESC, t.created_at DESC, t.id DESC LIMIT ?5 OFFSET ?6"
            ))?;
            let has_more_sales = sale_ids.len() as i64 > limit;
            sale_ids.truncate(limit as usize);
            let sales = sale_ids
                .into_iter()
                .map(|id| Self::sale_view(conn, id))
                .collect::<Result<Vec<_>, _>>()?;

            let mut payment_ids = fetch_ids(
                "SELECT id FROM payments WHERE party_id=?1 AND (?2 IS NULL OR business_date>=?2) AND (?3 IS NULL OR business_date<=?3) AND (lower(method) LIKE ?4 ESCAPE '\\' OR lower(direction) LIKE ?4 ESCAPE '\\' OR lower(COALESCE(reference,'')) LIKE ?4 ESCAPE '\\') ORDER BY business_date DESC, created_at DESC, id DESC LIMIT ?5 OFFSET ?6",
            )?;
            let has_more_payments = payment_ids.len() as i64 > limit;
            payment_ids.truncate(limit as usize);
            let payments = payment_ids
                .into_iter()
                .map(|id| Self::payment_view(conn, id))
                .collect::<Result<Vec<_>, _>>()?;

            let count_rows = |sql: &str| -> Result<i64, AppError> {
                conn.query_row(
                    sql,
                    params![party_id.to_string(), from, to, pattern],
                    |row| row.get(0),
                )
                .map_err(storage)
            };
            let total_sales = count_rows(&format!(
                "SELECT COUNT(*) FROM transactions t JOIN parties pf ON pf.id=t.farmer_id JOIN parties pw ON pw.id=t.wholesaler_id WHERE t.{party_column}=?1 AND (?2 IS NULL OR t.business_date>=?2) AND (?3 IS NULL OR t.business_date<=?3) AND (lower(pf.name) LIKE ?4 ESCAPE '\\' OR lower(pw.name) LIKE ?4 ESCAPE '\\' OR EXISTS (SELECT 1 FROM transaction_lines l WHERE l.transaction_id=t.id AND lower(l.item_name_snapshot) LIKE ?4 ESCAPE '\\'))"
            ))?;
            let total_payments = count_rows(
                "SELECT COUNT(*) FROM payments WHERE party_id=?1 AND (?2 IS NULL OR business_date>=?2) AND (?3 IS NULL OR business_date<=?3) AND (lower(method) LIKE ?4 ESCAPE '\\' OR lower(direction) LIKE ?4 ESCAPE '\\' OR lower(COALESCE(reference,'')) LIKE ?4 ESCAPE '\\')",
            )?;

            let mut stmt = conn
                .prepare("SELECT id,party_kind,source_type,source_id,movement_type,amount,business_date,created_at,reversal_of FROM ledger_entries WHERE party_id=?1 ORDER BY business_date,created_at,id")
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![party_id.to_string()], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, String>(3)?,
                        row.get::<_, String>(4)?,
                        row.get::<_, String>(5)?,
                        row.get::<_, String>(6)?,
                        row.get::<_, String>(7)?,
                        row.get::<_, Option<String>>(8)?,
                    ))
                })
                .map_err(storage)?;
            let mut running = Money::zero();
            let mut ledger_all = Vec::new();
            for row in rows {
                let row = row.map_err(storage)?;
                let amount = parse_money(&row.5)?;
                running = running + amount;
                ledger_all.push(LedgerEntryView {
                    id: parse_uuid(&row.0)?,
                    party_kind: PartyKind::parse(&row.1)
                        .ok_or_else(|| AppError::Storage("invalid party kind".to_string()))?,
                    party_id,
                    source_type: row.2,
                    source_id: parse_uuid(&row.3)?,
                    movement_type: row.4,
                    amount,
                    business_date: row.6,
                    created_at: row.7,
                    reversal_of: row.8.as_deref().map(parse_uuid).transpose()?,
                    running_balance: running,
                    detail: None,
                });
            }
            drop(stmt);
            Self::enrich_ledger_details(conn, &mut ledger_all)?;
            let needle = search.to_lowercase();
            let mut ledger: Vec<LedgerEntryView> = ledger_all
                .into_iter()
                .filter(|entry| {
                    from.is_none_or(|from| entry.business_date.as_str() >= from)
                        && to.is_none_or(|to| entry.business_date.as_str() <= to)
                        && (needle.is_empty()
                            || entry.movement_type.to_lowercase().contains(&needle)
                            || entry.source_type.to_lowercase().contains(&needle))
                })
                .collect();
            ledger.reverse();
            let total_ledger = ledger.len() as i64;
            let has_more_ledger = ledger.len() as i64 > offset + limit;
            let ledger: Vec<LedgerEntryView> = ledger
                .into_iter()
                .skip(offset as usize)
                .take(limit as usize)
                .collect();

            let mut stmt = conn
                .prepare(&format!(
                    "SELECT l.item_name_snapshot,l.unit_name_snapshot,l.quantity,l.line_total,l.transaction_id,l.total_kg,l.commission_amount,t.commission_total,t.commission_basis FROM transaction_lines l JOIN transactions t ON t.id=l.transaction_id WHERE t.{party_column}=?1 AND t.status='posted' AND (?2 IS NULL OR t.business_date>=?2) AND (?3 IS NULL OR t.business_date<=?3) ORDER BY t.business_date,t.created_at,t.id,l.rowid"
                ))
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![party_id.to_string(), from, to], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, String>(3)?,
                        row.get::<_, String>(4)?,
                        row.get::<_, String>(5)?,
                        row.get::<_, String>(6)?,
                        row.get::<_, String>(7)?,
                        row.get::<_, Option<String>>(8)?,
                    ))
                })
                .map_err(storage)?;
            let mut collected = Vec::new();
            for row in rows {
                collected.push(row.map_err(storage)?);
            }
            drop(stmt);
            let item_summary = Self::group_item_activity(collected)?;

            let price_rules = if party.kind == PartyKind::Wholesaler {
                let mut stmt = conn
                    .prepare("SELECT i.name,u.name,r.price,r.wholesaler_id FROM price_rules r JOIN items i ON i.id=r.item_id JOIN units u ON u.id=r.unit_id WHERE r.wholesaler_id IS NULL OR r.wholesaler_id=?1 ORDER BY r.wholesaler_id IS NULL, i.name, u.name")
                    .map_err(storage)?;
                let rows = stmt
                    .query_map(params![party_id.to_string()], |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                            row.get::<_, Option<String>>(3)?,
                        ))
                    })
                    .map_err(storage)?;
                let mut rules = Vec::new();
                for row in rows {
                    let row = row.map_err(storage)?;
                    rules.push(ProfilePriceRule {
                        item_name: row.0,
                        unit_name: row.1,
                        price: parse_money(&row.2)?,
                        wholesaler_specific: row.3.is_some(),
                    });
                }
                rules
            } else {
                Vec::new()
            };

            Ok(PartyProfile {
                totals: ProfileTotals {
                    sales_total,
                    commission_total,
                    farmer_net_total,
                    khajna_total,
                    wholesaler_total,
                    total_kg: profile_total_kg,
                    payments_total,
                    opening_total,
                    current_balance: party.balance,
                    sale_count,
                    payment_count,
                    last_activity,
                },
                party,
                enrolled_at,
                sales,
                payments,
                ledger,
                item_summary,
                price_rules,
                has_more_sales,
                has_more_payments,
                has_more_ledger,
                total_sales,
                total_payments,
                total_ledger,
            })
        })
    }

    fn dashboard(&self, business_date: &str) -> Result<Dashboard, AppError> {
        self.with_conn(|conn| {
            let sum = |sql: &str| -> Result<Money, AppError> {
                let mut stmt = conn.prepare(sql).map_err(storage)?;
                let rows = stmt
                    .query_map(params![business_date], |row| row.get::<_, String>(0))
                    .map_err(storage)?;
                let mut total = Money::zero();
                for row in rows {
                    total = total + parse_money(&row.map_err(storage)?)?;
                }
                Ok(total)
            };
            let turnover = sum("SELECT total FROM transactions WHERE business_date=?1 AND status='posted'")?;
            let received = sum("SELECT amount FROM payments WHERE business_date=?1 AND status='posted' AND direction='received_from_wholesaler'")?;
            let paid = sum("SELECT amount FROM payments WHERE business_date=?1 AND status='posted' AND direction='paid_to_farmer'")?;
            let balance_for = |kind: &str| -> Result<Money, AppError> {
                let mut stmt = conn
                    .prepare("SELECT amount FROM ledger_entries WHERE party_kind=?1")
                    .map_err(storage)?;
                let rows = stmt
                    .query_map(params![kind], |row| row.get::<_, String>(0))
                    .map_err(storage)?;
                let mut total = Money::zero();
                for row in rows {
                    total = total + parse_money(&row.map_err(storage)?)?;
                }
                Ok(total)
            };
            let sale_count: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM transactions WHERE business_date=?1 AND status='posted'",
                    params![business_date],
                    |row| row.get(0),
                )
                .map_err(storage)?;
            let commission_total = sum("SELECT commission_total FROM transactions WHERE business_date=?1 AND status='posted'")?;
            let khajna_total = sum("SELECT khajna_total FROM transactions WHERE business_date=?1 AND status='posted'")?;
            let total_kg = Self::sum_weight(conn, "SELECT total_kg FROM transactions WHERE business_date=?1 AND status='posted'", params![business_date])?;
            let expenses_total = sum("SELECT amount FROM operator_entries WHERE business_date=?1 AND status='posted' AND kind='expense'")?;
            let other_income_total = sum("SELECT amount FROM operator_entries WHERE business_date=?1 AND status='posted' AND kind='other_income'")?;
            Ok(Dashboard {
                business_date: business_date.to_string(),
                turnover,
                received,
                paid,
                farmer_payable: balance_for("farmer")?,
                wholesaler_outstanding: balance_for("wholesaler")?,
                sale_count,
                total_kg,
                commission_total,
                khajna_total,
                expenses_total,
                other_income_total,
                net_profit: commission_total + other_income_total - expenses_total,
            })
        })
    }

    fn due_follow_up(&self, as_of: &str) -> Result<DueFollowUp, AppError> {
        self.with_conn(|conn| {
            let as_of_date = chrono::NaiveDate::parse_from_str(as_of, "%Y-%m-%d")
                .map_err(|_| AppError::Validation("invalid date".to_string()))?;

            #[derive(Clone)]
            struct PartyRow {
                id: String,
                code: String,
                kind: String,
                name: String,
                phone: Option<String>,
                active: bool,
                has_photo: bool,
            }

            let parties = {
                let mut stmt = conn
                    .prepare(
                        "SELECT id,code,kind,name,phone,active,EXISTS(SELECT 1 FROM party_photos WHERE party_id=parties.id) FROM parties WHERE merged_into_id IS NULL ORDER BY kind,name,code",
                    )
                    .map_err(storage)?;
                let rows = stmt
                    .query_map([], |row| {
                        Ok(PartyRow {
                            id: row.get(0)?,
                            code: row.get(1)?,
                            kind: row.get(2)?,
                            name: row.get(3)?,
                            phone: row.get(4)?,
                            active: row.get::<_, i64>(5)? != 0,
                            has_photo: row.get::<_, i64>(6)? != 0,
                        })
                    })
                    .map_err(storage)?;
                let mut parties = Vec::new();
                for row in rows {
                    parties.push(row.map_err(storage)?);
                }
                parties
            };

            let mut entries_by_party: std::collections::BTreeMap<String, Vec<(String, Decimal)>> =
                std::collections::BTreeMap::new();
            let mut last_activity_by_party: std::collections::BTreeMap<String, String> =
                std::collections::BTreeMap::new();
            {
                let mut stmt = conn
                    .prepare(
                        "SELECT party_id,business_date,amount FROM ledger_entries ORDER BY party_id,business_date,created_at,id",
                    )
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
                for row in rows {
                    let (party_id, business_date, amount) = row.map_err(storage)?;
                    let amount = Decimal::from_str(&amount).map_err(storage)?;
                    last_activity_by_party
                        .entry(party_id.clone())
                        .and_modify(|current| {
                            if business_date > *current {
                                *current = business_date.clone();
                            }
                        })
                        .or_insert_with(|| business_date.clone());
                    entries_by_party
                        .entry(party_id)
                        .or_default()
                        .push((business_date, amount));
                }
            }

            let mut last_payment_by_party: std::collections::BTreeMap<String, String> =
                std::collections::BTreeMap::new();
            {
                let mut stmt = conn
                    .prepare(
                        "SELECT party_id,MAX(business_date) FROM payments WHERE status='posted' GROUP BY party_id",
                    )
                    .map_err(storage)?;
                let rows = stmt
                    .query_map([], |row| {
                        Ok((row.get::<_, String>(0)?, row.get::<_, Option<String>>(1)?))
                    })
                    .map_err(storage)?;
                for row in rows {
                    let (party_id, business_date) = row.map_err(storage)?;
                    if let Some(business_date) = business_date {
                        last_payment_by_party.insert(party_id, business_date);
                    }
                }
            }

            let mut entries = Vec::new();
            let mut farmer_due_total = Money::zero();
            let mut wholesaler_due_total = Money::zero();
            let mut farmer_due_count = 0_i64;
            let mut wholesaler_due_count = 0_i64;
            let mut farmer_advance_total = Money::zero();
            let mut wholesaler_advance_total = Money::zero();
            let mut farmer_advance_count = 0_i64;
            let mut wholesaler_advance_count = 0_i64;

            for party in parties {
                let movements = entries_by_party
                    .get(&party.id)
                    .cloned()
                    .unwrap_or_default();
                let balance_decimal = movements
                    .iter()
                    .fold(Decimal::ZERO, |total, (_, amount)| total + *amount);
                if balance_decimal <= Decimal::ZERO {
                    if balance_decimal < Decimal::ZERO {
                        let advance = Money::new(-balance_decimal);
                        match PartyKind::parse(&party.kind) {
                            Some(PartyKind::Farmer) => {
                                farmer_advance_total = farmer_advance_total + advance;
                                farmer_advance_count += 1;
                            }
                            Some(PartyKind::Wholesaler) => {
                                wholesaler_advance_total = wholesaler_advance_total + advance;
                                wholesaler_advance_count += 1;
                            }
                            None => {
                                return Err(AppError::Storage(
                                    "invalid stored party kind".to_string(),
                                ));
                            }
                        }
                    }
                    continue;
                }

                // FIFO ageing: a payment or receipt clears the oldest due
                // first. An advance is kept as credit and offsets the next
                // sale or old-due entry. This is read-only reporting; the
                // ledger itself is never rewritten.
                let mut lots: std::collections::VecDeque<(String, Decimal)> =
                    std::collections::VecDeque::new();
                let mut advance = Decimal::ZERO;
                for (business_date, amount) in movements {
                    if amount > Decimal::ZERO {
                        let mut remaining = amount;
                        if advance > Decimal::ZERO {
                            let used = advance.min(remaining);
                            advance -= used;
                            remaining -= used;
                        }
                        if remaining > Decimal::ZERO {
                            lots.push_back((business_date, remaining));
                        }
                    } else if amount < Decimal::ZERO {
                        let mut remaining = -amount;
                        while remaining > Decimal::ZERO {
                            let Some((_, lot_amount)) = lots.front_mut() else {
                                break;
                            };
                            let used = (*lot_amount).min(remaining);
                            *lot_amount -= used;
                            remaining -= used;
                            if *lot_amount <= Decimal::ZERO {
                                lots.pop_front();
                            }
                        }
                        if remaining > Decimal::ZERO {
                            advance += remaining;
                        }
                    }
                }

                let Some((oldest_due_date, _)) = lots.front().cloned() else {
                    continue;
                };
                let oldest_date =
                    chrono::NaiveDate::parse_from_str(&oldest_due_date, "%Y-%m-%d")
                        .map_err(|_| AppError::Storage("invalid stored business date".to_string()))?;
                let age_days = (as_of_date - oldest_date).num_days().max(0);
                let balance = Money::new(balance_decimal);
                let party_kind = PartyKind::parse(&party.kind)
                    .ok_or_else(|| AppError::Storage("invalid stored party kind".to_string()))?;
                match party_kind {
                    PartyKind::Farmer => {
                        farmer_due_total = farmer_due_total + balance;
                        farmer_due_count += 1;
                    }
                    PartyKind::Wholesaler => {
                        wholesaler_due_total = wholesaler_due_total + balance;
                        wholesaler_due_count += 1;
                    }
                }
                entries.push(DueFollowUpEntry {
                    party_id: parse_uuid(&party.id)?,
                    party_code: party.code,
                    party_kind,
                    party_name: party.name,
                    phone: party.phone,
                    active: party.active,
                    balance,
                    due_amount: balance,
                    oldest_due_date,
                    age_days,
                    last_activity_date: last_activity_by_party.get(&party.id).cloned(),
                    last_payment_date: last_payment_by_party.get(&party.id).cloned(),
                    has_photo: party.has_photo,
                });
            }

            entries.sort_by(|left, right| {
                right
                    .age_days
                    .cmp(&left.age_days)
                    .then_with(|| right.due_amount.cmp(&left.due_amount))
                    .then_with(|| left.party_name.cmp(&right.party_name))
            });

            Ok(DueFollowUp {
                as_of: as_of.to_string(),
                farmer_due_total,
                wholesaler_due_total,
                farmer_due_count,
                wholesaler_due_count,
                farmer_advance_total,
                wholesaler_advance_total,
                farmer_advance_count,
                wholesaler_advance_count,
                entries,
            })
        })
    }

    fn day_close(&self, business_date: &str) -> Result<DayClose, AppError> {
        let dashboard = self.dashboard(business_date)?;
        let due_follow_up = self.due_follow_up(business_date)?;
        let mut top_items = self.item_activity(business_date, business_date)?;
        top_items.sort_by(|left, right| {
            right
                .total
                .cmp(&left.total)
                .then_with(|| left.item_name.cmp(&right.item_name))
                .then_with(|| left.unit_name.cmp(&right.unit_name))
        });
        top_items.truncate(5);

        self.with_conn(|conn| {
            let count = |sql: &str| -> Result<i64, AppError> {
                conn.query_row(sql, params![business_date], |row| row.get(0))
                    .map_err(storage)
            };
            let cancelled_sale_count = count(
                "SELECT COUNT(*) FROM transactions WHERE business_date=?1 AND status='voided'",
            )?;
            let farmer_payment_count = count(
                "SELECT COUNT(*) FROM payments WHERE business_date=?1 AND status='posted' AND direction='paid_to_farmer'",
            )?;
            let wholesaler_receipt_count = count(
                "SELECT COUNT(*) FROM payments WHERE business_date=?1 AND status='posted' AND direction='received_from_wholesaler'",
            )?;
            let cancelled_payment_count = count(
                "SELECT COUNT(*) FROM payments WHERE business_date=?1 AND status='voided'",
            )?;
            let last_backup_at: Option<String> = conn
                .query_row(
                    "SELECT value FROM app_settings WHERE key='last_backup_at'",
                    [],
                    |row| row.get(0),
                )
                .optional()
                .map_err(storage)?;
            let backup_age_days = last_backup_at.as_deref().and_then(|value| {
                let date_text = value.get(0..10)?;
                let backup_date = chrono::NaiveDate::parse_from_str(date_text, "%Y-%m-%d").ok()?;
                let today = chrono::Local::now().date_naive();
                Some((today - backup_date).num_days().max(0))
            });
            let backup_status = match backup_age_days {
                None => "missing",
                Some(days) if days <= 1 => "recent",
                Some(_) => "old",
            }
            .to_string();

            let (khajna_charged, khajna_collected, khajna_paid_out, charged_cum, paid_cum, _collected_cum) =
                Self::khajna_totals(conn, business_date, business_date)?;
            Ok(DayClose {
                business_date: business_date.to_string(),
                turnover: dashboard.turnover,
                received: dashboard.received,
                paid: dashboard.paid,
                farmer_payable: dashboard.farmer_payable,
                wholesaler_outstanding: dashboard.wholesaler_outstanding,
                sale_count: dashboard.sale_count,
                cancelled_sale_count,
                farmer_payment_count,
                wholesaler_receipt_count,
                cancelled_payment_count,
                top_items,
                total_kg: dashboard.total_kg,
                commission_total: dashboard.commission_total,
                khajna_charged,
                khajna_collected,
                khajna_paid_out,
                khajna_owed: charged_cum - paid_cum,
                expenses_total: dashboard.expenses_total,
                other_income_total: dashboard.other_income_total,
                net_profit: dashboard.net_profit,
                due_follow_up,
                last_backup_at,
                backup_age_days,
                backup_status,
            })
        })
    }

    fn item_activity(&self, from: &str, to: &str) -> Result<Vec<ItemActivity>, AppError> {
        self.with_conn(|conn| Self::item_activity_conn(conn, from, to))
    }

    fn price_history(&self, item_id: Uuid, from: &str, to: &str) -> Result<PriceHistory, AppError> {
        self.with_conn(|conn| Self::price_history_conn(conn, item_id, from, to))
    }

    fn auth_status(&self) -> Result<AuthStatus, AppError> {
        self.auth_status_impl()
    }
    fn complete_setup(&self, input: SetupInput) -> Result<SetupResult, AppError> {
        self.complete_setup_impl(input)
    }
    fn create_credentials(&self, username: &str, password: &str) -> Result<SetupResult, AppError> {
        self.create_credentials_impl(username, password)
    }
    fn login(
        &self,
        username: &str,
        password: &str,
        stay_signed_in: bool,
    ) -> Result<bazar_application::LoginResult, AppError> {
        self.login_impl(username, password, stay_signed_in)
    }
    fn resume_session(&self, token: &str) -> Result<Option<AuthStatus>, AppError> {
        self.resume_session_impl(token)
    }
    fn revoke_session(&self, token: &str) -> Result<(), AppError> {
        self.revoke_session_impl(token)
    }
    fn revoke_all_sessions(&self) -> Result<(), AppError> {
        self.revoke_all_sessions_impl()
    }
    fn reset_password_with_recovery(
        &self,
        username: &str,
        recovery_code: &str,
        new_password: &str,
    ) -> Result<SetupResult, AppError> {
        self.reset_password_impl(username, recovery_code, new_password)
    }
    fn change_password(&self, current_password: &str, new_password: &str) -> Result<(), AppError> {
        self.change_password_impl(current_password, new_password)
    }
    fn update_store_profile(&self, profile: StoreProfile) -> Result<AuthStatus, AppError> {
        self.update_store_profile_impl(profile)
    }
    fn set_auto_lock_minutes(&self, minutes: i64) -> Result<AuthStatus, AppError> {
        self.set_auto_lock_impl(minutes)
    }

    fn diagnostics(&self) -> Result<Diagnostics, AppError> {
        self.with_conn(|conn| {
            let integrity: String = conn
                .query_row("PRAGMA quick_check", [], |row| row.get(0))
                .map_err(storage)?;
            let schema_version: i64 = conn
                .query_row("PRAGMA user_version", [], |row| row.get(0))
                .map_err(storage)?;
            let setting = |key: &str| -> Result<Option<String>, AppError> {
                conn.query_row(
                    "SELECT value FROM app_settings WHERE key=?1",
                    params![key],
                    |row| row.get(0),
                )
                .optional()
                .map_err(storage)
            };
            Ok(Diagnostics {
                database_healthy: integrity == "ok",
                schema_version,
                last_backup_at: setting("last_backup_at")?,
                app_version: env!("CARGO_PKG_VERSION").to_string(),
                database_path: self.path.as_ref().map(|path| path.display().to_string()),
                market_id: self.market_id(),
                device_id: self.device_id(),
            })
        })
    }

    fn export_sales_csv(&self, from: &str, to: &str) -> Result<String, AppError> {
        self.with_conn(|conn| {
            let mut stmt = conn
                .prepare(
                    "SELECT t.business_date,t.created_at,pf.name,pw.name,l.item_name_snapshot,l.quantity,l.unit_name_snapshot,l.unit_price,l.line_total,t.total,t.status,COALESCE(t.note,''),l.total_kg,t.total_kg,t.commission_total,t.farmer_net_total,t.khajna_total,t.wholesaler_total,COALESCE(t.khajna_recipient_name,''),t.commission_mode,COALESCE(t.commission_basis,''),COALESCE(t.commission_rate,''),t.commission_source,l.commission_amount FROM transactions t JOIN parties pf ON pf.id=t.farmer_id JOIN parties pw ON pw.id=t.wholesaler_id JOIN transaction_lines l ON l.transaction_id=t.id WHERE t.business_date BETWEEN ?1 AND ?2 ORDER BY t.business_date,t.created_at,t.id,l.id",
                )
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![from, to], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, String>(3)?,
                        row.get::<_, String>(4)?,
                        row.get::<_, String>(5)?,
                        row.get::<_, String>(6)?,
                        row.get::<_, String>(7)?,
                        row.get::<_, String>(8)?,
                        row.get::<_, String>(9)?,
                        row.get::<_, String>(10)?,
                        row.get::<_, String>(11)?,
                        row.get::<_, String>(12)?,
                        row.get::<_, String>(13)?,
                        row.get::<_, String>(14)?,
                        row.get::<_, String>(15)?,
                        row.get::<_, String>(16)?,
                        row.get::<_, String>(17)?,
                        row.get::<_, String>(18)?,
                        row.get::<_, String>(19)?,
                        row.get::<_, String>(20)?,
                        row.get::<_, String>(21)?,
                        row.get::<_, String>(22)?,
                        row.get::<_, String>(23)?,
                    ))
                })
                .map_err(storage)?;
            let escape = |value: &str| {
                let guarded = if value
                    .trim_start()
                    .starts_with(['=', '+', '-', '@', '\t', '\r'])
                {
                    format!("'{value}")
                } else {
                    value.to_string()
                };
                format!("\"{}\"", guarded.replace('"', "\"\""))
            };
            let mut csv = String::from(
                "\u{feff}business_date,created_at,farmer,wholesaler,item,quantity,unit,unit_price,line_total,transaction_total,status,note,line_total_kg,total_kg,commission_total,farmer_net_total,khajna_total,wholesaler_total,khajna_recipient,commission_mode,commission_basis,commission_rate,commission_source,line_commission_amount\n",
            );
            for row in rows {
                let row = row.map_err(storage)?;
                let fields = [row.0, row.1, row.2, row.3, row.4, row.5, row.6, row.7, row.8, row.9, row.10, row.11, row.12, row.13, row.14, row.15, row.16, row.17, row.18, row.19, row.20, row.21, row.22, row.23];
                csv.push_str(&fields.iter().map(|field| escape(field)).collect::<Vec<_>>().join(","));
                csv.push('\n');
            }
            Ok(csv)
        })
    }
}
