#![allow(clippy::expect_used)]

use bazar_application::{
    ArotSettings, CreateParty, KhajnaPayoutInput, LedgerService, OperatorEntryInput, RecordPayment,
    RecordSale, SaleLineInput,
};
use bazar_domain::{ChargeBasis, CommissionMode, PartyKind, PaymentDirection};
use bazar_infrastructure::SqliteStore;
use std::sync::Arc;
use uuid::Uuid;

struct Fixture {
    store: Arc<SqliteStore>,
    service: LedgerService,
    farmer: Uuid,
    wholesaler: Uuid,
    item: Uuid,
    bag: Uuid,
}

fn fixture() -> Fixture {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store.clone());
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
    let bag = service
        .list_units()
        .expect("units")
        .into_iter()
        .find(|unit| unit.symbol == "bag")
        .expect("bag");
    Fixture {
        store,
        service,
        farmer: farmer.id,
        wholesaler: wholesaler.id,
        item: item.id,
        bag: bag.id,
    }
}

fn sale_input(f: &Fixture, quantity: &str, price: &str) -> RecordSale {
    RecordSale {
        farmer_id: f.farmer,
        wholesaler_id: f.wholesaler,
        business_date: "2026-12-30".to_string(),
        note: None,
        lines: vec![SaleLineInput {
            item_id: f.item,
            unit_id: f.bag,
            quantity: quantity.to_string(),
            unit_price: Some(price.to_string()),
        }],
        editing_sale_id: None,
        commission_mode: None,
        commission_override_amount: None,
        commission_override_reason: None,
    }
}

fn settings(
    commission: Option<(ChargeBasis, &str)>,
    khajna: Option<(ChargeBasis, &str)>,
) -> ArotSettings {
    ArotSettings {
        commission_mode: CommissionMode::PerProduct,
        commission_enabled: commission.is_some(),
        commission_basis: commission.map(|c| c.0).unwrap_or(ChargeBasis::Percent),
        commission_rate: commission
            .map(|c| c.1.to_string())
            .unwrap_or_else(|| "0".to_string()),
        khajna_enabled: khajna.is_some(),
        khajna_basis: khajna.map(|c| c.0).unwrap_or(ChargeBasis::Percent),
        khajna_rate: khajna
            .map(|c| c.1.to_string())
            .unwrap_or_else(|| "0".to_string()),
        khajna_recipient_name: if khajna.is_some() {
            "Karwan Bazar Samity".to_string()
        } else {
            String::new()
        },
        khajna_recipient_kind: "samity".to_string(),
        revision: 1,
    }
}

#[test]
fn defaults_off_old_behaviour_unchanged() {
    let f = fixture();
    let defaults = f.service.arot_settings().expect("settings");
    assert!(!defaults.commission_enabled);
    assert!(!defaults.khajna_enabled);
    assert_eq!(defaults.commission_rate, "0");
    assert_eq!(defaults.khajna_rate, "0");
    let sale = f
        .service
        .record_sale(sale_input(&f, "10", "400"))
        .expect("sale");
    assert_eq!(sale.total.to_string(), "4000.00");
    assert_eq!(sale.total_kg.to_string(), "0");
    assert_eq!(sale.commission_total.to_string(), "0.00");
    assert_eq!(sale.farmer_net_total.to_string(), "4000.00");
    assert_eq!(sale.khajna_total.to_string(), "0.00");
    assert_eq!(sale.wholesaler_total.to_string(), "4000.00");
    assert_eq!(
        f.service
            .get_party(f.farmer)
            .expect("farmer")
            .balance
            .to_string(),
        "4000.00"
    );
    assert_eq!(
        f.service
            .get_party(f.wholesaler)
            .expect("wholesaler")
            .balance
            .to_string(),
        "4000.00"
    );
}

