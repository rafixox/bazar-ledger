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
        .login("rahim", "wrong password", true)
        .unwrap_err()
        .to_string();
    let unknown = service
        .login("nobody", "correct horse", true)
        .unwrap_err()
        .to_string();
    assert_eq!(wrong, unknown);
    assert!(service.login("RAHIM", "correct horse", true).is_ok());
    // Change password: old fails, new works.
    assert!(service
        .change_password("wrong password", "new secret 1")
        .is_err());
    service
        .change_password("correct horse", "new secret 1")
        .expect("change");
    assert!(service.login("rahim", "correct horse", true).is_err());
    assert!(service.login("rahim", "new secret 1", true).is_ok());
    // Recovery code resets and rotates.
    let reset = service
        .reset_password_with_recovery("rahim", &result.recovery_code, "recovered 1")
        .expect("reset");
    assert_ne!(reset.recovery_code, result.recovery_code);
    assert!(service.login("rahim", "recovered 1", true).is_ok());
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
        assert!(service.login("rahim", "wrong password", true).is_err());
    }
    let locked = service
        .login("rahim", "correct horse", true)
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
    assert!(other_service.login("rahim", "correct horse", true).is_ok());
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

#[test]
fn stay_signed_in_token_resumes_and_revokes() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    let setup = service.complete_setup(setup_input()).expect("setup");
    // Setup issues a 7-day token; reopening resumes without a password.
    let setup_token = setup.session_token.expect("setup token");
    assert_eq!(setup_token.len(), 64);
    let resumed = service
        .resume_session(&setup_token)
        .expect("resume")
        .expect("valid session");
    let expires = resumed.session_expires_at.expect("expiry");
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .expect("time")
        .as_secs() as i64;
    assert!(expires > now + 6 * 24 * 3600 && expires <= now + 7 * 24 * 3600 + 60);
    // Tampered token is rejected.
    let mut tampered = setup_token.clone();
    tampered.replace_range(0..1, if tampered.starts_with('a') { "b" } else { "a" });
    assert!(service.resume_session(&tampered).expect("tamper").is_none());
    // Login without stay-signed-in issues no token.
    let plain = service
        .login("rahim", "correct horse", false)
        .expect("login");
    assert!(plain.session_token.is_none());
    // Login with stay-signed-in issues a fresh token.
    let stayed = service
        .login("rahim", "correct horse", true)
        .expect("login");
    let token = stayed.session_token.expect("token");
    assert!(service.resume_session(&token).expect("resume").is_some());
    // Lock now (revoke all) kills every token immediately.
    service.revoke_all_sessions().expect("revoke");
    assert!(service.resume_session(&token).expect("resume").is_none());
    assert!(service
        .resume_session(&setup_token)
        .expect("resume")
        .is_none());
    assert!(service
        .auth_status()
        .expect("status")
        .session_expires_at
        .is_none());
}

