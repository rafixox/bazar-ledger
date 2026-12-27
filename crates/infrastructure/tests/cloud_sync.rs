#![allow(clippy::expect_used, clippy::unwrap_used)]
use bazar_infrastructure::cloud::{
    decrypt_backup, download_backup, encrypt_backup, fetch_manifest, is_conflict, is_encrypted,
    retention_deletes, sha256_hex, upload_backup, with_retry, CloudProvider, MockProvider,
    RemoteFile, SyncManifest,
};

fn manifest(name: &str, bytes: &[u8], device: &str) -> SyncManifest {
    SyncManifest {
        device_id: device.to_string(),
        device_name: "Office Mac".to_string(),
        uploaded_at: "2026-12-27T12:00:00Z".to_string(),
        file_name: name.to_string(),
        sha256: sha256_hex(bytes),
        app_version: "0.4.0".to_string(),
        encrypted: false,
    }
}

#[test]
fn mock_upload_download_manifest_and_checksum() {
    let provider = MockProvider::default();
    let bytes = b"backup-bytes";
    let m = manifest("bazar-2026-12-27.bazarledger", bytes, "device-a");
    let uploaded = upload_backup(&provider, &m.file_name, bytes, &m).expect("upload");
    let files = provider.list_backups().expect("list");
    let found = fetch_manifest(&provider, &files, &m.file_name).expect("manifest");
    assert_eq!(found.device_id, "device-a");
    let downloaded = download_backup(&provider, &uploaded, Some(&found)).expect("download");
    assert_eq!(downloaded, bytes);
    let mut wrong = found.clone();
    wrong.sha256 = sha256_hex(b"other");
    assert!(download_backup(&provider, &uploaded, Some(&wrong)).is_err());
}

#[test]
fn retention_keeps_newest_ten() {
    let files: Vec<RemoteFile> = (0..13)
        .map(|i| RemoteFile {
            id: format!("id-{i}"),
            name: format!("bazar-2026-12-{i:02}.bazarledger"),
            size: 1,
            modified_at: format!("2026-12-{i:02}"),
        })
        .collect();
    let deletes = retention_deletes(&files, 10);
    assert_eq!(deletes.len(), 3);
    assert!(deletes.contains(&"id-0".to_string()));
}

#[test]
fn conflict_only_when_other_device_and_local_changed() {
    let remote = manifest("x.bazarledger", b"a", "device-b");
    assert!(is_conflict(&remote, "device-a", Some("old"), true));
    assert!(!is_conflict(&remote, "device-a", Some("old"), false));
    assert!(!is_conflict(&remote, "device-b", Some("old"), true));
    assert!(!is_conflict(
        &remote,
        "device-a",
        Some(&remote.sha256),
        true
    ));
}

#[test]
fn encryption_round_trip_and_wrong_passphrase() {
    let encrypted = encrypt_backup(b"secret ledger", "correct horse").expect("encrypt");
    assert!(is_encrypted(&encrypted));
    assert_eq!(
        decrypt_backup(&encrypted, "correct horse").expect("decrypt"),
        b"secret ledger"
    );
    assert!(decrypt_backup(&encrypted, "wrong").is_err());
}

#[test]
fn retry_recovers_from_offline() {
    let provider = MockProvider::default();
    *provider.fail_next.lock().unwrap() = true;
    let label = with_retry(3, || provider.account_label()).expect("retry");
    assert_eq!(label, "mock@example.com");
    *provider.fail_next.lock().unwrap() = true;
    let files = with_retry(2, || provider.list_backups()).expect("list retry");
    assert!(files.is_empty());
}

#[test]
fn webdav_listing_parses_backups_only() {
    let xml = r#"<d:multistatus xmlns:d="DAV:">
      <d:response><d:prop><d:displayname>BazarLedger</d:displayname></d:prop></d:response>
      <d:response><d:prop><d:displayname>bazar-1.bazarledger</d:displayname><d:getcontentlength>123</d:getcontentlength><d:getlastmodified>Sun, 27 Dec 2026 06:00:00 GMT</d:getlastmodified></d:prop></d:response>
      <d:response><d:prop><d:displayname>notes.txt</d:displayname></d:prop></d:response>
    </d:multistatus>"#;
    let files = bazar_infrastructure::cloud::parse_webdav_listing(xml);
    assert_eq!(files.len(), 1);
    assert_eq!(files[0].size, 123);
}

#[test]
fn authorize_urls_use_pkce_and_app_folder_scopes() {
    let pkce = bazar_infrastructure::cloud::new_pkce();
    let dropbox =
        bazar_infrastructure::cloud::Dropbox::authorize_url("id", "http://127.0.0.1:9", &pkce);
    assert!(dropbox.contains("code_challenge_method=S256"));
    let onedrive =
        bazar_infrastructure::cloud::OneDrive::authorize_url("id", "http://127.0.0.1:9", &pkce);
    assert!(onedrive.contains("Files.ReadWrite.AppFolder"));
    let google =
        bazar_infrastructure::cloud::GoogleDrive::authorize_url("id", "http://127.0.0.1:9", &pkce);
    assert!(google.contains("drive.file"));
}
