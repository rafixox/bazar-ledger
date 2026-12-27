//! Cloud backup sync commands (Phase A: Google Drive).
//! The owner connects their own account; we store nothing and run no
//! server. Client credentials and OAuth tokens live in OS secure
//! storage (protected file fallback on Linux), never in the database,
//! backups, logs, or the UI after entry. Config that is not secret
//! (provider, auto mode, last sync, device id) is a local JSON file.

use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};

use bazar_infrastructure::cloud::{
    decrypt_backup, download_backup, encrypt_backup, fetch_manifest, is_conflict, is_encrypted,
    new_pkce, sha256_hex, upload_backup, with_retry, CloudProvider, GoogleDrive, OAuthTokens,
    RemoteFile, SyncManifest,
};
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::{clear_token, map_error, require_unlocked, set_unlocked, AppState};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SyncConfig {
    pub provider: Option<String>,
    pub account: Option<String>,
    pub auto_mode: String,
    pub last_sync_at: Option<String>,
    pub last_synced_sha256: Option<String>,
    pub device_id: String,
    pub encrypt: bool,
}

fn config_path(data_dir: &Path) -> PathBuf {
    data_dir.join("sync-config.json")
}

pub fn load_config(data_dir: &Path) -> SyncConfig {
    let mut config: SyncConfig = std::fs::read(config_path(data_dir))
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default();
    if config.device_id.is_empty() {
        config.device_id = uuid::Uuid::new_v4().to_string();
        if config.auto_mode.is_empty() {
            config.auto_mode = "off".to_string();
        }
        let _ = save_config(data_dir, &config);
    }
    config
}

fn save_config(data_dir: &Path, config: &SyncConfig) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(config).map_err(|e| e.to_string())?;
    std::fs::write(config_path(data_dir), bytes).map_err(|e| e.to_string())
}

// Secrets: keyring on macOS/Windows, 0600 files on Linux (same rule
// as the session token; kernel keyring is session-only).
fn secret_file(data_dir: &Path, name: &str) -> PathBuf {
    data_dir.join(format!("sync-{name}.secret"))
}

fn save_secret(data_dir: &Path, name: &str, value: &str) {
    #[cfg(not(target_os = "linux"))]
    if let Ok(entry) = keyring::Entry::new("com.bazarledger.app", &format!("sync-{name}")) {
        if entry.set_password(value).is_ok() {
            let _ = std::fs::remove_file(secret_file(data_dir, name));
            return;
        }
    }
    let path = secret_file(data_dir, name);
    if std::fs::write(&path, value).is_ok() {
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
        }
    }
}

fn load_secret(data_dir: &Path, name: &str) -> Option<String> {
    #[cfg(not(target_os = "linux"))]
    if let Ok(entry) = keyring::Entry::new("com.bazarledger.app", &format!("sync-{name}")) {
        if let Ok(value) = entry.get_password() {
            if !value.is_empty() {
                return Some(value);
            }
        }
    }
    std::fs::read_to_string(secret_file(data_dir, name))
        .ok()
        .filter(|value| !value.is_empty())
}

fn clear_secret(data_dir: &Path, name: &str) {
    #[cfg(not(target_os = "linux"))]
    if let Ok(entry) = keyring::Entry::new("com.bazarledger.app", &format!("sync-{name}")) {
        let _ = entry.delete_credential();
    }
    let _ = std::fs::remove_file(secret_file(data_dir, name));
}

