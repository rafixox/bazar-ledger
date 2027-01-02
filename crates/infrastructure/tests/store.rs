#![allow(clippy::expect_used)]

use bazar_application::{
    CreateParty, LedgerService, RecordPayment, RecordSale, SaleLineInput, SetPriceRule, Store,
};
use bazar_domain::{PartyKind, PaymentDirection};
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
            confirm_distinct: false,
            opening_balance: None,
            business_date: None,
        })
        .expect("farmer");
    let wholesaler = service
        .create_party(CreateParty {
            kind: PartyKind::Wholesaler,
            name: "Karim Traders".to_string(),
            phone: None,
            address: None,
            confirm_distinct: false,
            opening_balance: None,
            business_date: None,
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
            editing_sale_id: None,
            commission_mode: None,
            commission_override_amount: None,
            commission_override_reason: None,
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
    let ledger = service.party_ledger(farmer).expect("ledger");
    assert_eq!(
        ledger.last().expect("entry").running_balance.to_string(),
        "1000.00"
    );
}

#[test]
fn post_sale_full_payment_then_advance_reconciles_ledger_profile_and_due() {
    let (_store, service, farmer, wholesaler, item, unit) = seeded();
    let sale = record_sale(&service, farmer, wholesaler, item, unit);
    assert_eq!(sale.farmer_net_total.to_string(), "4000.00");

    // Pay farmer now: the full farmer net from the saved sale.
    service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Farmer,
            party_id: farmer,
            direction: PaymentDirection::PaidToFarmer,
            amount: sale.farmer_net_total.to_string(),
            method: "cash".to_string(),
            reference: None,
            business_date: "2026-12-26".to_string(),
        })
        .expect("pay full net");
    let profile = service
        .party_profile(farmer, None, None, "", 25, 0)
        .expect("profile after full payment");
    assert_eq!(profile.totals.current_balance.to_string(), "0.00");

    // Add advance payment: extra money stays as farmer advance.
    service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Farmer,
            party_id: farmer,
            direction: PaymentDirection::PaidToFarmer,
            amount: "700".to_string(),
            method: "mobile_banking".to_string(),
            reference: Some("advance note".to_string()),
            business_date: "2026-12-26".to_string(),
        })
        .expect("advance payment");

    let ledger = service.party_ledger(farmer).expect("ledger");
    assert_eq!(
        ledger.last().expect("entry").running_balance.to_string(),
        "-700.00"
    );
    let profile = service
        .party_profile(farmer, None, None, "", 25, 0)
        .expect("profile after advance");
    assert_eq!(profile.totals.current_balance.to_string(), "-700.00");
    assert_eq!(profile.totals.payments_total.to_string(), "4700.00");
    let dashboard = service.dashboard("2026-12-26").expect("dashboard");
    assert_eq!(dashboard.paid.to_string(), "4700.00");
    assert_eq!(dashboard.farmer_payable.to_string(), "-700.00");
    let follow_up = service.due_follow_up("2026-12-26").expect("due follow up");
    assert_eq!(follow_up.farmer_advance_total.to_string(), "700.00");
    assert!(follow_up
        .entries
        .iter()
        .all(|entry| entry.party_id != farmer));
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
            editing_sale_id: None,
            commission_mode: None,
            commission_override_amount: None,
            commission_override_reason: None,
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
                confirm_distinct: false,
                opening_balance: None,
                business_date: None,
            })
            .expect("farmer");
        farmer_id = farmer.id;
        let backup = dir.join("backup.db");
        store.backup_to(&backup).expect("backup");
        assert_eq!(
            bazar_infrastructure::backup::verify_backup(&backup).expect("verify"),
            13
        );
        service
            .create_party(CreateParty {
                kind: PartyKind::Farmer,
                name: "After Backup".to_string(),
                phone: None,
                address: None,
                confirm_distinct: false,
                opening_balance: None,
                business_date: None,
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
                editing_sale_id: None,
                commission_mode: None,
                commission_override_amount: None,
                commission_override_reason: None,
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
fn automatic_daily_backup_refreshes_and_is_retained() {
    let dir = std::env::temp_dir().join(format!("bazar-auto-{}", Uuid::new_v4()));
    let store = SqliteStore::open(&dir.join("ledger.db")).expect("open");
    let backups = dir.join("backups");
    let first = store.maybe_auto_backup(&backups, 7).expect("auto backup");
    assert!(first.is_some_and(|path| path.exists()));
    let second = store
        .maybe_auto_backup(&backups, 7)
        .expect("second auto backup");
    assert!(second.is_some_and(|path| path.exists()));
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn schema_v3_migration_drops_sync_tables_and_keeps_business_data() {
    let dir = std::env::temp_dir().join(format!("bazar-migrate-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).expect("dir");
    let db_path = dir.join("ledger.db");
    let farmer_id;
    {
        let store = Arc::new(SqliteStore::open(&db_path).expect("open"));
        let service = LedgerService::new(store);
        farmer_id = service
            .create_party(CreateParty {
                kind: PartyKind::Farmer,
                name: "Before Migration".to_string(),
                phone: None,
                address: None,
                confirm_distinct: false,
                opening_balance: None,
                business_date: None,
            })
            .expect("farmer")
            .id;
    }
    {
        let conn = rusqlite::Connection::open(&db_path).expect("raw open");
        conn.execute_batch(
            "CREATE TABLE sync_outbox (event_id TEXT PRIMARY KEY);
             CREATE TABLE sync_inbox (event_id TEXT PRIMARY KEY);
             CREATE TABLE sync_conflicts (id TEXT PRIMARY KEY);
             CREATE TABLE sync_checkpoints (id INTEGER PRIMARY KEY);
             CREATE TABLE sync_id_aliases (remote_id TEXT PRIMARY KEY);
             PRAGMA user_version=2;",
        )
        .expect("simulate v2");
    }
    let reopened = SqliteStore::open(&db_path).expect("reopen migrates");
    assert_eq!(
        reopened.diagnostics().expect("diagnostics").schema_version,
        13
    );
    assert_eq!(
        reopened.get_party(farmer_id).expect("party survives").name,
        "Before Migration"
    );
    let conn = rusqlite::Connection::open(&db_path).expect("raw reopen");
    let sync_tables: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name LIKE 'sync_%'",
            [],
            |row| row.get(0),
        )
        .expect("count sync tables");
    assert_eq!(sync_tables, 0);
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn backup_file_round_trip_import_and_corruption_safety() {
    let dir = std::env::temp_dir().join(format!("bazar-backup-file-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).expect("dir");
    let (store_a, service_a, farmer, wholesaler, item, unit) = seeded();
    record_sale(&service_a, farmer, wholesaler, item, unit);
    service_a
        .record_payment(RecordPayment {
            party_kind: PartyKind::Farmer,
            party_id: farmer,
            direction: PaymentDirection::PaidToFarmer,
            amount: "1000".to_string(),
            method: "cash".to_string(),
            reference: None,
            business_date: "2026-12-26".to_string(),
        })
        .expect("payment");
    let backup_path = dir.join("ledger.bazarledger");
    let manifest = store_a.export_backup_file(&backup_path).expect("export");
    assert_eq!(manifest.counts.parties, 2);
    assert_eq!(manifest.counts.sales, 1);
    assert_eq!(manifest.schema_version, 13);

    let store_b = Arc::new(SqliteStore::open(&dir.join("other.db")).expect("store b"));
    let service_b = LedgerService::new(store_b.clone());
    let preview = store_b.preview_backup_file(&backup_path).expect("preview");
    assert_eq!(preview.counts.sales, 1);
    assert_eq!(preview.farmer_payable, "3000.00");
    assert_eq!(preview.wholesaler_outstanding, "4000.00");
    assert_eq!(preview.summary.counts.farmers, 1);
    assert_eq!(preview.summary.counts.wholesalers, 1);
    assert_eq!(preview.summary.counts.farmer_payments, 1);
    assert_eq!(preview.summary.counts.wholesaler_receipts, 0);
    assert_eq!(preview.summary.turnover, "4000.00");
    assert_eq!(preview.summary.paid, "1000.00");
    assert_eq!(preview.summary.received, "0.00");
    assert_eq!(
        preview.summary.first_business_date.as_deref(),
        Some("2026-12-26")
    );
    assert_eq!(preview.current_summary.counts.sales, 0);
    let imported = store_b
        .import_backup_file(&backup_path, None)
        .expect("import");
    assert!(
        std::path::Path::new(&imported.safety_backup_path).exists(),
        "safety backup of previous data must exist"
    );
    let dashboard = service_b.dashboard("2026-12-26").expect("dashboard b");
    assert_eq!(dashboard.turnover.to_string(), "4000.00");
    assert_eq!(dashboard.farmer_payable.to_string(), "3000.00");
    assert_eq!(service_b.list_parties(None, "").expect("parties").len(), 2);

    let reexported = dir.join("reexported.bazarledger");
    store_b
        .export_backup_file(&reexported)
        .expect("re-export after import");
    assert_eq!(
        store_b
            .preview_backup_file(&reexported)
            .expect("preview re-export")
            .counts,
        manifest.counts
    );

    let corrupt = dir.join("corrupt.bazarledger");
    let mut bytes = std::fs::read(&backup_path).expect("read backup");
    let middle = bytes.len() / 2;
    bytes[middle] ^= 0xff;
    std::fs::write(&corrupt, &bytes).expect("write corrupt");
    assert!(store_b.preview_backup_file(&corrupt).is_err());
    assert!(store_b.import_backup_file(&corrupt, None).is_err());
    assert_eq!(
        service_b
            .dashboard("2026-12-26")
            .expect("dashboard after corrupt")
            .farmer_payable
            .to_string(),
        "3000.00",
        "corrupt import must leave live data untouched"
    );

    let not_a_backup = dir.join("notes.txt");
    std::fs::write(&not_a_backup, "hello").expect("write text");
    assert!(store_b.import_backup_file(&not_a_backup, None).is_err());
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn legacy_sqlite_backup_preview_and_import() {
    let dir = std::env::temp_dir().join(format!("bazar-legacy-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).expect("dir");
    let (store_a, service_a, farmer, wholesaler, item, unit) = seeded();
    record_sale(&service_a, farmer, wholesaler, item, unit);
    let legacy = dir.join("auto-2026-12-26.db");
    store_a.backup_to(&legacy).expect("legacy backup");
    let store_b = SqliteStore::open(&dir.join("other.db")).expect("store b");
    let preview = store_b
        .preview_backup_file(&legacy)
        .expect("preview legacy");
    assert_eq!(preview.format, "sqlite");
    assert_eq!(preview.counts.sales, 1);
    store_b
        .import_backup_file(&legacy, None)
        .expect("import legacy");
    assert_eq!(
        store_b
            .get_party(farmer)
            .expect("farmer")
            .balance
            .to_string(),
        "4000.00"
    );
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn party_profile_totals_exclude_voided_and_empty_sections_stay_empty() {
    let (_store, service, farmer, wholesaler, item, unit) = seeded();
    let empty = service
        .party_profile(farmer, None, None, "", 20, 0)
        .expect("empty profile");
    assert!(empty.sales.is_empty());
    assert!(empty.payments.is_empty());
    assert!(empty.ledger.is_empty());
    assert!(empty.item_summary.is_empty());
    assert!(empty.price_rules.is_empty());
    assert_eq!(empty.totals.sales_total.to_string(), "0.00");
    assert_eq!(empty.totals.current_balance.to_string(), "0.00");

    service
        .set_price_rule(SetPriceRule {
            item_id: item,
            unit_id: unit,
            wholesaler_id: Some(wholesaler),
            price: "390".to_string(),
        })
        .expect("wholesaler price");
    service
        .opening_balance(farmer, "500", "2026-12-25", "brought forward")
        .expect("opening");
    let sale = record_sale(&service, farmer, wholesaler, item, unit);
    let voided = record_sale(&service, farmer, wholesaler, item, unit);
    service
        .void_sale(voided.id, "wrong entry")
        .expect("void sale");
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
    let voided_payment = service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Farmer,
            party_id: farmer,
            direction: PaymentDirection::PaidToFarmer,
            amount: "700".to_string(),
            method: "cash".to_string(),
            reference: None,
            business_date: "2026-12-26".to_string(),
        })
        .expect("voided payment");
    service
        .void_payment(voided_payment.id, "wrong amount")
        .expect("void payment");
    let _ = (sale, payment);

    let profile = service
        .party_profile(farmer, None, None, "", 20, 0)
        .expect("farmer profile");
    assert_eq!(profile.party.code, "F-0001");
    assert_eq!(profile.totals.sales_total.to_string(), "4000.00");
    assert_eq!(profile.totals.payments_total.to_string(), "3000.00");
    assert_eq!(profile.totals.opening_total.to_string(), "500.00");
    assert_eq!(profile.totals.current_balance.to_string(), "1500.00");
    assert_eq!(profile.totals.sale_count, 1);
    assert_eq!(profile.totals.payment_count, 1);
    assert_eq!(profile.sales.len(), 2);
    assert_eq!(profile.item_summary.len(), 1);
    assert_eq!(profile.item_summary[0].quantity, "10");
    assert_eq!(profile.item_summary[0].total.to_string(), "4000.00");

    let wholesaler_profile = service
        .party_profile(wholesaler, None, None, "", 20, 0)
        .expect("wholesaler profile");
    assert_eq!(wholesaler_profile.totals.sales_total.to_string(), "4000.00");
    assert_eq!(wholesaler_profile.price_rules.len(), 1);
    assert!(wholesaler_profile.price_rules[0].wholesaler_specific);
    assert_eq!(
        wholesaler_profile.price_rules[0].price.to_string(),
        "390.00"
    );

    let ranged = service
        .party_profile(farmer, Some("2026-12-27"), Some("2026-12-31"), "", 20, 0)
        .expect("ranged profile");
    assert_eq!(ranged.totals.sales_total.to_string(), "0.00");
    assert_eq!(ranged.totals.current_balance.to_string(), "1500.00");
    assert!(ranged.sales.is_empty());
}