#[test]
fn expired_token_and_password_change_revoke_sessions() {
    let dir = std::env::temp_dir().join(format!("bazar-session-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("dir");
    let db = dir.join("a.db");
    let store = Arc::new(SqliteStore::open(&db).expect("store"));
    let service = LedgerService::new(store.clone());
    service.complete_setup(setup_input()).expect("setup");
    let token = service
        .login("rahim", "correct horse", true)
        .expect("login")
        .session_token
        .expect("token");
    // Only the hash is in the database; the raw token appears nowhere.
    let conn = rusqlite::Connection::open(&db).expect("db");
    let hashes: Vec<String> = conn
        .prepare("SELECT token_hash FROM auth_sessions")
        .expect("prepare")
        .query_map([], |row| row.get(0))
        .expect("query")
        .collect::<Result<_, _>>()
        .expect("hashes");
    assert!(!hashes.is_empty());
    assert!(hashes.iter().all(|hash| hash != &token && hash.len() == 64));
    let diagnostics = format!("{:?}", service.diagnostics().expect("diagnostics"));
    assert!(!diagnostics.contains(&token));
    // Force expiry: resume must refuse and clear the session.
    conn.execute(
        "UPDATE auth_sessions SET expires_at = expires_at - 8 * 24 * 3600",
        [],
    )
    .expect("expire");
    drop(conn);
    assert!(service.resume_session(&token).expect("resume").is_none());
    // Password change revokes sessions.
    let token2 = service
        .login("rahim", "correct horse", true)
        .expect("login")
        .session_token
        .expect("token2");
    service
        .change_password("correct horse", "new secret 1")
        .expect("change");
    assert!(service.resume_session(&token2).expect("resume").is_none());
    // Backup carries no session: exported file has no auth_sessions rows,
    // and importing revokes any session from the source data.
    let token3 = service
        .login("rahim", "new secret 1", true)
        .expect("login")
        .session_token
        .expect("token3");
    let backup = dir.join("backup.bazarledger");
    store.export_backup_file(&backup).expect("export");
    let bytes = std::fs::read(&backup).expect("backup bytes");
    assert!(!bytes.windows(token3.len()).any(|w| w == token3.as_bytes()));
    let other = Arc::new(SqliteStore::open(&dir.join("b.db")).expect("other"));
    let preview = other.preview_backup_file(&backup).expect("preview");
    other
        .import_backup_file(&backup, Some(&preview.file_sha256))
        .expect("import");
    let other_service = LedgerService::new(other);
    assert!(other_service
        .resume_session(&token3)
        .expect("resume")
        .is_none());
    assert!(other_service
        .auth_status()
        .expect("status")
        .session_expires_at
        .is_none());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn no_credentials_then_create_login_without_store_profile() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    let fresh = service.auth_status().expect("status");
    assert!(!fresh.has_credentials);
    assert!(!fresh.setup_complete);
    let created = service
        .create_credentials("owner", "correct horse")
        .expect("create credentials");
    assert!(created.status.has_credentials);
    assert!(created.status.store.is_none());
    assert!(created.session_token.is_some());
    assert_eq!(created.recovery_code.len(), 19);
    // Creating again is refused; existing login stays untouched.
    assert!(service
        .create_credentials("other", "correct horse")
        .is_err());
    assert!(service.login("owner", "correct horse", true).is_ok());
    // Store profile can be added later, separately.
    let with_store = service
        .update_store_profile(bazar_application::StoreProfile {
            store_name: "Later Traders".into(),
            owner_name: "Owner".into(),
            phone: None,
            address: None,
        })
        .expect("store later");
    assert!(with_store.setup_complete);
    assert_eq!(with_store.store.expect("store").store_name, "Later Traders");
}

#[test]
fn create_account_keeps_existing_data_without_login() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    // Existing data from before any account existed.
    let farmer = service
        .create_party(bazar_application::CreateParty {
            kind: bazar_domain::PartyKind::Farmer,
            name: "Existing Farmer".into(),
            phone: Some("01700000101".into()),
            address: None,
            confirm_distinct: true,
            opening_balance: Some("1250".into()),
            business_date: Some("2026-12-01".into()),
        })
        .expect("party before account");
    assert!(!service.auth_status().expect("status").has_credentials);
    // Short create-account form: store, username, password only.
    let created = service
        .complete_setup(SetupInput {
            store_name: "Existing Traders".into(),
            owner_name: String::new(),
            phone: None,
            address: None,
            username: "owner1".into(),
            password: "secret123".into(),
        })
        .expect("create account");
    assert!(created.status.has_credentials);
    assert!(created.session_token.is_some());
    // Data stays, balance stays, login works, second account refused.
    let parties = service
        .list_parties(Some(bazar_domain::PartyKind::Farmer), "")
        .expect("parties");
    assert_eq!(parties.len(), 1);
    assert_eq!(parties[0].id, farmer.id);
    assert_eq!(parties[0].balance.to_string(), "1250.00");
    assert!(service.login("owner1", "secret123", true).is_ok());
    assert!(service.complete_setup(setup_input()).is_err());
}
