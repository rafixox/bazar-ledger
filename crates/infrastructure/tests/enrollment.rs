#![allow(clippy::expect_used)]

use bazar_application::{
    CreateParty, LedgerService, RecordPayment, RecordSale, SaleLineInput, SetPriceRule, Store,
};
use bazar_domain::{
    names_are_similar, normalize_party_name, normalize_phone, PartyKind, PaymentDirection,
};
use bazar_infrastructure::SqliteStore;
use std::sync::Arc;
use uuid::Uuid;

fn enroll(
    service: &LedgerService,
    kind: PartyKind,
    name: &str,
    phone: Option<&str>,
    address: Option<&str>,
    confirm_distinct: bool,
) -> Result<bazar_application::PartyView, bazar_application::AppError> {
    service.create_party(CreateParty {
        kind,
        name: name.to_string(),
        phone: phone.map(str::to_string),
        address: address.map(str::to_string),
        confirm_distinct,
        opening_balance: None,
        business_date: None,
    })
}

#[test]
fn normalization_handles_bangla_english_and_phone_formats() {
    assert_eq!(normalize_party_name("  Rahim   Uddin. "), "rahim uddin");
    assert_eq!(normalize_party_name("রহিম-উদ্দিন"), "রহিম উদ্দিন");
    assert_eq!(normalize_phone(Some("+880 1712-345678")), "01712345678");
    assert_eq!(normalize_phone(Some("8801712345678")), "01712345678");
    assert_eq!(normalize_phone(Some("01712 345678")), "01712345678");
    assert_eq!(normalize_phone(Some("০১৭১২৩৪৫৬৭৮")), "01712345678");
    assert_eq!(normalize_phone(None), "");
    assert!(names_are_similar("Rahim Uddin", "Rahim"));
    assert!(names_are_similar("Karim Traders", "Karim Trader"));
    assert!(!names_are_similar("Rahim", "Karim"));
}

#[test]
fn enrollment_codes_opening_balance_and_exact_duplicate_block() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    let farmer = service
        .create_party(CreateParty {
            kind: PartyKind::Farmer,
            name: "Rahim Uddin".to_string(),
            phone: Some("+8801712345678".to_string()),
            address: Some("Charpara".to_string()),
            confirm_distinct: false,
            opening_balance: Some("750".to_string()),
            business_date: Some("2026-12-01".to_string()),
        })
        .expect("enroll farmer");
    assert_eq!(farmer.code, "F-0001");
    assert_eq!(farmer.balance.to_string(), "750.00");
    let wholesaler = enroll(
        &service,
        PartyKind::Wholesaler,
        "Karim Traders",
        Some("01812345678"),
        None,
        false,
    )
    .expect("enroll wholesaler");
    assert_eq!(wholesaler.code, "W-0001");

    let exact = enroll(
        &service,
        PartyKind::Farmer,
        "rahim  uddin",
        Some("01712-345678"),
        Some("Elsewhere"),
        true,
    );
    let error = exact.expect_err("exact duplicate must be blocked");
    assert!(error.to_string().contains("F-0001"), "{error}");
    assert!(error.to_string().contains("already enrolled"), "{error}");
    assert!(!error.to_string().contains("UNIQUE"), "{error}");

    let check = service
        .check_party_duplicates(PartyKind::Farmer, "Rahim Uddin", Some("01712345678"), None)
        .expect("check");
    assert_eq!(check.exact.len(), 1);
    assert_eq!(check.exact[0].match_type, "exact");
    assert_eq!(check.exact[0].last_activity.as_deref(), Some("2026-12-01"));
}

