#![allow(clippy::expect_used)]

use bazar_application::{
    CreateParty, LedgerService, RecordPayment, RecordSale, SaleLineInput, StoreProfile,
};
use bazar_domain::{PartyKind, PaymentDirection};
use bazar_infrastructure::pdf::{
    daily_pdf_filename, daily_summary_pdf, party_ledger_pdf, party_pdf_filename, PdfOptions,
};
use bazar_infrastructure::SqliteStore;
use std::sync::Arc;

fn page_count(bytes: &[u8]) -> usize {
    let text = String::from_utf8_lossy(bytes);
    let marker = "/Type/Pages/Count ";
    let start = text.find(marker).expect("pages object") + marker.len();
    text[start..]
        .chars()
        .take_while(|ch| ch.is_ascii_digit())
        .collect::<String>()
        .parse()
        .expect("page count")
}

fn assert_professional_pdf(bytes: &[u8]) {
    assert!(bytes.starts_with(b"%PDF-"), "PDF header");
    let text = String::from_utf8_lossy(bytes);
    assert!(text.contains("%%EOF"), "PDF EOF marker");
    assert!(text.contains("/MediaBox[0 0 595.28 841.89]"), "A4 page");
    assert!(text.contains("IBMPlexSans"), "embedded IBM Plex Sans");
    assert!(
        text.contains("NotoSansBengali"),
        "embedded Noto Sans Bengali"
    );
    assert!(text.contains("/ToUnicode"), "selectable Unicode text");
    assert!(text.contains("/FontFile2"), "subset font embedded");
    assert!(!text.contains("Helvetica"), "no Latin-only fallback font");
    assert!(bytes.len() > 10_000, "real document, not a text dump");
}

fn store_profile() -> StoreProfile {
    StoreProfile {
        store_name: "রহিম ট্রেডার্স".to_string(),
        owner_name: "মোঃ রহিম উদ্দিন".to_string(),
        phone: Some("01700-000000".to_string()),
        address: Some("কারওয়ান বাজার, ঢাকা".to_string()),
    }
}

fn create_party(
    service: &LedgerService,
    kind: PartyKind,
    name: &str,
    opening: Option<&str>,
) -> bazar_application::PartyView {
    service
        .create_party(CreateParty {
            kind,
            name: name.to_string(),
            phone: Some(
                match kind {
                    PartyKind::Farmer => "01712345678",
                    PartyKind::Wholesaler => "01912345678",
                }
                .to_string(),
            ),
            address: Some("চরপাড়া, ময়মনসিংহ".to_string()),
            confirm_distinct: false,
            opening_balance: opening.map(str::to_string),
            business_date: opening.map(|_| "2026-12-01".to_string()),
        })
        .expect("party")
}