#[test]
fn kg_precedence_snapshot_and_percent_commission_khajna() {
    let f = fixture();
    f.service
        .set_unit_kg(f.bag, Some("50".to_string()))
        .expect("unit kg");
    f.service
        .set_item_unit_kg(f.item, f.bag, "52.5")
        .expect("pack kg");
    f.service
        .update_arot_settings(settings(
            Some((ChargeBasis::Percent, "5")),
            Some((ChargeBasis::Percent, "2")),
        ))
        .expect("settings");
    let preview = f
        .service
        .preview_sale(sale_input(&f, "10", "400"))
        .expect("preview");
    assert_eq!(preview.total_kg.to_string(), "525");
    assert_eq!(preview.commission_total.to_string(), "200.00");
    assert_eq!(preview.farmer_net_total.to_string(), "3800.00");
    assert_eq!(preview.khajna_total.to_string(), "80.00");
    assert_eq!(preview.wholesaler_total.to_string(), "4080.00");
    let sale = f
        .service
        .record_sale(sale_input(&f, "10", "400"))
        .expect("sale");
    assert_eq!(
        sale.lines[0].kg_per_unit.map(|v| v.to_string()),
        Some("52.5".to_string())
    );
    // Changing conversion later does not rewrite the snapshot.
    f.service
        .set_item_unit_kg(f.item, f.bag, "60")
        .expect("change kg");
    let listed = f
        .service
        .list_sales(Some("2026-12-30"), "", None, 25, 0)
        .expect("sales");
    assert_eq!(listed.items[0].id, sale.id);
    assert_eq!(listed.items[0].total_kg.to_string(), "525");
    assert_eq!(
        f.service
            .get_party(f.farmer)
            .expect("farmer")
            .balance
            .to_string(),
        "3800.00"
    );
    assert_eq!(
        f.service
            .get_party(f.wholesaler)
            .expect("wholesaler")
            .balance
            .to_string(),
        "4080.00"
    );
    let farmer_ledger = f.service.party_ledger(f.farmer).expect("ledger");
    assert!(farmer_ledger
        .iter()
        .any(|e| e.movement_type == "farmer_commission" && e.amount.to_string() == "-200.00"));
    let wholesaler_ledger = f.service.party_ledger(f.wholesaler).expect("ledger");
    assert!(wholesaler_ledger
        .iter()
        .any(|e| e.movement_type == "wholesaler_khajna" && e.amount.to_string() == "80.00"));
}

#[test]
fn per_kg_commission_missing_kg_blocks_and_overrides_win() {
    let f = fixture();
    f.service
        .update_arot_settings(settings(Some((ChargeBasis::PerKg, "3")), None))
        .expect("settings");
    let error = f
        .service
        .preview_sale(sale_input(&f, "10", "400"))
        .expect_err("missing kg");
    assert!(
        error.to_string().contains("kg weight is missing"),
        "{error}"
    );
    f.service
        .set_unit_kg(f.bag, Some("50".to_string()))
        .expect("kg");
    let preview = f
        .service
        .preview_sale(sale_input(&f, "10", "400"))
        .expect("preview");
    assert_eq!(preview.commission_total.to_string(), "1500.00");
    // Item override 0 exempts the item.
    f.service
        .set_item_commission(f.item, Some(ChargeBasis::PerKg), Some("0".to_string()))
        .expect("item override");
    let preview = f
        .service
        .preview_sale(sale_input(&f, "10", "400"))
        .expect("preview");
    assert_eq!(preview.commission_total.to_string(), "0.00");
    // Per product: item override beats farmer override.
    f.service
        .set_party_commission(f.farmer, Some(ChargeBasis::Percent), Some("10".to_string()))
        .expect("farmer override");
    let preview = f
        .service
        .preview_sale(sale_input(&f, "10", "400"))
        .expect("preview");
    assert_eq!(preview.commission_mode, CommissionMode::PerProduct);
    assert_eq!(preview.commission_total.to_string(), "0.00");
    assert_eq!(preview.lines[0].commission_source, "item");
    // Manual override beats all; amount only, no reason needed.
    let mut input = sale_input(&f, "10", "400");
    input.commission_override_amount = Some("123.45".to_string());
    let preview = f
        .service
        .preview_sale(input.clone())
        .expect("manual preview");
    assert_eq!(preview.commission_total.to_string(), "123.45");
    // A historical reason still previews and is kept for display.
    input.commission_override_reason = Some("Agreed at counter".to_string());
    let preview = f
        .service
        .preview_sale(input)
        .expect("historical reason preview");
    assert_eq!(preview.commission_total.to_string(), "123.45");
    assert_eq!(preview.farmer_net_total.to_string(), "3876.55");
}