#[test]
fn same_name_and_similar_warnings_require_confirmation_and_distinguishing_info() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    enroll(
        &service,
        PartyKind::Farmer,
        "Abdul Karim",
        Some("01711111111"),
        Some("Charpara"),
        false,
    )
    .expect("first");
    let unconfirmed = enroll(
        &service,
        PartyKind::Farmer,
        "Abdul Karim",
        Some("01722222222"),
        Some("Bhatpara"),
        false,
    );
    assert!(unconfirmed
        .expect_err("same name must warn")
        .to_string()
        .contains("possible duplicate"));
    let no_distinguishing = enroll(&service, PartyKind::Farmer, "Abdul Karim", None, None, true);
    assert!(no_distinguishing
        .expect_err("needs distinguishing info")
        .to_string()
        .contains("phone number or village"));
    let second = enroll(
        &service,
        PartyKind::Farmer,
        "Abdul Karim",
        Some("01722222222"),
        Some("Bhatpara"),
        true,
    )
    .expect("genuinely different same-name person");
    assert_eq!(second.code, "F-0002");

    let similar = service
        .check_party_duplicates(PartyKind::Farmer, "Abdul Karimm", None, None)
        .expect("similar check");
    assert!(similar
        .warnings
        .iter()
        .any(|candidate| candidate.match_type == "similar_name"));

    let same_phone = service
        .check_party_duplicates(
            PartyKind::Farmer,
            "Different Name",
            Some("+8801711111111"),
            None,
        )
        .expect("phone check");
    assert!(same_phone
        .warnings
        .iter()
        .any(|candidate| candidate.match_type == "same_phone"));

    let other_kind = service
        .check_party_duplicates(
            PartyKind::Wholesaler,
            "Abdul Karim",
            Some("01711111111"),
            None,
        )
        .expect("other kind check");
    assert!(other_kind.exact.is_empty());
    assert!(other_kind
        .warnings
        .iter()
        .any(|candidate| candidate.match_type == "other_kind_phone"));
}

#[test]
fn inactive_duplicate_can_be_reactivated_and_codes_are_never_reused() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store.clone());
    let farmer = enroll(
        &service,
        PartyKind::Farmer,
        "Old Farmer",
        Some("01733333333"),
        None,
        false,
    )
    .expect("enroll");
    service
        .update_party(
            farmer.id,
            &farmer.name,
            farmer.phone.clone(),
            farmer.address.clone(),
            false,
        )
        .expect("deactivate");
    let check = service
        .check_party_duplicates(PartyKind::Farmer, "Old Farmer", Some("01733333333"), None)
        .expect("check inactive");
    assert_eq!(check.exact.len(), 1);
    assert!(!check.exact[0].party.active);
    let reactivated = service
        .update_party(
            farmer.id,
            &farmer.name,
            farmer.phone.clone(),
            farmer.address.clone(),
            true,
        )
        .expect("reactivate");
    assert!(reactivated.active);
    assert_eq!(reactivated.code, "F-0001");
    service
        .update_party(
            farmer.id,
            &farmer.name,
            farmer.phone.clone(),
            farmer.address.clone(),
            false,
        )
        .expect("deactivate again");
    let next = enroll(
        &service,
        PartyKind::Farmer,
        "New Farmer",
        Some("01744444444"),
        None,
        false,
    )
    .expect("next farmer");
    assert_eq!(next.code, "F-0002", "deactivated codes are never reused");
    assert_eq!(store.diagnostics().expect("diagnostics").schema_version, 13);
}

