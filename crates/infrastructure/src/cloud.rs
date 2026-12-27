//! Cloud backup sync: the owner connects their own provider account;
//! we store nothing and run no server. Phase A ships Google Drive on
//! a provider trait that Dropbox, OneDrive, and WebDAV reuse in
//! Phase B. Only backup files move; credentials and tokens live in
//! OS secure storage (Tauri shell), never in the database or backups.

use std::collections::HashMap;
use std::sync::Mutex;

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use argon2::Argon2;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use rand_core::{OsRng, RngCore};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use bazar_application::AppError;

pub const SYNC_FOLDER: &str = "Bazar Ledger";
pub const KEEP_REMOTE_BACKUPS: usize = 10;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RemoteFile {
    pub id: String,
    pub name: String,
    pub size: u64,
    pub modified_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SyncManifest {
    pub device_id: String,
    pub device_name: String,
    pub uploaded_at: String,
    pub file_name: String,
    pub sha256: String,
    pub app_version: String,
    pub encrypted: bool,
}

/// One cloud storage account the owner controls. Implementations only
/// ever touch the app folder they create.
pub trait CloudProvider: Send + Sync {
    fn account_label(&self) -> Result<String, AppError>;
    fn list_backups(&self) -> Result<Vec<RemoteFile>, AppError>;
    fn upload(&self, name: &str, bytes: &[u8]) -> Result<RemoteFile, AppError>;
    fn download(&self, id: &str) -> Result<Vec<u8>, AppError>;
    fn delete(&self, id: &str) -> Result<(), AppError>;
}

fn net(error: impl std::fmt::Display) -> AppError {
    AppError::Storage(format!("cloud sync failed: {error}"))
}

pub fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hasher
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// Files to delete so only the newest `keep` backups remain. Manifest
/// sidecars (`.json`) are never counted or deleted here.
pub fn retention_deletes(files: &[RemoteFile], keep: usize) -> Vec<String> {
    let mut backups: Vec<&RemoteFile> = files
        .iter()
        .filter(|file| file.name.ends_with(".bazarledger") || file.name.ends_with(".enc"))
        .collect();
    backups.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
    backups
        .into_iter()
        .skip(keep)
        .map(|file| file.id.clone())
        .collect()
}

/// Both sides changed since the last sync this device recorded:
/// never silently overwrite, ask the owner.
pub fn is_conflict(
    remote: &SyncManifest,
    this_device_id: &str,
    last_synced_sha256: Option<&str>,
    local_changed_since_sync: bool,
) -> bool {
    if remote.device_id == this_device_id {
        return false;
    }
    if Some(remote.sha256.as_str()) == last_synced_sha256 {
        return false;
    }
    local_changed_since_sync
}

// ---------- optional passphrase encryption (AES-256-GCM) ----------

const ENC_MAGIC: &[u8; 8] = b"BLENC001";

fn derive_key(passphrase: &str, salt: &[u8]) -> Result<[u8; 32], AppError> {
    let mut key = [0u8; 32];
    Argon2::default()
        .hash_password_into(passphrase.as_bytes(), salt, &mut key)
        .map_err(net)?;
    Ok(key)
}

pub fn encrypt_backup(bytes: &[u8], passphrase: &str) -> Result<Vec<u8>, AppError> {
    let mut salt = [0u8; 16];
    let mut nonce_bytes = [0u8; 12];
    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce_bytes);
    let cipher = Aes256Gcm::new_from_slice(&derive_key(passphrase, &salt)?).map_err(net)?;
    let ciphertext = cipher
        .encrypt(Nonce::from_slice(&nonce_bytes), bytes)
        .map_err(net)?;
    let mut out = Vec::with_capacity(8 + 16 + 12 + ciphertext.len());
    out.extend_from_slice(ENC_MAGIC);
    out.extend_from_slice(&salt);
    out.extend_from_slice(&nonce_bytes);
    out.extend_from_slice(&ciphertext);
    Ok(out)
}

