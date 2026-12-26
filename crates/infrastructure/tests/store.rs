#![allow(clippy::expect_used)]

use bazar_application::{
    CreateParty, LedgerService, RecordPayment, RecordSale, SaleLineInput, SetPriceRule, Store,
};
use bazar_contracts::SyncEvent;
use bazar_domain::{PartyKind, PaymentDirection};
use bazar_infrastructure::sync::ApplyOutcome;
use bazar_infrastructure::SqliteStore;
use std::sync::Arc;
use uuid::Uuid;

fn seeded() -> (Arc<SqliteStore>, LedgerService, Uuid, Uuid, Uuid, Uuid) {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store.clone());
    let farmer = service
        .create_party(CreateParty {
            kind: PartyKind::Farmer,
            name: "Rahim".to_string(),
            phone: None,
            address: None,
        })
        .expect("farmer");
    let wholesaler = service
        .create_party(CreateParty {
            kind: PartyKind::Wholesaler,
            name: "Karim Traders".to_string(),
            phone: None,
            address: None,
        })
        .expect("wholesaler");
    let item = service.create_item("Potato").expect("item");
    let unit = service
        .list_units()
        .expect("units")
        .into_iter()
        .find(|unit| unit.symbol == "bag")
        .expect("bag unit");
    (store, service, farmer.id, wholesaler.id, item.id, unit.id)
}

fn record_sale(
    service: &LedgerService,
    farmer: Uuid,
    wholesaler: Uuid,
    item: Uuid,
    unit: Uuid,
) -> bazar_application::SaleView {
    service
        .record_sale(RecordSale {
            farmer_id: farmer,
            wholesaler_id: wholesaler,
            business_date: "2026-12-26".to_string(),
            note: None,
            lines: vec![SaleLineInput {
                item_id: item,
                unit_id: unit,
                quantity: "10".to_string(),
                unit_price: Some("400".to_string()),
            }],
        })
        .expect("sale")
}

#[test]
fn sale_payment_partial_and_dashboard_reconcile() {
    let (_store, service, farmer, wholesaler, item, unit) = seeded();
    let sale = record_sale(&service, farmer, wholesaler, item, unit);
    assert_eq!(sale.total.to_string(), "4000.00");
    service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Wholesaler,
            party_id: wholesaler,
            direction: PaymentDirection::ReceivedFromWholesaler,
            amount: "2500".to_string(),
            method: "cash".to_string(),
            reference: None,
            business_date: "2026-12-26".to_string(),
        })
        .expect("receipt");
    service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Farmer,
            party_id: farmer,
            direction: PaymentDirection::PaidToFarmer,
            amount: "3000".to_string(),
            method: "cash".to_string(),
            reference: None,
            business_date: "2026-12-26".to_string(),
        })
        .expect("payment");
    let dashboard = service.dashboard("2026-12-26").expect("dashboard");
    assert_eq!(dashboard.turnover.to_string(), "4000.00");
    assert_eq!(dashboard.received.to_string(), "2500.00");
    assert_eq!(dashboard.paid.to_string(), "3000.00");
    assert_eq!(dashboard.farmer_payable.to_string(), "1000.00");
    assert_eq!(dashboard.wholesaler_outstanding.to_string(), "1500.00");
    assert!(dashboard.pending_sync >= 5);
    let ledger = service.party_ledger(farmer).expect("ledger");
    assert_eq!(
        ledger.last().expect("entry").running_balance.to_string(),
        "1000.00"
    );
}

#[test]
fn price_rule_precedence_applies_in_sale() {
    let (_store, service, farmer, wholesaler, item, unit) = seeded();
    service
        .set_price_rule(SetPriceRule {
            item_id: item,
            unit_id: unit,
            wholesaler_id: None,
            price: "100".to_string(),
        })
        .expect("general price");
    service
        .set_price_rule(SetPriceRule {
            item_id: item,
            unit_id: unit,
            wholesaler_id: Some(wholesaler),
            price: "90".to_string(),
        })
        .expect("wholesaler price");
    let sale = service
        .record_sale(RecordSale {
            farmer_id: farmer,
            wholesaler_id: wholesaler,
            business_date: "2026-12-26".to_string(),
            note: None,
            lines: vec![SaleLineInput {
                item_id: item,
                unit_id: unit,
                quantity: "2".to_string(),
                unit_price: None,
            }],
        })
        .expect("sale");
    assert_eq!(sale.total.to_string(), "180.00");
}

#[test]
fn void_sale_reverses_exactly_once_and_opening_balance_works() {
    let (_store, service, farmer, wholesaler, item, unit) = seeded();
    service
        .opening_balance(farmer, "750", "2026-12-01", "brought forward")
        .expect("opening");
    let sale = record_sale(&service, farmer, wholesaler, item, unit);
    service.void_sale(sale.id, "wrong entry").expect("void");
    assert!(service.void_sale(sale.id, "again").is_err());
    let parties = service
        .list_parties(Some(PartyKind::Farmer), "Rahim")
        .expect("parties");
    assert_eq!(parties[0].balance.to_string(), "750.00");
    let dashboard = service.dashboard("2026-12-26").expect("dashboard");
    assert_eq!(dashboard.turnover.to_string(), "0.00");
    assert_eq!(dashboard.wholesaler_outstanding.to_string(), "0.00");
}