fn google_provider(data_dir: &Path) -> Result<GoogleDrive, String> {
    let client_id = load_secret(data_dir, "google-client-id")
        .ok_or_else(|| "validation: connect Google Drive first".to_string())?;
    let client_secret = load_secret(data_dir, "google-client-secret")
        .ok_or_else(|| "validation: connect Google Drive first".to_string())?;
    let tokens_json = load_secret(data_dir, "google-tokens")
        .ok_or_else(|| "validation: connect Google Drive first".to_string())?;
    let tokens: OAuthTokens =
        serde_json::from_str(&tokens_json).map_err(|_| "connect Google Drive again".to_string())?;
    let dir = data_dir.to_path_buf();
    Ok(GoogleDrive {
        client_id,
        client_secret,
        tokens: std::sync::Mutex::new(tokens),
        on_tokens: Some(Box::new(move |tokens: &OAuthTokens| {
            if let Ok(json) = serde_json::to_string(tokens) {
                save_secret(&dir, "google-tokens", &json);
            }
        })),
    })
}

fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339()
}

#[tauri::command]
pub fn sync_status(state: State<'_, AppState>) -> Result<SyncConfig, String> {
    require_unlocked(&state)?;
    Ok(load_config(&state.data_dir))
}

#[tauri::command]
pub fn sync_set_auto(
    state: State<'_, AppState>,
    auto_mode: String,
    encrypt: bool,
) -> Result<SyncConfig, String> {
    require_unlocked(&state)?;
    if !["off", "15m", "1h", "close"].contains(&auto_mode.as_str()) {
        return Err("validation: choose Off, 15 minutes, 1 hour, or on close".to_string());
    }
    let mut config = load_config(&state.data_dir);
    config.auto_mode = auto_mode;
    config.encrypt = encrypt;
    save_config(&state.data_dir, &config)?;
    Ok(config)
}

fn open_browser(url: &str) {
    #[cfg(target_os = "macos")]
    let _ = std::process::Command::new("open").arg(url).spawn();
    #[cfg(target_os = "windows")]
    let _ = std::process::Command::new("cmd")
        .args(["/C", "start", "", url])
        .spawn();
    #[cfg(target_os = "linux")]
    let _ = std::process::Command::new("xdg-open").arg(url).spawn();
}

