#![allow(clippy::expect_used, clippy::panic)]

use bazar_application::{
    CreateParty, LedgerService, RecordPayment, RecordSale, SaleLineInput, Store,
};
use bazar_domain::{PartyKind, PaymentDirection};
use bazar_infrastructure::schema::{MIGRATION_V1, MIGRATION_V2, MIGRATION_V3, MIGRATION_V4};
use bazar_infrastructure::SqliteStore;
use rusqlite::{params, Connection};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use uuid::Uuid;

struct Fixture {
    farmer: Uuid,
    wholesaler: Uuid,
}

fn temp_dir(label: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("bazar-{label}-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).expect("temp dir");
    dir
}

fn pre_migration_backups(dir: &Path) -> Vec<PathBuf> {
    let mut backups: Vec<PathBuf> = std::fs::read_dir(dir)
        .expect("read dir")
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| {
            path.file_name()
                .is_some_and(|name| name.to_string_lossy().contains("pre-migration"))
        })
        .collect();
    backups.sort();
    backups
}

fn create_legacy_database(path: &Path, version: i64) -> Fixture {
    let market = Uuid::new_v4();
    let device = Uuid::new_v4();
    let farmer = Uuid::new_v4();
    let wholesaler = Uuid::new_v4();
    let item = Uuid::new_v4();
    let unit = Uuid::new_v4();
    let sale = Uuid::new_v4();
    let farmer_payment = Uuid::new_v4();
    let wholesaler_receipt = Uuid::new_v4();
    let opening = Uuid::new_v4();
    let ts = "2026-12-20T08:00:00+00:00";
    let conn = Connection::open(path).expect("legacy db");
    conn.execute_batch("PRAGMA foreign_keys=ON;").expect("fk");
    conn.execute_batch(MIGRATION_V1).expect("v1 schema");
    if version >= 2 {
        conn.execute_batch(MIGRATION_V2).expect("v2 schema");
    }
    if version >= 3 {
        conn.execute_batch(MIGRATION_V3).expect("v3 schema");
    }
    if version >= 4 {
        conn.execute_batch(MIGRATION_V4).expect("v4 schema");
    }
    let insert = |sql: &str, values: &[&dyn rusqlite::ToSql]| {
        conn.execute(sql, values).expect("fixture insert");
    };
    insert(
        "INSERT INTO markets(id,name,timezone,currency,created_at) VALUES(?1,'Legacy Market','Asia/Dhaka','BDT',?2)",
        params![market.to_string(), ts],
    );
    insert(
        "INSERT INTO devices(id,market_id,name,created_at) VALUES(?1,?2,'Desktop',?3)",
        params![device.to_string(), market.to_string(), ts],
    );
    for (id, kind, name) in [
        (farmer, "farmer", "Legacy Farmer"),
        (wholesaler, "wholesaler", "Legacy Wholesaler"),
    ] {
        insert(
            "INSERT INTO parties(id,market_id,kind,name,phone,address,active,revision,created_at,updated_at) VALUES(?1,?2,?3,?4,NULL,NULL,1,1,?5,?5)",
            params![id.to_string(), market.to_string(), kind, name, ts],
        );
    }
    insert(
        "INSERT INTO items(id,market_id,name,active,revision,created_at,updated_at) VALUES(?1,?2,'Potato',1,1,?3,?3)",
        params![item.to_string(), market.to_string(), ts],
    );
    insert(
        "INSERT INTO units(id,market_id,name,symbol,active,revision,created_at,updated_at) VALUES(?1,?2,'Bag','bag',1,1,?3,?3)",
        params![unit.to_string(), market.to_string(), ts],
    );
    insert(
        "INSERT INTO transactions(id,market_id,business_date,farmer_id,wholesaler_id,total,status,note,void_reason,revision,device_id,created_at,updated_at) VALUES(?1,?2,'2026-12-20',?3,?4,'4000.00','posted',NULL,NULL,1,?5,?6,?6)",
        params![
            sale.to_string(),
            market.to_string(),
            farmer.to_string(),
            wholesaler.to_string(),
            device.to_string(),
            ts
        ],
    );
    insert(
        "INSERT INTO transaction_lines(id,transaction_id,item_id,item_name_snapshot,unit_id,unit_name_snapshot,quantity,unit_price,line_total) VALUES(?1,?2,?3,'Potato',?4,'Bag','10','400.00','4000.00')",
        params![Uuid::new_v4().to_string(), sale.to_string(), item.to_string(), unit.to_string()],
    );
    for (id, kind, party, direction, amount) in [
        (
            farmer_payment,
            "farmer",
            farmer,
            "paid_to_farmer",
            "3000.00",
        ),
        (
            wholesaler_receipt,
            "wholesaler",
            wholesaler,
            "received_from_wholesaler",
            "2500.00",
        ),
    ] {
        insert(
            "INSERT INTO payments(id,market_id,party_kind,party_id,direction,amount,method,reference,business_date,status,void_reason,revision,device_id,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,'cash',NULL,'2026-12-20','posted',NULL,1,?7,?8,?8)",
            params![
                id.to_string(),
                market.to_string(),
                kind,
                party.to_string(),
                direction,
                amount,
                device.to_string(),
                ts
            ],
        );
    }
    insert(
        "INSERT INTO opening_balances(id,market_id,party_kind,party_id,amount,business_date,reference,revision,device_id,created_at) VALUES(?1,?2,'farmer',?3,'750.00','2026-12-01','brought forward',1,?4,?5)",
        params![
            opening.to_string(),
            market.to_string(),
            farmer.to_string(),
            device.to_string(),
            ts
        ],
    );
    for (kind, party, source_type, source, movement, amount, date) in [
        (
            "farmer",
            farmer,
            "opening_balance",
            opening,
            "opening_balance",
            "750.00",
            "2026-12-01",
        ),
        (
            "farmer",
            farmer,
            "sale",
            sale,
            "farmer_payable_increase",
            "4000.00",
            "2026-12-20",
        ),
        (
            "wholesaler",
            wholesaler,
            "sale",
            sale,
            "wholesaler_receivable_increase",
            "4000.00",
            "2026-12-20",
        ),
        (
            "farmer",
            farmer,
            "payment",
            farmer_payment,
            "farmer_payment",
            "-3000.00",
            "2026-12-20",
        ),
        (
            "wholesaler",
            wholesaler,
            "payment",
            wholesaler_receipt,
            "wholesaler_receipt",
            "-2500.00",
            "2026-12-20",
        ),
    ] {
        insert(
            "INSERT INTO ledger_entries(id,market_id,party_kind,party_id,source_type,source_id,movement_type,amount,business_date,reversal_of,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,NULL,?10)",
            params![
                Uuid::new_v4().to_string(),
                market.to_string(),
                kind,
                party.to_string(),
                source_type,
                source.to_string(),
                movement,
                amount,
                date,
                ts
            ],
        );
    }
    insert(
        "INSERT INTO audit_logs(id,entity_type,entity_id,action,before_json,after_json,reason,device_id,created_at) VALUES(?1,'transaction',?2,'posted',NULL,'{}',NULL,?3,?4)",
        params![
            Uuid::new_v4().to_string(),
            sale.to_string(),
            device.to_string(),
            ts
        ],
    );
    if version < 3 {
        insert(
            "INSERT INTO sync_outbox(event_id,entity_type,entity_id,market_id,device_id,event_type,revision,payload_version,payload_json,idempotency_key,status,retry_count,last_error_code,created_at,acknowledged_at) VALUES(?1,'transaction',?2,?3,?4,'created',1,1,'{}',?5,'pending',0,NULL,?6,NULL)",
            params![
                Uuid::new_v4().to_string(),
                sale.to_string(),
                market.to_string(),
                device.to_string(),
                Uuid::new_v4().to_string(),
                ts
            ],
        );
        insert(
            "INSERT INTO sync_inbox(event_id,entity_type,entity_id,revision,applied_at) VALUES(?1,'transaction',?2,1,?3)",
            params![Uuid::new_v4().to_string(), sale.to_string(), ts],
        );
        insert(
            "INSERT INTO sync_checkpoints(id,pull_checkpoint,last_sync_at) VALUES(1,42,?1)",
            params![ts],
        );
    }
    if version == 2 {
        insert(
            "INSERT INTO sync_id_aliases(remote_id,entity_type,local_id,created_at) VALUES(?1,'party',?2,?3)",
            params![Uuid::new_v4().to_string(), farmer.to_string(), ts],
        );
    }
    if version >= 4 {
        conn.execute(
            "UPDATE parties SET code='F-0001',normalized_name='legacy farmer',normalized_phone='' WHERE id=?1",
            params![farmer.to_string()],
        )
        .expect("farmer code");
        conn.execute(
            "UPDATE parties SET code='W-0001',normalized_name='legacy wholesaler',normalized_phone='' WHERE id=?1",
            params![wholesaler.to_string()],
        )
        .expect("wholesaler code");
    }
    conn.execute_batch(&format!("PRAGMA user_version={version};"))
        .expect("set version");
    Fixture { farmer, wholesaler }
}