#[test]
fn khajna_fixed_collected_owed_payout_and_profit_separate() {
    let f = fixture();
    f.service
        .set_unit_kg(f.bag, Some("50".to_string()))
        .expect("kg");
    f.service
        .update_arot_settings(settings(
            Some((ChargeBasis::PerKg, "2")),
            Some((ChargeBasis::Fixed, "100")),
        ))
        .expect("settings");
    let sale = f
        .service
        .record_sale(sale_input(&f, "10", "400"))
        .expect("sale");
    assert_eq!(sale.commission_total.to_string(), "1000.00");
    assert_eq!(sale.khajna_total.to_string(), "100.00");
    assert_eq!(sale.wholesaler_total.to_string(), "4100.00");
    // Wholesaler pays part; khajna is collected first inside the sale.
    f.service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Wholesaler,
            party_id: f.wholesaler,
            direction: PaymentDirection::ReceivedFromWholesaler,
            amount: "50".to_string(),
            method: "cash".to_string(),
            reference: None,
            business_date: "2026-12-30".to_string(),
        })
        .expect("receipt");
    f.service
        .create_operator_entry(OperatorEntryInput {
            kind: "expense".to_string(),
            category: "Labour".to_string(),
            amount: "300".to_string(),
            business_date: "2026-12-30".to_string(),
            method: "cash".to_string(),
            reference: None,
            note: None,
        })
        .expect("expense");
    f.service
        .create_operator_entry(OperatorEntryInput {
            kind: "other_income".to_string(),
            category: "Weighing".to_string(),
            amount: "50".to_string(),
            business_date: "2026-12-30".to_string(),
            method: "cash".to_string(),
            reference: None,
            note: None,
        })
        .expect("other income");
    let report = f
        .service
        .profit_report("2026-12-30", "2026-12-30")
        .expect("report");
    assert_eq!(report.commission_income.to_string(), "1000.00");
    assert_eq!(report.net_profit.to_string(), "750.00");
    assert_eq!(report.total_kg.to_string(), "500");
    assert_eq!(report.khajna_charged.to_string(), "100.00");
    assert_eq!(report.khajna_collected.to_string(), "50.00");
    assert_eq!(report.khajna_owed.to_string(), "100.00");
    // Payout to samity is not an expense and does not change profit.
    f.service
        .create_khajna_payout(KhajnaPayoutInput {
            recipient_name: "Karwan Bazar Samity".to_string(),
            recipient_kind: "samity".to_string(),
            amount: "100".to_string(),
            business_date: "2026-12-30".to_string(),
            method: "bank".to_string(),
            reference: Some("RCPT-1".to_string()),
            note: None,
        })
        .expect("payout");
    let report = f
        .service
        .profit_report("2026-12-30", "2026-12-30")
        .expect("report");
    assert_eq!(report.net_profit.to_string(), "750.00");
    assert_eq!(report.khajna_paid_out.to_string(), "100.00");
    assert_eq!(report.khajna_owed.to_string(), "0.00");
    assert_eq!(report.khajna_collected_not_paid.to_string(), "-50.00");
    let day = f.service.day_close("2026-12-30").expect("day close");
    assert_eq!(day.net_profit.to_string(), "750.00");
    assert_eq!(day.khajna_owed.to_string(), "0.00");
}

