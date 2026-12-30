#![allow(clippy::expect_used)]

use bazar_application::{
    CreateParty, LedgerService, RecordPayment, RecordSale, SaleLineInput, SetPriceRule,
};
use bazar_domain::{PartyKind, PaymentDirection};
use bazar_infrastructure::SqliteStore;
use std::sync::Arc;
use uuid::Uuid;

struct Seed {
    service: LedgerService,
    farmer: Uuid,
    wholesaler: Uuid,
    item: Uuid,
    unit: Uuid,
}

fn party(service: &LedgerService, kind: PartyKind, name: &str, phone: Option<&str>) -> Uuid {
    service
        .create_party(CreateParty {
            kind,
            name: name.to_string(),
            phone: phone.map(str::to_string),
            address: None,
            confirm_distinct: false,
            opening_balance: None,
            business_date: None,
        })
        .expect("party")
        .id
}

fn seeded() -> Seed {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    let farmer = party(&service, PartyKind::Farmer, "Rahim", Some("01700000001"));
    let wholesaler = party(
        &service,
        PartyKind::Wholesaler,
        "Karim Traders",
        Some("01700000002"),
    );
    let item = service.create_item("Potato").expect("item").id;
    let unit = service
        .list_units()
        .expect("units")
        .into_iter()
        .find(|unit| unit.symbol == "bag")
        .expect("bag")
        .id;
    Seed {
        service,
        farmer,
        wholesaler,
        item,
        unit,
    }
}

fn sale(
    seed: &Seed,
    quantity: &str,
    price: Option<&str>,
    note: Option<&str>,
) -> bazar_application::SaleView {
    seed.service
        .record_sale(RecordSale {
            farmer_id: seed.farmer,
            wholesaler_id: seed.wholesaler,
            business_date: "2026-12-26".to_string(),
            note: note.map(str::to_string),
            lines: vec![SaleLineInput {
                item_id: seed.item,
                unit_id: seed.unit,
                quantity: quantity.to_string(),
                unit_price: price.map(str::to_string),
            }],
            editing_sale_id: None,
            commission_mode: None,
            commission_override_amount: None,
            commission_override_reason: None,
        })
        .expect("sale")
}

#[test]
fn manual_price_override_beats_price_rule() {
    let seed = seeded();
    seed.service
        .set_price_rule(SetPriceRule {
            item_id: seed.item,
            unit_id: seed.unit,
            wholesaler_id: None,
            price: "100".to_string(),
        })
        .expect("rule");
    let overridden = sale(&seed, "2", Some("80"), None);
    assert_eq!(overridden.total.to_string(), "160.00");
    assert_eq!(overridden.lines[0].unit_price.to_string(), "80.00");
    let ruled = sale(&seed, "2", None, None);
    assert_eq!(ruled.total.to_string(), "200.00");
}

#[test]
fn invalid_calendar_dates_and_reversed_ranges_are_rejected() {
    let seed = seeded();
    assert!(seed.service.dashboard("2026-02-31").is_err());
    assert!(seed.service.dashboard("2026-99-99").is_err());
    assert!(seed.service.dashboard("2026-2-3").is_err());
    assert!(seed
        .service
        .item_activity("2026-12-26", "2026-12-01")
        .is_err());
    assert!(seed
        .service
        .export_sales_csv("2026-12-26", "2026-12-01")
        .is_err());
    assert!(seed
        .service
        .list_sales(Some("not-a-date"), "", None, 10, 0)
        .is_err());
}

#[test]
fn blank_reasons_are_rejected_for_void_edit_and_merge() {
    let seed = seeded();
    let posted = sale(&seed, "1", Some("50"), None);
    assert!(seed.service.void_sale(posted.id, "  ").is_err());
    assert!(seed
        .service
        .edit_sale(
            posted.id,
            RecordSale {
                farmer_id: seed.farmer,
                wholesaler_id: seed.wholesaler,
                business_date: "2026-12-26".to_string(),
                note: None,
                lines: vec![SaleLineInput {
                    item_id: seed.item,
                    unit_id: seed.unit,
                    quantity: "1".to_string(),
                    unit_price: Some("60".to_string()),
                }],
                editing_sale_id: None,
                commission_mode: None,
                commission_override_amount: None,
                commission_override_reason: None,
            },
            "",
        )
        .is_err());
    let payment = seed
        .service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Farmer,
            party_id: seed.farmer,
            direction: PaymentDirection::PaidToFarmer,
            amount: "10".to_string(),
            method: "cash".to_string(),
            reference: Some("receipt 1".to_string()),
            business_date: "2026-12-26".to_string(),
        })
        .expect("payment");
    assert!(seed.service.void_payment(payment.id, "").is_err());
    assert!(seed
        .service
        .edit_payment(payment.id, "12", "cash", None, "2026-12-26", " ")
        .is_err());
    assert!(seed
        .service
        .merge_parties(seed.farmer, seed.wholesaler, "")
        .is_err());
}