pub fn decrypt_backup(bytes: &[u8], passphrase: &str) -> Result<Vec<u8>, AppError> {
    if bytes.len() < 36 || &bytes[..8] != ENC_MAGIC {
        return Err(AppError::Validation(
            "this backup is not encrypted, or the file is damaged".to_string(),
        ));
    }
    let cipher = Aes256Gcm::new_from_slice(&derive_key(passphrase, &bytes[8..24])?).map_err(net)?;
    cipher
        .decrypt(Nonce::from_slice(&bytes[24..36]), &bytes[36..])
        .map_err(|_| {
            AppError::Validation("wrong passphrase, or the encrypted backup is damaged".to_string())
        })
}

pub fn is_encrypted(bytes: &[u8]) -> bool {
    bytes.len() >= 8 && &bytes[..8] == ENC_MAGIC
}

// ---------- OAuth PKCE helpers ----------

pub struct Pkce {
    pub verifier: String,
    pub challenge: String,
    pub state: String,
}

pub fn new_pkce() -> Pkce {
    let mut verifier_bytes = [0u8; 32];
    let mut state_bytes = [0u8; 16];
    OsRng.fill_bytes(&mut verifier_bytes);
    OsRng.fill_bytes(&mut state_bytes);
    let verifier = URL_SAFE_NO_PAD.encode(verifier_bytes);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    Pkce {
        verifier,
        challenge,
        state: URL_SAFE_NO_PAD.encode(state_bytes),
    }
}

pub fn url_encode(value: &str) -> String {
    let mut out = String::new();
    for byte in value.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char)
            }
            _ => out.push_str(&format!("%{byte:02X}")),
        }
    }
    out
}

pub fn form_body(pairs: &[(&str, &str)]) -> String {
    pairs
        .iter()
        .map(|(key, value)| format!("{}={}", url_encode(key), url_encode(value)))
        .collect::<Vec<_>>()
        .join("&")
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OAuthTokens {
    pub access_token: String,
    pub refresh_token: Option<String>,
    pub expires_at: i64,
}

fn post_form(url: &str, pairs: &[(&str, &str)]) -> Result<serde_json::Value, AppError> {
    let mut response = ureq::post(url)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .send(form_body(pairs).as_bytes())
        .map_err(net)?;
    response
        .body_mut()
        .read_json::<serde_json::Value>()
        .map_err(net)
}

fn tokens_from(
    value: &serde_json::Value,
    previous_refresh: Option<String>,
) -> Result<OAuthTokens, AppError> {
    let access = value["access_token"]
        .as_str()
        .ok_or_else(|| net("provider did not return an access token"))?;
    let expires_in = value["expires_in"].as_i64().unwrap_or(3600);
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    Ok(OAuthTokens {
        access_token: access.to_string(),
        refresh_token: value["refresh_token"]
            .as_str()
            .map(str::to_string)
            .or(previous_refresh),
        expires_at: now + expires_in - 60,
    })
}

// ---------- Google Drive ----------

pub type TokenCallback = Box<dyn Fn(&OAuthTokens) + Send + Sync>;

pub struct GoogleDrive {
    pub client_id: String,
    pub client_secret: String,
    pub tokens: Mutex<OAuthTokens>,
    /// Called after a refresh so the shell can persist new tokens.
    pub on_tokens: Option<TokenCallback>,
}

impl GoogleDrive {
    pub fn authorize_url(client_id: &str, redirect_uri: &str, pkce: &Pkce) -> String {
        format!(
            "https://accounts.google.com/o/oauth2/v2/auth?client_id={}&redirect_uri={}&response_type=code&scope={}&access_type=offline&prompt=consent&code_challenge={}&code_challenge_method=S256&state={}",
            url_encode(client_id),
            url_encode(redirect_uri),
            url_encode("https://www.googleapis.com/auth/drive.file"),
            pkce.challenge,
            pkce.state,
        )
    }

    pub fn exchange_code(
        client_id: &str,
        client_secret: &str,
        code: &str,
        verifier: &str,
        redirect_uri: &str,
    ) -> Result<OAuthTokens, AppError> {
        let value = post_form(
            "https://oauth2.googleapis.com/token",
            &[
                ("client_id", client_id),
                ("client_secret", client_secret),
                ("code", code),
                ("code_verifier", verifier),
                ("grant_type", "authorization_code"),
                ("redirect_uri", redirect_uri),
            ],
        )?;
        tokens_from(&value, None)
    }

    fn access_token(&self) -> Result<String, AppError> {
        let mut tokens = self.tokens.lock().map_err(net)?;
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);
        if tokens.expires_at > now {
            return Ok(tokens.access_token.clone());
        }
        let refresh = tokens
            .refresh_token
            .clone()
            .ok_or_else(|| net("sign-in expired; connect the account again"))?;
        let value = post_form(
            "https://oauth2.googleapis.com/token",
            &[
                ("client_id", &self.client_id),
                ("client_secret", &self.client_secret),
                ("refresh_token", &refresh),
                ("grant_type", "refresh_token"),
            ],
        )?;
        *tokens = tokens_from(&value, Some(refresh))?;
        if let Some(callback) = &self.on_tokens {
            callback(&tokens);
        }
        Ok(tokens.access_token.clone())
    }

    fn get_json(&self, url: &str) -> Result<serde_json::Value, AppError> {
        let token = self.access_token()?;
        let mut response = ureq::get(url)
            .header("Authorization", &format!("Bearer {token}"))
            .call()
            .map_err(net)?;
        response
            .body_mut()
            .read_json::<serde_json::Value>()
            .map_err(net)
    }

    fn folder_id(&self) -> Result<String, AppError> {
        let query = url_encode(&format!(
            "name='{SYNC_FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false"
        ));
        let value = self.get_json(&format!(
            "https://www.googleapis.com/drive/v3/files?q={query}&fields=files(id,name)"
        ))?;
        if let Some(id) = value["files"][0]["id"].as_str() {
            return Ok(id.to_string());
        }
        let token = self.access_token()?;
        let body = serde_json::json!({
            "name": SYNC_FOLDER,
            "mimeType": "application/vnd.google-apps.folder"
        });
        let mut response = ureq::post("https://www.googleapis.com/drive/v3/files")
            .header("Authorization", &format!("Bearer {token}"))
            .header("Content-Type", "application/json")
            .send(body.to_string().as_bytes())
            .map_err(net)?;
        let created: serde_json::Value = response.body_mut().read_json().map_err(net)?;
        created["id"]
            .as_str()
            .map(str::to_string)
            .ok_or_else(|| net("could not create the Bazar Ledger folder in Drive"))
    }
}