#[test]
fn daily_and_party_pdfs_embed_bangla_fonts_and_reconcile() {
    let service = LedgerService::new(Arc::new(SqliteStore::in_memory().expect("store")));
    let farmer = create_party(
        &service,
        PartyKind::Farmer,
        "মোঃ আব্দুর রহিম ও ক্ষুদ্র কৃষি পরিবার",
        Some("750"),
    );
    let wholesaler = create_party(&service, PartyKind::Wholesaler, "আক্তার এন্টারপ্রাইজ", None);
    let item = service.create_item("সবুজ মরিচ").expect("item");
    let unit = service
        .list_units()
        .expect("units")
        .into_iter()
        .find(|unit| unit.symbol == "kg")
        .expect("kg");
    service
        .record_sale(RecordSale {
            farmer_id: farmer.id,
            wholesaler_id: wholesaler.id,
            business_date: "2026-12-26".to_string(),
            note: None,
            lines: vec![SaleLineInput {
                item_id: item.id,
                unit_id: unit.id,
                quantity: "100".to_string(),
                unit_price: Some("40".to_string()),
            }],
            editing_sale_id: None,
            commission_mode: None,
            commission_override_amount: None,
            commission_override_reason: None,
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
    assert_eq!(dashboard.turnover.to_string(), "4000.00");
    assert_eq!(dashboard.farmer_payable.to_string(), "1750.00");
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
    let profile = store_profile();
    let party = service.get_party(farmer.id).expect("party");
    assert_eq!(party.balance.to_string(), "1750.00");
    let entries = service.party_ledger(farmer.id).expect("ledger");
    for options in [PdfOptions::english(), PdfOptions::bangla()] {
        let daily = daily_summary_pdf(
            Some(&profile),
            &dashboard,
            &sales,
            &payments,
            &activity,
            &options,
        );
        assert_professional_pdf(&daily);
        assert_eq!(page_count(&daily), 1);
        let ledger = party_ledger_pdf(Some(&profile), &party, &entries, &options);
        assert_professional_pdf(&ledger);
        assert_eq!(page_count(&ledger), 1);
    }
    assert_eq!(
        daily_pdf_filename(Some(&profile), "2026-12-26"),
        "রহিম-ট্রেডার্স-daily-summary-2026-12-26.pdf"
    );
    assert!(party_pdf_filename(Some(&profile), &party).contains("F-0001"));
}

#[test]
fn compact_long_ledger_paginates_with_repeated_structure() {
    let service = LedgerService::new(Arc::new(SqliteStore::in_memory().expect("store")));
    let farmer = create_party(&service, PartyKind::Farmer, "ব্যস্ত কৃষক", None);
    for index in 0..80 {
        service
            .opening_balance(farmer.id, "10", "2026-12-01", &format!("entry {index}"))
            .expect("opening entry");
    }
    let party = service.get_party(farmer.id).expect("party");
    assert_eq!(party.balance.to_string(), "800.00");
    let entries = service.party_ledger(farmer.id).expect("ledger");
    let pdf = party_ledger_pdf(
        Some(&store_profile()),
        &party,
        &entries,
        &PdfOptions::bangla(),
    );
    assert_professional_pdf(&pdf);
    assert_eq!(page_count(&pdf), 2, "80 compact rows fit two pages");
}

#[test]
fn empty_daily_and_party_pdfs_have_proper_empty_states() {
    let service = LedgerService::new(Arc::new(SqliteStore::in_memory().expect("store")));
    let farmer = create_party(&service, PartyKind::Farmer, "নতুন কৃষক", None);
    let dashboard = service.dashboard("2026-12-26").expect("dashboard");
    let profile = store_profile();
    let daily = daily_summary_pdf(
        Some(&profile),
        &dashboard,
        &[],
        &[],
        &[],
        &PdfOptions::bangla(),
    );
    assert_professional_pdf(&daily);
    assert_eq!(page_count(&daily), 1);
    let party = service.get_party(farmer.id).expect("party");
    let ledger = party_ledger_pdf(Some(&profile), &party, &[], &PdfOptions::bangla());
    assert_professional_pdf(&ledger);
    assert_eq!(page_count(&ledger), 1);
}

#[test]
fn dummy_sized_ledger_fits_four_pages() {
    let service = LedgerService::new(Arc::new(SqliteStore::in_memory().expect("store")));
    let farmer = create_party(
        &service,
        PartyKind::Farmer,
        "মোঃ আব্দুর রহিম ও ক্ষুদ্র কৃষি পরিবার",
        None,
    );
    for index in 0..152 {
        service
            .opening_balance(farmer.id, "10", "2026-12-01", &format!("entry {index}"))
            .expect("opening entry");
    }
    let party = service.get_party(farmer.id).expect("party");
    assert_eq!(party.balance.to_string(), "1520.00");
    let entries = service.party_ledger(farmer.id).expect("ledger");
    let pdf = party_ledger_pdf(
        Some(&store_profile()),
        &party,
        &entries,
        &PdfOptions::bangla(),
    );
    assert_professional_pdf(&pdf);
    assert_eq!(page_count(&pdf), 4, "152 compact rows fit four pages");
}