fn assert_business_data_preserved(store: &SqliteStore, fixture: &Fixture) {
    let service = LedgerService::new(Arc::new(
        SqliteStore::open(&store.database_path().expect("path")).expect("reopen"),
    ));
    assert_eq!(service.list_parties(None, "").expect("parties").len(), 2);
    assert_eq!(
        service
            .list_parties(Some(PartyKind::Farmer), "Legacy")
            .expect("farmer")[0]
            .balance
            .to_string(),
        "1750.00"
    );
    assert_eq!(
        service
            .list_parties(Some(PartyKind::Wholesaler), "Legacy")
            .expect("wholesaler")[0]
            .balance
            .to_string(),
        "1500.00"
    );
    let dashboard = service.dashboard("2026-12-20").expect("dashboard");
    assert_eq!(dashboard.turnover.to_string(), "4000.00");
    assert_eq!(dashboard.paid.to_string(), "3000.00");
    assert_eq!(dashboard.received.to_string(), "2500.00");
    assert_eq!(dashboard.farmer_payable.to_string(), "1750.00");
    assert_eq!(dashboard.wholesaler_outstanding.to_string(), "1500.00");
    assert_eq!(dashboard.sale_count, 1);
    let ledger = service.party_ledger(fixture.farmer).expect("farmer ledger");
    assert_eq!(ledger.len(), 3);
    assert_eq!(
        ledger.last().expect("last").running_balance.to_string(),
        "1750.00"
    );
    assert_eq!(
        service
            .party_ledger(fixture.wholesaler)
            .expect("wholesaler ledger")
            .len(),
        2
    );
    let conn = Connection::open(store.database_path().expect("path")).expect("raw");
    let audit: i64 = conn
        .query_row("SELECT COUNT(*) FROM audit_logs", [], |row| row.get(0))
        .expect("audit count");
    assert_eq!(audit, 1, "audit history must survive migration");
    let sync_tables: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name LIKE 'sync_%'",
            [],
            |row| row.get(0),
        )
        .expect("sync tables");
    assert_eq!(sync_tables, 0);
}

