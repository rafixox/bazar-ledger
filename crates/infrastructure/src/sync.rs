use crate::store::{now, parse_money, parse_uuid, storage, SqliteStore};
use bazar_application::AppError;
use bazar_contracts::{PullResponse, PushRequest, PushResponse, SyncEvent, PAYLOAD_VERSION};
use bazar_domain::{
    opening_balance_entry, payment_entry, reverse_entry, sale_entries, Money, Party, PartyKind,
    Payment, Sale,
};
use rusqlite::{params, OptionalExtension, Transaction};
use uuid::Uuid;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ApplyOutcome {
    Applied,
    Duplicate,
    Conflict(String),
}

enum Materialized {
    Applied,
    Conflict(String),
}

fn invalid(message: impl Into<String>) -> AppError {
    AppError::Storage(format!("invalid sync event: {}", message.into()))
}

fn payload_str<'a>(payload: &'a serde_json::Value, key: &str) -> Result<&'a str, AppError> {
    payload
        .get(key)
        .and_then(|value| value.as_str())
        .ok_or_else(|| invalid(format!("missing string field {key}")))
}

fn payload_uuid(payload: &serde_json::Value, key: &str) -> Result<Uuid, AppError> {
    parse_uuid(payload_str(payload, key)?)
}

fn business_date(event: &SyncEvent, payload: &serde_json::Value) -> String {
    payload
        .get("business_date")
        .and_then(|value| value.as_str())
        .map(|value| value.to_string())
        .unwrap_or_else(|| event.created_at.chars().take(10).collect())
}

