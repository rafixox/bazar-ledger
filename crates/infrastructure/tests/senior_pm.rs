#![allow(clippy::expect_used)]

use bazar_application::{CreateParty, LedgerService, RecordPayment, RecordSale, SaleLineInput};
use bazar_domain::{PartyKind, PaymentDirection};
use bazar_infrastructure::SqliteStore;
use std::sync::Arc;
use uuid::Uuid;

struct Seed {
    _store: Arc<SqliteStore>,
    service: LedgerService,
    farmer: Uuid,
    wholesaler: Uuid,
    item: Uuid,
    unit: Uuid,
}

fn seed() -> Seed {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store.clone());
    let farmer = service
        .create_party(CreateParty {
            kind: PartyKind::Farmer,
            name: "Abdul Karim".to_string(),
            phone: Some("01700000001".to_string()),
            address: None,
            confirm_distinct: false,
            opening_balance: None,
            business_date: None,
        })
        .expect("farmer");
    let wholesaler = service
        .create_party(CreateParty {
            kind: PartyKind::Wholesaler,
            name: "Akter Enterprise".to_string(),
            phone: Some("01700000002".to_string()),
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
    Seed {
        _store: store,
        service,
        farmer: farmer.id,
        wholesaler: wholesaler.id,
        item: item.id,
        unit: unit.id,
    }
}

fn sale(seed: &Seed, date: &str, quantity: &str, price: &str) -> bazar_application::SaleView {
    seed.service
        .record_sale(RecordSale {
            farmer_id: seed.farmer,
            wholesaler_id: seed.wholesaler,
            business_date: date.to_string(),
            note: None,
            lines: vec![SaleLineInput {
                item_id: seed.item,
                unit_id: seed.unit,
                quantity: quantity.to_string(),
                unit_price: Some(price.to_string()),
            }],
            editing_sale_id: None,
            commission_mode: None,
            commission_override_amount: None,
            commission_override_reason: None,
        })
        .expect("sale")
}

fn payment(
    seed: &Seed,
    kind: PartyKind,
    party: Uuid,
    direction: PaymentDirection,
    amount: &str,
    date: &str,
) -> bazar_application::PaymentView {
    seed.service
        .record_payment(RecordPayment {
            party_kind: kind,
            party_id: party,
            direction,
            amount: amount.to_string(),
            method: "cash".to_string(),
            reference: None,
            business_date: date.to_string(),
        })
        .expect("payment")
}

#[test]
fn due_follow_up_ages_oldest_unpaid_first_and_reconciles() {
    let seed = seed();
    seed.service
        .opening_balance(seed.farmer, "500", "2026-12-01", "old due")
        .expect("farmer opening");
    seed.service
        .opening_balance(seed.wholesaler, "1000", "2026-12-01", "old due")
        .expect("wholesaler opening");
    sale(&seed, "2026-12-10", "10", "400");
    payment(
        &seed,
        PartyKind::Farmer,
        seed.farmer,
        PaymentDirection::PaidToFarmer,
        "600",
        "2026-12-12",
    );
    payment(
        &seed,
        PartyKind::Wholesaler,
        seed.wholesaler,
        PaymentDirection::ReceivedFromWholesaler,
        "1500",
        "2026-12-12",
    );

    let follow_up = seed
        .service
        .due_follow_up("2026-12-20")
        .expect("due follow up");
    assert_eq!(follow_up.farmer_due_total.to_string(), "3900.00");
    assert_eq!(follow_up.wholesaler_due_total.to_string(), "3500.00");
    assert_eq!(follow_up.farmer_due_count, 1);
    assert_eq!(follow_up.wholesaler_due_count, 1);
    assert_eq!(follow_up.farmer_advance_total.to_string(), "0.00");
    assert_eq!(follow_up.wholesaler_advance_total.to_string(), "0.00");
    assert_eq!(follow_up.entries.len(), 2);
    assert_eq!(follow_up.entries[0].party_name, "Abdul Karim");
    assert_eq!(follow_up.entries[0].oldest_due_date, "2026-12-10");
    assert_eq!(follow_up.entries[0].age_days, 10);
    assert_eq!(
        follow_up.entries[0].last_payment_date.as_deref(),
        Some("2026-12-12")
    );
    assert_eq!(follow_up.entries[1].party_name, "Akter Enterprise");
    assert_eq!(follow_up.entries[1].oldest_due_date, "2026-12-10");
    assert_eq!(follow_up.entries[1].age_days, 10);

    let dashboard = seed.service.dashboard("2026-12-20").expect("dashboard");
    assert_eq!(dashboard.farmer_payable, follow_up.farmer_due_total);
    assert_eq!(
        dashboard.wholesaler_outstanding,
        follow_up.wholesaler_due_total
    );
}

#[test]
fn due_follow_up_advance_offsets_later_sale() {
    let seed = seed();
    payment(
        &seed,
        PartyKind::Farmer,
        seed.farmer,
        PaymentDirection::PaidToFarmer,
        "1000",
        "2026-12-01",
    );
    payment(
        &seed,
        PartyKind::Wholesaler,
        seed.wholesaler,
        PaymentDirection::ReceivedFromWholesaler,
        "1500",
        "2026-12-01",
    );
    let advance_only = seed
        .service
        .due_follow_up("2026-12-02")
        .expect("advance follow up");
    assert_eq!(advance_only.farmer_advance_total.to_string(), "1000.00");
    assert_eq!(advance_only.wholesaler_advance_total.to_string(), "1500.00");
    assert_eq!(advance_only.farmer_advance_count, 1);
    assert_eq!(advance_only.wholesaler_advance_count, 1);
    assert!(advance_only.entries.is_empty());

    sale(&seed, "2026-12-10", "10", "400");

    let follow_up = seed
        .service
        .due_follow_up("2026-12-20")
        .expect("due follow up");
    assert_eq!(follow_up.farmer_due_total.to_string(), "3000.00");
    assert_eq!(follow_up.wholesaler_due_total.to_string(), "2500.00");
    assert!(follow_up
        .entries
        .iter()
        .all(|entry| entry.oldest_due_date == "2026-12-10" && entry.age_days == 10));
}

#[test]
fn day_close_counts_cancelled_separately_and_reports_missing_backup() {
    let seed = seed();
    sale(&seed, "2026-12-26", "10", "400");
    let cancelled_sale = sale(&seed, "2026-12-26", "1", "100");
    seed.service
        .void_sale(cancelled_sale.id, "wrong entry")
        .expect("void sale");
    payment(
        &seed,
        PartyKind::Farmer,
        seed.farmer,
        PaymentDirection::PaidToFarmer,
        "3000",
        "2026-12-26",
    );
    payment(
        &seed,
        PartyKind::Wholesaler,
        seed.wholesaler,
        PaymentDirection::ReceivedFromWholesaler,
        "2500",
        "2026-12-26",
    );
    let cancelled_payment = payment(
        &seed,
        PartyKind::Farmer,
        seed.farmer,
        PaymentDirection::PaidToFarmer,
        "50",
        "2026-12-26",
    );
    seed.service
        .void_payment(cancelled_payment.id, "wrong amount")
        .expect("void payment");

    let close = seed.service.day_close("2026-12-26").expect("day close");
    assert_eq!(close.turnover.to_string(), "4000.00");
    assert_eq!(close.received.to_string(), "2500.00");
    assert_eq!(close.paid.to_string(), "3000.00");
    assert_eq!(close.farmer_payable.to_string(), "1000.00");
    assert_eq!(close.wholesaler_outstanding.to_string(), "1500.00");
    assert_eq!(close.sale_count, 1);
    assert_eq!(close.cancelled_sale_count, 1);
    assert_eq!(close.farmer_payment_count, 1);
    assert_eq!(close.wholesaler_receipt_count, 1);
    assert_eq!(close.cancelled_payment_count, 1);
    assert_eq!(close.top_items.len(), 1);
    assert_eq!(close.top_items[0].item_name, "Potato");
    assert_eq!(close.top_items[0].total.to_string(), "4000.00");
    assert_eq!(close.backup_status, "missing");
    assert!(close.last_backup_at.is_none());
    assert!(close.backup_age_days.is_none());
}

#[test]
fn day_close_backup_health_recent_and_old() {
    let dir = std::env::temp_dir().join(format!("bazar-senior-pm-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).expect("dir");
    let db_path = dir.join("ledger.db");
    let store = Arc::new(SqliteStore::open(&db_path).expect("open"));
    let service = LedgerService::new(store.clone());
    let backup_path = dir.join("backup.bazarledger");
    store.export_backup_file(&backup_path).expect("backup");

    let recent = service.day_close("2026-12-26").expect("recent close");
    assert_eq!(recent.backup_status, "recent");
    assert_eq!(recent.backup_age_days, Some(0));
    assert!(recent.last_backup_at.is_some());

    {
        let conn = rusqlite::Connection::open(&db_path).expect("raw db");
        conn.execute(
            "UPDATE app_settings SET value='2020-01-01T00:00:00+00:00' WHERE key='last_backup_at'",
            [],
        )
        .expect("age backup");
    }
    let old = service.day_close("2026-12-26").expect("old close");
    assert_eq!(old.backup_status, "old");
    assert!(old.backup_age_days.expect("age") > 7);

    let _ = std::fs::remove_dir_all(dir);
}