impl CloudProvider for GoogleDrive {
    fn account_label(&self) -> Result<String, AppError> {
        let value = self.get_json(
            "https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)",
        )?;
        Ok(value["user"]["emailAddress"]
            .as_str()
            .or_else(|| value["user"]["displayName"].as_str())
            .unwrap_or("Google Drive")
            .to_string())
    }

    fn list_backups(&self) -> Result<Vec<RemoteFile>, AppError> {
        let folder = self.folder_id()?;
        let query = url_encode(&format!("'{folder}' in parents and trashed=false"));
        let value = self.get_json(&format!(
            "https://www.googleapis.com/drive/v3/files?q={query}&fields=files(id,name,size,modifiedTime)&orderBy=modifiedTime desc&pageSize=100"
        ))?;
        let mut files = Vec::new();
        if let Some(items) = value["files"].as_array() {
            for item in items {
                files.push(RemoteFile {
                    id: item["id"].as_str().unwrap_or_default().to_string(),
                    name: item["name"].as_str().unwrap_or_default().to_string(),
                    size: item["size"]
                        .as_str()
                        .and_then(|size| size.parse().ok())
                        .unwrap_or(0),
                    modified_at: item["modifiedTime"]
                        .as_str()
                        .unwrap_or_default()
                        .to_string(),
                });
            }
        }
        Ok(files)
    }

