#![allow(clippy::expect_used, clippy::unwrap_used)]

use bazar_application::{LedgerService, SetupInput};
use bazar_infrastructure::SqliteStore;
use std::sync::Arc;

fn setup_input() -> SetupInput {
    SetupInput {
        store_name: "Rahim Traders".into(),
        owner_name: "Rahim".into(),
        phone: Some("01700000000".into()),
        address: Some("Bazar Road".into()),
        username: "rahim".into(),
        password: "correct horse".into(),
    }
}

#[test]
fn setup_login_change_and_recovery() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store.clone());
    assert!(!service.auth_status().expect("status").setup_complete);
    let result = service.complete_setup(setup_input()).expect("setup");
    assert!(result.status.setup_complete);
    assert_eq!(
        result.status.store.expect("store").store_name,
        "Rahim Traders"
    );
    assert_eq!(result.recovery_code.len(), 19);
    // Second setup is refused.
    assert!(service.complete_setup(setup_input()).is_err());
    // Wrong password and wrong username give the same plain error.
    let wrong = service
        .login("rahim", "wrong password")
        .unwrap_err()
        .to_string();
    let unknown = service
        .login("nobody", "correct horse")
        .unwrap_err()
        .to_string();
    assert_eq!(wrong, unknown);
    assert!(service.login("RAHIM", "correct horse").is_ok());
    // Change password: old fails, new works.
    assert!(service
        .change_password("wrong password", "new secret 1")
        .is_err());
    service
        .change_password("correct horse", "new secret 1")
        .expect("change");
    assert!(service.login("rahim", "correct horse").is_err());
    assert!(service.login("rahim", "new secret 1").is_ok());
    // Recovery code resets and rotates.
    let reset = service
        .reset_password_with_recovery("rahim", &result.recovery_code, "recovered 1")
        .expect("reset");
    assert_ne!(reset.recovery_code, result.recovery_code);
    assert!(service.login("rahim", "recovered 1").is_ok());
    assert!(service
        .reset_password_with_recovery("rahim", &result.recovery_code, "another one")
        .is_err());
}

#[test]
fn failed_logins_are_rate_limited() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    service.complete_setup(setup_input()).expect("setup");
    for _ in 0..5 {
        assert!(service.login("rahim", "wrong password").is_err());
    }
    let locked = service
        .login("rahim", "correct horse")
        .unwrap_err()
        .to_string();
    assert!(
        locked.contains("wait"),
        "expected wait message, got {locked}"
    );
}

#[test]
fn password_is_hashed_and_backup_keeps_login() {
    let dir = std::env::temp_dir().join(format!("bazar-auth-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("dir");
    let store = Arc::new(SqliteStore::open(&dir.join("a.db")).expect("store"));
    let service = LedgerService::new(store.clone());
    service.complete_setup(setup_input()).expect("setup");
    // Diagnostics never carry the password or its hash.
    let diagnostics = format!("{:?}", service.diagnostics().expect("diagnostics"));
    assert!(!diagnostics.contains("correct horse"));
    assert!(!diagnostics.contains("$argon2"));
    let backup = dir.join("backup.bazarledger");
    store.export_backup_file(&backup).expect("export");
    let other = Arc::new(SqliteStore::open(&dir.join("b.db")).expect("other"));
    let preview = other.preview_backup_file(&backup).expect("preview");
    assert_eq!(preview.store_name.as_deref(), Some("Rahim Traders"));
    assert!(preview.has_login);
    other
        .import_backup_file(&backup, Some(&preview.file_sha256))
        .expect("import");
    let other_service = LedgerService::new(other);
    assert!(other_service.auth_status().expect("status").setup_complete);
    assert!(other_service.login("rahim", "correct horse").is_ok());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn short_password_and_bad_username_rejected() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    let mut input = setup_input();
    input.password = "short".into();
    assert!(service.complete_setup(input).is_err());
    let mut input = setup_input();
    input.username = "no spaces".into();
    assert!(service.complete_setup(input).is_err());
    let mut input = setup_input();
    input.store_name = " ".into();
    assert!(service.complete_setup(input).is_err());
}