#[test]
fn sale_note_and_payment_reference_survive_and_are_visible() {
    let seed = seeded();
    let posted = sale(&seed, "1", Some("50"), Some("  morning lot  "));
    assert_eq!(posted.note.as_deref(), Some("morning lot"));
    let edited = seed
        .service
        .edit_sale(
            posted.id,
            RecordSale {
                farmer_id: seed.farmer,
                wholesaler_id: seed.wholesaler,
                business_date: "2026-12-26".to_string(),
                note: posted.note.clone(),
                lines: vec![SaleLineInput {
                    item_id: seed.item,
                    unit_id: seed.unit,
                    quantity: "2".to_string(),
                    unit_price: Some("50".to_string()),
                }],
                editing_sale_id: None,
                commission_mode: None,
                commission_override_amount: None,
                commission_override_reason: None,
            },
            "quantity fix",
        )
        .expect("edit");
    assert_eq!(edited.note.as_deref(), Some("morning lot"));
    let payment = seed
        .service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Wholesaler,
            party_id: seed.wholesaler,
            direction: PaymentDirection::ReceivedFromWholesaler,
            amount: "40".to_string(),
            method: "bank".to_string(),
            reference: Some("txn 99".to_string()),
            business_date: "2026-12-26".to_string(),
        })
        .expect("payment");
    assert_eq!(payment.reference.as_deref(), Some("txn 99"));
    let listed = seed
        .service
        .list_payments(Some("2026-12-26"), "", 10, 0)
        .expect("payments");
    assert_eq!(listed.items[0].reference.as_deref(), Some("txn 99"));
}

#[test]
fn merged_party_cannot_be_reactivated_or_transacted() {
    let seed = seeded();
    let duplicate = seed
        .service
        .create_party(CreateParty {
            kind: PartyKind::Farmer,
            name: "Rahim Uddin".to_string(),
            phone: Some("01700000009".to_string()),
            address: None,
            confirm_distinct: true,
            opening_balance: None,
            business_date: None,
        })
        .expect("duplicate")
        .id;
    seed.service
        .opening_balance(duplicate, "300", "2026-12-01", "old book")
        .expect("opening");
    let merged = seed
        .service
        .merge_parties(seed.farmer, duplicate, "same person enrolled twice")
        .expect("merge");
    assert_eq!(merged.balance.to_string(), "300.00");
    let duplicate_view = seed.service.get_party(duplicate).expect("duplicate view");
    assert_eq!(duplicate_view.merged_into_id, Some(seed.farmer));
    assert!(seed
        .service
        .update_party(duplicate, "Rahim Uddin", None, None, true)
        .is_err());
    assert!(seed
        .service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Farmer,
            party_id: duplicate,
            direction: PaymentDirection::PaidToFarmer,
            amount: "10".to_string(),
            method: "cash".to_string(),
            reference: None,
            business_date: "2026-12-26".to_string(),
        })
        .is_err());
    assert!(seed
        .service
        .merge_parties(seed.farmer, duplicate, "again")
        .is_err());
    let check = seed
        .service
        .check_party_duplicates(PartyKind::Farmer, "Rahim Uddin", Some("01700000009"), None)
        .expect("check");
    assert_eq!(check.exact[0].party.id, seed.farmer);
}