/// Connect Google Drive with the owner's own OAuth client (Desktop
/// app type). Opens the system browser, receives the code on a
/// loopback listener, exchanges it with PKCE. Blocking: run async.
#[tauri::command]
pub async fn sync_connect_google(
    state: State<'_, AppState>,
    client_id: String,
    client_secret: String,
) -> Result<SyncConfig, String> {
    require_unlocked(&state)?;
    let client_id = client_id.trim().to_string();
    let client_secret = client_secret.trim().to_string();
    if client_id.is_empty() || client_secret.is_empty() {
        return Err("validation: enter the Google client ID and secret from your own Google Cloud project".to_string());
    }
    let data_dir = state.data_dir.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
        let port = listener.local_addr().map_err(|e| e.to_string())?.port();
        let redirect_uri = format!("http://127.0.0.1:{port}");
        let pkce = new_pkce();
        open_browser(&GoogleDrive::authorize_url(&client_id, &redirect_uri, &pkce));
        listener
            .set_nonblocking(false)
            .map_err(|e| e.to_string())?;
        let (mut stream, _) = listener.accept().map_err(|e| e.to_string())?;
        let mut buffer = [0u8; 4096];
        let read = stream.read(&mut buffer).map_err(|e| e.to_string())?;
        let request = String::from_utf8_lossy(&buffer[..read]).to_string();
        let _ = stream.write_all(
            b"HTTP/1.1 200 OK\r\nContent-Type: text/html\r\n\r\n<html><body><h2>Bazar Ledger is connected. You can close this tab.</h2></body></html>",
        );
        let query = request
            .split_whitespace()
            .nth(1)
            .and_then(|path| path.split('?').nth(1))
            .unwrap_or_default()
            .to_string();
        let mut code = None;
        let mut returned_state = None;
        for pair in query.split('&') {
            if let Some((key, value)) = pair.split_once('=') {
                let decoded = value.replace('+', " ");
                match key {
                    "code" => code = Some(decoded),
                    "state" => returned_state = Some(decoded),
                    _ => {}
                }
            }
        }
        if returned_state.as_deref() != Some(pkce.state.as_str()) {
            return Err("validation: sign-in state did not match; try connecting again".to_string());
        }
        let code = code.ok_or_else(|| "validation: Google did not return a sign-in code".to_string())?;
        let tokens = GoogleDrive::exchange_code(
            &client_id,
            &client_secret,
            &code,
            &pkce.verifier,
            &redirect_uri,
        )
        .map_err(map_error)?;
        save_secret(&data_dir, "google-client-id", &client_id);
        save_secret(&data_dir, "google-client-secret", &client_secret);
        save_secret(
            &data_dir,
            "google-tokens",
            &serde_json::to_string(&tokens).map_err(|e| e.to_string())?,
        );
        let provider = google_provider(&data_dir)?;
        let account = provider.account_label().map_err(map_error)?;
        let mut config = load_config(&data_dir);
        config.provider = Some("google-drive".to_string());
        config.account = Some(account);
        save_config(&data_dir, &config)?;
        Ok(config)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn sync_disconnect(state: State<'_, AppState>) -> Result<SyncConfig, String> {
    require_unlocked(&state)?;
    for name in ["google-client-id", "google-client-secret", "google-tokens"] {
        clear_secret(&state.data_dir, name);
    }
    let mut config = load_config(&state.data_dir);
    config.provider = None;
    config.account = None;
    save_config(&state.data_dir, &config)?;
    Ok(config)
}

#[derive(Debug, Serialize)]
pub struct SyncUploadResult {
    pub file_name: String,
    pub uploaded_at: String,
    pub conflict: bool,
    pub remote_device: Option<String>,
}

#[tauri::command]
pub async fn sync_upload(
    state: State<'_, AppState>,
    passphrase: Option<String>,
) -> Result<SyncUploadResult, String> {
    require_unlocked(&state)?;
    let data_dir = state.data_dir.clone();
    let store = state.store.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let config = load_config(&data_dir);
        let provider = google_provider(&data_dir)?;
        // Conflict marker: newest remote manifest from another device
        // that this device has not seen. Upload still proceeds only
        // after the UI warned; here we report it.
        let files = with_retry(3, || provider.list_backups()).map_err(map_error)?;
        let newest = files
            .iter()
            .find(|file| file.name.ends_with(".bazarledger") || file.name.ends_with(".enc"));
        let (conflict, remote_device) = match newest {
            Some(file) => match fetch_manifest(&provider, &files, &file.name) {
                Some(manifest) => (
                    is_conflict(
                        &manifest,
                        &config.device_id,
                        config.last_synced_sha256.as_deref(),
                        true,
                    ),
                    Some(manifest.device_name.clone()),
                ),
                None => (false, None),
            },
            None => (false, None),
        };
        let stamp = chrono::Local::now().format("%Y-%m-%d-%H%M%S");
        let plain_name = format!("bazar-ledger-{stamp}.bazarledger");
        let temp = data_dir.join("sync-upload.bazarledger");
        store.export_backup_file(&temp).map_err(map_error)?;
        let plain = std::fs::read(&temp).map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(&temp);
        let (file_name, bytes, encrypted) = if config.encrypt {
            let passphrase = passphrase
                .filter(|value| !value.is_empty())
                .ok_or_else(|| "validation: enter the encryption passphrase".to_string())?;
            (
                format!("{plain_name}.enc"),
                encrypt_backup(&plain, &passphrase).map_err(map_error)?,
                true,
            )
        } else {
            (plain_name, plain, false)
        };
        let manifest = SyncManifest {
            device_id: config.device_id.clone(),
            device_name: hostname(),
            uploaded_at: now_iso(),
            file_name: file_name.clone(),
            sha256: sha256_hex(&bytes),
            app_version: env!("CARGO_PKG_VERSION").to_string(),
            encrypted,
        };
        with_retry(3, || upload_backup(&provider, &file_name, &bytes, &manifest))
            .map_err(map_error)?;
        let mut config = config;
        config.last_sync_at = Some(manifest.uploaded_at.clone());
        config.last_synced_sha256 = Some(manifest.sha256.clone());
        save_config(&data_dir, &config)?;
        Ok(SyncUploadResult {
            file_name,
            uploaded_at: manifest.uploaded_at,
            conflict,
            remote_device,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

fn hostname() -> String {
    std::env::var("HOSTNAME")
        .or_else(|_| std::env::var("COMPUTERNAME"))
        .unwrap_or_else(|_| "This computer".to_string())
}

#[derive(Debug, Serialize)]
pub struct RemoteBackup {
    pub file: RemoteFile,
    pub manifest: Option<SyncManifest>,
}

#[tauri::command]
pub async fn sync_list_remote(state: State<'_, AppState>) -> Result<Vec<RemoteBackup>, String> {
    require_unlocked(&state)?;
    let data_dir = state.data_dir.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let provider = google_provider(&data_dir)?;
        let files = with_retry(3, || provider.list_backups()).map_err(map_error)?;
        let mut backups = Vec::new();
        for file in files.iter().filter(|file| {
            file.name.ends_with(".bazarledger") || file.name.ends_with(".enc")
        }) {
            backups.push(RemoteBackup {
                manifest: fetch_manifest(&provider, &files, &file.name),
                file: file.clone(),
            });
        }
        Ok(backups)
    })
    .await
    .map_err(|e| e.to_string())?
}

fn download_to_temp(
    data_dir: &Path,
    file_id: &str,
    file_name: &str,
    passphrase: Option<&str>,
) -> Result<PathBuf, String> {
    let provider = google_provider(data_dir)?;
    let files = with_retry(3, || provider.list_backups()).map_err(map_error)?;
    let file = files
        .iter()
        .find(|file| file.id == file_id)
        .cloned()
        .ok_or_else(|| "validation: that remote backup is gone; refresh the list".to_string())?;
    let manifest = fetch_manifest(&provider, &files, &file.name);
    let bytes = with_retry(3, || download_backup(&provider, &file, manifest.as_ref()))
        .map_err(map_error)?;
    let plain = if is_encrypted(&bytes) {
        let passphrase = passphrase
            .filter(|value| !value.is_empty())
            .ok_or_else(|| "validation: enter the encryption passphrase".to_string())?;
        decrypt_backup(&bytes, passphrase).map_err(map_error)?
    } else {
        bytes
    };
    let _ = file_name;
    let temp = data_dir.join("sync-download.bazarledger");
    std::fs::write(&temp, plain).map_err(|e| e.to_string())?;
    Ok(temp)
}

/// Download, verify checksum, and preview. Nothing is imported yet.
#[tauri::command]
pub async fn sync_download_preview(
    state: State<'_, AppState>,
    file_id: String,
    file_name: String,
    passphrase: Option<String>,
) -> Result<bazar_infrastructure::backup::BackupPreview, String> {
    require_unlocked(&state)?;
    let data_dir = state.data_dir.clone();
    let store = state.store.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let temp = download_to_temp(&data_dir, &file_id, &file_name, passphrase.as_deref())?;
        store.preview_backup_file(&temp).map_err(map_error)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Confirm import of the previewed download: safety backup first
/// (inside import), then lock so the imported login is used.
#[tauri::command]
pub async fn sync_download_confirm(
    state: State<'_, AppState>,
    expected_file_sha256: Option<String>,
) -> Result<String, String> {
    require_unlocked(&state)?;
    let temp = state.data_dir.join("sync-download.bazarledger");
    if !temp.exists() {
        return Err("validation: preview the download first".to_string());
    }
    let result = state
        .store
        .import_backup_file(&temp, expected_file_sha256.as_deref())
        .map_err(map_error)?;
    let _ = std::fs::remove_file(&temp);
    clear_token(&state.data_dir);
    set_unlocked(&state, false);
    Ok(result.safety_backup_path)
}