    fn upload(&self, name: &str, bytes: &[u8]) -> Result<RemoteFile, AppError> {
        let folder = self.folder_id()?;
        let token = self.access_token()?;
        let boundary = format!("bazar-{}", &sha256_hex(&bytes[..bytes.len().min(64)])[..16]);
        let metadata = serde_json::json!({ "name": name, "parents": [folder] }).to_string();
        let mut body = Vec::new();
        body.extend_from_slice(
            format!("--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{metadata}\r\n--{boundary}\r\nContent-Type: application/octet-stream\r\n\r\n")
                .as_bytes(),
        );
        body.extend_from_slice(bytes);
        body.extend_from_slice(format!("\r\n--{boundary}--").as_bytes());
        let mut response = ureq::post(
            "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,modifiedTime",
        )
        .header("Authorization", &format!("Bearer {token}"))
        .header(
            "Content-Type",
            &format!("multipart/related; boundary={boundary}"),
        )
        .send(&body[..])
        .map_err(net)?;
        let value: serde_json::Value = response.body_mut().read_json().map_err(net)?;
        Ok(RemoteFile {
            id: value["id"].as_str().unwrap_or_default().to_string(),
            name: value["name"].as_str().unwrap_or(name).to_string(),
            size: value["size"]
                .as_str()
                .and_then(|size| size.parse().ok())
                .unwrap_or(bytes.len() as u64),
            modified_at: value["modifiedTime"]
                .as_str()
                .unwrap_or_default()
                .to_string(),
        })
    }

    fn download(&self, id: &str) -> Result<Vec<u8>, AppError> {
        let token = self.access_token()?;
        let mut response = ureq::get(&format!(
            "https://www.googleapis.com/drive/v3/files/{id}?alt=media"
        ))
        .header("Authorization", &format!("Bearer {token}"))
        .call()
        .map_err(net)?;
        response.body_mut().read_to_vec().map_err(net)
    }

    fn delete(&self, id: &str) -> Result<(), AppError> {
        let token = self.access_token()?;
        ureq::delete(&format!("https://www.googleapis.com/drive/v3/files/{id}"))
            .header("Authorization", &format!("Bearer {token}"))
            .call()
            .map_err(net)?;
        Ok(())
    }
}

// ---------- in-memory mock for tests ----------

#[derive(Default)]
pub struct MockProvider {
    pub files: Mutex<HashMap<String, (RemoteFile, Vec<u8>)>>,
    pub fail_next: Mutex<bool>,
}

impl MockProvider {
    fn guard(&self) -> Result<(), AppError> {
        let mut fail = self.fail_next.lock().map_err(net)?;
        if *fail {
            *fail = false;
            return Err(net("offline (mock)"));
        }
        Ok(())
    }
}

impl CloudProvider for MockProvider {
    fn account_label(&self) -> Result<String, AppError> {
        Ok("mock@example.com".to_string())
    }
    fn list_backups(&self) -> Result<Vec<RemoteFile>, AppError> {
        self.guard()?;
        let files = self.files.lock().map_err(net)?;
        let mut list: Vec<RemoteFile> = files.values().map(|(file, _)| file.clone()).collect();
        list.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
        Ok(list)
    }
    fn upload(&self, name: &str, bytes: &[u8]) -> Result<RemoteFile, AppError> {
        self.guard()?;
        let id = format!("mock-{}", &sha256_hex(name.as_bytes())[..12]);
        let file = RemoteFile {
            id: id.clone(),
            name: name.to_string(),
            size: bytes.len() as u64,
            modified_at: name.to_string(),
        };
        self.files
            .lock()
            .map_err(net)?
            .insert(id, (file.clone(), bytes.to_vec()));
        Ok(file)
    }
    fn download(&self, id: &str) -> Result<Vec<u8>, AppError> {
        self.guard()?;
        self.files
            .lock()
            .map_err(net)?
            .get(id)
            .map(|(_, bytes)| bytes.clone())
            .ok_or_else(|| net("file not found"))
    }
    fn delete(&self, id: &str) -> Result<(), AppError> {
        self.guard()?;
        self.files.lock().map_err(net)?.remove(id);
        Ok(())
    }
}

/// Upload one backup plus its manifest sidecar, then trim old backups
/// to the newest `KEEP_REMOTE_BACKUPS`. Returns the manifest.
pub fn upload_backup(
    provider: &dyn CloudProvider,
    file_name: &str,
    bytes: &[u8],
    manifest: &SyncManifest,
) -> Result<RemoteFile, AppError> {
    if sha256_hex(bytes) != manifest.sha256 {
        return Err(AppError::Validation(
            "backup checksum does not match before upload".to_string(),
        ));
    }
    let uploaded = provider.upload(file_name, bytes)?;
    let sidecar = serde_json::to_vec(manifest).map_err(net)?;
    provider.upload(&format!("{file_name}.json"), &sidecar)?;
    let files = provider.list_backups()?;
    for id in retention_deletes(&files, KEEP_REMOTE_BACKUPS) {
        let _ = provider.delete(&id);
    }
    Ok(uploaded)
}