#[test]
fn edit_and_cancel_reverse_commission_and_khajna() {
    let f = fixture();
    f.service
        .update_arot_settings(settings(
            Some((ChargeBasis::Percent, "5")),
            Some((ChargeBasis::Percent, "2")),
        ))
        .expect("settings");
    let sale = f
        .service
        .record_sale(sale_input(&f, "10", "400"))
        .expect("sale");
    assert_eq!(
        f.service
            .get_party(f.farmer)
            .expect("farmer")
            .balance
            .to_string(),
        "3800.00"
    );
    let edited = f
        .service
        .edit_sale(sale.id, sale_input(&f, "5", "400"), "Quantity corrected")
        .expect("edit");
    assert_eq!(edited.commission_total.to_string(), "100.00");
    assert_eq!(edited.khajna_total.to_string(), "40.00");
    assert_eq!(
        f.service
            .get_party(f.farmer)
            .expect("farmer")
            .balance
            .to_string(),
        "1900.00"
    );
    assert_eq!(
        f.service
            .get_party(f.wholesaler)
            .expect("wholesaler")
            .balance
            .to_string(),
        "2040.00"
    );
    f.service.void_sale(sale.id, "Wrong party").expect("cancel");
    assert_eq!(
        f.service
            .get_party(f.farmer)
            .expect("farmer")
            .balance
            .to_string(),
        "0.00"
    );
    assert_eq!(
        f.service
            .get_party(f.wholesaler)
            .expect("wholesaler")
            .balance
            .to_string(),
        "0.00"
    );
    let report = f
        .service
        .profit_report("2026-12-30", "2026-12-30")
        .expect("report");
    assert_eq!(report.commission_income.to_string(), "0.00");
    assert_eq!(report.khajna_charged.to_string(), "0.00");
}

#[test]
fn expense_edit_cancel_audit_and_csv_columns() {
    let f = fixture();
    let entry = f
        .service
        .create_operator_entry(OperatorEntryInput {
            kind: "expense".to_string(),
            category: "Rent".to_string(),
            amount: "1000".to_string(),
            business_date: "2026-12-30".to_string(),
            method: "cash".to_string(),
            reference: None,
            note: None,
        })
        .expect("expense");
    let edited = f
        .service
        .update_operator_entry(
            entry.id,
            OperatorEntryInput {
                kind: "expense".to_string(),
                category: "Rent".to_string(),
                amount: "900".to_string(),
                business_date: "2026-12-30".to_string(),
                method: "bank".to_string(),
                reference: Some("B-1".to_string()),
                note: None,
            },
            "Amount corrected",
        )
        .expect("edit expense");
    assert_eq!(edited.amount.to_string(), "900.00");
    let cancelled = f
        .service
        .void_operator_entry(entry.id, "Entered twice")
        .expect("cancel expense");
    assert_eq!(cancelled.status, bazar_domain::RecordStatus::Voided);
    let report = f
        .service
        .profit_report("2026-12-30", "2026-12-30")
        .expect("report");
    assert_eq!(report.expenses_total.to_string(), "0.00");
    assert_eq!(report.operator_entries.len(), 1);
    let _ = &f.store;
    let csv = f
        .service
        .export_sales_csv("2026-12-30", "2026-12-30")
        .expect("csv");
    assert!(csv.contains("commission_total,farmer_net_total,khajna_total,wholesaler_total"));
}

fn settings_mode(mode: CommissionMode, commission: Option<(ChargeBasis, &str)>) -> ArotSettings {
    let mut value = settings(commission, None);
    value.commission_mode = mode;
    value
}

fn two_line_sale(f: &Fixture, second_item: Uuid, kg_unit: Uuid) -> RecordSale {
    let mut input = sale_input(f, "10", "400");
    input.lines.push(SaleLineInput {
        item_id: second_item,
        unit_id: kg_unit,
        quantity: "100".to_string(),
        unit_price: Some("50".to_string()),
    });
    input
}