#[test]
fn merge_repoints_everything_and_preserves_totals_and_audit() {
    let dir = std::env::temp_dir().join(format!("bazar-merge-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).expect("dir");
    let db_path = dir.join("ledger.db");
    let store = Arc::new(SqliteStore::open(&db_path).expect("store"));
    let service = LedgerService::new(store);
    let primary = enroll(
        &service,
        PartyKind::Wholesaler,
        "Karim Traders",
        Some("01811111111"),
        None,
        false,
    )
    .expect("primary");
    let duplicate = enroll(
        &service,
        PartyKind::Wholesaler,
        "Karim Trader",
        Some("01822222222"),
        None,
        true,
    )
    .expect("duplicate");
    let farmer = enroll(
        &service,
        PartyKind::Farmer,
        "Rahim",
        Some("01755555555"),
        None,
        false,
    )
    .expect("farmer");
    let item = service.create_item("Potato").expect("item");
    let unit = service
        .list_units()
        .expect("units")
        .into_iter()
        .find(|unit| unit.symbol == "bag")
        .expect("bag");
    for (wholesaler, quantity, price) in [(primary.id, "10", "400"), (duplicate.id, "5", "400")] {
        service
            .record_sale(RecordSale {
                farmer_id: farmer.id,
                wholesaler_id: wholesaler,
                business_date: "2026-12-26".to_string(),
                note: None,
                lines: vec![SaleLineInput {
                    item_id: item.id,
                    unit_id: unit.id,
                    quantity: quantity.to_string(),
                    unit_price: Some(price.to_string()),
                }],
                editing_sale_id: None,
                commission_mode: None,
                commission_override_amount: None,
                commission_override_reason: None,
            })
            .expect("sale");
    }
    service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Wholesaler,
            party_id: duplicate.id,
            direction: PaymentDirection::ReceivedFromWholesaler,
            amount: "500".to_string(),
            method: "cash".to_string(),
            reference: None,
            business_date: "2026-12-26".to_string(),
        })
        .expect("receipt");
    service
        .opening_balance(duplicate.id, "250", "2026-12-01", "brought forward")
        .expect("opening");
    service
        .set_price_rule(SetPriceRule {
            item_id: item.id,
            unit_id: unit.id,
            wholesaler_id: Some(duplicate.id),
            price: "390".to_string(),
        })
        .expect("duplicate price rule");
    let dashboard_before = service.dashboard("2026-12-26").expect("before");
    assert_eq!(
        dashboard_before.wholesaler_outstanding.to_string(),
        "5750.00"
    );

    let merged = service
        .merge_parties(primary.id, duplicate.id, "same wholesaler enrolled twice")
        .expect("merge");
    assert_eq!(merged.balance.to_string(), "5750.00");
    assert_eq!(merged.code, primary.code);
    let duplicate_after = service
        .list_parties(Some(PartyKind::Wholesaler), "Karim Trader")
        .expect("duplicate lookup")
        .into_iter()
        .find(|party| party.id == duplicate.id)
        .expect("duplicate row kept");
    assert!(
        !duplicate_after.active,
        "duplicate is deactivated, not deleted"
    );
    assert_eq!(duplicate_after.balance.to_string(), "0.00");
    let dashboard_after = service.dashboard("2026-12-26").expect("after");
    assert_eq!(
        dashboard_after.wholesaler_outstanding,
        dashboard_before.wholesaler_outstanding
    );
    assert_eq!(dashboard_after.turnover, dashboard_before.turnover);
    assert_eq!(service.party_ledger(primary.id).expect("ledger").len(), 4);
    let rules = service.list_price_rules().expect("rules");
    assert!(rules
        .iter()
        .any(|rule| rule.wholesaler_id == Some(primary.id) && rule.price.to_string() == "390.00"));
    let conn = rusqlite::Connection::open(&db_path).expect("raw");
    let audit: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM audit_logs WHERE action IN ('merged_duplicate','merged_into') AND reason='same wholesaler enrolled twice'",
            [],
            |row| row.get(0),
        )
        .expect("merge audit");
    assert_eq!(audit, 2);
    let merged_into: Option<String> = conn
        .query_row(
            "SELECT merged_into_id FROM parties WHERE id=?1",
            rusqlite::params![duplicate.id.to_string()],
            |row| row.get(0),
        )
        .expect("merged_into");
    assert_eq!(
        merged_into.as_deref(),
        Some(primary.id.to_string().as_str())
    );
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn backup_preview_reports_duplicate_party_groups() {
    let dir = std::env::temp_dir().join(format!("bazar-dup-backup-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).expect("dir");
    let store = Arc::new(SqliteStore::open(&dir.join("ledger.db")).expect("store"));
    let service = LedgerService::new(store.clone());
    enroll(
        &service,
        PartyKind::Farmer,
        "Rahim",
        Some("01766666666"),
        None,
        false,
    )
    .expect("farmer");
    let clean = dir.join("clean.bazarledger");
    store.export_backup_file(&clean).expect("export clean");
    assert_eq!(
        store
            .preview_backup_file(&clean)
            .expect("preview clean")
            .duplicate_party_groups,
        0
    );
    {
        let conn = rusqlite::Connection::open(dir.join("ledger.db")).expect("raw");
        conn.execute_batch(
            "DROP INDEX IF EXISTS idx_parties_exact_duplicate;
             INSERT INTO parties(id,market_id,kind,code,name,normalized_name,phone,normalized_phone,address,active,revision,created_at,updated_at)
             SELECT '11111111-1111-4111-8111-111111111111',market_id,kind,'F-9999',name,normalized_name,phone,normalized_phone,address,1,1,created_at,updated_at FROM parties LIMIT 1;",
        )
        .expect("plant duplicate");
    }
    let dirty = dir.join("dirty.bazarledger");
    store.export_backup_file(&dirty).expect("export dirty");
    assert_eq!(
        store
            .preview_backup_file(&dirty)
            .expect("preview dirty")
            .duplicate_party_groups,
        1,
        "import preview must report duplicates instead of hiding them"
    );
    std::fs::remove_dir_all(&dir).ok();
}