/// Download and verify checksum against the manifest sidecar when it
/// exists. A mismatch is a hard stop, never a silent import.
pub fn download_backup(
    provider: &dyn CloudProvider,
    file: &RemoteFile,
    manifest: Option<&SyncManifest>,
) -> Result<Vec<u8>, AppError> {
    let bytes = provider.download(&file.id)?;
    if let Some(manifest) = manifest {
        if sha256_hex(&bytes) != manifest.sha256 {
            return Err(AppError::Validation(
                "downloaded backup checksum does not match; nothing was imported".to_string(),
            ));
        }
    }
    Ok(bytes)
}

pub fn fetch_manifest(
    provider: &dyn CloudProvider,
    files: &[RemoteFile],
    backup_name: &str,
) -> Option<SyncManifest> {
    let sidecar_name = format!("{backup_name}.json");
    let sidecar = files.iter().find(|file| file.name == sidecar_name)?;
    let bytes = provider.download(&sidecar.id).ok()?;
    serde_json::from_slice(&bytes).ok()
}

/// Retry with backoff for offline moments; the caller decides the
/// attempt count and the delay is capped.
pub fn with_retry<T>(
    attempts: u32,
    mut operation: impl FnMut() -> Result<T, AppError>,
) -> Result<T, AppError> {
    let mut delay_ms = 500u64;
    let mut last_error = None;
    for _ in 0..attempts.max(1) {
        match operation() {
            Ok(value) => return Ok(value),
            Err(error) => {
                last_error = Some(error);
                std::thread::sleep(std::time::Duration::from_millis(delay_ms));
                delay_ms = (delay_ms * 2).min(8000);
            }
        }
    }
    Err(last_error.unwrap_or_else(|| net("sync failed")))
}

// ---------- Dropbox (app folder) ----------

pub struct Dropbox {
    pub client_id: String,
    pub client_secret: String,
    pub tokens: Mutex<OAuthTokens>,
    pub on_tokens: Option<TokenCallback>,
}

impl Dropbox {
    pub fn authorize_url(client_id: &str, redirect_uri: &str, pkce: &Pkce) -> String {
        format!(
            "https://www.dropbox.com/oauth2/authorize?client_id={}&redirect_uri={}&response_type=code&token_access_type=offline&code_challenge={}&code_challenge_method=S256&state={}",
            url_encode(client_id),
            url_encode(redirect_uri),
            pkce.challenge,
            pkce.state,
        )
    }
    pub fn exchange_code(
        client_id: &str,
        client_secret: &str,
        code: &str,
        verifier: &str,
        redirect_uri: &str,
    ) -> Result<OAuthTokens, AppError> {
        let value = post_form(
            "https://api.dropboxapi.com/oauth2/token",
            &[
                ("client_id", client_id),
                ("client_secret", client_secret),
                ("code", code),
                ("code_verifier", verifier),
                ("grant_type", "authorization_code"),
                ("redirect_uri", redirect_uri),
            ],
        )?;
        tokens_from(&value, None)
    }
    fn access_token(&self) -> Result<String, AppError> {
        refresh_if_needed(
            &self.tokens,
            "https://api.dropboxapi.com/oauth2/token",
            &self.client_id,
            &self.client_secret,
            &self.on_tokens,
        )
    }
    fn rpc(&self, path: &str, body: serde_json::Value) -> Result<serde_json::Value, AppError> {
        let token = self.access_token()?;
        let mut response = ureq::post(&format!("https://api.dropboxapi.com/2{path}"))
            .header("Authorization", &format!("Bearer {token}"))
            .header("Content-Type", "application/json")
            .send(body.to_string().as_bytes())
            .map_err(net)?;
        response.body_mut().read_json().map_err(net)
    }
}

