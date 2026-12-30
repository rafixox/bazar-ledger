#![allow(clippy::expect_used)]

use bazar_application::{CreateParty, LedgerService, RecordPayment, RecordSale, SaleLineInput};
use bazar_domain::{PartyKind, PaymentDirection};
use bazar_infrastructure::SqliteStore;
use std::sync::Arc;
use uuid::Uuid;

fn sale(farmer: Uuid, wholesaler: Uuid, item: Uuid, unit: Uuid, price: &str) -> RecordSale {
    RecordSale {
        farmer_id: farmer,
        wholesaler_id: wholesaler,
        business_date: "2026-12-26".to_string(),
        note: Some("journey".to_string()),
        lines: vec![SaleLineInput {
            item_id: item,
            unit_id: unit,
            quantity: "10".to_string(),
            unit_price: Some(price.to_string()),
        }],
        editing_sale_id: None,
        commission_mode: None,
        commission_override_amount: None,
        commission_override_reason: None,
    }
}

#[test]
fn operator_journey_enroll_sell_pay_edit_void_backup_import() {
    let dir = std::env::temp_dir().join(format!("bazar-journey-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).expect("dir");
    let store = Arc::new(SqliteStore::open(&dir.join("main.db")).expect("store"));
    let service = LedgerService::new(store.clone());
    let farmer = service
        .create_party(CreateParty {
            kind: PartyKind::Farmer,
            name: "Journey Farmer".into(),
            phone: Some("01700000000".into()),
            address: Some("Charpara".into()),
            confirm_distinct: false,
            opening_balance: Some("500".into()),
            business_date: Some("2026-12-26".into()),
        })
        .expect("enroll farmer");
    let wholesaler = service
        .create_party(CreateParty {
            kind: PartyKind::Wholesaler,
            name: "Journey Traders".into(),
            phone: None,
            address: None,
            confirm_distinct: false,
            opening_balance: None,
            business_date: None,
        })
        .expect("enroll wholesaler");
    assert_eq!(farmer.code, "F-0001");
    assert_eq!(wholesaler.code, "W-0001");
    let item = service.create_item("Onion").expect("item");
    let unit = service
        .list_units()
        .expect("units")
        .into_iter()
        .find(|unit| unit.symbol == "kg")
        .expect("kg");

    let recorded = service
        .record_sale(sale(farmer.id, wholesaler.id, item.id, unit.id, "55"))
        .expect("sell");
    assert_eq!(recorded.total.to_string(), "550.00");
    service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Farmer,
            party_id: farmer.id,
            direction: PaymentDirection::PaidToFarmer,
            amount: "300".into(),
            method: "cash".into(),
            reference: None,
            business_date: "2026-12-26".into(),
        })
        .expect("pay farmer");
    service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Wholesaler,
            party_id: wholesaler.id,
            direction: PaymentDirection::ReceivedFromWholesaler,
            amount: "200".into(),
            method: "bank".into(),
            reference: None,
            business_date: "2026-12-26".into(),
        })
        .expect("receipt");

    let edited = service
        .edit_sale(
            recorded.id,
            sale(farmer.id, wholesaler.id, item.id, unit.id, "60"),
            "price corrected",
        )
        .expect("edit sale");
    assert_eq!(edited.total.to_string(), "600.00");
    let second = service
        .record_sale(sale(farmer.id, wholesaler.id, item.id, unit.id, "10"))
        .expect("second sale");
    service
        .void_sale(second.id, "entered twice")
        .expect("void sale");

    let profile = service
        .party_profile(farmer.id, None, None, "", 25, 0)
        .expect("profile");
    assert_eq!(profile.totals.current_balance.to_string(), "800.00");
    assert_eq!(profile.totals.sales_total.to_string(), "600.00");
    let dashboard = service.dashboard("2026-12-26").expect("report dashboard");
    assert_eq!(dashboard.turnover.to_string(), "600.00");
    assert_eq!(dashboard.farmer_payable.to_string(), "800.00");
    assert_eq!(dashboard.wholesaler_outstanding.to_string(), "400.00");

    let backup = dir.join("journey.bazarledger");
    store.export_backup_file(&backup).expect("backup");
    let restored_store =
        Arc::new(SqliteStore::open(&dir.join("restored.db")).expect("restored store"));
    let preview = restored_store
        .preview_backup_file(&backup)
        .expect("preview");
    restored_store
        .import_backup_file(&backup, Some(&preview.file_sha256))
        .expect("import");
    let restored = LedgerService::new(restored_store);
    let restored_dashboard = restored
        .dashboard("2026-12-26")
        .expect("restored dashboard");
    assert_eq!(restored_dashboard.farmer_payable.to_string(), "800.00");
    assert_eq!(
        restored_dashboard.wholesaler_outstanding.to_string(),
        "400.00"
    );
    std::fs::remove_dir_all(&dir).ok();
}
