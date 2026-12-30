#![allow(clippy::expect_used)]

use bazar_application::{CreateParty, LedgerService, RecordSale, SaleLineInput};
use bazar_domain::PartyKind;
use bazar_infrastructure::SqliteStore;
use std::sync::Arc;
use uuid::Uuid;

struct Fixture {
    service: LedgerService,
    farmer: Uuid,
    wholesaler: Uuid,
    item: Uuid,
    kg: Uuid,
    bag: Uuid,
    crate_unit: Uuid,
}

fn fixture() -> Fixture {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    let farmer = service
        .create_party(CreateParty {
            kind: PartyKind::Farmer,
            name: "Rahim Uddin".to_string(),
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
    let units = service.list_units().expect("units");
    let unit = |symbol: &str| {
        units
            .iter()
            .find(|unit| unit.symbol == symbol)
            .expect("unit")
            .id
    };
    Fixture {
        service,
        farmer: farmer.id,
        wholesaler: wholesaler.id,
        item: item.id,
        kg: unit("kg"),
        bag: unit("bag"),
        crate_unit: unit("crate"),
    }
}

fn sale(f: &Fixture, date: &str, unit: Uuid, quantity: &str, price: &str) -> Uuid {
    f.service
        .record_sale(RecordSale {
            farmer_id: f.farmer,
            wholesaler_id: f.wholesaler,
            business_date: date.to_string(),
            note: None,
            lines: vec![SaleLineInput {
                item_id: f.item,
                unit_id: unit,
                quantity: quantity.to_string(),
                unit_price: Some(price.to_string()),
            }],
            editing_sale_id: None,
            commission_mode: None,
            commission_override_amount: None,
            commission_override_reason: None,
        })
        .expect("sale")
        .id
}

#[test]
fn daily_average_min_max_per_kg_across_units() {
    let f = fixture();
    // Bag pack weight 50 kg for this item.
    f.service
        .set_item_unit_kg(f.item, f.bag, "50")
        .expect("pack kg");
    // Day 1: 100 kg at 40/kg, and 2 bags (100 kg) at 2200/bag = 44/kg.
    sale(&f, "2026-12-28", f.kg, "100", "40");
    sale(&f, "2026-12-28", f.bag, "2", "2200");
    // Day 2: 50 kg at 46/kg.
    sale(&f, "2026-12-29", f.kg, "50", "46");
    // Cancelled day-2 sale must not count.
    let cancelled = sale(&f, "2026-12-29", f.kg, "10", "99");
    f.service.void_sale(cancelled, "Wrong price").expect("void");

    let history = f
        .service
        .price_history(f.item, "2026-12-28", "2026-12-30")
        .expect("history");
    assert_eq!(history.basis, "per_kg");
    assert_eq!(history.excluded_line_count, 0);
    assert_eq!(history.points.len(), 2);

    let day1 = &history.points[0];
    assert_eq!(day1.date, "2026-12-28");
    // Weighted: (4000 + 4400) / 200 kg.
    assert_eq!(day1.average_price.to_string(), "42.00");
    assert_eq!(day1.lowest_price.to_string(), "40.00");
    assert_eq!(day1.highest_price.to_string(), "44.00");
    assert_eq!(day1.sale_count, 2);
    assert_eq!(day1.total_kg.to_string(), "200");
    assert_eq!(day1.total.to_string(), "8400.00");

    let day2 = &history.points[1];
    assert_eq!(day2.average_price.to_string(), "46.00");
    assert_eq!(day2.sale_count, 1);
    assert_eq!(day2.total_kg.to_string(), "50");
}

#[test]
fn missing_kg_lines_excluded_and_counted_not_mixed() {
    let f = fixture();
    sale(&f, "2026-12-28", f.kg, "100", "40");
    // Crate has no kg weight anywhere: excluded from a per-kg graph.
    sale(&f, "2026-12-28", f.crate_unit, "5", "900");

    let history = f
        .service
        .price_history(f.item, "2026-12-28", "2026-12-28")
        .expect("history");
    assert_eq!(history.basis, "per_kg");
    assert_eq!(history.excluded_line_count, 1);
    assert_eq!(history.points.len(), 1);
    assert_eq!(history.points[0].average_price.to_string(), "40.00");
    assert_eq!(history.points[0].sale_count, 1);
}

#[test]
fn per_unit_fallback_uses_dominant_unit_only() {
    let f = fixture();
    // No kg conversion for bag or crate at all.
    sale(&f, "2026-12-27", f.bag, "10", "2000");
    sale(&f, "2026-12-28", f.bag, "10", "2100");
    sale(&f, "2026-12-28", f.bag, "5", "2400");
    sale(&f, "2026-12-28", f.crate_unit, "3", "800");

    let history = f
        .service
        .price_history(f.item, "2026-12-27", "2026-12-28")
        .expect("history");
    assert_eq!(history.basis, "per_unit");
    assert_eq!(history.unit_name.as_deref(), Some("Bag"));
    assert_eq!(history.excluded_line_count, 1);
    assert_eq!(history.points.len(), 2);
    assert_eq!(history.points[0].average_price.to_string(), "2000.00");
    // Weighted by quantity: (21000 + 12000) / 15.
    assert_eq!(history.points[1].average_price.to_string(), "2200.00");
    assert_eq!(history.points[1].lowest_price.to_string(), "2100.00");
    assert_eq!(history.points[1].highest_price.to_string(), "2400.00");
    assert_eq!(history.points[1].quantity, "15");
}

#[test]
fn old_sale_without_snapshot_uses_current_kg_setting() {
    let f = fixture();
    // Sale recorded before any kg weight exists: no snapshot.
    sale(&f, "2026-12-28", f.bag, "2", "2200");
    // Owner sets the pack weight afterwards.
    f.service
        .set_item_unit_kg(f.item, f.bag, "50")
        .expect("pack kg");

    let history = f
        .service
        .price_history(f.item, "2026-12-28", "2026-12-28")
        .expect("history");
    assert_eq!(history.basis, "per_kg");
    assert_eq!(history.current_conversion_line_count, 1);
    assert_eq!(history.points[0].average_price.to_string(), "44.00");
    assert_eq!(history.points[0].total_kg.to_string(), "100");
}

#[test]
fn empty_and_single_day_and_edited_sale_current_values() {
    let f = fixture();
    let empty = f
        .service
        .price_history(f.item, "2026-12-01", "2026-12-30")
        .expect("empty");
    assert!(empty.points.is_empty());
    assert_eq!(empty.excluded_line_count, 0);

    let id = sale(&f, "2026-12-29", f.kg, "20", "30");
    let single = f
        .service
        .price_history(f.item, "2026-12-29", "2026-12-29")
        .expect("single");
    assert_eq!(single.points.len(), 1);
    assert_eq!(single.points[0].average_price.to_string(), "30.00");
    assert_eq!(single.points[0].lowest_price.to_string(), "30.00");
    assert_eq!(single.points[0].highest_price.to_string(), "30.00");

    // Edit the price: graph uses current values, counted once.
    f.service
        .edit_sale(
            id,
            RecordSale {
                farmer_id: f.farmer,
                wholesaler_id: f.wholesaler,
                business_date: "2026-12-29".to_string(),
                note: None,
                lines: vec![SaleLineInput {
                    item_id: f.item,
                    unit_id: f.kg,
                    quantity: "20".to_string(),
                    unit_price: Some("36".to_string()),
                }],
                editing_sale_id: None,
                commission_mode: None,
                commission_override_amount: None,
                commission_override_reason: None,
            },
            "Price corrected",
        )
        .expect("edit");
    let edited = f
        .service
        .price_history(f.item, "2026-12-29", "2026-12-29")
        .expect("edited");
    assert_eq!(edited.points.len(), 1);
    assert_eq!(edited.points[0].average_price.to_string(), "36.00");
    assert_eq!(edited.points[0].sale_count, 1);
}