fn refresh_if_needed(
    tokens: &Mutex<OAuthTokens>,
    token_url: &str,
    client_id: &str,
    client_secret: &str,
    on_tokens: &Option<TokenCallback>,
) -> Result<String, AppError> {
    let mut guard = tokens.lock().map_err(net)?;
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    if guard.expires_at > now {
        return Ok(guard.access_token.clone());
    }
    let refresh = guard
        .refresh_token
        .clone()
        .ok_or_else(|| net("sign-in expired; connect the account again"))?;
    let value = post_form(
        token_url,
        &[
            ("client_id", client_id),
            ("client_secret", client_secret),
            ("refresh_token", &refresh),
            ("grant_type", "refresh_token"),
        ],
    )?;
    *guard = tokens_from(&value, Some(refresh))?;
    if let Some(callback) = on_tokens {
        callback(&guard);
    }
    Ok(guard.access_token.clone())
}

impl CloudProvider for Dropbox {
    fn account_label(&self) -> Result<String, AppError> {
        let value = self.rpc("/users/get_current_account", serde_json::json!(null))?;
        Ok(value["email"].as_str().unwrap_or("Dropbox").to_string())
    }
    fn list_backups(&self) -> Result<Vec<RemoteFile>, AppError> {
        let value = self.rpc(
            "/files/list_folder",
            serde_json::json!({ "path": "", "limit": 100 }),
        )?;
        let mut files = Vec::new();
        if let Some(entries) = value["entries"].as_array() {
            for entry in entries {
                if entry[".tag"].as_str() != Some("file") {
                    continue;
                }
                files.push(RemoteFile {
                    id: entry["path_lower"].as_str().unwrap_or_default().to_string(),
                    name: entry["name"].as_str().unwrap_or_default().to_string(),
                    size: entry["size"].as_u64().unwrap_or(0),
                    modified_at: entry["server_modified"]
                        .as_str()
                        .unwrap_or_default()
                        .to_string(),
                });
            }
        }
        files.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
        Ok(files)
    }
    fn upload(&self, name: &str, bytes: &[u8]) -> Result<RemoteFile, AppError> {
        let token = self.access_token()?;
        let arg = serde_json::json!({
            "path": format!("/{name}"),
            "mode": "overwrite",
            "autorename": false
        })
        .to_string();
        let mut response = ureq::post("https://content.dropboxapi.com/2/files/upload")
            .header("Authorization", &format!("Bearer {token}"))
            .header("Dropbox-API-Arg", &arg)
            .header("Content-Type", "application/octet-stream")
            .send(bytes)
            .map_err(net)?;
        let value: serde_json::Value = response.body_mut().read_json().map_err(net)?;
        Ok(RemoteFile {
            id: value["path_lower"].as_str().unwrap_or_default().to_string(),
            name: name.to_string(),
            size: bytes.len() as u64,
            modified_at: value["server_modified"]
                .as_str()
                .unwrap_or_default()
                .to_string(),
        })
    }
    fn download(&self, id: &str) -> Result<Vec<u8>, AppError> {
        let token = self.access_token()?;
        let arg = serde_json::json!({ "path": id }).to_string();
        let mut response = ureq::post("https://content.dropboxapi.com/2/files/download")
            .header("Authorization", &format!("Bearer {token}"))
            .header("Dropbox-API-Arg", &arg)
            .send(&[][..])
            .map_err(net)?;
        response.body_mut().read_to_vec().map_err(net)
    }
    fn delete(&self, id: &str) -> Result<(), AppError> {
        self.rpc("/files/delete_v2", serde_json::json!({ "path": id }))?;
        Ok(())
    }
}

// ---------- OneDrive (app folder via Microsoft Graph) ----------

pub struct OneDrive {
    pub client_id: String,
    pub client_secret: String,
    pub tokens: Mutex<OAuthTokens>,
    pub on_tokens: Option<TokenCallback>,
}