#[test]
fn upgrade_from_schema_v1_preserves_business_data_and_backs_up_first() {
    let dir = temp_dir("upgrade-v1");
    let db_path = dir.join("bazar-ledger.db");
    let fixture = create_legacy_database(&db_path, 1);
    let store = SqliteStore::open(&db_path).expect("open migrates v1");
    assert_eq!(store.diagnostics().expect("diagnostics").schema_version, 13);
    let backups = pre_migration_backups(&dir);
    assert_eq!(backups.len(), 1, "backup-before-migration must be created");
    let backup_conn = Connection::open(&backups[0]).expect("open pre-migration backup");
    let backup_version: i64 = backup_conn
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .expect("backup version");
    assert_eq!(
        backup_version, 1,
        "backup must hold the pre-migration schema"
    );
    assert_business_data_preserved(&store, &fixture);
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn upgrade_from_schema_v2_with_sync_tables_preserves_business_data() {
    let dir = temp_dir("upgrade-v2");
    let db_path = dir.join("bazar-ledger.db");
    let fixture = create_legacy_database(&db_path, 2);
    let store = SqliteStore::open(&db_path).expect("open migrates v2");
    assert_eq!(store.diagnostics().expect("diagnostics").schema_version, 13);
    assert_eq!(pre_migration_backups(&dir).len(), 1);
    assert_business_data_preserved(&store, &fixture);
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn upgrade_from_schema_v3_assigns_party_codes_and_backs_up_first() {
    let dir = temp_dir("upgrade-v3");
    let db_path = dir.join("bazar-ledger.db");
    let fixture = create_legacy_database(&db_path, 3);
    let store = SqliteStore::open(&db_path).expect("open migrates v3");
    assert_eq!(store.diagnostics().expect("diagnostics").schema_version, 13);
    assert_eq!(pre_migration_backups(&dir).len(), 1);
    assert_business_data_preserved(&store, &fixture);
    let service = LedgerService::new(Arc::new(SqliteStore::open(&db_path).expect("reopen")));
    let parties = service.list_parties(None, "").expect("parties");
    assert!(parties.iter().any(|party| party.code == "F-0001"));
    assert!(parties.iter().any(|party| party.code == "W-0001"));
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn opening_schema_v4_migrates_to_v5_with_backup() {
    let dir = temp_dir("current-v4");
    let db_path = dir.join("bazar-ledger.db");
    let fixture = create_legacy_database(&db_path, 4);
    let store = SqliteStore::open(&db_path).expect("open v4");
    assert_eq!(store.diagnostics().expect("diagnostics").schema_version, 13);
    assert!(
        !pre_migration_backups(&dir).is_empty(),
        "v4 to v5 migration keeps a pre-migration backup"
    );
    assert_business_data_preserved(&store, &fixture);
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn failed_migration_leaves_original_data_and_schema_recoverable() {
    let dir = temp_dir("failed-migration");
    let db_path = dir.join("bazar-ledger.db");
    let fixture = create_legacy_database(&db_path, 2);
    {
        let conn = Connection::open(&db_path).expect("raw");
        conn.execute_batch(
            "DROP TABLE sync_outbox;
             CREATE VIEW sync_outbox AS SELECT event_id FROM sync_inbox;",
        )
        .expect("sabotage migration target");
    }
    assert!(
        SqliteStore::open(&db_path).is_err(),
        "migration must fail when a sync table cannot be dropped"
    );
    let conn = Connection::open(&db_path).expect("original still opens raw");
    let version: i64 = conn
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .expect("version");
    assert_eq!(
        version, 2,
        "failed migration must not advance schema version"
    );
    let parties: i64 = conn
        .query_row("SELECT COUNT(*) FROM parties", [], |row| row.get(0))
        .expect("parties");
    assert_eq!(parties, 2, "failed migration must not lose business data");
    let ledger: i64 = conn
        .query_row("SELECT COUNT(*) FROM ledger_entries", [], |row| row.get(0))
        .expect("ledger");
    assert_eq!(ledger, 5);
    assert_eq!(
        pre_migration_backups(&dir).len(),
        1,
        "pre-migration backup exists for recovery"
    );
    conn.execute_batch(
        "DROP VIEW sync_outbox;
         CREATE TABLE sync_outbox (event_id TEXT PRIMARY KEY);",
    )
    .expect("repair sabotage");
    drop(conn);
    let store = SqliteStore::open(&db_path).expect("retry after repair migrates");
    assert_eq!(store.diagnostics().expect("diagnostics").schema_version, 13);
    assert_business_data_preserved(&store, &fixture);
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn newer_schema_database_is_refused_without_modification() {
    let dir = temp_dir("newer-schema");
    let db_path = dir.join("bazar-ledger.db");
    let fixture = create_legacy_database(&db_path, 4);
    {
        let conn = Connection::open(&db_path).expect("raw");
        conn.execute_batch("PRAGMA user_version=99;")
            .expect("simulate future schema");
    }
    let error = match SqliteStore::open(&db_path) {
        Ok(_) => panic!("newer schema must be refused"),
        Err(error) => error.to_string(),
    };
    assert!(error.contains("newer than this app supports"), "{error}");
    let conn = Connection::open(&db_path).expect("raw reopen");
    let version: i64 = conn
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .expect("version");
    assert_eq!(version, 99, "refused database must not be downgraded");
    let parties: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM parties WHERE id=?1",
            params![fixture.farmer.to_string()],
            |row| row.get(0),
        )
        .expect("farmer row");
    assert_eq!(parties, 1);
    assert!(pre_migration_backups(&dir).is_empty());
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn fresh_install_creates_directories_defaults_and_backup_round_trip() {
    let dir = temp_dir("fresh-install");
    let app_data = dir.join("nested").join("app-data");
    let db_path = app_data.join("bazar-ledger.db");
    assert!(!app_data.exists());
    let store = Arc::new(SqliteStore::open(&db_path).expect("fresh open"));
    assert!(app_data.is_dir(), "app-data directory must be created");
    assert!(db_path.is_file(), "database file must be created");
    let diagnostics = store.diagnostics().expect("diagnostics");
    assert!(diagnostics.database_healthy);
    assert_eq!(diagnostics.schema_version, 13);
    assert!(diagnostics.last_backup_at.is_none());
    let service = LedgerService::new(store.clone());
    assert!(service.list_parties(None, "").expect("parties").is_empty());
    assert!(service.list_items("").expect("items").is_empty());
    let units = service.list_units().expect("seeded units");
    assert_eq!(units.len(), 6, "fresh install seeds the default units");
    assert!(units.iter().any(|unit| unit.symbol == "kg"));
    let dashboard = service.dashboard("2026-12-26").expect("dashboard");
    assert_eq!(dashboard.turnover.to_string(), "0.00");
    assert_eq!(dashboard.sale_count, 0);
    assert!(
        pre_migration_backups(&app_data).is_empty(),
        "fresh install is not a migration"
    );

    let farmer = service
        .create_party(CreateParty {
            kind: PartyKind::Farmer,
            name: "Fresh Farmer".to_string(),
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
            name: "Fresh Wholesaler".to_string(),
            phone: None,
            address: None,
            confirm_distinct: false,
            opening_balance: None,
            business_date: None,
        })
        .expect("wholesaler");
    let item = service.create_item("Onion").expect("item");
    let unit = units
        .iter()
        .find(|unit| unit.symbol == "kg")
        .expect("kg unit")
        .id;
    service
        .record_sale(RecordSale {
            farmer_id: farmer.id,
            wholesaler_id: wholesaler.id,
            business_date: "2026-12-26".to_string(),
            note: None,
            lines: vec![SaleLineInput {
                item_id: item.id,
                unit_id: unit,
                quantity: "5".to_string(),
                unit_price: Some("80".to_string()),
            }],
            editing_sale_id: None,
            commission_mode: None,
            commission_override_amount: None,
            commission_override_reason: None,
        })
        .expect("first sale");
    service
        .record_payment(RecordPayment {
            party_kind: PartyKind::Farmer,
            party_id: farmer.id,
            direction: PaymentDirection::PaidToFarmer,
            amount: "150".to_string(),
            method: "cash".to_string(),
            reference: None,
            business_date: "2026-12-26".to_string(),
        })
        .expect("first payment");
    let backup_path = dir.join("first-backup.bazarledger");
    store
        .export_backup_file(&backup_path)
        .expect("first backup");

    let reinstall_data = dir.join("reinstalled").join("app-data");
    let reinstalled = Arc::new(
        SqliteStore::open(&reinstall_data.join("bazar-ledger.db")).expect("reinstall open"),
    );
    let reinstalled_service = LedgerService::new(reinstalled.clone());
    assert!(reinstalled_service
        .list_parties(None, "")
        .expect("empty after reinstall")
        .is_empty());
    reinstalled
        .import_backup_file(&backup_path, None)
        .expect("import into fresh install");
    let dashboard = reinstalled_service
        .dashboard("2026-12-26")
        .expect("dashboard after import");
    assert_eq!(dashboard.turnover.to_string(), "400.00");
    assert_eq!(dashboard.farmer_payable.to_string(), "250.00");
    assert_eq!(dashboard.wholesaler_outstanding.to_string(), "400.00");
    std::fs::remove_dir_all(&dir).ok();
}
