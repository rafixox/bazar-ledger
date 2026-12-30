#![allow(clippy::expect_used, clippy::unwrap_used)]

use std::sync::Arc;

use bazar_application::{CreateParty, LedgerService, RecordPayment, RecordSale, SaleLineInput};
use bazar_domain::{PartyKind, PaymentDirection};
use bazar_infrastructure::SqliteStore;

fn service() -> (Arc<SqliteStore>, LedgerService) {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store.clone());
    (store, service)
}

fn party(service: &LedgerService, kind: PartyKind, name: &str) -> bazar_application::PartyView {
    service
        .create_party(CreateParty {
            kind,
            name: name.to_string(),
            phone: None,
            address: None,
            opening_balance: None,
            confirm_distinct: true,
            business_date: None,
        })
        .expect("party")
}

#[test]
fn two_devices_offline_week_merge_totals_and_conflict() {
    // Device A seeds master data and syncs to B.
    let (store_a, a) = service();
    let farmer = party(&a, PartyKind::Farmer, "Abdul Karim");
    let wholesaler = party(&a, PartyKind::Wholesaler, "Akter Enterprise");
    let unit = a
        .list_units()
        .expect("units")
        .into_iter()
        .find(|unit| unit.symbol == "kg")
        .expect("kg unit");
    let item = a.create_item("Onion").expect("item");
    let snap_a = store_a
        .device_snapshot("device-a", "Office")
        .expect("snap a");
    store_a.device_mark_uploaded(&snap_a).expect("mark a");

    let (store_b, b) = service();
    let report = store_b.device_merge(&snap_a).expect("merge into b");
    assert!(report.applied >= 3, "applied {}", report.applied);
    assert_eq!(report.conflicts, 0);
    let snap_b = store_b.device_snapshot("device-b", "Home").expect("snap b");
    store_b.device_mark_uploaded(&snap_b).expect("mark b");

    // Offline week: A sells, B sells and pays; both edit farmer phone.
    let sale = |service: &LedgerService, price: &str| {
        service
            .record_sale(RecordSale {
                business_date: "2026-12-27".to_string(),
                farmer_id: farmer.id,
                wholesaler_id: wholesaler.id,
                note: None,
                lines: vec![SaleLineInput {
                    item_id: item.id,
                    unit_id: unit.id,
                    quantity: "10".to_string(),
                    unit_price: Some(price.to_string()),
                }],
                editing_sale_id: None,
                commission_mode: None,
                commission_override_amount: None,
                commission_override_reason: None,
            })
            .expect("sale")
    };
    sale(&a, "50");
    sale(&b, "60");
    b.record_payment(RecordPayment {
        party_kind: PartyKind::Farmer,
        party_id: farmer.id,
        direction: PaymentDirection::PaidToFarmer,
        amount: "200".to_string(),
        method: "cash".to_string(),
        reference: None,
        business_date: "2026-12-27".to_string(),
    })
    .expect("payment");

    // Both rename the farmer differently: same-row conflict.
    a.update_party(farmer.id, "Abdul Karim Mia", None, None, true)
        .expect("edit a");
    b.update_party(farmer.id, "Karim Uddin", None, None, true)
        .expect("edit b");

    // B uploads, A polls and merges.
    let snap_b2 = store_b
        .device_snapshot("device-b", "Home")
        .expect("snap b2");
    let report = store_a.device_merge(&snap_b2).expect("merge into a");
    assert!(report.applied >= 2, "sale+payment applied: {report:?}");
    assert_eq!(report.conflicts, 1, "farmer rename conflict: {report:?}");

    // Totals on A now include both sales and the payment.
    let dashboard = a.dashboard("2026-12-27").expect("dashboard");
    assert_eq!(dashboard.turnover.to_string(), "1100.00");
    assert_eq!(dashboard.paid.to_string(), "200.00");

    // Conflict inbox: local kept until resolved, then remote wins.
    let conflicts = store_a.device_conflicts().expect("conflicts");
    assert_eq!(conflicts.len(), 1);
    assert_eq!(
        a.get_party(farmer.id).expect("local kept").name,
        "Abdul Karim Mia"
    );
    store_a
        .device_resolve_conflict(&conflicts[0].id, true)
        .expect("resolve");
    assert_eq!(
        a.get_party(farmer.id).expect("remote applied").name,
        "Karim Uddin"
    );
    assert!(store_a.device_conflicts().expect("empty").is_empty());

    // Re-merge same snapshot: no duplicates, no new conflicts.
    let report = store_a.device_merge(&snap_b2).expect("remerge");
    assert_eq!(report.conflicts, 0);
    let dashboard = a.dashboard("2026-12-27").expect("dashboard again");
    assert_eq!(dashboard.turnover.to_string(), "1100.00");
}