#[test]
fn inactive_party_item_unit_and_bad_price_rule_party_are_rejected() {
    let seed = seeded();
    let farmer_view = seed.service.get_party(seed.farmer).expect("farmer");
    seed.service
        .update_party(
            seed.farmer,
            &farmer_view.name,
            farmer_view.phone.clone(),
            farmer_view.address.clone(),
            false,
        )
        .expect("deactivate");
    assert!(seed
        .service
        .record_sale(RecordSale {
            farmer_id: seed.farmer,
            wholesaler_id: seed.wholesaler,
            business_date: "2026-12-26".to_string(),
            note: None,
            lines: vec![SaleLineInput {
                item_id: seed.item,
                unit_id: seed.unit,
                quantity: "\u{09ee}".to_string(),
                unit_price: Some("\u{09ec}\u{09ea},\u{09ed}\u{09ef}".to_string()),
            }],
            editing_sale_id: None,
            commission_mode: None,
            commission_override_amount: None,
            commission_override_reason: None,
        })
        .is_err());
    assert!(seed
        .service
        .set_price_rule(SetPriceRule {
            item_id: seed.item,
            unit_id: seed.unit,
            wholesaler_id: Some(seed.farmer),
            price: "10".to_string(),
        })
        .is_err());
    seed.service
        .update_item(seed.item, "Potato", false)
        .expect("deactivate item");
    assert!(seed
        .service
        .set_price_rule(SetPriceRule {
            item_id: seed.item,
            unit_id: seed.unit,
            wholesaler_id: None,
            price: "10".to_string(),
        })
        .is_err());
}

#[test]
fn duplicate_item_and_unit_names_get_friendly_conflicts() {
    let seed = seeded();
    let item_error = seed
        .service
        .create_item("potato")
        .expect_err("duplicate item");
    assert!(item_error.to_string().contains("already exists"));
    assert!(!item_error.to_string().contains("UNIQUE"));
    let unit_error = seed
        .service
        .create_unit("Bag", "bag2")
        .expect_err("duplicate unit");
    assert!(unit_error.to_string().contains("already exists"));
    assert!(!unit_error.to_string().contains("UNIQUE"));
}

#[test]
fn item_activity_counts_distinct_sales_not_lines() {
    let seed = seeded();
    seed.service
        .record_sale(RecordSale {
            farmer_id: seed.farmer,
            wholesaler_id: seed.wholesaler,
            business_date: "2026-12-26".to_string(),
            note: None,
            lines: vec![
                SaleLineInput {
                    item_id: seed.item,
                    unit_id: seed.unit,
                    quantity: "1".to_string(),
                    unit_price: Some("10".to_string()),
                },
                SaleLineInput {
                    item_id: seed.item,
                    unit_id: seed.unit,
                    quantity: "2".to_string(),
                    unit_price: Some("10".to_string()),
                },
            ],
            editing_sale_id: None,
            commission_mode: None,
            commission_override_amount: None,
            commission_override_reason: None,
        })
        .expect("sale");
    let activity = seed
        .service
        .item_activity("2026-12-26", "2026-12-26")
        .expect("activity");
    assert_eq!(activity[0].sale_count, 1);
    assert_eq!(activity[0].quantity, "3");
    let profile = seed
        .service
        .party_profile(seed.farmer, None, None, "", 20, 0)
        .expect("profile");
    assert_eq!(profile.item_summary[0].sale_count, 1);
}

#[test]
fn csv_has_bom_note_and_formula_guard() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    let farmer = party(&service, PartyKind::Farmer, "=2+2", None);
    let wholesaler = party(&service, PartyKind::Wholesaler, "Buyer", None);
    let item = service.create_item("Onion").expect("item").id;
    let unit = service.list_units().expect("units")[0].id;
    service
        .record_sale(RecordSale {
            farmer_id: farmer,
            wholesaler_id: wholesaler,
            business_date: "2026-12-26".to_string(),
            note: Some("@note".to_string()),
            lines: vec![SaleLineInput {
                item_id: item,
                unit_id: unit,
                quantity: "\u{09ee}".to_string(),
                unit_price: Some("\u{09ec}\u{09ea},\u{09ed}\u{09ef}".to_string()),
            }],
            editing_sale_id: None,
            commission_mode: None,
            commission_override_amount: None,
            commission_override_reason: None,
        })
        .expect("sale");
    let csv = service
        .export_sales_csv("2026-12-26", "2026-12-26")
        .expect("csv");
    assert!(csv.starts_with('\u{feff}'));
    assert!(csv.contains("\"'=2+2\""));
    assert!(csv.contains("\"'@note\""));
    assert!(csv.contains(",note"));
    // CSV stays canonical: Latin digits, dot decimals, no grouping,
    // even when the sale was typed with Bangla digits and a comma.
    assert!(csv.contains("518.32"), "{csv}");
    assert!(!csv
        .chars()
        .any(|ch| ('\u{09e6}'..='\u{09ef}').contains(&ch)));
}

