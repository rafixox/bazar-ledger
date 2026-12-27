#![allow(clippy::expect_used)]

use bazar_application::{CreateParty, LedgerService, RecordPayment, RecordSale, SaleLineInput};
use bazar_domain::{PartyKind, PaymentDirection};
use bazar_infrastructure::pdf::{daily_summary_pdf, party_ledger_pdf};
use bazar_infrastructure::SqliteStore;
use std::sync::Arc;

fn assert_valid_pdf(bytes: &[u8], expected: &[&str]) {
    assert!(bytes.starts_with(b"%PDF-1.4"), "PDF header");
    assert!(bytes.ends_with(b"%%EOF\n"), "PDF EOF marker");
    let text = String::from_utf8_lossy(bytes)
        .replace("\\(", "(")
        .replace("\\)", ")");
    assert!(text.contains("/Type /Catalog"), "catalog object");
    assert!(text.contains("/BaseFont /Helvetica"), "font object");
    assert!(text.contains("startxref"), "xref table");
    for needle in expected {
        assert!(text.contains(needle), "PDF should contain {needle:?}");
    }
    let xref_start = text.rfind("startxref").expect("startxref");
    let offset: usize = text[xref_start..]
        .lines()
        .nth(1)
        .expect("xref offset line")
        .trim()
        .parse()
        .expect("xref offset number");
    assert_eq!(&bytes[offset..offset + 4], b"xref", "xref offset is exact");
}

#[test]
fn daily_summary_and_party_ledger_pdfs_contain_reconciled_totals() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    let farmer = service
        .create_party(CreateParty {
            kind: PartyKind::Farmer,
            name: "Rahim Uddin".to_string(),
            phone: Some("01712345678".to_string()),
            address: Some("Charpara".to_string()),
            confirm_distinct: false,
            opening_balance: Some("750".to_string()),
            business_date: Some("2026-12-01".to_string()),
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
        .expect("bag");
    service
        .record_sale(RecordSale {
            farmer_id: farmer.id,
            wholesaler_id: wholesaler.id,
            business_date: "2026-12-26".to_string(),
            note: None,
            lines: vec![SaleLineInput {
                item_id: item.id,
                unit_id: unit.id,
                quantity: "10".to_string(),
                unit_price: Some("400".to_string()),
            }],
        })
        .expect("sale");
    service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Farmer,
            party_id: farmer.id,
            direction: PaymentDirection::PaidToFarmer,
            amount: "3000".to_string(),
            method: "cash".to_string(),
            reference: None,
            business_date: "2026-12-26".to_string(),
        })
        .expect("payment");

    let dashboard = service.dashboard("2026-12-26").expect("dashboard");
    let sales = service
        .list_sales(Some("2026-12-26"), "", None, 100, 0)
        .map(|page| page.items)
        .expect("sales");
    let payments = service
        .list_payments(Some("2026-12-26"), "", 100, 0)
        .map(|page| page.items)
        .expect("payments");
    let activity = service
        .item_activity("2026-12-26", "2026-12-26")
        .expect("activity");
    let daily = daily_summary_pdf(None, &dashboard, &sales, &payments, &activity);
    assert_valid_pdf(
        &daily,
        &[
            "Bazar Ledger daily summary - 2026-12-26",
            "Turnover (BDT): 4000.00",
            "Farmer payable (BDT): 1750.00",
            "Rahim Uddin -> Karim Traders : 4000.00 BDT",
            "Potato",
        ],
    );

    let party = service.get_party(farmer.id).expect("party");
    let entries = service.party_ledger(farmer.id).expect("ledger");
    let ledger = party_ledger_pdf(None, &party, &entries);
    assert_valid_pdf(
        &ledger,
        &[
            "Party: F-0001 Rahim Uddin",
            "Current balance (BDT): 1750.00",
            "opening_balance",
            "farmer_payable_increase",
            "farmer_payment",
        ],
    );
}

#[test]
fn long_ledger_paginates() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    let farmer = service
        .create_party(CreateParty {
            kind: PartyKind::Farmer,
            name: "Busy Farmer".to_string(),
            phone: None,
            address: None,
            confirm_distinct: false,
            opening_balance: None,
            business_date: None,
        })
        .expect("farmer");
    for index in 0..60 {
        service
            .opening_balance(farmer.id, "10", "2026-12-01", &format!("entry {index}"))
            .expect("opening entry");
    }
    let party = service.get_party(farmer.id).expect("party");
    let entries = service.party_ledger(farmer.id).expect("ledger");
    let pdf = party_ledger_pdf(None, &party, &entries);
    assert_valid_pdf(&pdf, &["page 1 of 2", "page 2 of 2", "600.00"]);
}