impl OneDrive {
    pub fn authorize_url(client_id: &str, redirect_uri: &str, pkce: &Pkce) -> String {
        format!(
            "https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id={}&redirect_uri={}&response_type=code&scope={}&code_challenge={}&code_challenge_method=S256&state={}",
            url_encode(client_id),
            url_encode(redirect_uri),
            url_encode("Files.ReadWrite.AppFolder offline_access User.Read"),
            pkce.challenge,
            pkce.state,
        )
    }
    pub fn exchange_code(
        client_id: &str,
        client_secret: &str,
        code: &str,
        verifier: &str,
        redirect_uri: &str,
    ) -> Result<OAuthTokens, AppError> {
        let value = post_form(
            "https://login.microsoftonline.com/common/oauth2/v2.0/token",
            &[
                ("client_id", client_id),
                ("client_secret", client_secret),
                ("code", code),
                ("code_verifier", verifier),
                ("grant_type", "authorization_code"),
                ("redirect_uri", redirect_uri),
                (
                    "scope",
                    "Files.ReadWrite.AppFolder offline_access User.Read",
                ),
            ],
        )?;
        tokens_from(&value, None)
    }
    fn access_token(&self) -> Result<String, AppError> {
        refresh_if_needed(
            &self.tokens,
            "https://login.microsoftonline.com/common/oauth2/v2.0/token",
            &self.client_id,
            &self.client_secret,
            &self.on_tokens,
        )
    }
    fn get_json(&self, url: &str) -> Result<serde_json::Value, AppError> {
        let token = self.access_token()?;
        let mut response = ureq::get(url)
            .header("Authorization", &format!("Bearer {token}"))
            .call()
            .map_err(net)?;
        response.body_mut().read_json().map_err(net)
    }
}

impl CloudProvider for OneDrive {
    fn account_label(&self) -> Result<String, AppError> {
        let value = self.get_json("https://graph.microsoft.com/v1.0/me")?;
        Ok(value["userPrincipalName"]
            .as_str()
            .or_else(|| value["displayName"].as_str())
            .unwrap_or("OneDrive")
            .to_string())
    }
    fn list_backups(&self) -> Result<Vec<RemoteFile>, AppError> {
        let value = self.get_json(
            "https://graph.microsoft.com/v1.0/me/drive/special/approot/children?$top=100&$select=id,name,size,lastModifiedDateTime,file",
        )?;
        let mut files = Vec::new();
        if let Some(items) = value["value"].as_array() {
            for item in items {
                if item.get("file").is_none() {
                    continue;
                }
                files.push(RemoteFile {
                    id: item["id"].as_str().unwrap_or_default().to_string(),
                    name: item["name"].as_str().unwrap_or_default().to_string(),
                    size: item["size"].as_u64().unwrap_or(0),
                    modified_at: item["lastModifiedDateTime"]
                        .as_str()
                        .unwrap_or_default()
                        .to_string(),
                });
            }
        }
        files.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
        Ok(files)
    }
    fn upload(&self, name: &str, bytes: &[u8]) -> Result<RemoteFile, AppError> {
        let token = self.access_token()?;
        let url = format!(
            "https://graph.microsoft.com/v1.0/me/drive/special/approot:/{}:/content",
            url_encode(name)
        );
        let mut response = ureq::put(&url)
            .header("Authorization", &format!("Bearer {token}"))
            .header("Content-Type", "application/octet-stream")
            .send(bytes)
            .map_err(net)?;
        let value: serde_json::Value = response.body_mut().read_json().map_err(net)?;
        Ok(RemoteFile {
            id: value["id"].as_str().unwrap_or_default().to_string(),
            name: name.to_string(),
            size: bytes.len() as u64,
            modified_at: value["lastModifiedDateTime"]
                .as_str()
                .unwrap_or_default()
                .to_string(),
        })
    }
    fn download(&self, id: &str) -> Result<Vec<u8>, AppError> {
        let token = self.access_token()?;
        let mut response = ureq::get(&format!(
            "https://graph.microsoft.com/v1.0/me/drive/items/{id}/content"
        ))
        .header("Authorization", &format!("Bearer {token}"))
        .call()
        .map_err(net)?;
        response.body_mut().read_to_vec().map_err(net)
    }
    fn delete(&self, id: &str) -> Result<(), AppError> {
        let token = self.access_token()?;
        ureq::delete(&format!(
            "https://graph.microsoft.com/v1.0/me/drive/items/{id}"
        ))
        .header("Authorization", &format!("Bearer {token}"))
        .call()
        .map_err(net)?;
        Ok(())
    }
}

