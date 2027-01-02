#![allow(clippy::expect_used)]

use bazar_application::{CreateParty, LedgerService, SaleDraftInput, SaleDraftLineInput};
use bazar_domain::PartyKind;
use bazar_infrastructure::SqliteStore;
use std::sync::Arc;
use uuid::Uuid;

fn party(service: &LedgerService, kind: PartyKind, name: &str) -> Uuid {
    service
        .create_party(CreateParty {
            kind,
            name: name.to_string(),
            phone: None,
            address: None,
            confirm_distinct: false,
            opening_balance: None,
            business_date: None,
        })
        .expect("party")
        .id
}

fn draft(farmer: Uuid, wholesaler: Uuid, item: Uuid, unit: Uuid) -> SaleDraftInput {
    SaleDraftInput {
        id: None,
        farmer_id: Some(farmer),
        wholesaler_id: Some(wholesaler),
        business_date: "2027-01-02".to_string(),
        note: "morning lot".to_string(),
        manual_commission: "400".to_string(),
        lines: vec![SaleDraftLineInput {
            item_id: Some(item),
            unit_id: Some(unit),
            quantity: "12.34".to_string(),
            unit_price: "123".to_string(),
            manual_price: true,
        }],
    }
}

#[test]
fn drafts_multiple_update_delete_no_ledger_effect_and_stale_flags() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    let farmer = party(&service, PartyKind::Farmer, "Rahim Uddin");
    let wholesaler = party(&service, PartyKind::Wholesaler, "Karim Traders");
    let item = service.create_item("Pineapple").expect("item").id;
    let unit = service
        .list_units()
        .expect("units")
        .into_iter()
        .find(|unit| unit.symbol == "crate")
        .expect("crate")
        .id;
    let before = service.dashboard("2027-01-02").expect("dashboard");
    let saved = service
        .save_sale_draft(draft(farmer, wholesaler, item, unit))
        .expect("draft");
    assert_eq!(saved.total.to_string(), "1517.82");
    assert_eq!(saved.manual_commission, "400");
    assert_eq!(saved.lines[0].quantity, "12.34");
    assert!(saved.lines[0].manual_price);
    let mut second = draft(farmer, wholesaler, item, unit);
    second.note = "second".to_string();
    second.lines[0].quantity = "2".to_string();
    let second = service.save_sale_draft(second).expect("second draft");
    assert_eq!(service.list_sale_drafts().expect("list").len(), 2);

    let mut update = draft(farmer, wholesaler, item, unit);
    update.id = Some(saved.id);
    update.note = "updated note".to_string();
    let updated = service.save_sale_draft(update).expect("update");
    assert_eq!(updated.id, saved.id);
    assert_eq!(updated.note, "updated note");
    assert_eq!(service.list_sale_drafts().expect("list").len(), 2);

    let after = service.dashboard("2027-01-02").expect("dashboard");
    assert_eq!(after.turnover, before.turnover);
    assert_eq!(after.farmer_payable, before.farmer_payable);
    assert_eq!(after.wholesaler_outstanding, before.wholesaler_outstanding);
    assert_eq!(after.sale_count, before.sale_count);
    assert_eq!(after.net_profit, before.net_profit);
    let profit = service
        .profit_report("2027-01-01", "2027-01-31")
        .expect("profit");
    assert_eq!(profit.net_profit.to_string(), "0.00");

    service
        .update_party(farmer, "Rahim Uddin", None, None, false)
        .expect("stop farmer");
    let listed = service.list_sale_drafts().expect("list stale");
    let stale = listed
        .iter()
        .find(|draft| draft.id == saved.id)
        .expect("stale");
    assert!(!stale.farmer_active);

    service.delete_sale_draft(second.id).expect("delete");
    assert_eq!(service.list_sale_drafts().expect("list").len(), 1);
    assert!(service.delete_sale_draft(second.id).is_err());
}

#[test]
fn empty_and_wrong_kind_drafts_rejected() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    let farmer = party(&service, PartyKind::Farmer, "Rahim Uddin");
    let empty = SaleDraftInput {
        id: None,
        farmer_id: None,
        wholesaler_id: None,
        business_date: "2027-01-02".to_string(),
        note: String::new(),
        manual_commission: String::new(),
        lines: vec![SaleDraftLineInput {
            item_id: None,
            unit_id: None,
            quantity: String::new(),
            unit_price: String::new(),
            manual_price: false,
        }],
    };
    assert!(service.save_sale_draft(empty).is_err());
    let mut wrong = draft(farmer, farmer, Uuid::new_v4(), Uuid::new_v4());
    wrong.lines[0].item_id = None;
    wrong.lines[0].unit_id = None;
    assert!(service.save_sale_draft(wrong).is_err());
}

#[test]
fn drafts_survive_restart_local_backup_and_are_stripped_from_cloud() {
    let dir = std::env::temp_dir().join(format!("bazar-drafts-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).expect("dir");
    let db = dir.join("ledger.sqlite");
    let farmer;
    let wholesaler;
    let item;
    let unit;
    {
        let store = Arc::new(SqliteStore::open(&db).expect("open"));
        let service = LedgerService::new(store.clone());
        farmer = party(&service, PartyKind::Farmer, "Rahim Uddin");
        wholesaler = party(&service, PartyKind::Wholesaler, "Karim Traders");
        item = service.create_item("Pineapple").expect("item").id;
        unit = service
            .list_units()
            .expect("units")
            .into_iter()
            .find(|unit| unit.symbol == "crate")
            .expect("crate")
            .id;
        service
            .save_sale_draft(draft(farmer, wholesaler, item, unit))
            .expect("draft");
        let local = dir.join("local.bazarledger");
        store.export_backup_file(&local).expect("local backup");
        let preview = store.preview_backup_file(&local).expect("preview");
        assert_eq!(preview.counts.sale_drafts, 1);
        assert_eq!(preview.schema_version, 13);
        let cloud = dir.join("cloud.bazarledger");
        store
            .export_cloud_backup_file(&cloud)
            .expect("cloud backup");
        let cloud_preview = store.preview_backup_file(&cloud).expect("cloud preview");
        assert_eq!(cloud_preview.counts.sale_drafts, 0);
    }
    let store = Arc::new(SqliteStore::open(&db).expect("reopen"));
    let service = LedgerService::new(store.clone());
    let drafts = service.list_sale_drafts().expect("drafts after restart");
    assert_eq!(drafts.len(), 1);
    assert_eq!(drafts[0].farmer_id, Some(farmer));
    assert_eq!(drafts[0].total.to_string(), "1517.82");

    let local = dir.join("local.bazarledger");
    let restored_db = dir.join("restored.sqlite");
    let restored = Arc::new(SqliteStore::open(&restored_db).expect("restored open"));
    let preview = restored.preview_backup_file(&local).expect("preview");
    restored
        .import_backup_file(&local, Some(&preview.file_sha256))
        .expect("import");
    let restored_service = LedgerService::new(restored);
    assert_eq!(
        restored_service.list_sale_drafts().expect("restored").len(),
        1
    );
    let _ = std::fs::remove_dir_all(dir);
}