#[test]
fn per_product_mixed_item_farmer_and_default_rates() {
    let f = fixture();
    let onion = f.service.create_item("Onion").expect("onion");
    let kg = f
        .service
        .list_units()
        .expect("units")
        .into_iter()
        .find(|unit| unit.symbol == "kg")
        .expect("kg");
    f.service
        .set_unit_kg(f.bag, Some("50".to_string()))
        .expect("bag kg");
    f.service
        .set_unit_kg(kg.id, Some("1".to_string()))
        .expect("kg unit");
    f.service
        .update_arot_settings(settings_mode(
            CommissionMode::PerProduct,
            Some((ChargeBasis::PerKg, "2")),
        ))
        .expect("settings");
    f.service
        .set_item_commission(f.item, Some(ChargeBasis::PerKg), Some("3".to_string()))
        .expect("potato item rate");
    f.service
        .set_party_commission(f.farmer, Some(ChargeBasis::Percent), Some("10".to_string()))
        .expect("farmer rate");

    let preview = f
        .service
        .preview_sale(two_line_sale(&f, onion.id, kg.id))
        .expect("preview");
    assert_eq!(preview.commission_mode, CommissionMode::PerProduct);
    assert_eq!(preview.total_kg.to_string(), "600");
    // Potato: item 3/kg x 500 kg wins over farmer 10%.
    assert_eq!(preview.lines[0].commission_amount.to_string(), "1500.00");
    assert_eq!(preview.lines[0].commission_source, "item");
    // Onion: no item rate, farmer 10% of 5000 wins over default.
    assert_eq!(preview.lines[1].commission_amount.to_string(), "500.00");
    assert_eq!(preview.lines[1].commission_source, "farmer");
    assert_eq!(preview.commission_total.to_string(), "2000.00");
    assert_eq!(preview.farmer_net_total.to_string(), "7000.00");

    // Without farmer rate, onion falls back to default 2/kg.
    f.service
        .set_party_commission(f.farmer, None, None)
        .expect("clear farmer rate");
    let preview = f
        .service
        .preview_sale(two_line_sale(&f, onion.id, kg.id))
        .expect("preview");
    assert_eq!(preview.lines[1].commission_amount.to_string(), "200.00");
    assert_eq!(preview.lines[1].commission_source, "global");
    assert_eq!(preview.commission_total.to_string(), "1700.00");
}

#[test]
fn full_sale_uses_total_kg_and_ignores_item_rates() {
    let f = fixture();
    let onion = f.service.create_item("Onion").expect("onion");
    let kg = f
        .service
        .list_units()
        .expect("units")
        .into_iter()
        .find(|unit| unit.symbol == "kg")
        .expect("kg");
    f.service
        .set_unit_kg(f.bag, Some("50".to_string()))
        .expect("bag kg");
    f.service
        .set_unit_kg(kg.id, Some("1".to_string()))
        .expect("kg unit");
    f.service
        .update_arot_settings(settings_mode(
            CommissionMode::FullSale,
            Some((ChargeBasis::PerKg, "2")),
        ))
        .expect("settings");
    f.service
        .set_item_commission(f.item, Some(ChargeBasis::PerKg), Some("10".to_string()))
        .expect("item rate ignored");
    f.service
        .set_party_commission(f.farmer, Some(ChargeBasis::PerKg), Some("1".to_string()))
        .expect("farmer rate");

    let preview = f
        .service
        .preview_sale(two_line_sale(&f, onion.id, kg.id))
        .expect("preview");
    assert_eq!(preview.commission_mode, CommissionMode::FullSale);
    assert_eq!(preview.commission_basis, Some(ChargeBasis::PerKg));
    assert_eq!(preview.commission_rate.as_deref(), Some("1"));
    assert_eq!(preview.commission_source, "farmer");
    assert_eq!(preview.total_kg.to_string(), "600");
    assert_eq!(preview.commission_total.to_string(), "600.00");
    assert!(preview
        .lines
        .iter()
        .all(|line| line.commission_amount.to_string() == "0.00"
            && line.commission_source == "full_sale"));

    let sale = f
        .service
        .record_sale(two_line_sale(&f, onion.id, kg.id))
        .expect("sale");
    assert_eq!(sale.commission_mode, CommissionMode::FullSale);
    assert_eq!(sale.commission_total.to_string(), "600.00");
    assert_eq!(sale.farmer_net_total.to_string(), "8400.00");
}