#[test]
fn search_wildcards_are_literal() {
    let seed = seeded();
    assert!(seed
        .service
        .list_parties(Some(PartyKind::Farmer), "%")
        .expect("search")
        .is_empty());
    assert!(seed
        .service
        .list_parties(Some(PartyKind::Farmer), "R_him")
        .expect("search")
        .is_empty());
    assert_eq!(
        seed.service
            .list_parties(Some(PartyKind::Farmer), "rah")
            .expect("search")
            .len(),
        1
    );
}

#[test]
fn price_rule_can_be_deleted_and_suggestion_is_the_real_rule() {
    let seed = seeded();
    let rule = seed
        .service
        .set_price_rule(SetPriceRule {
            item_id: seed.item,
            unit_id: seed.unit,
            wholesaler_id: None,
            price: "100".to_string(),
        })
        .expect("rule");
    let suggested = seed
        .service
        .suggested_price(seed.item, seed.unit, seed.wholesaler)
        .expect("suggested")
        .expect("some");
    assert_eq!(suggested.id, rule.id);
    assert_eq!(suggested.wholesaler_id, None);
    seed.service.delete_price_rule(rule.id).expect("delete");
    assert!(seed
        .service
        .suggested_price(seed.item, seed.unit, seed.wholesaler)
        .expect("suggested")
        .is_none());
    assert!(seed.service.delete_price_rule(rule.id).is_err());
}

#[test]
fn zero_opening_balance_is_explained_not_silently_dropped() {
    let seed = seeded();
    assert!(seed
        .service
        .opening_balance(seed.farmer, "0", "2026-12-26", "")
        .is_err());
    let error = seed
        .service
        .create_party(CreateParty {
            kind: PartyKind::Farmer,
            name: "New Farmer".to_string(),
            phone: None,
            address: None,
            confirm_distinct: false,
            opening_balance: Some("0".to_string()),
            business_date: Some("2026-12-26".to_string()),
        })
        .expect_err("zero opening");
    assert!(error.to_string().contains("must not be zero"));
}

#[test]
fn end_to_end_balances_reconcile_across_edit_void_and_profiles() {
    let seed = seeded();
    seed.service
        .opening_balance(seed.farmer, "500", "2026-12-01", "old book")
        .expect("opening");
    let posted = sale(&seed, "10", Some("400"), None);
    seed.service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Farmer,
            party_id: seed.farmer,
            direction: PaymentDirection::PaidToFarmer,
            amount: "3000".to_string(),
            method: "cash".to_string(),
            reference: None,
            business_date: "2026-12-26".to_string(),
        })
        .expect("pay farmer");
    seed.service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Wholesaler,
            party_id: seed.wholesaler,
            direction: PaymentDirection::ReceivedFromWholesaler,
            amount: "2500".to_string(),
            method: "cash".to_string(),
            reference: None,
            business_date: "2026-12-26".to_string(),
        })
        .expect("receive");
    let dashboard = seed.service.dashboard("2026-12-26").expect("dashboard");
    assert_eq!(dashboard.farmer_payable.to_string(), "1500.00");
    assert_eq!(dashboard.wholesaler_outstanding.to_string(), "1500.00");
    let farmer_profile = seed
        .service
        .party_profile(seed.farmer, None, None, "", 20, 0)
        .expect("farmer profile");
    assert_eq!(farmer_profile.totals.current_balance.to_string(), "1500.00");
    assert_eq!(farmer_profile.totals.opening_total.to_string(), "500.00");
    seed.service
        .edit_sale(
            posted.id,
            RecordSale {
                farmer_id: seed.farmer,
                wholesaler_id: seed.wholesaler,
                business_date: "2026-12-27".to_string(),
                note: None,
                lines: vec![SaleLineInput {
                    item_id: seed.item,
                    unit_id: seed.unit,
                    quantity: "10".to_string(),
                    unit_price: Some("450".to_string()),
                }],
                editing_sale_id: None,
                commission_mode: None,
                commission_override_amount: None,
                commission_override_reason: None,
            },
            "price was wrong",
        )
        .expect("edit");
    let moved = seed.service.dashboard("2026-12-27").expect("dashboard");
    assert_eq!(moved.turnover.to_string(), "4500.00");
    assert_eq!(moved.farmer_payable.to_string(), "2000.00");
    seed.service
        .void_sale(posted.id, "entered twice")
        .expect("void");
    let after_void = seed.service.dashboard("2026-12-27").expect("dashboard");
    assert_eq!(after_void.turnover.to_string(), "0.00");
    assert_eq!(after_void.farmer_payable.to_string(), "-2500.00");
    assert_eq!(after_void.wholesaler_outstanding.to_string(), "-2500.00");
}

