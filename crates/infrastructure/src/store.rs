use crate::schema::{MIGRATION_V1, MIGRATION_V2, SCHEMA_VERSION};
use bazar_application::{
    AppError, Dashboard, Diagnostics, ItemActivity, ItemView, LedgerEntryView, PartyView,
    PaymentView, PriceRuleView, SaleLineView, SaleView, Store, UnitView,
};
use bazar_contracts::{SyncEvent, PAYLOAD_VERSION};
use bazar_domain::{
    opening_balance_entry, payment_entry, reverse_entry, sale_entries, LedgerEntry, Money, Party,
    PartyKind, Payment, PaymentDirection, PriceRule, Quantity, RecordStatus, Sale,
};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use rust_decimal::Decimal;
use std::path::{Path, PathBuf};
use std::str::FromStr;
use std::sync::Mutex;
use uuid::Uuid;

pub struct SqliteStore {
    pub(crate) conn: Mutex<Option<Connection>>,
    pub(crate) path: Option<PathBuf>,
    market_id: Uuid,
    device_id: Uuid,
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

pub(crate) fn parse_uuid(value: &str) -> Result<Uuid, AppError> {
    Uuid::parse_str(value).map_err(storage)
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
            market_id,
            device_id,
        })
    }

    pub fn in_memory() -> Result<Self, AppError> {
        let mut conn = Connection::open_in_memory().map_err(storage)?;
        Self::configure(&conn)?;
        let (market_id, device_id) = Self::migrate(&mut conn, None)?;
        Ok(Self {
            conn: Mutex::new(Some(conn)),
            path: None,
            market_id,
            device_id,
        })
    }

    fn configure(conn: &Connection) -> Result<(), AppError> {
        conn.execute_batch(
            "PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;",
        )
        .map_err(storage)
    }

    fn migrate(conn: &mut Connection, path: Option<&Path>) -> Result<(Uuid, Uuid), AppError> {
        let current: i64 = conn
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .map_err(storage)?;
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
            tx.execute_batch(&format!("PRAGMA user_version={SCHEMA_VERSION};"))
                .map_err(storage)?;
            tx.commit().map_err(storage)?;
        }
        Self::seed(conn)
    }

    fn seed(conn: &mut Connection) -> Result<(Uuid, Uuid), AppError> {
        let existing: Option<(String, String)> = conn
            .query_row(
                "SELECT m.id, d.id FROM markets m JOIN devices d ON d.market_id=m.id LIMIT 1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()
            .map_err(storage)?;
        if let Some((market, device)) = existing {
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
                "INSERT INTO units(id,market_id,name,symbol,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?5)",
                params![unit_id.to_string(), market_id.to_string(), name, symbol, ts],
            )
            .map_err(storage)?;
        }
        tx.execute(
            "INSERT OR IGNORE INTO sync_checkpoints(id,pull_checkpoint) VALUES(1,0)",
            [],
        )
        .map_err(storage)?;
        tx.commit().map_err(storage)?;
        Ok((market_id, device_id))
    }

    pub fn market_id(&self) -> Uuid {
        self.market_id
    }
    pub fn device_id(&self) -> Uuid {
        self.device_id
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
                "SELECT kind,name,phone,address,active,revision FROM parties WHERE id=?1",
                params![id.to_string()],
                |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, Option<String>>(2)?,
                        row.get::<_, Option<String>>(3)?,
                        row.get::<_, i64>(4)?,
                        row.get::<_, i64>(5)?,
                    ))
                },
            )
            .optional()
            .map_err(storage)?
            .ok_or_else(|| AppError::NotFound(format!("party {id}")))?;
        Ok(PartyView {
            id,
            kind: PartyKind::parse(&row.0)
                .ok_or_else(|| AppError::Storage("invalid party kind".to_string()))?,
            name: row.1,
            phone: row.2,
            address: row.3,
            active: row.4 != 0,
            balance: Self::party_balance(conn, id)?,
            revision: row.5,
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

    #[allow(clippy::too_many_arguments)]
    pub(crate) fn enqueue(
        tx: &Transaction<'_>,
        market_id: Uuid,
        device_id: Uuid,
        entity_type: &str,
        entity_id: Uuid,
        event_type: &str,
        revision: i64,
        payload: serde_json::Value,
    ) -> Result<SyncEvent, AppError> {
        let event = SyncEvent {
            event_id: Uuid::new_v4(),
            entity_type: entity_type.to_string(),
            entity_id,
            market_id,
            device_id,
            event_type: event_type.to_string(),
            revision,
            payload_version: PAYLOAD_VERSION,
            payload,
            created_at: now(),
            idempotency_key: format!("{entity_type}:{entity_id}:{revision}:{event_type}"),
        };
        tx.execute(
            "INSERT INTO sync_outbox(event_id,entity_type,entity_id,market_id,device_id,event_type,revision,payload_version,payload_json,idempotency_key,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)",
            params![
                event.event_id.to_string(),
                event.entity_type,
                event.entity_id.to_string(),
                market_id.to_string(),
                device_id.to_string(),
                event.event_type,
                revision,
                PAYLOAD_VERSION,
                serde_json::to_string(&event).map_err(storage)?,
                event.idempotency_key,
                event.created_at
            ],
        )
        .map_err(storage)?;
        Ok(event)
    }

    fn sale_view(conn: &Connection, id: Uuid) -> Result<SaleView, AppError> {
        let row = conn
            .query_row(
                "SELECT t.farmer_id, pf.name, t.wholesaler_id, pw.name, t.business_date, t.created_at, t.total, t.status, t.revision FROM transactions t JOIN parties pf ON pf.id=t.farmer_id JOIN parties pw ON pw.id=t.wholesaler_id WHERE t.id=?1",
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
                    ))
                },
            )
            .optional()
            .map_err(storage)?
            .ok_or_else(|| AppError::NotFound(format!("sale {id}")))?;
        let mut stmt = conn
            .prepare("SELECT id,item_id,item_name_snapshot,unit_id,unit_name_snapshot,quantity,unit_price,line_total FROM transaction_lines WHERE transaction_id=?1")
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
            });
        }
        Ok(SaleView {
            id,
            farmer_id: parse_uuid(&row.0)?,
            farmer_name: row.1,
            wholesaler_id: parse_uuid(&row.2)?,
            wholesaler_name: row.3,
            business_date: row.4,
            created_at: row.5,
            total: parse_money(&row.6)?,
            status: if row.7 == "voided" {
                RecordStatus::Voided
            } else {
                RecordStatus::Posted
            },
            revision: row.8,
            lines,
        })
    }

    fn payment_view(conn: &Connection, id: Uuid) -> Result<PaymentView, AppError> {
        let row = conn
            .query_row(
                "SELECT p.party_kind,p.party_id,pt.name,p.direction,p.amount,p.method,p.business_date,p.created_at,p.status,p.revision FROM payments p JOIN parties pt ON pt.id=p.party_id WHERE p.id=?1",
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
                        row.get::<_, String>(8)?,
                        row.get::<_, i64>(9)?,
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
            direction: if row.3 == "paid_to_farmer" {
                PaymentDirection::PaidToFarmer
            } else {
                PaymentDirection::ReceivedFromWholesaler
            },
            amount: parse_money(&row.4)?,
            method: row.5,
            business_date: row.6,
            created_at: row.7,
            status: if row.8 == "voided" {
                RecordStatus::Voided
            } else {
                RecordStatus::Posted
            },
            revision: row.9,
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
}

impl Store for SqliteStore {
    fn create_party(&self, party: Party) -> Result<PartyView, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            let ts = now();
            tx.execute(
                "INSERT INTO parties(id,market_id,kind,name,phone,address,active,revision,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,1,1,?7,?7)",
                params![party.id.to_string(), self.market_id.to_string(), party.kind.as_str(), party.name, party.phone, party.address, ts],
            )
            .map_err(storage)?;
            let payload = serde_json::to_value(&party).map_err(storage)?;
            Self::audit(&tx, "party", party.id, "created", &payload, None, self.device_id)?;
            Self::enqueue(&tx, self.market_id, self.device_id, "party", party.id, "party_created", 1, payload)?;
            tx.commit().map_err(storage)?;
            Self::party_view(conn, party.id)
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
                    "UPDATE parties SET name=?1,phone=?2,address=?3,active=?4,revision=revision+1,updated_at=?5 WHERE id=?6",
                    params![name, phone, address, i64::from(active), now(), id.to_string()],
                )
                .map_err(storage)?;
            if changed == 0 {
                return Err(AppError::NotFound(format!("party {id}")));
            }
            let (kind, revision): (String, i64) = tx
                .query_row("SELECT kind,revision FROM parties WHERE id=?1", params![id.to_string()], |row| Ok((row.get(0)?, row.get(1)?)))
                .map_err(storage)?;
            let payload = serde_json::json!({"id": id, "kind": kind, "name": name, "phone": phone, "address": address, "active": active, "revision": revision});
            Self::audit(&tx, "party", id, "updated", &payload, None, self.device_id)?;
            Self::enqueue(&tx, self.market_id, self.device_id, "party", id, "party_updated", revision, payload)?;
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
            let pattern = format!("%{}%", search.to_lowercase());
            let mut stmt = conn
                .prepare("SELECT id FROM parties WHERE (?1 IS NULL OR kind=?1) AND lower(name) LIKE ?2 ORDER BY active DESC, name")
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![kind.map(|k| k.as_str()), pattern], |row| row.get::<_, String>(0))
                .map_err(storage)?;
            let mut ids = Vec::new();
            for row in rows {
                ids.push(parse_uuid(&row.map_err(storage)?)?);
            }
            drop(stmt);
            ids.into_iter().map(|id| Self::party_view(conn, id)).collect()
        })
    }

    fn get_party(&self, id: Uuid) -> Result<PartyView, AppError> {
        self.with_conn(|conn| Self::party_view(conn, id))
    }

    fn create_item(&self, name: &str) -> Result<ItemView, AppError> {
        self.with_conn(|conn| {
            let id = Uuid::new_v4();
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "INSERT INTO items(id,market_id,name,created_at,updated_at) VALUES(?1,?2,?3,?4,?4)",
                params![id.to_string(), self.market_id.to_string(), name, now()],
            )
            .map_err(storage)?;
            let payload = serde_json::json!({"id": id, "name": name, "revision": 1});
            Self::audit(&tx, "item", id, "created", &payload, None, self.device_id)?;
            Self::enqueue(
                &tx,
                self.market_id,
                self.device_id,
                "item",
                id,
                "item_created",
                1,
                payload,
            )?;
            tx.commit().map_err(storage)?;
            Ok(ItemView {
                id,
                name: name.to_string(),
                active: true,
                revision: 1,
            })
        })
    }

    fn list_items(&self, search: &str) -> Result<Vec<ItemView>, AppError> {
        self.with_conn(|conn| {
            let pattern = format!("%{}%", search.to_lowercase());
            let mut stmt = conn
                .prepare("SELECT id,name,active,revision FROM items WHERE lower(name) LIKE ?1 ORDER BY active DESC,name")
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![pattern], |row| {
                    Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?, row.get::<_, i64>(2)?, row.get::<_, i64>(3)?))
                })
                .map_err(storage)?;
            let mut items = Vec::new();
            for row in rows {
                let row = row.map_err(storage)?;
                items.push(ItemView { id: parse_uuid(&row.0)?, name: row.1, active: row.2 != 0, revision: row.3 });
            }
            Ok(items)
        })
    }

    fn create_unit(&self, name: &str, symbol: &str) -> Result<UnitView, AppError> {
        self.with_conn(|conn| {
            let id = Uuid::new_v4();
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "INSERT INTO units(id,market_id,name,symbol,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?5)",
                params![id.to_string(), self.market_id.to_string(), name, symbol, now()],
            )
            .map_err(storage)?;
            let payload = serde_json::json!({"id": id, "name": name, "symbol": symbol, "revision": 1});
            Self::audit(&tx, "unit", id, "created", &payload, None, self.device_id)?;
            Self::enqueue(&tx, self.market_id, self.device_id, "unit", id, "unit_created", 1, payload)?;
            tx.commit().map_err(storage)?;
            Ok(UnitView { id, name: name.to_string(), symbol: symbol.to_string(), active: true })
        })
    }

    fn list_units(&self) -> Result<Vec<UnitView>, AppError> {
        self.with_conn(|conn| {
            let mut stmt = conn
                .prepare("SELECT id,name,symbol,active FROM units ORDER BY name")
                .map_err(storage)?;
            let rows = stmt
                .query_map([], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, i64>(3)?,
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
                });
            }
            Ok(units)
        })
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
                        params![id.to_string(), self.market_id.to_string(), item_id.to_string(), unit_id.to_string(), wholesaler_id.map(|value| value.to_string()), price.to_string(), now()],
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
            Self::audit(&tx, "price_rule", id, "set", &payload, None, self.device_id)?;
            Self::enqueue(&tx, self.market_id, self.device_id, "price_rule", id, "price_rule_set", revision, payload)?;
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
                "INSERT INTO transactions(id,market_id,business_date,farmer_id,wholesaler_id,total,status,note,revision,device_id,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,'posted',?7,1,?8,?9,?9)",
                params![sale.id.to_string(), self.market_id.to_string(), business_date, sale.farmer_id.to_string(), sale.wholesaler_id.to_string(), sale.total.to_string(), note, self.device_id.to_string(), ts],
            )
            .map_err(storage)?;
            for line in &sale.lines {
                tx.execute(
                    "INSERT INTO transaction_lines(id,transaction_id,item_id,item_name_snapshot,unit_id,unit_name_snapshot,quantity,unit_price,line_total) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)",
                    params![line.id.to_string(), sale.id.to_string(), line.item_id.to_string(), line.item_name_snapshot, line.unit_id.to_string(), line.unit_name_snapshot, line.quantity.to_string(), line.unit_price.to_string(), line.line_total.to_string()],
                )
                .map_err(storage)?;
                tx.execute(
                    "INSERT OR IGNORE INTO item_units(item_id,unit_id) VALUES(?1,?2)",
                    params![line.item_id.to_string(), line.unit_id.to_string()],
                )
                .map_err(storage)?;
            }
            for entry in sale_entries(&sale) {
                Self::insert_ledger(&tx, self.market_id, &entry, business_date)?;
            }
            let payload = serde_json::to_value(&sale).map_err(storage)?;
            Self::audit(&tx, "sale", sale.id, "posted", &payload, None, self.device_id)?;
            let event_payload = serde_json::json!({"sale": payload, "business_date": business_date, "note": note});
            Self::enqueue(&tx, self.market_id, self.device_id, "sale", sale.id, "sale_posted", 1, event_payload)?;
            tx.commit().map_err(storage)?;
            Self::sale_view(conn, sale.id)
        })
    }

    fn list_sales(
        &self,
        business_date: Option<&str>,
        search: &str,
        limit: i64,
    ) -> Result<Vec<SaleView>, AppError> {
        self.with_conn(|conn| {
            let pattern = format!("%{}%", search.to_lowercase());
            let mut stmt = conn
                .prepare(
                    "SELECT t.id FROM transactions t JOIN parties pf ON pf.id=t.farmer_id JOIN parties pw ON pw.id=t.wholesaler_id WHERE (?1 IS NULL OR t.business_date=?1) AND (lower(pf.name) LIKE ?2 OR lower(pw.name) LIKE ?2 OR EXISTS (SELECT 1 FROM transaction_lines l WHERE l.transaction_id=t.id AND lower(l.item_name_snapshot) LIKE ?2)) ORDER BY t.created_at DESC LIMIT ?3",
                )
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![business_date, pattern, limit], |row| row.get::<_, String>(0))
                .map_err(storage)?;
            let mut ids = Vec::new();
            for row in rows {
                ids.push(parse_uuid(&row.map_err(storage)?)?);
            }
            drop(stmt);
            ids.into_iter().map(|id| Self::sale_view(conn, id)).collect()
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
                Self::insert_ledger(&tx, self.market_id, &reversal, &business_date)?;
            }
            let payload = serde_json::json!({"id": id, "status": "voided", "reason": reason, "revision": revision});
            Self::audit(&tx, "sale", id, "voided", &payload, Some(reason), self.device_id)?;
            Self::enqueue(&tx, self.market_id, self.device_id, "sale", id, "sale_voided", revision, payload)?;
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
                Self::insert_ledger(&tx, self.market_id, &reversal, business_date)?;
            }
            tx.execute(
                "UPDATE transactions SET business_date=?1,farmer_id=?2,wholesaler_id=?3,total=?4,note=?5,revision=?6,updated_at=?7 WHERE id=?8",
                params![business_date, sale.farmer_id.to_string(), sale.wholesaler_id.to_string(), sale.total.to_string(), note.clone(), revision, now(), sale.id.to_string()],
            )
            .map_err(storage)?;
            tx.execute(
                "DELETE FROM transaction_lines WHERE transaction_id=?1",
                params![sale.id.to_string()],
            )
            .map_err(storage)?;
            for line in &sale.lines {
                tx.execute(
                    "INSERT INTO transaction_lines(id,transaction_id,item_id,item_name_snapshot,unit_id,unit_name_snapshot,quantity,unit_price,line_total) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)",
                    params![line.id.to_string(), sale.id.to_string(), line.item_id.to_string(), line.item_name_snapshot, line.unit_id.to_string(), line.unit_name_snapshot, line.quantity.to_string(), line.unit_price.to_string(), line.line_total.to_string()],
                )
                .map_err(storage)?;
            }
            for entry in sale_entries(&sale) {
                Self::insert_ledger(&tx, self.market_id, &entry, business_date)?;
            }
            let payload = serde_json::json!({
                "before": serde_json::to_value(&before).map_err(storage)?,
                "after": serde_json::to_value(&sale).map_err(storage)?,
                "reason": reason,
                "revision": revision,
                "business_date": business_date,
                "note": note
            });
            tx.execute(
                "INSERT INTO audit_logs(id,entity_type,entity_id,action,before_json,after_json,reason,device_id,created_at) VALUES(?1,'sale',?2,'edited',?3,?4,?5,?6,?7)",
                params![
                    Uuid::new_v4().to_string(),
                    sale.id.to_string(),
                    serde_json::to_string(&before).map_err(storage)?,
                    serde_json::to_string(&sale).map_err(storage)?,
                    reason,
                    self.device_id.to_string(),
                    now()
                ],
            )
            .map_err(storage)?;
            Self::enqueue(&tx, self.market_id, self.device_id, "sale", sale.id, "sale_edited", revision, payload)?;
            tx.commit().map_err(storage)?;
            Self::sale_view(conn, sale.id)
        })
    }

    fn post_payment(&self, payment: Payment, business_date: &str) -> Result<PaymentView, AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            tx.execute(
                "INSERT INTO payments(id,market_id,party_kind,party_id,direction,amount,method,reference,business_date,status,revision,device_id,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,'posted',1,?10,?11,?11)",
                params![payment.id.to_string(), self.market_id.to_string(), payment.party_kind.as_str(), payment.party_id.to_string(), payment.direction.as_str(), payment.amount.to_string(), payment.method, payment.reference, business_date, self.device_id.to_string(), now()],
            )
            .map_err(storage)?;
            Self::insert_ledger(&tx, self.market_id, &payment_entry(&payment), business_date)?;
            let payload = serde_json::to_value(&payment).map_err(storage)?;
            Self::audit(&tx, "payment", payment.id, "posted", &payload, None, self.device_id)?;
            let event_payload = serde_json::json!({"payment": payload, "business_date": business_date});
            Self::enqueue(&tx, self.market_id, self.device_id, "payment", payment.id, "payment_posted", 1, event_payload)?;
            tx.commit().map_err(storage)?;
            Self::payment_view(conn, payment.id)
        })
    }

    fn list_payments(
        &self,
        business_date: Option<&str>,
        limit: i64,
    ) -> Result<Vec<PaymentView>, AppError> {
        self.with_conn(|conn| {
            let mut stmt = conn
                .prepare("SELECT id FROM payments WHERE (?1 IS NULL OR business_date=?1) ORDER BY created_at DESC LIMIT ?2")
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![business_date, limit], |row| row.get::<_, String>(0))
                .map_err(storage)?;
            let mut ids = Vec::new();
            for row in rows {
                ids.push(parse_uuid(&row.map_err(storage)?)?);
            }
            drop(stmt);
            ids.into_iter().map(|id| Self::payment_view(conn, id)).collect()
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
                Self::insert_ledger(&tx, self.market_id, &reversal, &business_date)?;
            }
            let payload = serde_json::json!({"id": id, "status": "voided", "reason": reason, "revision": revision});
            Self::audit(&tx, "payment", id, "voided", &payload, Some(reason), self.device_id)?;
            Self::enqueue(&tx, self.market_id, self.device_id, "payment", id, "payment_voided", revision, payload)?;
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
                Self::insert_ledger(&tx, self.market_id, &reversal, business_date)?;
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
            Self::insert_ledger(&tx, self.market_id, &payment_entry(&corrected), business_date)?;
            let payload = serde_json::json!({
                "before": serde_json::to_value(&before).map_err(storage)?,
                "after": serde_json::to_value(&corrected).map_err(storage)?,
                "reason": reason,
                "revision": revision,
                "business_date": business_date
            });
            tx.execute(
                "INSERT INTO audit_logs(id,entity_type,entity_id,action,before_json,after_json,reason,device_id,created_at) VALUES(?1,'payment',?2,'edited',?3,?4,?5,?6,?7)",
                params![
                    Uuid::new_v4().to_string(),
                    id.to_string(),
                    serde_json::to_string(&before).map_err(storage)?,
                    serde_json::to_string(&corrected).map_err(storage)?,
                    reason,
                    self.device_id.to_string(),
                    now()
                ],
            )
            .map_err(storage)?;
            Self::enqueue(&tx, self.market_id, self.device_id, "payment", id, "payment_edited", revision, payload)?;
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
                params![source_id.to_string(), self.market_id.to_string(), party_kind.as_str(), party_id.to_string(), amount.to_string(), business_date, reference, self.device_id.to_string(), now()],
            )
            .map_err(storage)?;
            Self::insert_ledger(&tx, self.market_id, &entry, business_date)?;
            let payload = serde_json::json!({"id": source_id, "party_id": party_id, "party_kind": party_kind, "amount": amount.to_string(), "business_date": business_date, "reference": reference, "revision": 1});
            Self::audit(&tx, "opening_balance", source_id, "posted", &payload, None, self.device_id)?;
            Self::enqueue(&tx, self.market_id, self.device_id, "opening_balance", source_id, "opening_balance_posted", 1, payload)?;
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
            })
        })
    }

    fn party_ledger(&self, party_id: Uuid) -> Result<Vec<LedgerEntryView>, AppError> {
        self.with_conn(|conn| {
            let mut stmt = conn
                .prepare("SELECT id,party_kind,source_type,source_id,movement_type,amount,business_date,created_at,reversal_of FROM ledger_entries WHERE party_id=?1 ORDER BY created_at,id")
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
                });
            }
            Ok(views)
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
            let pending_sync: i64 = conn
                .query_row("SELECT COUNT(*) FROM sync_outbox WHERE status='pending'", [], |row| row.get(0))
                .map_err(storage)?;
            let failed_sync: i64 = conn
                .query_row("SELECT COUNT(*) FROM sync_outbox WHERE status IN ('failed','conflict')", [], |row| row.get(0))
                .map_err(storage)?;
            Ok(Dashboard {
                business_date: business_date.to_string(),
                turnover,
                received,
                paid,
                farmer_payable: balance_for("farmer")?,
                wholesaler_outstanding: balance_for("wholesaler")?,
                sale_count,
                pending_sync,
                failed_sync,
            })
        })
    }

    fn item_activity(&self, from: &str, to: &str) -> Result<Vec<ItemActivity>, AppError> {
        self.with_conn(|conn| {
            let mut stmt = conn
                .prepare(
                    "SELECT l.item_name_snapshot,l.unit_name_snapshot,l.quantity,l.line_total FROM transaction_lines l JOIN transactions t ON t.id=l.transaction_id WHERE t.status='posted' AND t.business_date BETWEEN ?1 AND ?2",
                )
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![from, to], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, String>(3)?,
                    ))
                })
                .map_err(storage)?;
            let mut grouped: std::collections::BTreeMap<(String, String), (Decimal, Money, i64)> =
                std::collections::BTreeMap::new();
            for row in rows {
                let row = row.map_err(storage)?;
                let quantity = Decimal::from_str(&row.2).map_err(storage)?;
                let entry = grouped.entry((row.0, row.1)).or_insert((Decimal::ZERO, Money::zero(), 0));
                entry.0 += quantity;
                entry.1 = entry.1 + parse_money(&row.3)?;
                entry.2 += 1;
            }
            Ok(grouped
                .into_iter()
                .map(|((item_name, unit_name), (quantity, total, sale_count))| ItemActivity {
                    item_name,
                    unit_name,
                    quantity: quantity.normalize().to_string(),
                    total,
                    sale_count,
                })
                .collect())
        })
    }

    fn diagnostics(&self) -> Result<Diagnostics, AppError> {
        self.with_conn(|conn| {
            let integrity: String = conn
                .query_row("PRAGMA integrity_check", [], |row| row.get(0))
                .map_err(storage)?;
            let schema_version: i64 = conn
                .query_row("PRAGMA user_version", [], |row| row.get(0))
                .map_err(storage)?;
            let count = |sql: &str| -> Result<i64, AppError> {
                conn.query_row(sql, [], |row| row.get(0)).map_err(storage)
            };
            let setting = |key: &str| -> Result<Option<String>, AppError> {
                conn.query_row(
                    "SELECT value FROM app_settings WHERE key=?1",
                    params![key],
                    |row| row.get(0),
                )
                .optional()
                .map_err(storage)
            };
            let last_sync_at: Option<String> = conn
                .query_row(
                    "SELECT last_sync_at FROM sync_checkpoints WHERE id=1",
                    [],
                    |row| row.get(0),
                )
                .optional()
                .map_err(storage)?
                .flatten();
            Ok(Diagnostics {
                database_healthy: integrity == "ok",
                schema_version,
                pending_sync: count("SELECT COUNT(*) FROM sync_outbox WHERE status='pending'")?,
                failed_sync: count("SELECT COUNT(*) FROM sync_outbox WHERE status='failed'")?,
                conflict_count: count(
                    "SELECT COUNT(*) FROM sync_conflicts WHERE resolved_at IS NULL",
                )?,
                last_backup_at: setting("last_backup_at")?,
                last_sync_at,
                app_version: env!("CARGO_PKG_VERSION").to_string(),
                market_id: self.market_id,
                device_id: self.device_id,
            })
        })
    }

    fn export_sales_csv(&self, from: &str, to: &str) -> Result<String, AppError> {
        self.with_conn(|conn| {
            let mut stmt = conn
                .prepare(
                    "SELECT t.business_date,t.created_at,pf.name,pw.name,l.item_name_snapshot,l.quantity,l.unit_name_snapshot,l.unit_price,l.line_total,t.total,t.status FROM transactions t JOIN parties pf ON pf.id=t.farmer_id JOIN parties pw ON pw.id=t.wholesaler_id JOIN transaction_lines l ON l.transaction_id=t.id WHERE t.business_date BETWEEN ?1 AND ?2 ORDER BY t.created_at",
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
                    ))
                })
                .map_err(storage)?;
            let escape = |value: &str| format!("\"{}\"", value.replace('"', "\"\""));
            let mut csv = String::from(
                "business_date,created_at,farmer,wholesaler,item,quantity,unit,unit_price,line_total,transaction_total,status\n",
            );
            for row in rows {
                let row = row.map_err(storage)?;
                let fields = [row.0, row.1, row.2, row.3, row.4, row.5, row.6, row.7, row.8, row.9, row.10];
                csv.push_str(&fields.iter().map(|field| escape(field)).collect::<Vec<_>>().join(","));
                csv.push('\n');
            }
            Ok(csv)
        })
    }
}