impl SqliteStore {
    pub fn pending_events(&self, limit: i64) -> Result<Vec<SyncEvent>, AppError> {
        self.with_conn(|conn| {
            let mut stmt = conn
                .prepare("SELECT payload_json FROM sync_outbox WHERE status IN ('pending','failed') ORDER BY rowid LIMIT ?1")
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![limit.clamp(1, 1000)], |row| row.get::<_, String>(0))
                .map_err(storage)?;
            let mut events = Vec::new();
            for row in rows {
                events.push(serde_json::from_str(&row.map_err(storage)?).map_err(storage)?);
            }
            Ok(events)
        })
    }

    pub fn mark_pushed(&self, response: &PushResponse) -> Result<(), AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            for event_id in response.accepted.iter().chain(response.duplicates.iter()) {
                tx.execute(
                    "UPDATE sync_outbox SET status='sent',acknowledged_at=?1,last_error_code=NULL WHERE event_id=?2",
                    params![now(), event_id.to_string()],
                )
                .map_err(storage)?;
            }
            for conflict in &response.conflicts {
                tx.execute(
                    "UPDATE sync_outbox SET status='conflict',last_error_code='conflict' WHERE event_id=?1",
                    params![conflict.event_id.to_string()],
                )
                .map_err(storage)?;
                tx.execute(
                    "INSERT INTO sync_conflicts(id,event_id,entity_type,entity_id,reason,payload_json,created_at) VALUES(?1,?2,?3,?4,?5,'{}',?6)",
                    params![
                        Uuid::new_v4().to_string(),
                        conflict.event_id.to_string(),
                        conflict.entity_type,
                        conflict.entity_id.to_string(),
                        conflict.reason,
                        now()
                    ],
                )
                .map_err(storage)?;
            }
            tx.execute(
                "UPDATE sync_checkpoints SET last_sync_at=?1 WHERE id=1",
                params![now()],
            )
            .map_err(storage)?;
            tx.commit().map_err(storage)
        })
    }

    fn resolve_alias(tx: &Transaction<'_>, entity_type: &str, id: Uuid) -> Result<Uuid, AppError> {
        let local: Option<String> = tx
            .query_row(
                "SELECT local_id FROM sync_id_aliases WHERE remote_id=?1 AND entity_type=?2",
                params![id.to_string(), entity_type],
                |row| row.get(0),
            )
            .optional()
            .map_err(storage)?;
        match local {
            Some(local) => parse_uuid(&local),
            None => Ok(id),
        }
    }

    fn record_alias(
        tx: &Transaction<'_>,
        entity_type: &str,
        remote_id: Uuid,
        local_id: Uuid,
    ) -> Result<(), AppError> {
        if remote_id != local_id {
            tx.execute(
                "INSERT OR REPLACE INTO sync_id_aliases(remote_id,entity_type,local_id,created_at) VALUES(?1,?2,?3,?4)",
                params![remote_id.to_string(), entity_type, local_id.to_string(), now()],
            )
            .map_err(storage)?;
        }
        Ok(())
    }

    fn entity_revision(
        tx: &Transaction<'_>,
        entity_type: &str,
        entity_id: Uuid,
    ) -> Result<Option<i64>, AppError> {
        let table = match entity_type {
            "party" => "parties",
            "item" => "items",
            "unit" => "units",
            "price_rule" => "price_rules",
            "sale" => "transactions",
            "payment" => "payments",
            "opening_balance" => "opening_balances",
            _ => return Ok(None),
        };
        tx.query_row(
            &format!("SELECT revision FROM {table} WHERE id=?1"),
            params![entity_id.to_string()],
            |row| row.get(0),
        )
        .optional()
        .map_err(storage)
    }

    fn record_conflict(
        tx: &Transaction<'_>,
        event: &SyncEvent,
        reason: &str,
    ) -> Result<(), AppError> {
        tx.execute(
            "INSERT INTO sync_conflicts(id,event_id,entity_type,entity_id,reason,payload_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7)",
            params![
                Uuid::new_v4().to_string(),
                event.event_id.to_string(),
                event.entity_type,
                event.entity_id.to_string(),
                reason,
                serde_json::to_string(event).map_err(storage)?,
                now()
            ],
        )
        .map_err(storage)?;
        Ok(())
    }

    fn ensure_party(tx: &Transaction<'_>, id: Uuid) -> Result<Uuid, AppError> {
        let resolved = Self::resolve_alias(tx, "party", id)?;
        let exists: Option<String> = tx
            .query_row(
                "SELECT id FROM parties WHERE id=?1",
                params![resolved.to_string()],
                |row| row.get(0),
            )
            .optional()
            .map_err(storage)?;
        if exists.is_none() {
            return Err(AppError::NotFound(format!(
                "synced party {id} not yet received"
            )));
        }
        Ok(resolved)
    }

    fn ensure_item(
        &self,
        tx: &Transaction<'_>,
        id: Uuid,
        name_snapshot: &str,
    ) -> Result<Uuid, AppError> {
        let resolved = Self::resolve_alias(tx, "item", id)?;
        let exists: Option<String> = tx
            .query_row(
                "SELECT id FROM items WHERE id=?1",
                params![resolved.to_string()],
                |row| row.get(0),
            )
            .optional()
            .map_err(storage)?;
        if exists.is_none() {
            let ts = now();
            tx.execute(
                "INSERT INTO items(id,market_id,name,created_at,updated_at) VALUES(?1,?2,?3,?4,?4)",
                params![
                    resolved.to_string(),
                    self.market_id().to_string(),
                    name_snapshot,
                    ts
                ],
            )
            .map_err(storage)?;
        }
        Ok(resolved)
    }

    fn ensure_unit(
        &self,
        tx: &Transaction<'_>,
        id: Uuid,
        name_snapshot: &str,
    ) -> Result<Uuid, AppError> {
        let resolved = Self::resolve_alias(tx, "unit", id)?;
        let exists: Option<String> = tx
            .query_row(
                "SELECT id FROM units WHERE id=?1",
                params![resolved.to_string()],
                |row| row.get(0),
            )
            .optional()
            .map_err(storage)?;
        if exists.is_some() {
            return Ok(resolved);
        }
        let by_name: Option<String> = tx
            .query_row(
                "SELECT id FROM units WHERE market_id=?1 AND name=?2",
                params![self.market_id().to_string(), name_snapshot],
                |row| row.get(0),
            )
            .optional()
            .map_err(storage)?;
        if let Some(local) = by_name {
            let local = parse_uuid(&local)?;
            Self::record_alias(tx, "unit", id, local)?;
            return Ok(local);
        }
        let ts = now();
        tx.execute(
            "INSERT INTO units(id,market_id,name,symbol,created_at,updated_at) VALUES(?1,?2,?3,?3,?4,?4)",
            params![resolved.to_string(), self.market_id().to_string(), name_snapshot, ts],
        )
        .map_err(storage)?;
        Ok(resolved)
    }

    fn insert_sale_lines(&self, tx: &Transaction<'_>, sale: &Sale) -> Result<Sale, AppError> {
        let mut resolved = sale.clone();
        for line in &mut resolved.lines {
            line.item_id = self.ensure_item(tx, line.item_id, &line.item_name_snapshot)?;
            line.unit_id = self.ensure_unit(tx, line.unit_id, &line.unit_name_snapshot)?;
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
        Ok(resolved)
    }

    fn parse_sale(payload: &serde_json::Value) -> Result<Sale, AppError> {
        let value = payload.get("sale").unwrap_or(payload);
        let sale: Sale = serde_json::from_value(value.clone()).map_err(storage)?;
        if sale.lines.is_empty() {
            return Err(invalid("sale has no lines"));
        }
        let total = sale
            .lines
            .iter()
            .fold(Money::zero(), |acc, line| acc + line.line_total);
        if total != sale.total || !sale.total.is_positive() {
            return Err(invalid("sale total does not match lines"));
        }
        Ok(sale)
    }

    fn parse_payment(payload: &serde_json::Value) -> Result<Payment, AppError> {
        let value = payload.get("payment").unwrap_or(payload);
        let payment: Payment = serde_json::from_value(value.clone()).map_err(storage)?;
        if !payment.amount.is_positive() || payment.direction.party_kind() != payment.party_kind {
            return Err(invalid("payment amount or direction"));
        }
        Ok(payment)
    }

    fn materialize(
        &self,
        tx: &Transaction<'_>,
        event: &SyncEvent,
    ) -> Result<Materialized, AppError> {
        let payload = &event.payload;
        let ts = now();
        tx.execute(
            "INSERT OR IGNORE INTO devices(id,market_id,name,created_at) VALUES(?1,?2,'Synced device',?3)",
            params![event.device_id.to_string(), self.market_id().to_string(), ts],
        )
        .map_err(storage)?;
        match event.event_type.as_str() {
            "party_created" => {
                let party: Party = serde_json::from_value(payload.clone()).map_err(storage)?;
                tx.execute(
                    "INSERT INTO parties(id,market_id,kind,name,phone,address,active,revision,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?9)",
                    params![party.id.to_string(), self.market_id().to_string(), party.kind.as_str(), party.name, party.phone, party.address, i64::from(party.active), event.revision, ts],
                )
                .map_err(storage)?;
            }
            "party_updated" => {
                let id = Self::resolve_alias(tx, "party", event.entity_id)?;
                let changed = tx
                    .execute(
                        "UPDATE parties SET name=?1,phone=?2,address=?3,active=?4,revision=?5,updated_at=?6 WHERE id=?7",
                        params![
                            payload_str(payload, "name")?,
                            payload.get("phone").and_then(|v| v.as_str()),
                            payload.get("address").and_then(|v| v.as_str()),
                            i64::from(payload.get("active").and_then(|v| v.as_bool()).unwrap_or(true)),
                            event.revision,
                            ts,
                            id.to_string()
                        ],
                    )
                    .map_err(storage)?;
                if changed == 0 {
                    return Err(AppError::NotFound(format!(
                        "synced party {}",
                        event.entity_id
                    )));
                }
            }
            "item_created" => {
                tx.execute(
                    "INSERT INTO items(id,market_id,name,active,revision,created_at,updated_at) VALUES(?1,?2,?3,1,?4,?5,?5)",
                    params![event.entity_id.to_string(), self.market_id().to_string(), payload_str(payload, "name")?, event.revision, ts],
                )
                .map_err(storage)?;
            }
            "item_updated" => {
                let id = Self::resolve_alias(tx, "item", event.entity_id)?;
                let changed = tx
                    .execute(
                        "UPDATE items SET name=?1,active=?2,revision=?3,updated_at=?4 WHERE id=?5",
                        params![
                            payload_str(payload, "name")?,
                            i64::from(
                                payload
                                    .get("active")
                                    .and_then(|v| v.as_bool())
                                    .unwrap_or(true)
                            ),
                            event.revision,
                            ts,
                            id.to_string()
                        ],
                    )
                    .map_err(storage)?;
                if changed == 0 {
                    return Err(AppError::NotFound(format!(
                        "synced item {}",
                        event.entity_id
                    )));
                }
            }
            "unit_created" => {
                let name = payload_str(payload, "name")?;
                let by_name: Option<String> = tx
                    .query_row(
                        "SELECT id FROM units WHERE market_id=?1 AND name=?2",
                        params![self.market_id().to_string(), name],
                        |row| row.get(0),
                    )
                    .optional()
                    .map_err(storage)?;
                if let Some(local) = by_name {
                    Self::record_alias(tx, "unit", event.entity_id, parse_uuid(&local)?)?;
                } else {
                    tx.execute(
                        "INSERT INTO units(id,market_id,name,symbol,active,revision,created_at,updated_at) VALUES(?1,?2,?3,?4,1,?5,?6,?6)",
                        params![event.entity_id.to_string(), self.market_id().to_string(), name, payload_str(payload, "symbol")?, event.revision, ts],
                    )
                    .map_err(storage)?;
                }
            }
            "unit_updated" => {
                let id = Self::resolve_alias(tx, "unit", event.entity_id)?;
                let name = payload_str(payload, "name")?;
                let clash: Option<String> = tx
                    .query_row(
                        "SELECT id FROM units WHERE market_id=?1 AND name=?2 AND id<>?3",
                        params![self.market_id().to_string(), name, id.to_string()],
                        |row| row.get(0),
                    )
                    .optional()
                    .map_err(storage)?;
                if clash.is_some() {
                    return Ok(Materialized::Conflict(format!(
                        "unit name {name} already used by another local unit"
                    )));
                }
                let changed = tx
                    .execute(
                        "UPDATE units SET name=?1,symbol=?2,active=?3,revision=?4,updated_at=?5 WHERE id=?6",
                        params![
                            name,
                            payload_str(payload, "symbol")?,
                            i64::from(payload.get("active").and_then(|v| v.as_bool()).unwrap_or(true)),
                            event.revision,
                            ts,
                            id.to_string()
                        ],
                    )
                    .map_err(storage)?;
                if changed == 0 {
                    return Err(AppError::NotFound(format!(
                        "synced unit {}",
                        event.entity_id
                    )));
                }
            }
            "price_rule_set" => {
                let item_id = Self::resolve_alias(tx, "item", payload_uuid(payload, "item_id")?)?;
                let unit_id = Self::resolve_alias(tx, "unit", payload_uuid(payload, "unit_id")?)?;
                let wholesaler_id = match payload.get("wholesaler_id") {
                    Some(value) if !value.is_null() => Some(Self::ensure_party(
                        tx,
                        parse_uuid(value.as_str().ok_or_else(|| invalid("wholesaler_id"))?)?,
                    )?),
                    _ => None,
                };
                for (table, id) in [("items", item_id), ("units", unit_id)] {
                    let exists: Option<String> = tx
                        .query_row(
                            &format!("SELECT id FROM {table} WHERE id=?1"),
                            params![id.to_string()],
                            |row| row.get(0),
                        )
                        .optional()
                        .map_err(storage)?;
                    if exists.is_none() {
                        return Err(AppError::NotFound(format!(
                            "synced {table} {id} not yet received"
                        )));
                    }
                }
                let price = parse_money(payload_str(payload, "price")?)?;
                let scope: Option<(String, i64)> = tx
                    .query_row(
                        "SELECT id,revision FROM price_rules WHERE item_id=?1 AND unit_id=?2 AND IFNULL(wholesaler_id,'')=IFNULL(?3,'')",
                        params![item_id.to_string(), unit_id.to_string(), wholesaler_id.map(|id| id.to_string())],
                        |row| Ok((row.get(0)?, row.get(1)?)),
                    )
                    .optional()
                    .map_err(storage)?;
                match scope {
                    Some((local_id, revision)) if parse_uuid(&local_id)? != event.entity_id => {
                        if revision >= event.revision {
                            return Ok(Materialized::Conflict(format!(
                                "price rule scope already at revision {revision}"
                            )));
                        }
                        tx.execute(
                            "UPDATE price_rules SET price=?1,revision=?2,updated_at=?3 WHERE id=?4",
                            params![price.to_string(), event.revision, ts, local_id],
                        )
                        .map_err(storage)?;
                        Self::record_alias(
                            tx,
                            "price_rule",
                            event.entity_id,
                            parse_uuid(&local_id)?,
                        )?;
                    }
                    Some(_) => {
                        tx.execute(
                            "UPDATE price_rules SET price=?1,revision=?2,updated_at=?3 WHERE id=?4",
                            params![
                                price.to_string(),
                                event.revision,
                                ts,
                                event.entity_id.to_string()
                            ],
                        )
                        .map_err(storage)?;
                    }
                    None => {
                        tx.execute(
                            "INSERT INTO price_rules(id,market_id,item_id,unit_id,wholesaler_id,price,revision,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?8)",
                            params![event.entity_id.to_string(), self.market_id().to_string(), item_id.to_string(), unit_id.to_string(), wholesaler_id.map(|id| id.to_string()), price.to_string(), event.revision, ts],
                        )
                        .map_err(storage)?;
                    }
                }
                tx.execute(
                    "INSERT OR IGNORE INTO item_units(item_id,unit_id) VALUES(?1,?2)",
                    params![item_id.to_string(), unit_id.to_string()],
                )
                .map_err(storage)?;
            }
            "sale_posted" => {
                let mut sale = Self::parse_sale(payload)?;
                sale.farmer_id = Self::ensure_party(tx, sale.farmer_id)?;
                sale.wholesaler_id = Self::ensure_party(tx, sale.wholesaler_id)?;
                let date = business_date(event, payload);
                tx.execute(
                    "INSERT INTO transactions(id,market_id,business_date,farmer_id,wholesaler_id,total,status,note,revision,device_id,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,'posted',?7,?8,?9,?10,?10)",
                    params![sale.id.to_string(), self.market_id().to_string(), date, sale.farmer_id.to_string(), sale.wholesaler_id.to_string(), sale.total.to_string(), payload.get("note").and_then(|v| v.as_str()), event.revision, event.device_id.to_string(), event.created_at],
                )
                .map_err(storage)?;
                let sale = self.insert_sale_lines(tx, &sale)?;
                for entry in sale_entries(&sale) {
                    Self::insert_ledger(tx, self.market_id(), &entry, &date)?;
                }
            }
            "sale_voided" => {
                let row: Option<(String, String)> = tx
                    .query_row(
                        "SELECT status,business_date FROM transactions WHERE id=?1",
                        params![event.entity_id.to_string()],
                        |row| Ok((row.get(0)?, row.get(1)?)),
                    )
                    .optional()
                    .map_err(storage)?;
                let (status, date) = row.ok_or_else(|| {
                    AppError::NotFound(format!("synced sale {}", event.entity_id))
                })?;
                if status == "voided" {
                    return Ok(Materialized::Conflict(
                        "sale already voided locally".to_string(),
                    ));
                }
                tx.execute(
                    "UPDATE transactions SET status='voided',void_reason=?1,revision=?2,updated_at=?3 WHERE id=?4",
                    params![payload.get("reason").and_then(|v| v.as_str()), event.revision, ts, event.entity_id.to_string()],
                )
                .map_err(storage)?;
                for entry in Self::ledger_entries_for_source(tx, "sale", event.entity_id)? {
                    let reversal = reverse_entry(&entry, "sale_void", event.entity_id);
                    Self::insert_ledger(tx, self.market_id(), &reversal, &date)?;
                }
            }
            "sale_edited" => {
                let after = payload
                    .get("after")
                    .ok_or_else(|| invalid("sale_edited missing after"))?;
                let mut sale: Sale = serde_json::from_value(after.clone()).map_err(storage)?;
                let date = payload
                    .get("business_date")
                    .and_then(|v| v.as_str())
                    .map(|v| v.to_string())
                    .or_else(|| {
                        payload
                            .get("before")
                            .and_then(|b| b.get("business_date"))
                            .and_then(|v| v.as_str())
                            .map(|v| v.to_string())
                    })
                    .unwrap_or_else(|| business_date(event, payload));
                let status: Option<String> = tx
                    .query_row(
                        "SELECT status FROM transactions WHERE id=?1",
                        params![sale.id.to_string()],
                        |row| row.get(0),
                    )
                    .optional()
                    .map_err(storage)?;
                match status.as_deref() {
                    None => {
                        return Err(AppError::NotFound(format!("synced sale {}", sale.id)));
                    }
                    Some("voided") => {
                        return Ok(Materialized::Conflict(
                            "sale voided locally; remote edit not applied".to_string(),
                        ));
                    }
                    _ => {}
                }
                sale.farmer_id = Self::ensure_party(tx, sale.farmer_id)?;
                sale.wholesaler_id = Self::ensure_party(tx, sale.wholesaler_id)?;
                for entry in Self::ledger_entries_for_source(tx, "sale", sale.id)? {
                    let reversal = reverse_entry(&entry, "sale_edit", sale.id);
                    Self::insert_ledger(tx, self.market_id(), &reversal, &date)?;
                }
                tx.execute(
                    "UPDATE transactions SET business_date=?1,farmer_id=?2,wholesaler_id=?3,total=?4,note=?5,revision=?6,updated_at=?7 WHERE id=?8",
                    params![date, sale.farmer_id.to_string(), sale.wholesaler_id.to_string(), sale.total.to_string(), payload.get("note").and_then(|v| v.as_str()), event.revision, ts, sale.id.to_string()],
                )
                .map_err(storage)?;
                tx.execute(
                    "DELETE FROM transaction_lines WHERE transaction_id=?1",
                    params![sale.id.to_string()],
                )
                .map_err(storage)?;
                let sale = self.insert_sale_lines(tx, &sale)?;
                for entry in sale_entries(&sale) {
                    Self::insert_ledger(tx, self.market_id(), &entry, &date)?;
                }
            }
            "payment_posted" => {
                let mut payment = Self::parse_payment(payload)?;
                payment.party_id = Self::ensure_party(tx, payment.party_id)?;
                let date = business_date(event, payload);
                tx.execute(
                    "INSERT INTO payments(id,market_id,party_kind,party_id,direction,amount,method,reference,business_date,status,revision,device_id,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,'posted',?10,?11,?12,?12)",
                    params![payment.id.to_string(), self.market_id().to_string(), payment.party_kind.as_str(), payment.party_id.to_string(), payment.direction.as_str(), payment.amount.to_string(), payment.method, payment.reference, date, event.revision, event.device_id.to_string(), event.created_at],
                )
                .map_err(storage)?;
                Self::insert_ledger(tx, self.market_id(), &payment_entry(&payment), &date)?;
            }
            "payment_voided" => {
                let row: Option<(String, String)> = tx
                    .query_row(
                        "SELECT status,business_date FROM payments WHERE id=?1",
                        params![event.entity_id.to_string()],
                        |row| Ok((row.get(0)?, row.get(1)?)),
                    )
                    .optional()
                    .map_err(storage)?;
                let (status, date) = row.ok_or_else(|| {
                    AppError::NotFound(format!("synced payment {}", event.entity_id))
                })?;
                if status == "voided" {
                    return Ok(Materialized::Conflict(
                        "payment already voided locally".to_string(),
                    ));
                }
                tx.execute(
                    "UPDATE payments SET status='voided',void_reason=?1,revision=?2,updated_at=?3 WHERE id=?4",
                    params![payload.get("reason").and_then(|v| v.as_str()), event.revision, ts, event.entity_id.to_string()],
                )
                .map_err(storage)?;
                for entry in Self::ledger_entries_for_source(tx, "payment", event.entity_id)? {
                    let reversal = reverse_entry(&entry, "payment_void", event.entity_id);
                    Self::insert_ledger(tx, self.market_id(), &reversal, &date)?;
                }
            }
            "payment_edited" => {
                let after = payload
                    .get("after")
                    .ok_or_else(|| invalid("payment_edited missing after"))?;
                let mut payment: Payment =
                    serde_json::from_value(after.clone()).map_err(storage)?;
                if !payment.amount.is_positive() {
                    return Err(invalid("payment amount"));
                }
                let date = payload
                    .get("business_date")
                    .and_then(|v| v.as_str())
                    .map(|v| v.to_string())
                    .or_else(|| {
                        payload
                            .get("before")
                            .and_then(|b| b.get("business_date"))
                            .and_then(|v| v.as_str())
                            .map(|v| v.to_string())
                    })
                    .unwrap_or_else(|| business_date(event, payload));
                let status: Option<String> = tx
                    .query_row(
                        "SELECT status FROM payments WHERE id=?1",
                        params![payment.id.to_string()],
                        |row| row.get(0),
                    )
                    .optional()
                    .map_err(storage)?;
                match status.as_deref() {
                    None => {
                        return Err(AppError::NotFound(format!("synced payment {}", payment.id)));
                    }
                    Some("voided") => {
                        return Ok(Materialized::Conflict(
                            "payment voided locally; remote edit not applied".to_string(),
                        ));
                    }
                    _ => {}
                }
                payment.party_id = Self::ensure_party(tx, payment.party_id)?;
                for entry in Self::ledger_entries_for_source(tx, "payment", payment.id)? {
                    let reversal = reverse_entry(&entry, "payment_edit", payment.id);
                    Self::insert_ledger(tx, self.market_id(), &reversal, &date)?;
                }
                tx.execute(
                    "UPDATE payments SET amount=?1,method=?2,reference=?3,business_date=?4,revision=?5,updated_at=?6 WHERE id=?7",
                    params![payment.amount.to_string(), payment.method, payment.reference, date, event.revision, ts, payment.id.to_string()],
                )
                .map_err(storage)?;
                Self::insert_ledger(tx, self.market_id(), &payment_entry(&payment), &date)?;
            }
            "opening_balance_posted" => {
                let party_id = Self::ensure_party(tx, payload_uuid(payload, "party_id")?)?;
                let kind = PartyKind::parse(payload_str(payload, "party_kind")?)
                    .ok_or_else(|| invalid("party_kind"))?;
                let amount = parse_money(payload_str(payload, "amount")?)?;
                let date = business_date(event, payload);
                let entry = opening_balance_entry(kind, party_id, event.entity_id, amount)?;
                tx.execute(
                    "INSERT INTO opening_balances(id,market_id,party_kind,party_id,amount,business_date,reference,revision,device_id,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
                    params![event.entity_id.to_string(), self.market_id().to_string(), kind.as_str(), party_id.to_string(), amount.to_string(), date, payload.get("reference").and_then(|v| v.as_str()).unwrap_or(""), event.revision, event.device_id.to_string(), event.created_at],
                )
                .map_err(storage)?;
                Self::insert_ledger(tx, self.market_id(), &entry, &date)?;
            }
            other => {
                return Err(invalid(format!("unsupported event type {other}")));
            }
        }
        Ok(Materialized::Applied)
    }

    pub fn apply_remote_event(&self, event: &SyncEvent) -> Result<ApplyOutcome, AppError> {
        if event.device_id == self.device_id() {
            return Ok(ApplyOutcome::Duplicate);
        }
        if event.payload_version > PAYLOAD_VERSION {
            return Err(invalid(format!(
                "payload version {} newer than supported {PAYLOAD_VERSION}",
                event.payload_version
            )));
        }
        self.with_conn(|conn| {
            let seen: Option<String> = conn
                .query_row(
                    "SELECT event_id FROM sync_inbox WHERE event_id=?1",
                    params![event.event_id.to_string()],
                    |row| row.get(0),
                )
                .optional()
                .map_err(storage)?;
            if seen.is_some() {
                return Ok(ApplyOutcome::Duplicate);
            }
            let tx = conn.transaction().map_err(storage)?;
            let inbox_revision: Option<i64> = tx
                .query_row(
                    "SELECT MAX(revision) FROM sync_inbox WHERE entity_type=?1 AND entity_id=?2",
                    params![event.entity_type, event.entity_id.to_string()],
                    |row| row.get(0),
                )
                .map_err(storage)?;
            let local_id = Self::resolve_alias(&tx, &event.entity_type, event.entity_id)?;
            let local_revision = Self::entity_revision(&tx, &event.entity_type, local_id)?;
            let known = [inbox_revision, local_revision].into_iter().flatten().max();
            if local_revision.is_some() {
                if let Some(revision) = known {
                    if event.revision <= revision {
                        let reason = format!(
                            "stale revision {} for {} {} (known {})",
                            event.revision, event.entity_type, event.entity_id, revision
                        );
                        Self::record_conflict(&tx, event, &reason)?;
                        tx.execute(
                            "INSERT OR IGNORE INTO sync_inbox(event_id,entity_type,entity_id,revision,applied_at) VALUES(?1,?2,?3,?4,?5)",
                            params![event.event_id.to_string(), event.entity_type, event.entity_id.to_string(), event.revision, now()],
                        )
                        .map_err(storage)?;
                        tx.commit().map_err(storage)?;
                        return Ok(ApplyOutcome::Conflict(reason));
                    }
                }
            }
            match self.materialize(&tx, event)? {
                Materialized::Conflict(reason) => {
                    Self::record_conflict(&tx, event, &reason)?;
                    tx.execute(
                        "INSERT OR IGNORE INTO sync_inbox(event_id,entity_type,entity_id,revision,applied_at) VALUES(?1,?2,?3,?4,?5)",
                        params![event.event_id.to_string(), event.entity_type, event.entity_id.to_string(), event.revision, now()],
                    )
                    .map_err(storage)?;
                    tx.commit().map_err(storage)?;
                    Ok(ApplyOutcome::Conflict(reason))
                }
                Materialized::Applied => {
                    tx.execute(
                        "INSERT INTO sync_inbox(event_id,entity_type,entity_id,revision,applied_at) VALUES(?1,?2,?3,?4,?5)",
                        params![
                            event.event_id.to_string(),
                            event.entity_type,
                            event.entity_id.to_string(),
                            event.revision,
                            now()
                        ],
                    )
                    .map_err(storage)?;
                    Self::audit(
                        &tx,
                        &event.entity_type,
                        event.entity_id,
                        "sync_applied",
                        &event.payload,
                        Some(&event.event_type),
                        event.device_id,
                    )?;
                    tx.commit().map_err(storage)?;
                    Ok(ApplyOutcome::Applied)
                }
            }
        })
    }

    pub fn apply_pull_response(
        &self,
        response: &PullResponse,
    ) -> Result<Vec<ApplyOutcome>, AppError> {
        let mut outcomes = Vec::new();
        for event in &response.events {
            outcomes.push(self.apply_remote_event(event)?);
        }
        self.set_pull_checkpoint(response.checkpoint)?;
        Ok(outcomes)
    }

    pub fn pull_checkpoint(&self) -> Result<i64, AppError> {
        self.with_conn(|conn| {
            conn.query_row(
                "SELECT pull_checkpoint FROM sync_checkpoints WHERE id=1",
                [],
                |row| row.get(0),
            )
            .map_err(storage)
        })
    }

    pub fn set_pull_checkpoint(&self, checkpoint: i64) -> Result<(), AppError> {
        self.with_conn(|conn| {
            conn.execute(
                "UPDATE sync_checkpoints SET pull_checkpoint=?1,last_sync_at=?2 WHERE id=1",
                params![checkpoint, now()],
            )
            .map_err(storage)?;
            Ok(())
        })
    }

    pub fn push_to_server(
        &self,
        base_url: &str,
        token: Option<&str>,
    ) -> Result<PushResponse, AppError> {
        let events = self.pending_events(500)?;
        if events.is_empty() {
            return Ok(PushResponse {
                accepted: Vec::new(),
                duplicates: Vec::new(),
                conflicts: Vec::new(),
            });
        }
        let client = reqwest::blocking::Client::builder()
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .map_err(storage)?;
        let mut request = client
            .post(format!("{}/v1/sync/push", base_url.trim_end_matches('/')))
            .json(&PushRequest {
                device_id: self.device_id(),
                events,
            });
        if let Some(token) = token.filter(|value| !value.is_empty()) {
            request = request.bearer_auth(token);
        }
        let response = request.send().map_err(|error| {
            self.mark_failed("network");
            storage(error)
        })?;
        if !response.status().is_success() {
            self.mark_failed("http_error");
            return Err(AppError::Storage(format!(
                "sync push failed with HTTP {}",
                response.status()
            )));
        }
        let parsed: PushResponse = response.json().map_err(storage)?;
        self.mark_pushed(&parsed)?;
        Ok(parsed)
    }

    pub fn pull_from_server(
        &self,
        base_url: &str,
        token: Option<&str>,
    ) -> Result<PullResponse, AppError> {
        let checkpoint = self.pull_checkpoint()?;
        let client = reqwest::blocking::Client::builder()
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .map_err(storage)?;
        let mut request = client
            .get(format!(
                "{}/v1/sync/pull?since={checkpoint}",
                base_url.trim_end_matches('/')
            ))
            .header("x-device-id", self.device_id().to_string());
        if let Some(token) = token.filter(|value| !value.is_empty()) {
            request = request.bearer_auth(token);
        }
        let response = request.send().map_err(storage)?;
        if !response.status().is_success() {
            return Err(AppError::Storage(format!(
                "sync pull failed with HTTP {}",
                response.status()
            )));
        }
        let parsed: PullResponse = response.json().map_err(storage)?;
        self.apply_pull_response(&parsed)?;
        Ok(parsed)
    }

    fn mark_failed(&self, code: &str) {
        let _ = self.with_conn(|conn| {
            conn.execute(
                "UPDATE sync_outbox SET status='failed',retry_count=retry_count+1,last_error_code=?1 WHERE status='pending'",
                params![code],
            )
            .map_err(storage)?;
            Ok(())
        });
    }
}