#[test]
fn backup_and_restore_refuse_the_live_data_file() {
    let dir = std::env::temp_dir().join(format!("bazar-qa-live-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).expect("dir");
    let db_path = dir.join("ledger.db");
    let store = SqliteStore::open(&db_path).expect("open");
    assert!(store.backup_to(&db_path).is_err());
    assert!(store.export_backup_file(&db_path).is_err());
    assert!(store.restore_from(&db_path).is_err());
    assert!(db_path.exists());
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn failed_import_leaves_current_data_usable() {
    let dir = std::env::temp_dir().join(format!("bazar-qa-import-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).expect("dir");
    let store = Arc::new(SqliteStore::open(&dir.join("ledger.db")).expect("open"));
    let service = LedgerService::new(store.clone());
    let farmer = party(&service, PartyKind::Farmer, "Keep Me", None);
    let bogus = dir.join("bogus.db");
    {
        let conn = rusqlite::Connection::open(&bogus).expect("bogus db");
        conn.execute_batch(
            "CREATE TABLE parties (id TEXT); CREATE TABLE transactions (id TEXT);
             CREATE TABLE ledger_entries (id TEXT); PRAGMA user_version=4;",
        )
        .expect("bogus schema");
    }
    assert!(store.import_backup_file(&bogus, None).is_err());
    assert_eq!(
        service.get_party(farmer).expect("party still there").name,
        "Keep Me"
    );
    let garbage = dir.join("garbage.bazarledger");
    std::fs::write(&garbage, b"not a backup").expect("write garbage");
    assert!(store.import_backup_file(&garbage, None).is_err());
    assert_eq!(
        service.get_party(farmer).expect("party still there").name,
        "Keep Me"
    );
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn import_checksum_mismatch_aborts() {
    let dir = std::env::temp_dir().join(format!("bazar-qa-checksum-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).expect("dir");
    let source = SqliteStore::open(&dir.join("source.db")).expect("source");
    let backup = dir.join("backup.bazarledger");
    source.export_backup_file(&backup).expect("export");
    let target = SqliteStore::open(&dir.join("target.db")).expect("target");
    let preview = target.preview_backup_file(&backup).expect("preview");
    assert!(!preview.file_sha256.is_empty());
    assert!(target.import_backup_file(&backup, Some("0000")).is_err());
    target
        .import_backup_file(&backup, Some(&preview.file_sha256))
        .expect("import with matching checksum");
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn paged_queries_report_totals_and_honor_offset_and_search() {
    let seed = seeded();
    for quantity in ["1", "2", "3"] {
        sale(&seed, quantity, Some("10"), Some("morning lot"));
    }
    let first = seed
        .service
        .list_sales(None, "", None, 2, 0)
        .expect("page 1");
    assert_eq!(first.total, 3);
    assert_eq!(first.items.len(), 2);
    let second = seed
        .service
        .list_sales(None, "", None, 2, 2)
        .expect("page 2");
    assert_eq!(second.total, 3);
    assert_eq!(second.items.len(), 1);
    assert_ne!(first.items[0].id, second.items[0].id);
    let searched = seed
        .service
        .list_sales(None, "morning", None, 10, 0)
        .expect("note search");
    assert_eq!(searched.total, 3);
    assert_eq!(first.items[0].farmer_code.as_deref(), Some("F-0001"));
    assert_eq!(first.items[0].wholesaler_code.as_deref(), Some("W-0001"));
    let by_code = seed
        .service
        .list_sales(None, "f-0001", None, 10, 0)
        .expect("farmer code search");
    assert_eq!(by_code.total, 3);
    let onion = seed.service.create_item("Onion").expect("onion").id;
    seed.service
        .record_sale(RecordSale {
            farmer_id: seed.farmer,
            wholesaler_id: seed.wholesaler,
            business_date: "2026-12-26".to_string(),
            note: None,
            lines: vec![SaleLineInput {
                item_id: onion,
                unit_id: seed.unit,
                quantity: "5".to_string(),
                unit_price: Some("20".to_string()),
            }],
            editing_sale_id: None,
            commission_mode: None,
            commission_override_amount: None,
            commission_override_reason: None,
        })
        .expect("onion sale");
    let potato_only = seed
        .service
        .list_sales(None, "", Some(seed.item), 10, 0)
        .expect("item filter");
    assert_eq!(potato_only.total, 3);
    let onion_only = seed
        .service
        .list_sales(None, "", Some(onion), 10, 0)
        .expect("onion filter");
    assert_eq!(onion_only.total, 1);
    assert_eq!(onion_only.items[0].lines[0].item_name, "Onion");
    let combined = seed
        .service
        .list_sales(None, "morning", Some(onion), 10, 0)
        .expect("search plus item filter");
    assert_eq!(combined.total, 0);
    let parties = seed
        .service
        .list_parties_page(None, "", true, 1, 1)
        .expect("parties page");
    assert_eq!(parties.total, 2);
    assert_eq!(parties.items.len(), 1);
    let ledger = seed
        .service
        .party_ledger_page(seed.farmer, 2, 0)
        .expect("ledger page");
    assert_eq!(ledger.total, 4);
    assert_eq!(ledger.items.len(), 2);
    let profile = seed
        .service
        .party_profile(seed.farmer, None, None, "", 2, 0)
        .expect("profile");
    assert_eq!(profile.total_sales, 4);
    assert_eq!(profile.total_ledger, 4);
}

#[test]
fn imported_out_of_order_records_sort_by_business_date_not_insertion() {
    let seed = seeded();
    for date in ["2026-11-16", "2026-11-15", "2026-12-21"] {
        seed.service
            .record_sale(RecordSale {
                farmer_id: seed.farmer,
                wholesaler_id: seed.wholesaler,
                business_date: date.to_string(),
                note: None,
                lines: vec![SaleLineInput {
                    item_id: seed.item,
                    unit_id: seed.unit,
                    quantity: "1".to_string(),
                    unit_price: Some("10".to_string()),
                }],
                editing_sale_id: None,
                commission_mode: None,
                commission_override_amount: None,
                commission_override_reason: None,
            })
            .expect("sale");
        seed.service
            .record_payment(RecordPayment {
                party_kind: PartyKind::Farmer,
                party_id: seed.farmer,
                direction: PaymentDirection::PaidToFarmer,
                amount: "1".to_string(),
                method: "cash".to_string(),
                reference: None,
                business_date: date.to_string(),
            })
            .expect("payment");
    }
    let sales = seed
        .service
        .list_sales(None, "", None, 10, 0)
        .expect("sales");
    assert_eq!(
        sales
            .items
            .iter()
            .map(|sale| sale.business_date.as_str())
            .collect::<Vec<_>>(),
        ["2026-12-21", "2026-11-16", "2026-11-15"]
    );
    let payments = seed
        .service
        .list_payments(None, "", 10, 0)
        .expect("payments");
    assert_eq!(
        payments
            .items
            .iter()
            .map(|payment| payment.business_date.as_str())
            .collect::<Vec<_>>(),
        ["2026-12-21", "2026-11-16", "2026-11-15"]
    );
    let ledger = seed.service.party_ledger(seed.farmer).expect("ledger");
    assert!(ledger
        .windows(2)
        .all(|pair| pair[0].business_date <= pair[1].business_date));
    assert_eq!(
        ledger.last().expect("last").running_balance.to_string(),
        "27.00"
    );
    let profile = seed
        .service
        .party_profile(seed.farmer, None, None, "", 10, 0)
        .expect("profile");
    assert_eq!(profile.sales[0].business_date, "2026-12-21");
    assert_eq!(profile.payments[0].business_date, "2026-12-21");
    assert_eq!(profile.ledger[0].business_date, "2026-12-21");
}