// ---------- WebDAV (owner's own server or provider) ----------

pub struct WebDav {
    /// Base URL of the folder, for example
    /// https://cloud.example.com/remote.php/dav/files/you/BazarLedger
    pub base_url: String,
    pub username: String,
    pub password: String,
}

impl WebDav {
    fn auth_header(&self) -> String {
        use base64::{engine::general_purpose::STANDARD, Engine as _};
        format!(
            "Basic {}",
            STANDARD.encode(format!("{}:{}", self.username, self.password))
        )
    }
    fn file_url(&self, name: &str) -> String {
        format!(
            "{}/{}",
            self.base_url.trim_end_matches('/'),
            url_encode(name)
        )
    }
    pub fn test_connection(&self) -> Result<String, AppError> {
        // Create the folder if needed (405/301 when it exists is fine),
        // then list it.
        let _ = ureq::http::Request::builder()
            .method("MKCOL")
            .uri(self.base_url.trim_end_matches('/'))
            .header("Authorization", self.auth_header())
            .body(Vec::new())
            .map_err(net)
            .and_then(|request| ureq::run(request).map_err(net));
        self.list_backups()?;
        Ok(self.username.clone())
    }
}

impl CloudProvider for WebDav {
    fn account_label(&self) -> Result<String, AppError> {
        Ok(self.username.clone())
    }
    fn list_backups(&self) -> Result<Vec<RemoteFile>, AppError> {
        let body = r#"<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:displayname/><d:getcontentlength/><d:getlastmodified/></d:prop></d:propfind>"#;
        let request = ureq::http::Request::builder()
            .method("PROPFIND")
            .uri(self.base_url.trim_end_matches('/'))
            .header("Authorization", self.auth_header())
            .header("Depth", "1")
            .header("Content-Type", "application/xml")
            .body(body.as_bytes().to_vec())
            .map_err(net)?;
        let mut response = ureq::run(request).map_err(net)?;
        let text = response.body_mut().read_to_string().map_err(net)?;
        Ok(parse_webdav_listing(&text))
    }
    fn upload(&self, name: &str, bytes: &[u8]) -> Result<RemoteFile, AppError> {
        ureq::put(&self.file_url(name))
            .header("Authorization", self.auth_header())
            .header("Content-Type", "application/octet-stream")
            .send(bytes)
            .map_err(net)?;
        Ok(RemoteFile {
            id: name.to_string(),
            name: name.to_string(),
            size: bytes.len() as u64,
            modified_at: String::new(),
        })
    }
    fn download(&self, id: &str) -> Result<Vec<u8>, AppError> {
        let mut response = ureq::get(&self.file_url(id))
            .header("Authorization", self.auth_header())
            .call()
            .map_err(net)?;
        response.body_mut().read_to_vec().map_err(net)
    }
    fn delete(&self, id: &str) -> Result<(), AppError> {
        ureq::delete(&self.file_url(id))
            .header("Authorization", self.auth_header())
            .call()
            .map_err(net)?;
        Ok(())
    }
}

/// Minimal PROPFIND multistatus parser: displayname, size, modified.
pub fn parse_webdav_listing(xml: &str) -> Vec<RemoteFile> {
    let mut files = Vec::new();
    for response in xml.split("<d:response>").skip(1) {
        let pick = |tag: &str| -> String {
            let open = format!("<d:{tag}>");
            let close = format!("</d:{tag}>");
            response
                .split(&open)
                .nth(1)
                .and_then(|rest| rest.split(&close).next())
                .unwrap_or_default()
                .trim()
                .to_string()
        };
        let name = pick("displayname");
        if name.is_empty()
            || (!name.ends_with(".bazarledger")
                && !name.ends_with(".enc")
                && !name.ends_with(".json"))
        {
            continue;
        }
        files.push(RemoteFile {
            id: name.clone(),
            name,
            size: pick("getcontentlength").parse().unwrap_or(0),
            modified_at: pick("getlastmodified"),
        });
    }
    files.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
    files
}