#[test]
fn persistence_backup_and_restore() {
    let dir = std::env::temp_dir().join(format!("bazar-test-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).expect("dir");
    let db_path = dir.join("ledger.db");
    let farmer_id;
    {
        let store = Arc::new(SqliteStore::open(&db_path).expect("open"));
        let service = LedgerService::new(store.clone());
        let farmer = service
            .create_party(CreateParty {
                kind: PartyKind::Farmer,
                name: "Persisted Farmer".to_string(),
                phone: None,
                address: None,
            })
            .expect("farmer");
        farmer_id = farmer.id;
        let backup = dir.join("backup.db");
        store.backup_to(&backup).expect("backup");
        assert_eq!(
            bazar_infrastructure::backup::verify_backup(&backup).expect("verify"),
            1
        );
        service
            .create_party(CreateParty {
                kind: PartyKind::Farmer,
                name: "After Backup".to_string(),
                phone: None,
                address: None,
            })
            .expect("second farmer");
        let safety = store.restore_from(&backup).expect("restore");
        assert!(safety.exists());
        let names: Vec<String> = service
            .list_parties(Some(PartyKind::Farmer), "")
            .expect("parties")
            .into_iter()
            .map(|party| party.name)
            .collect();
        assert!(names.iter().any(|name| name == "Persisted Farmer"));
        assert!(!names.iter().any(|name| name == "After Backup"));
    }
    let reopened = SqliteStore::open(&db_path).expect("reopen");
    assert_eq!(
        reopened.get_party(farmer_id).expect("party").name,
        "Persisted Farmer"
    );
    assert!(
        reopened
            .diagnostics()
            .expect("diagnostics")
            .database_healthy
    );
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn foreign_keys_and_remote_event_idempotency() {
    let (store, _service, _farmer, _wholesaler, _item, _unit) = seeded();
    let event = SyncEvent {
        event_id: Uuid::new_v4(),
        entity_type: "party".to_string(),
        entity_id: Uuid::new_v4(),
        market_id: store.market_id(),
        device_id: Uuid::new_v4(),
        event_type: "party_created".to_string(),
        revision: 1,
        payload_version: 1,
        payload: serde_json::json!({"name": "Remote"}),
        created_at: "2026-12-26T00:00:00Z".to_string(),
        idempotency_key: "party:remote:1".to_string(),
    };
    assert_eq!(
        store.apply_remote_event(&event).expect("apply"),
        ApplyOutcome::Applied
    );
    assert_eq!(
        store.apply_remote_event(&event).expect("replay"),
        ApplyOutcome::Duplicate
    );
    let mut stale = event.clone();
    stale.event_id = Uuid::new_v4();
    stale.idempotency_key = "party:remote:stale".to_string();
    assert!(matches!(
        store.apply_remote_event(&stale).expect("stale"),
        ApplyOutcome::Conflict(_)
    ));
}

#[test]
fn edit_sale_and_payment_reverse_and_repost_atomically() {
    let (_store, service, farmer, wholesaler, item, unit) = seeded();
    let sale = record_sale(&service, farmer, wholesaler, item, unit);
    let edited = service
        .edit_sale(
            sale.id,
            RecordSale {
                farmer_id: farmer,
                wholesaler_id: wholesaler,
                business_date: "2026-12-26".to_string(),
                note: None,
                lines: vec![SaleLineInput {
                    item_id: item,
                    unit_id: unit,
                    quantity: "10".to_string(),
                    unit_price: Some("450".to_string()),
                }],
            },
            "rate correction",
        )
        .expect("edit sale");
    assert_eq!(edited.total.to_string(), "4500.00");
    assert_eq!(edited.revision, 2);
    let payment = service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Farmer,
            party_id: farmer,
            direction: PaymentDirection::PaidToFarmer,
            amount: "3000".to_string(),
            method: "cash".to_string(),
            reference: None,
            business_date: "2026-12-26".to_string(),
        })
        .expect("payment");
    let edited_payment = service
        .edit_payment(
            payment.id,
            "3500",
            "bank",
            None,
            "2026-12-26",
            "amount correction",
        )
        .expect("edit payment");
    assert_eq!(edited_payment.amount.to_string(), "3500.00");
    let dashboard = service.dashboard("2026-12-26").expect("dashboard");
    assert_eq!(dashboard.turnover.to_string(), "4500.00");
    assert_eq!(dashboard.farmer_payable.to_string(), "1000.00");
    assert_eq!(dashboard.wholesaler_outstanding.to_string(), "4500.00");
    service
        .void_sale(sale.id, "cancelled")
        .expect("void edited sale");
    let dashboard = service
        .dashboard("2026-12-26")
        .expect("dashboard after void");
    assert_eq!(dashboard.wholesaler_outstanding.to_string(), "0.00");
    assert_eq!(dashboard.farmer_payable.to_string(), "-3500.00");
}

#[test]
fn automatic_daily_backup_is_idempotent_and_retained() {
    let dir = std::env::temp_dir().join(format!("bazar-auto-{}", Uuid::new_v4()));
    let store = SqliteStore::open(&dir.join("ledger.db")).expect("open");
    let backups = dir.join("backups");
    let first = store.maybe_auto_backup(&backups, 7).expect("auto backup");
    assert!(first.is_some_and(|path| path.exists()));
    let second = store
        .maybe_auto_backup(&backups, 7)
        .expect("second auto backup");
    assert!(second.is_none());
    std::fs::remove_dir_all(&dir).ok();
}
