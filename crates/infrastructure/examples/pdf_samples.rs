#![allow(clippy::expect_used)]
use bazar_application::{
    ArotSettings, CreateParty, LedgerService, RecordPayment, RecordSale, SaleLineInput,
    StoreProfile,
};
use bazar_domain::{ChargeBasis, CommissionMode, PartyKind, PaymentDirection};
use bazar_infrastructure::pdf::{daily_summary_pdf, party_ledger_pdf, PdfOptions};
use bazar_infrastructure::SqliteStore;
use std::path::PathBuf;
use std::sync::Arc;

fn party(
    service: &LedgerService,
    kind: PartyKind,
    name: &str,
    phone: Option<&str>,
    address: Option<&str>,
    opening: Option<&str>,
) -> bazar_application::PartyView {
    service
        .create_party(CreateParty {
            kind,
            name: name.to_string(),
            phone: phone.map(str::to_string),
            address: address.map(str::to_string),
            confirm_distinct: true,
            opening_balance: opening.map(str::to_string),
            business_date: opening.map(|_| "2026-12-01".to_string()),
        })
        .expect("create fictional party")
}

fn main() {
    let out = std::env::args()
        .nth(1)
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("pdf-samples"));
    std::fs::create_dir_all(&out).expect("create sample directory");
    let service = LedgerService::new(Arc::new(SqliteStore::in_memory().expect("store")));
    let farmer = party(
        &service,
        PartyKind::Farmer,
        "মোঃ আব্দুর রহিম ও ক্ষুদ্র কৃষি পরিবার",
        Some("01712-345678"),
        Some("চরপাড়া, ত্রিশাল, ময়মনসিংহ"),
        Some("12500"),
    );
    let farmer_two = party(
        &service,
        PartyKind::Farmer,
        "শ্রীমতি কৃষ্ণা রানী দাস",
        Some("01812-987654"),
        Some("নতুন বাজার সংলগ্ন গ্রাম"),
        None,
    );
    let empty_farmer = party(&service, PartyKind::Farmer, "নতুন কৃষক", None, None, None);
    let wholesaler = party(
        &service,
        PartyKind::Wholesaler,
        "আক্তার এন্টারপ্রাইজ ও সবজি আড়ত",
        Some("01912-111222"),
        Some("কারওয়ান বাজার, ঢাকা"),
        Some("42000"),
    );
    let wholesaler_two = party(
        &service,
        PartyKind::Wholesaler,
        "Green Valley Wholesale Traders Limited",
        Some("01612-333444"),
        Some("Shyambazar, Dhaka"),
        None,
    );
    let items = [
        service.create_item("সবুজ মরিচ").expect("item"),
        service.create_item("ফুলকপি").expect("item"),
        service.create_item("বেগুন").expect("item"),
        service.create_item("Potato (large)").expect("item"),
    ];
    let units = service.list_units().expect("units");
    let kg = units.iter().find(|u| u.symbol == "kg").expect("kg").clone();
    let bag = units
        .iter()
        .find(|u| u.symbol == "bag")
        .expect("bag")
        .clone();
    let crate_unit = units
        .iter()
        .find(|u| u.symbol == "crate")
        .expect("crate")
        .clone();

    // Fictional arot rates so samples show commission and khajna lines.
    service
        .set_unit_kg(bag.id, Some("50".to_string()))
        .expect("bag kg");
    service
        .set_unit_kg(crate_unit.id, Some("25".to_string()))
        .expect("crate kg");
    service
        .update_arot_settings(ArotSettings {
            commission_mode: CommissionMode::PerProduct,
            commission_enabled: true,
            commission_basis: ChargeBasis::PerKg,
            commission_rate: "2.5".to_string(),
            khajna_enabled: true,
            khajna_basis: ChargeBasis::PerKg,
            khajna_rate: "0.5".to_string(),
            khajna_recipient_name: "ডামি বাজার সমিতি".to_string(),
            khajna_recipient_kind: "samity".to_string(),
            revision: 1,
        })
        .expect("arot settings");

    for day in 2..=26 {
        let date = format!("2026-12-{day:02}");
        let item = &items[(day as usize) % items.len()];
        service
            .record_sale(RecordSale {
                farmer_id: farmer.id,
                wholesaler_id: wholesaler.id,
                business_date: date.clone(),
                note: None,
                lines: vec![
                    SaleLineInput {
                        item_id: item.id,
                        unit_id: kg.id,
                        quantity: format!("{}", 80 + day * 3),
                        unit_price: Some(format!("{}", 42 + day)),
                    },
                    SaleLineInput {
                        item_id: items[3].id,
                        unit_id: bag.id,
                        quantity: "12".to_string(),
                        unit_price: Some("1850".to_string()),
                    },
                ],
                editing_sale_id: None,
                commission_mode: None,
                commission_override_amount: None,
                commission_override_reason: None,
            })
            .expect("sale");
        if day % 3 == 0 {
            service
                .record_payment(RecordPayment {
                    party_kind: PartyKind::Farmer,
                    party_id: farmer.id,
                    direction: PaymentDirection::PaidToFarmer,
                    amount: "15000".to_string(),
                    method: "cash".to_string(),
                    reference: Some(format!("R-{day:02}")),
                    business_date: date.clone(),
                })
                .expect("farmer payment");
            service
                .record_payment(RecordPayment {
                    party_kind: PartyKind::Wholesaler,
                    party_id: wholesaler.id,
                    direction: PaymentDirection::ReceivedFromWholesaler,
                    amount: "25000".to_string(),
                    method: "bank".to_string(),
                    reference: Some(format!("B-{day:02}")),
                    business_date: date,
                })
                .expect("wholesaler receipt");
        }
    }
    let cancelled = service
        .record_sale(RecordSale {
            farmer_id: farmer_two.id,
            wholesaler_id: wholesaler_two.id,
            business_date: "2026-12-26".to_string(),
            note: Some("Wrong price entered".to_string()),
            lines: vec![SaleLineInput {
                item_id: items[1].id,
                unit_id: crate_unit.id,
                quantity: "20".to_string(),
                unit_price: Some("650".to_string()),
            }],
            editing_sale_id: None,
            commission_mode: None,
            commission_override_amount: None,
            commission_override_reason: None,
        })
        .expect("cancelled sale");
    service
        .void_sale(cancelled.id, "Wrong price entered")
        .expect("void sale");
    service
        .record_sale(RecordSale {
            farmer_id: farmer_two.id,
            wholesaler_id: wholesaler_two.id,
            business_date: "2026-12-26".to_string(),
            note: None,
            lines: vec![SaleLineInput {
                item_id: items[1].id,
                unit_id: crate_unit.id,
                quantity: "20".to_string(),
                unit_price: Some("620".to_string()),
            }],
            editing_sale_id: None,
            commission_mode: None,
            commission_override_amount: None,
            commission_override_reason: None,
        })
        .expect("replacement sale");

    let store = StoreProfile {
        store_name: "রহিম ট্রেডার্স".to_string(),
        owner_name: "মোঃ রহিম উদ্দিন".to_string(),
        phone: Some("01700-000000".to_string()),
        address: Some("সবজি আড়ত, কারওয়ান বাজার, ঢাকা".to_string()),
    };
    let dashboard = service.dashboard("2026-12-26").expect("dashboard");
    let sales = service
        .list_sales(Some("2026-12-26"), "", None, 100_000, 0)
        .expect("sales")
        .items;
    let payments = service
        .list_payments(Some("2026-12-26"), "", 100_000, 0)
        .expect("payments")
        .items;
    let activity = service
        .item_activity("2026-12-26", "2026-12-26")
        .expect("activity");
    let empty_dashboard = service.dashboard("2026-11-30").expect("empty dashboard");

    for (suffix, options) in [("en", PdfOptions::english()), ("bn", PdfOptions::bangla())] {
        std::fs::write(
            out.join(format!("daily-summary-{suffix}.pdf")),
            daily_summary_pdf(
                Some(&store),
                &dashboard,
                &sales,
                &payments,
                &activity,
                &options,
            ),
        )
        .expect("write daily");
        std::fs::write(
            out.join(format!("daily-empty-{suffix}.pdf")),
            daily_summary_pdf(Some(&store), &empty_dashboard, &[], &[], &[], &options),
        )
        .expect("write empty daily");
        for (name, party_id) in [
            ("farmer-ledger", farmer.id),
            ("wholesaler-ledger", wholesaler.id),
            ("empty-ledger", empty_farmer.id),
        ] {
            let party = service.get_party(party_id).expect("party");
            let entries = service.party_ledger(party_id).expect("entries");
            std::fs::write(
                out.join(format!("{name}-{suffix}.pdf")),
                party_ledger_pdf(Some(&store), &party, &entries, &options),
            )
            .expect("write ledger");
        }
    }
    println!("PDF samples written to {}", out.display());
}