#[test]
fn switching_mode_keeps_history_and_mixed_reports_reconcile() {
    let f = fixture();
    f.service
        .set_unit_kg(f.bag, Some("50".to_string()))
        .expect("bag kg");
    f.service
        .update_arot_settings(settings_mode(
            CommissionMode::PerProduct,
            Some((ChargeBasis::PerKg, "2")),
        ))
        .expect("per product settings");
    let old = f
        .service
        .record_sale(sale_input(&f, "10", "400"))
        .expect("old sale");
    assert_eq!(old.commission_mode, CommissionMode::PerProduct);
    assert_eq!(old.commission_total.to_string(), "1000.00");

    f.service
        .update_arot_settings(settings_mode(
            CommissionMode::FullSale,
            Some((ChargeBasis::Percent, "5")),
        ))
        .expect("full sale settings");
    let listed = f
        .service
        .list_sales(Some("2026-12-30"), "", None, 25, 0)
        .expect("sales");
    assert_eq!(listed.items[0].id, old.id);
    assert_eq!(listed.items[0].commission_mode, CommissionMode::PerProduct);
    assert_eq!(listed.items[0].commission_total.to_string(), "1000.00");
    assert_eq!(
        listed.items[0].lines[0].commission_amount.to_string(),
        "1000.00"
    );

    let new = f
        .service
        .record_sale(sale_input(&f, "10", "400"))
        .expect("new sale");
    assert_eq!(new.commission_mode, CommissionMode::FullSale);
    assert_eq!(new.commission_total.to_string(), "200.00");

    let report = f
        .service
        .profit_report("2026-12-30", "2026-12-30")
        .expect("profit");
    assert_eq!(report.commission_income.to_string(), "1200.00");
    let item_commission = report
        .top_items
        .iter()
        .fold(bazar_domain::Money::zero(), |acc, row| {
            acc + row.commission_total
        });
    assert_eq!(item_commission.to_string(), "1200.00");

    let profile = f
        .service
        .party_profile(f.farmer, None, None, "", 25, 0)
        .expect("profile");
    assert_eq!(profile.totals.commission_total.to_string(), "1200.00");
    let profile_item_commission = profile
        .item_summary
        .iter()
        .fold(bazar_domain::Money::zero(), |acc, row| {
            acc + row.commission_total
        });
    assert_eq!(profile_item_commission.to_string(), "1200.00");
}

#[test]
fn edit_keeps_original_mode_and_cancel_reverses() {
    let f = fixture();
    f.service
        .set_unit_kg(f.bag, Some("50".to_string()))
        .expect("bag kg");
    f.service
        .update_arot_settings(settings_mode(
            CommissionMode::PerProduct,
            Some((ChargeBasis::PerKg, "2")),
        ))
        .expect("per product");
    let sale = f
        .service
        .record_sale(sale_input(&f, "10", "400"))
        .expect("sale");
    f.service
        .update_arot_settings(settings_mode(
            CommissionMode::FullSale,
            Some((ChargeBasis::Percent, "5")),
        ))
        .expect("switch settings");

    // No mode in edit input: original per-product mode and rate stay,
    // even though Settings now says full sale at a different rate.
    let mut preview_input = sale_input(&f, "5", "400");
    preview_input.editing_sale_id = Some(sale.id);
    let preview = f.service.preview_sale(preview_input).expect("edit preview");
    assert_eq!(preview.commission_mode, CommissionMode::PerProduct);
    assert_eq!(preview.commission_total.to_string(), "500.00");
    let edited = f
        .service
        .edit_sale(sale.id, sale_input(&f, "5", "400"), "Quantity corrected")
        .expect("edit keeps mode");
    assert_eq!(edited.commission_mode, CommissionMode::PerProduct);
    assert_eq!(edited.commission_total.to_string(), "500.00");

    // Mode lives in Settings, not the counter: an edit request cannot
    // move a sale to another mode; original snapshot stays.
    let mut changed = sale_input(&f, "5", "400");
    changed.commission_mode = Some(CommissionMode::FullSale);
    let edited = f
        .service
        .edit_sale(sale.id, changed, "Commission changed to full sale")
        .expect("edit keeps mode");
    assert_eq!(edited.commission_mode, CommissionMode::PerProduct);
    assert_eq!(edited.commission_total.to_string(), "500.00");
    assert_eq!(
        f.service
            .get_party(f.farmer)
            .expect("farmer")
            .balance
            .to_string(),
        "1500.00"
    );

    f.service.void_sale(sale.id, "Wrong sale").expect("cancel");
    assert_eq!(
        f.service
            .get_party(f.farmer)
            .expect("farmer")
            .balance
            .to_string(),
        "0.00"
    );
    let report = f
        .service
        .profit_report("2026-12-30", "2026-12-30")
        .expect("profit");
    assert_eq!(report.commission_income.to_string(), "0.00");
}

#[test]
#[allow(clippy::panic)]
fn manual_commission_owner_case_and_bounds_all_modes_bases() {
    for mode in [CommissionMode::PerProduct, CommissionMode::FullSale] {
        for basis in [ChargeBasis::Percent, ChargeBasis::PerKg] {
            let f = fixture();
            let mut configured = settings_mode(mode, Some((basis, "5")));
            configured.khajna_enabled = true;
            configured.khajna_basis = ChargeBasis::Percent;
            configured.khajna_rate = "1".to_string();
            configured.khajna_recipient_name = "Dummy Bazar Samity".to_string();
            f.service
                .update_arot_settings(configured)
                .expect("settings");
            // Owner case: 12.34 crate x 123 = 1517.82, no kg weight for
            // the pack unit, manual commission 400. Percent settings do
            // not need kg; a manual amount must also work when the
            // configured basis is per-kg because the amount is explicit.
            for amount in ["400", "1517.82"] {
                let mut input = sale_input(&f, "12.34", "123");
                input.commission_override_amount = Some(amount.to_string());
                let preview = f
                    .service
                    .preview_sale(input.clone())
                    .unwrap_or_else(|error| panic!("{mode:?} {basis:?} {amount}: {error}"));
                assert_eq!(preview.gross_total.to_string(), "1517.82");
                assert_eq!(
                    preview.commission_total.to_string(),
                    if amount == "400" { "400.00" } else { amount }
                );
                assert_eq!(preview.khajna_total.to_string(), "15.18");
                let sale = f
                    .service
                    .record_sale(input)
                    .unwrap_or_else(|error| panic!("save {mode:?} {basis:?} {amount}: {error}"));
                assert_eq!(sale.commission_total, preview.commission_total);
                assert_eq!(sale.farmer_net_total, preview.farmer_net_total);
            }
            let mut too_much = sale_input(&f, "12.34", "123");
            too_much.commission_override_amount = Some("1517.83".to_string());
            let error = f
                .service
                .preview_sale(too_much.clone())
                .expect_err("above gross preview");
            assert!(
                error
                    .to_string()
                    .contains("commission cannot be more than the sale total"),
                "{error}"
            );
            assert!(f.service.record_sale(too_much).is_err());
        }
    }
}
