use bazar_application::{
    AppError, ArotSettings, AuthStatus, CreateParty, Dashboard, DayClose, Diagnostics,
    DueFollowUp, DuplicateCheck, ItemActivity, ItemUnitKg, ItemView, KhajnaPayout,
    KhajnaPayoutInput, LedgerEntryView, LedgerService, OperatorEntry, OperatorEntryInput, Page,
    PartyPhoto, PartyProfile, PartyView, PaymentView, PriceHistory, PriceRuleView, ProfitReport,
    RecordPayment,
    RecordSale, SaleDraftInput, SaleDraftView, SalePreview, SaleView, SetPriceRule, SetupInput, SetupResult, StoreProfile,
    UnitView,
};
use bazar_domain::{ChargeBasis, PartyKind};
use bazar_infrastructure::backup::{default_backup_filename, BackupPreview, ImportResult};
use bazar_infrastructure::pdf::{
    daily_pdf_filename, daily_summary_pdf, party_ledger_pdf, party_pdf_filename, PdfOptions,
};
use bazar_infrastructure::SqliteStore;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;
use uuid::Uuid;

mod sync;
mod wireless;

pub struct AppState {
    pub(crate) service: LedgerService,
    pub(crate) store: Arc<SqliteStore>,
    pub(crate) data_dir: PathBuf,
    unlocked: std::sync::Mutex<bool>,
    wireless: std::sync::Mutex<Option<wireless::WirelessSession>>,
    session_expired: std::sync::Mutex<bool>,
}

/// Raw stay-signed-in token storage: OS secure storage first (macOS
/// Keychain, Windows Credential Manager). Linux uses a file in the app
/// data folder readable only by the owner (0600): the kernel keyring
/// is session-only and would lose the token when the app closes, which
/// the Xvfb journey proved. The token never reaches the UI, logs, or
/// backups; only its SHA-256 hash is in SQLite.
#[cfg(not(target_os = "linux"))]
const TOKEN_SERVICE: &str = "com.bazarledger.app";
#[cfg(not(target_os = "linux"))]
const TOKEN_USER: &str = "session-token";

fn token_file(data_dir: &Path) -> PathBuf {
    data_dir.join("session.token")
}

fn save_token(data_dir: &Path, token: &str) {
    #[cfg(not(target_os = "linux"))]
    if let Ok(entry) = keyring::Entry::new(TOKEN_SERVICE, TOKEN_USER) {
        if entry.set_password(token).is_ok() {
            let _ = std::fs::remove_file(token_file(data_dir));
            return;
        }
    }
    let path = token_file(data_dir);
    if std::fs::write(&path, token).is_ok() {
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
        }
    }
}

fn load_token(data_dir: &Path) -> Option<String> {
    #[cfg(not(target_os = "linux"))]
    if let Ok(entry) = keyring::Entry::new(TOKEN_SERVICE, TOKEN_USER) {
        if let Ok(token) = entry.get_password() {
            if !token.trim().is_empty() {
                return Some(token);
            }
        }
    }
    std::fs::read_to_string(token_file(data_dir))
        .ok()
        .map(|token| token.trim().to_string())
        .filter(|token| !token.is_empty())
}

pub(crate) fn clear_token(data_dir: &Path) {
    #[cfg(not(target_os = "linux"))]
    if let Ok(entry) = keyring::Entry::new(TOKEN_SERVICE, TOKEN_USER) {
        let _ = entry.delete_credential();
    }
    let _ = std::fs::remove_file(token_file(data_dir));
}

fn set_session_expired(state: &AppState, value: bool) {
    if let Ok(mut guard) = state.session_expired.lock() {
        *guard = value;
    }
}

pub(crate) fn require_unlocked(state: &AppState) -> Result<(), String> {
    if *state
        .unlocked
        .lock()
        .map_err(|_| "validation: session is locked".to_string())?
    {
        Ok(())
    } else {
        Err("validation: log in first".to_string())
    }
}
pub(crate) fn set_unlocked(state: &AppState, value: bool) {
    if let Ok(mut guard) = state.unlocked.lock() {
        *guard = value;
    }
}

fn dialog_title(locale: Option<&str>, english: &str, bangla: &str) -> String {
    if locale == Some("bn") {
        bangla.to_string()
    } else {
        english.to_string()
    }
}

pub(crate) fn map_error(error: AppError) -> String {
    format!("{}: {}", error.code(), error.detail())
}

#[tauri::command]
fn list_parties(
    state: State<'_, AppState>,
    kind: Option<PartyKind>,
    search: String,
) -> Result<Vec<PartyView>, String> {
    require_unlocked(&state)?;
    state.service.list_parties(kind, &search).map_err(map_error)
}

#[tauri::command]
fn list_parties_page(
    state: State<'_, AppState>,
    kind: Option<PartyKind>,
    search: String,
    include_inactive: bool,
    limit: i64,
    offset: i64,
) -> Result<Page<PartyView>, String> {
    require_unlocked(&state)?;
    state
        .service
        .list_parties_page(kind, &search, include_inactive, limit, offset)
        .map_err(map_error)
}

#[tauri::command]
fn create_party(state: State<'_, AppState>, input: CreateParty) -> Result<PartyView, String> {
    require_unlocked(&state)?;
    state.service.create_party(input).map_err(map_error)
}

#[tauri::command]
fn check_party_duplicates(
    state: State<'_, AppState>,
    kind: PartyKind,
    name: String,
    phone: Option<String>,
    address: Option<String>,
) -> Result<DuplicateCheck, String> {
    require_unlocked(&state)?;
    state
        .service
        .check_party_duplicates(kind, &name, phone.as_deref(), address.as_deref())
        .map_err(map_error)
}

#[tauri::command]
fn merge_parties(
    state: State<'_, AppState>,
    primary_id: Uuid,
    duplicate_id: Uuid,
    reason: String,
) -> Result<PartyView, String> {
    require_unlocked(&state)?;
    state
        .service
        .merge_parties(primary_id, duplicate_id, &reason)
        .map_err(map_error)
}

#[tauri::command]
fn update_party(
    state: State<'_, AppState>,
    id: Uuid,
    name: String,
    phone: Option<String>,
    address: Option<String>,
    active: bool,
) -> Result<PartyView, String> {
    require_unlocked(&state)?;
    state
        .service
        .update_party(id, &name, phone, address, active)
        .map_err(map_error)
}

#[tauri::command]
async fn pick_party_photo_file(
    state: State<'_, AppState>,
    app: tauri::AppHandle,
    locale: Option<String>,
) -> Result<Option<String>, String> {
    require_unlocked(&state)?;
    let Some(path) = app
        .dialog()
        .file()
        .set_title(dialog_title(
            locale.as_deref(),
            "Choose photo",
            "ছবি বেছে নিন",
        ))
        .add_filter("Photo", &["jpg", "jpeg", "png", "webp", "heic", "heif"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let path = path.into_path().map_err(|error| error.to_string())?;
    Ok(Some(path.display().to_string()))
}

#[tauri::command]
fn set_party_photo(
    state: State<'_, AppState>,
    id: Uuid,
    path: String,
) -> Result<PartyView, String> {
    require_unlocked(&state)?;
    // Rust reads and validates the file; the UI never supplies bytes.
    let metadata = std::fs::metadata(&path)
        .map_err(|_| "validation: photo file could not be read; choose it again".to_string())?;
    if metadata.len() > 15 * 1024 * 1024 {
        return Err(
            "validation: photo file is larger than 15 MB; choose a smaller photo".to_string(),
        );
    }
    let bytes = std::fs::read(&path)
        .map_err(|_| "validation: photo file could not be read; choose it again".to_string())?;
    state.service.set_party_photo(id, &bytes).map_err(map_error)
}

fn read_photo_file(path: &str) -> Result<Vec<u8>, String> {
    let metadata = std::fs::metadata(path)
        .map_err(|_| "validation: photo file could not be read; choose it again".to_string())?;
    if metadata.len() > 15 * 1024 * 1024 {
        return Err(
            "validation: photo file is larger than 15 MB; choose a smaller photo".to_string(),
        );
    }
    std::fs::read(path)
        .map_err(|_| "validation: photo file could not be read; choose it again".to_string())
}

/// Receipt photo from a file on this device. Same validation and
/// optimization pipeline as the Wi-Fi phone photo.
#[tauri::command]
fn set_receipt_photo_file(
    state: State<'_, AppState>,
    kind: String,
    id: Uuid,
    path: String,
) -> Result<(), String> {
    require_unlocked(&state)?;
    if !matches!(kind.as_str(), "receipt_sale" | "receipt_payment" | "operator_entry" | "khajna_payout") {
        return Err("validation: unknown photo type".to_string());
    }
    let bytes = read_photo_file(&path)?;
    state
        .service
        .set_receipt_photo(&kind, id, &bytes)
        .map_err(map_error)
}

/// Open a file the app just saved (PDF, backup, CSV) in the system
/// viewer. Only existing files, never a URL or command.
#[tauri::command]
fn open_file(state: State<'_, AppState>, path: String) -> Result<(), String> {
    require_unlocked(&state)?;
    let path = std::path::Path::new(&path);
    if !path.is_file() {
        return Err("validation: file not found; export it again".to_string());
    }
    #[cfg(target_os = "macos")]
    let mut command = std::process::Command::new("open");
    #[cfg(target_os = "windows")]
    let mut command = {
        let mut c = std::process::Command::new("cmd");
        c.args(["/C", "start", ""]);
        c
    };
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let mut command = std::process::Command::new("xdg-open");
    command
        .arg(path)
        .spawn()
        .map_err(|_| "validation: could not open the file on this computer".to_string())?;
    Ok(())
}

#[tauri::command]
fn start_wireless_photo(
    state: State<'_, AppState>,
    kind: String,
    id: Uuid,
    locale: Option<String>,
) -> Result<wireless::WirelessStart, String> {
    require_unlocked(&state)?;
    if !matches!(kind.as_str(), "party" | "receipt_sale" | "receipt_payment" | "operator_entry" | "khajna_payout") {
        return Err("validation: unknown photo type".to_string());
    }
    terminate_wireless(&state);
    let (session, start) = wireless::start_session(&kind, id, locale.as_deref() == Some("bn"))?;
    if let Ok(mut slot) = state.wireless.lock() {
        *slot = Some(session);
    }
    Ok(start)
}

/// Close the session and invalidate its token now, but keep the
/// listener for its short grace period so the phone page can learn
/// it closed and ask for a fresh QR scan.
fn stop_wireless(state: &AppState) {
    if let Ok(slot) = state.wireless.lock() {
        if let Some(session) = slot.as_ref() {
            session.close(false);
        }
    }
}

/// Kill the previous listener outright when a new session replaces
/// it; the old phone page treats the dropped connection as closed.
fn terminate_wireless(state: &AppState) {
    if let Ok(mut slot) = state.wireless.lock() {
        if let Some(session) = slot.take() {
            session.close(false);
            session
                .stop
                .store(true, std::sync::atomic::Ordering::Relaxed);
        }
    }
}

#[tauri::command]
fn wireless_photo_status(state: State<'_, AppState>) -> Result<wireless::WirelessStatus, String> {
    require_unlocked(&state)?;
    let session = state.wireless.lock().ok().and_then(|slot| slot.clone());
    let Some(session) = session else {
        return Ok(wireless::WirelessStatus {
            state: "stopped".to_string(),
            preview_data_url: None,
        });
    };
    if session
        .phone_closed
        .load(std::sync::atomic::Ordering::Relaxed)
    {
        return Ok(wireless::WirelessStatus {
            state: "disconnected".to_string(),
            preview_data_url: None,
        });
    }
    if std::time::Instant::now() >= session.expires {
        stop_wireless(&state);
        return Ok(wireless::WirelessStatus {
            state: "expired".to_string(),
            preview_data_url: None,
        });
    }
    if session.is_closed() {
        return Ok(wireless::WirelessStatus {
            state: "stopped".to_string(),
            preview_data_url: None,
        });
    }
    let received = session.received.lock().ok().and_then(|slot| slot.clone());
    match received {
        Some(bytes) => Ok(wireless::WirelessStatus {
            state: "received".to_string(),
            preview_data_url: Some(format!("data:image/jpeg;base64,{}", base64_encode(&bytes))),
        }),
        None => Ok(wireless::WirelessStatus {
            state: if session
                .phone_connected
                .load(std::sync::atomic::Ordering::Relaxed)
            {
                "connected".to_string()
            } else {
                "waiting".to_string()
            },
            preview_data_url: None,
        }),
    }
}

fn base64_encode(bytes: &[u8]) -> String {
    const TABLE: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::new();
    for chunk in bytes.chunks(3) {
        let b = [
            chunk[0],
            *chunk.get(1).unwrap_or(&0),
            *chunk.get(2).unwrap_or(&0),
        ];
        out.push(TABLE[(b[0] >> 2) as usize] as char);
        out.push(TABLE[(((b[0] & 3) << 4) | (b[1] >> 4)) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[(((b[1] & 15) << 2) | (b[2] >> 6)) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(b[2] & 63) as usize] as char
        } else {
            '='
        });
    }
    out
}

/// Accept the received photo. Party photos go through the existing
/// 256px / 30 KB pipeline; receipt photos are stored optimized.
#[tauri::command]
fn accept_wireless_photo(state: State<'_, AppState>) -> Result<(), String> {
    require_unlocked(&state)?;
    let session = state
        .wireless
        .lock()
        .ok()
        .and_then(|slot| slot.clone())
        .ok_or_else(|| "validation: phone photo page is not running".to_string())?;
    if session.is_closed() {
        return Err("validation: phone photo session is closed".to_string());
    }
    let bytes = session
        .received
        .lock()
        .ok()
        .and_then(|slot| slot.clone())
        .ok_or_else(|| "validation: no photo received yet".to_string())?;
    let result = if session.kind == "party" {
        state
            .service
            .set_party_photo(session.target_id, &bytes)
            .map(|_| ())
            .map_err(map_error)
    } else {
        state
            .service
            .set_receipt_photo(&session.kind, session.target_id, &bytes)
            .map_err(map_error)
    };
    if result.is_ok() {
        stop_wireless(&state);
    }
    result
}

#[tauri::command]
fn get_receipt_photo(
    state: State<'_, AppState>,
    kind: String,
    id: Uuid,
) -> Result<Option<PartyPhoto>, String> {
    require_unlocked(&state)?;
    state
        .service
        .get_receipt_photo(&kind, id)
        .map_err(map_error)
}

#[tauri::command]
fn remove_receipt_photo(state: State<'_, AppState>, kind: String, id: Uuid) -> Result<(), String> {
    require_unlocked(&state)?;
    state
        .service
        .remove_receipt_photo(&kind, id)
        .map_err(map_error)
}

#[tauri::command]
fn stop_wireless_photo(state: State<'_, AppState>) -> Result<(), String> {
    require_unlocked(&state)?;
    stop_wireless(&state);
    Ok(())
}

#[tauri::command]
fn remove_party_photo(state: State<'_, AppState>, id: Uuid) -> Result<PartyView, String> {
    require_unlocked(&state)?;
    state.service.remove_party_photo(id).map_err(map_error)
}

#[tauri::command]
fn get_party_photo(state: State<'_, AppState>, id: Uuid) -> Result<Option<PartyPhoto>, String> {
    require_unlocked(&state)?;
    state.service.get_party_photo(id).map_err(map_error)
}

#[tauri::command]
fn update_item(
    state: State<'_, AppState>,
    id: Uuid,
    name: String,
    active: bool,
) -> Result<ItemView, String> {
    require_unlocked(&state)?;
    state
        .service
        .update_item(id, &name, active)
        .map_err(map_error)
}

#[tauri::command]
fn list_items(state: State<'_, AppState>, search: String) -> Result<Vec<ItemView>, String> {
    require_unlocked(&state)?;
    state.service.list_items(&search).map_err(map_error)
}

#[tauri::command]
fn create_item(state: State<'_, AppState>, name: String) -> Result<ItemView, String> {
    require_unlocked(&state)?;
    state.service.create_item(&name).map_err(map_error)
}

#[tauri::command]
fn update_unit(
    state: State<'_, AppState>,
    id: Uuid,
    name: String,
    symbol: String,
    active: bool,
) -> Result<UnitView, String> {
    require_unlocked(&state)?;
    state
        .service
        .update_unit(id, &name, &symbol, active)
        .map_err(map_error)
}

#[tauri::command]
fn list_units(state: State<'_, AppState>) -> Result<Vec<UnitView>, String> {
    require_unlocked(&state)?;
    state.service.list_units().map_err(map_error)
}

#[tauri::command]
fn create_unit(
    state: State<'_, AppState>,
    name: String,
    symbol: String,
) -> Result<UnitView, String> {
    require_unlocked(&state)?;
    state.service.create_unit(&name, &symbol).map_err(map_error)
}

#[tauri::command]
fn list_price_rules(state: State<'_, AppState>) -> Result<Vec<PriceRuleView>, String> {
    require_unlocked(&state)?;
    state.service.list_price_rules().map_err(map_error)
}

#[tauri::command]
fn set_price_rule(
    state: State<'_, AppState>,
    input: SetPriceRule,
) -> Result<PriceRuleView, String> {
    require_unlocked(&state)?;
    state.service.set_price_rule(input).map_err(map_error)
}

#[tauri::command]
fn delete_price_rule(state: State<'_, AppState>, id: Uuid) -> Result<(), String> {
    require_unlocked(&state)?;
    state.service.delete_price_rule(id).map_err(map_error)
}

#[tauri::command]
fn suggested_price(
    state: State<'_, AppState>,
    item_id: Uuid,
    unit_id: Uuid,
    wholesaler_id: Uuid,
) -> Result<Option<PriceRuleView>, String> {
    require_unlocked(&state)?;
    state
        .service
        .suggested_price(item_id, unit_id, wholesaler_id)
        .map_err(map_error)
}


#[tauri::command]
fn set_party_commission(
    state: State<'_, AppState>,
    id: Uuid,
    basis: Option<ChargeBasis>,
    rate: Option<String>,
) -> Result<PartyView, String> {
    require_unlocked(&state)?;
    state
        .service
        .set_party_commission(id, basis, rate)
        .map_err(map_error)
}

#[tauri::command]
fn set_item_commission(
    state: State<'_, AppState>,
    id: Uuid,
    basis: Option<ChargeBasis>,
    rate: Option<String>,
) -> Result<ItemView, String> {
    require_unlocked(&state)?;
    state
        .service
        .set_item_commission(id, basis, rate)
        .map_err(map_error)
}

#[tauri::command]
fn set_unit_kg(
    state: State<'_, AppState>,
    id: Uuid,
    kg_per_unit: Option<String>,
) -> Result<UnitView, String> {
    require_unlocked(&state)?;
    state.service.set_unit_kg(id, kg_per_unit).map_err(map_error)
}

#[tauri::command]
fn arot_settings(state: State<'_, AppState>) -> Result<ArotSettings, String> {
    require_unlocked(&state)?;
    state.service.arot_settings().map_err(map_error)
}

#[tauri::command]
fn update_arot_settings(
    state: State<'_, AppState>,
    settings: ArotSettings,
) -> Result<ArotSettings, String> {
    require_unlocked(&state)?;
    state
        .service
        .update_arot_settings(settings)
        .map_err(map_error)
}

#[tauri::command]
fn list_item_unit_kg(state: State<'_, AppState>) -> Result<Vec<ItemUnitKg>, String> {
    require_unlocked(&state)?;
    state.service.list_item_unit_kg().map_err(map_error)
}

#[tauri::command]
fn set_item_unit_kg(
    state: State<'_, AppState>,
    item_id: Uuid,
    unit_id: Uuid,
    kg_per_unit: String,
) -> Result<ItemUnitKg, String> {
    require_unlocked(&state)?;
    state
        .service
        .set_item_unit_kg(item_id, unit_id, &kg_per_unit)
        .map_err(map_error)
}

#[tauri::command]
fn delete_item_unit_kg(
    state: State<'_, AppState>,
    item_id: Uuid,
    unit_id: Uuid,
) -> Result<(), String> {
    require_unlocked(&state)?;
    state
        .service
        .delete_item_unit_kg(item_id, unit_id)
        .map_err(map_error)
}

#[tauri::command]
fn preview_sale(state: State<'_, AppState>, input: RecordSale) -> Result<SalePreview, String> {
    require_unlocked(&state)?;
    state.service.preview_sale(input).map_err(map_error)
}

#[tauri::command]
fn create_operator_entry(
    state: State<'_, AppState>,
    input: OperatorEntryInput,
) -> Result<OperatorEntry, String> {
    require_unlocked(&state)?;
    state
        .service
        .create_operator_entry(input)
        .map_err(map_error)
}

#[tauri::command]
fn update_operator_entry(
    state: State<'_, AppState>,
    id: Uuid,
    input: OperatorEntryInput,
    reason: String,
) -> Result<OperatorEntry, String> {
    require_unlocked(&state)?;
    state
        .service
        .update_operator_entry(id, input, &reason)
        .map_err(map_error)
}

#[tauri::command]
fn void_operator_entry(
    state: State<'_, AppState>,
    id: Uuid,
    reason: String,
) -> Result<OperatorEntry, String> {
    require_unlocked(&state)?;
    state
        .service
        .void_operator_entry(id, &reason)
        .map_err(map_error)
}

#[tauri::command]
fn create_khajna_payout(
    state: State<'_, AppState>,
    input: KhajnaPayoutInput,
) -> Result<KhajnaPayout, String> {
    require_unlocked(&state)?;
    state
        .service
        .create_khajna_payout(input)
        .map_err(map_error)
}

#[tauri::command]
fn update_khajna_payout(
    state: State<'_, AppState>,
    id: Uuid,
    input: KhajnaPayoutInput,
    reason: String,
) -> Result<KhajnaPayout, String> {
    require_unlocked(&state)?;
    state
        .service
        .update_khajna_payout(id, input, &reason)
        .map_err(map_error)
}

#[tauri::command]
fn void_khajna_payout(
    state: State<'_, AppState>,
    id: Uuid,
    reason: String,
) -> Result<KhajnaPayout, String> {
    require_unlocked(&state)?;
    state
        .service
        .void_khajna_payout(id, &reason)
        .map_err(map_error)
}

#[tauri::command]
fn profit_report(
    state: State<'_, AppState>,
    from: String,
    to: String,
) -> Result<ProfitReport, String> {
    require_unlocked(&state)?;
    state.service.profit_report(&from, &to).map_err(map_error)
}

#[tauri::command]
fn save_sale_draft(
    state: State<'_, AppState>,
    input: SaleDraftInput,
) -> Result<SaleDraftView, String> {
    require_unlocked(&state)?;
    state.service.save_sale_draft(input).map_err(map_error)
}

#[tauri::command]
fn list_sale_drafts(state: State<'_, AppState>) -> Result<Vec<SaleDraftView>, String> {
    require_unlocked(&state)?;
    state.service.list_sale_drafts().map_err(map_error)
}

#[tauri::command]
fn delete_sale_draft(state: State<'_, AppState>, id: Uuid) -> Result<(), String> {
    require_unlocked(&state)?;
    state.service.delete_sale_draft(id).map_err(map_error)
}

#[tauri::command]
fn record_sale(state: State<'_, AppState>, input: RecordSale) -> Result<SaleView, String> {
    require_unlocked(&state)?;
    state.service.record_sale(input).map_err(map_error)
}

#[tauri::command]
fn list_sales(
    state: State<'_, AppState>,
    business_date: Option<String>,
    search: String,
    item_id: Option<Uuid>,
    limit: i64,
    offset: i64,
) -> Result<Page<SaleView>, String> {
    require_unlocked(&state)?;
    state
        .service
        .list_sales(business_date.as_deref(), &search, item_id, limit, offset)
        .map_err(map_error)
}

#[tauri::command]
fn void_sale(state: State<'_, AppState>, id: Uuid, reason: String) -> Result<SaleView, String> {
    require_unlocked(&state)?;
    state.service.void_sale(id, &reason).map_err(map_error)
}

#[tauri::command]
fn edit_sale(
    state: State<'_, AppState>,
    id: Uuid,
    input: RecordSale,
    reason: String,
) -> Result<SaleView, String> {
    require_unlocked(&state)?;
    state
        .service
        .edit_sale(id, input, &reason)
        .map_err(map_error)
}

#[tauri::command]
fn record_payment(state: State<'_, AppState>, input: RecordPayment) -> Result<PaymentView, String> {
    require_unlocked(&state)?;
    state.service.record_payment(input).map_err(map_error)
}

#[tauri::command]
fn list_payments(
    state: State<'_, AppState>,
    business_date: Option<String>,
    search: String,
    limit: i64,
    offset: i64,
) -> Result<Page<PaymentView>, String> {
    require_unlocked(&state)?;
    state
        .service
        .list_payments(business_date.as_deref(), &search, limit, offset)
        .map_err(map_error)
}

#[tauri::command]
fn void_payment(
    state: State<'_, AppState>,
    id: Uuid,
    reason: String,
) -> Result<PaymentView, String> {
    require_unlocked(&state)?;
    state.service.void_payment(id, &reason).map_err(map_error)
}

#[tauri::command]
fn edit_payment(
    state: State<'_, AppState>,
    id: Uuid,
    amount: String,
    method: String,
    reference: Option<String>,
    business_date: String,
    reason: String,
) -> Result<PaymentView, String> {
    require_unlocked(&state)?;
    state
        .service
        .edit_payment(id, &amount, &method, reference, &business_date, &reason)
        .map_err(map_error)
}

#[tauri::command]
fn opening_balance(
    state: State<'_, AppState>,
    party_id: Uuid,
    amount: String,
    business_date: String,
    reference: String,
) -> Result<LedgerEntryView, String> {
    require_unlocked(&state)?;
    state
        .service
        .opening_balance(party_id, &amount, &business_date, &reference)
        .map_err(map_error)
}

#[tauri::command]
fn party_ledger(
    state: State<'_, AppState>,
    party_id: Uuid,
) -> Result<Vec<LedgerEntryView>, String> {
    require_unlocked(&state)?;
    state.service.party_ledger(party_id).map_err(map_error)
}

#[tauri::command]
fn party_ledger_page(
    state: State<'_, AppState>,
    party_id: Uuid,
    limit: i64,
    offset: i64,
) -> Result<Page<LedgerEntryView>, String> {
    require_unlocked(&state)?;
    state
        .service
        .party_ledger_page(party_id, limit, offset)
        .map_err(map_error)
}

#[tauri::command]
fn party_profile(
    state: State<'_, AppState>,
    party_id: Uuid,
    from: Option<String>,
    to: Option<String>,
    search: String,
    limit: i64,
    offset: i64,
) -> Result<PartyProfile, String> {
    require_unlocked(&state)?;
    state
        .service
        .party_profile(
            party_id,
            from.as_deref(),
            to.as_deref(),
            &search,
            limit,
            offset,
        )
        .map_err(map_error)
}

#[tauri::command]
fn dashboard(state: State<'_, AppState>, business_date: String) -> Result<Dashboard, String> {
    require_unlocked(&state)?;
    state.service.dashboard(&business_date).map_err(map_error)
}

#[tauri::command]
fn due_follow_up(state: State<'_, AppState>, as_of: String) -> Result<DueFollowUp, String> {
    require_unlocked(&state)?;
    state.service.due_follow_up(&as_of).map_err(map_error)
}

#[tauri::command]
fn day_close(state: State<'_, AppState>, business_date: String) -> Result<DayClose, String> {
    require_unlocked(&state)?;
    state.service.day_close(&business_date).map_err(map_error)
}

#[tauri::command]
fn item_activity(
    state: State<'_, AppState>,
    from: String,
    to: String,
) -> Result<Vec<ItemActivity>, String> {
    require_unlocked(&state)?;
    state.service.item_activity(&from, &to).map_err(map_error)
}

#[tauri::command]
fn price_history(
    state: State<'_, AppState>,
    item_id: Uuid,
    from: String,
    to: String,
) -> Result<PriceHistory, String> {
    require_unlocked(&state)?;
    state
        .service
        .price_history(item_id, &from, &to)
        .map_err(map_error)
}

#[tauri::command]
fn diagnostics(state: State<'_, AppState>) -> Result<Diagnostics, String> {
    require_unlocked(&state)?;
    state.service.diagnostics().map_err(map_error)
}

#[tauri::command]
async fn backup_to_file(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    locale: Option<String>,
) -> Result<Option<serde_json::Value>, String> {
    require_unlocked(&state)?;
    let Some(path) = app
        .dialog()
        .file()
        .set_title(dialog_title(
            locale.as_deref(),
            "Backup Bazar Ledger to file",
            "বাজার লেজার ব্যাকআপ ফাইলে সংরক্ষণ করুন",
        ))
        .set_file_name(default_backup_filename())
        .add_filter("Bazar Ledger backup", &["bazarledger"])
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let path = path.into_path().map_err(|error| error.to_string())?;
    let manifest = state.store.export_backup_file(&path).map_err(map_error)?;
    Ok(Some(serde_json::json!({
        "path": path.display().to_string(),
        "manifest": manifest,
    })))
}

#[tauri::command]
async fn preview_import_file(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    locale: Option<String>,
) -> Result<Option<BackupPreview>, String> {
    // Restore is available on the sign-in screen. Exporting a backup
    // still requires sign-in (see backup_to_file).
    let Some(path) = app
        .dialog()
        .file()
        .set_title(dialog_title(
            locale.as_deref(),
            "Import Bazar Ledger backup",
            "বাজার লেজার ব্যাকআপ ইমপোর্ট করুন",
        ))
        .add_filter("Bazar Ledger backup", &["bazarledger", "db"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let path = path.into_path().map_err(|error| error.to_string())?;
    state
        .store
        .preview_backup_file(&path)
        .map(Some)
        .map_err(map_error)
}

#[tauri::command]
fn import_backup_file(
    state: State<'_, AppState>,
    path: String,
    expected_file_sha256: Option<String>,
) -> Result<ImportResult, String> {
    // Sign-in restore: preview + explicit confirmation happened in the
    // UI and import creates a safety copy before replacing data.
    let result = state
        .store
        .import_backup_file(&PathBuf::from(path), expected_file_sha256.as_deref())
        .map_err(map_error)?;
    // The backup may carry a different store login; always lock and
    // sign in again. A backup with no login asks to create an
    // account first; the restored data stays untouched.
    clear_token(&state.data_dir);
    set_unlocked(&state, false);
    Ok(result)
}

#[tauri::command]
fn list_auto_backups(state: State<'_, AppState>) -> Result<Vec<serde_json::Value>, String> {
    require_unlocked(&state)?;
    let directory = state.data_dir.join("backups");
    let mut backups = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&directory) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with("auto-") && name.ends_with(".db") {
                backups.push(serde_json::json!({
                    "name": name,
                    "path": entry.path().display().to_string(),
                }));
            }
        }
    }
    backups.sort_by(|a, b| b["name"].as_str().cmp(&a["name"].as_str()));
    Ok(backups)
}

#[tauri::command]
fn auto_backup_source(state: &AppState, name: &str) -> Result<PathBuf, String> {
    require_unlocked(state)?;
    if name.contains(['/', '\\']) || !name.starts_with("auto-") || !name.ends_with(".db") {
        return Err("invalid automatic backup name".to_string());
    }
    Ok(state.data_dir.join("backups").join(name))
}

#[tauri::command]
fn preview_auto_backup(state: State<'_, AppState>, name: String) -> Result<BackupPreview, String> {
    require_unlocked(&state)?;
    let source = auto_backup_source(&state, &name)?;
    state.store.preview_backup_file(&source).map_err(map_error)
}

#[tauri::command]
fn restore_auto_backup(
    state: State<'_, AppState>,
    name: String,
    expected_file_sha256: Option<String>,
) -> Result<String, String> {
    require_unlocked(&state)?;
    let source = auto_backup_source(&state, &name)?;
    let result = state
        .store
        .import_backup_file(&source, expected_file_sha256.as_deref())
        .map_err(map_error)?;
    clear_token(&state.data_dir);
    set_unlocked(&state, false);
    Ok(result.safety_backup_path)
}

#[tauri::command]
async fn export_sales_csv(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    from: String,
    to: String,
    locale: Option<String>,
) -> Result<Option<String>, String> {
    require_unlocked(&state)?;
    let csv = state
        .service
        .export_sales_csv(&from, &to)
        .map_err(map_error)?;
    let Some(path) = app
        .dialog()
        .file()
        .set_title(dialog_title(
            locale.as_deref(),
            "Export sales CSV",
            "বিক্রয়ের CSV রপ্তানি করুন",
        ))
        .set_file_name(format!("bazar-ledger-sales-{from}-to-{to}.csv"))
        .add_filter("CSV", &["csv"])
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let path = path.into_path().map_err(|error| error.to_string())?;
    std::fs::write(&path, csv).map_err(|error| error.to_string())?;
    Ok(Some(path.display().to_string()))
}

async fn save_pdf(
    app: &tauri::AppHandle,
    title: &str,
    file_name: String,
    bytes: Vec<u8>,
) -> Result<Option<String>, String> {
    let Some(path) = app
        .dialog()
        .file()
        .set_title(title)
        .set_file_name(file_name)
        .add_filter("PDF", &["pdf"])
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let path = path.into_path().map_err(|error| error.to_string())?;
    std::fs::write(&path, bytes).map_err(|error| error.to_string())?;
    Ok(Some(path.display().to_string()))
}

#[tauri::command]
async fn export_daily_summary_pdf(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    date: String,
    locale: Option<String>,
    date_format: Option<String>,
    time_format: Option<String>,
) -> Result<Option<String>, String> {
    require_unlocked(&state)?;
    let dashboard = state.service.dashboard(&date).map_err(map_error)?;
    let sales = state
        .service
        .list_sales(Some(&date), "", None, 100_000, 0)
        .map_err(map_error)?;
    let payments = state
        .service
        .list_payments(Some(&date), "", 100_000, 0)
        .map_err(map_error)?;
    let activity = state
        .service
        .item_activity(&date, &date)
        .map_err(map_error)?;
    let store = state.store.store_profile().map_err(map_error)?;
    let options = PdfOptions::from_preferences(
        locale.as_deref(),
        date_format.as_deref(),
        time_format.as_deref(),
        env!("CARGO_PKG_VERSION"),
    );
    let bytes = daily_summary_pdf(
        store.as_ref(),
        &dashboard,
        &sales.items,
        &payments.items,
        &activity,
        &options,
    );
    save_pdf(
        &app,
        &dialog_title(
            locale.as_deref(),
            "Export daily summary PDF",
            "দৈনিক সারসংক্ষেপ PDF রপ্তানি করুন",
        ),
        daily_pdf_filename(store.as_ref(), &date),
        bytes,
    )
    .await
}

#[tauri::command]
async fn export_party_ledger_pdf(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    party_id: Uuid,
    locale: Option<String>,
    date_format: Option<String>,
    time_format: Option<String>,
) -> Result<Option<String>, String> {
    require_unlocked(&state)?;
    let party = state.service.get_party(party_id).map_err(map_error)?;
    let entries = state.service.party_ledger(party_id).map_err(map_error)?;
    let store = state.store.store_profile().map_err(map_error)?;
    let options = PdfOptions::from_preferences(
        locale.as_deref(),
        date_format.as_deref(),
        time_format.as_deref(),
        env!("CARGO_PKG_VERSION"),
    );
    let bytes = party_ledger_pdf(store.as_ref(), &party, &entries, &options);
    save_pdf(
        &app,
        &dialog_title(
            locale.as_deref(),
            "Export party ledger PDF",
            "পার্টি লেজার PDF রপ্তানি করুন",
        ),
        party_pdf_filename(store.as_ref(), &party),
        bytes,
    )
    .await
}

#[tauri::command]
fn auth_status(state: State<'_, AppState>) -> Result<AuthStatus, String> {
    let mut status = state.service.auth_status().map_err(map_error)?;
    status.unlocked = *state
            .unlocked
            .lock()
            .map_err(|_| "validation: session is locked".to_string())?;
    status.session_expired = *state
        .session_expired
        .lock()
        .map_err(|_| "validation: session is locked".to_string())?;
    Ok(status)
}

#[tauri::command]
fn complete_setup(state: State<'_, AppState>, input: SetupInput) -> Result<SetupResult, String> {
    let mut result = state.service.complete_setup(input).map_err(map_error)?;
    if let Some(token) = result.session_token.take() {
        save_token(&state.data_dir, &token);
    }
    set_session_expired(&state, false);
    set_unlocked(&state, true);
    result.status.unlocked = true;
    Ok(result)
}

#[tauri::command]
fn create_credentials(
    state: State<'_, AppState>,
    username: String,
    password: String,
) -> Result<SetupResult, String> {
    // Only succeeds when no login exists yet (checked in Rust), so it
    // is safe from the unlocked no-credentials app and Settings.
    let mut result = state
        .service
        .create_credentials(&username, &password)
        .map_err(map_error)?;
    if let Some(token) = result.session_token.take() {
        save_token(&state.data_dir, &token);
    }
    set_session_expired(&state, false);
    set_unlocked(&state, true);
    result.status.unlocked = true;
    Ok(result)
}

#[tauri::command]
fn login(
    state: State<'_, AppState>,
    username: String,
    password: String,
    stay_signed_in: bool,
) -> Result<AuthStatus, String> {
    let result = state
        .service
        .login(&username, &password, stay_signed_in)
        .map_err(map_error)?;
    match &result.session_token {
        Some(token) => save_token(&state.data_dir, token),
        None => clear_token(&state.data_dir),
    }
    set_session_expired(&state, false);
    set_unlocked(&state, true);
    let mut status = result.status;
    status.unlocked = true;
    Ok(status)
}

/// Manual Lock now revokes the 7-day token (password needed next open).
/// Auto-lock passes revoke=false: it locks the screen only, and the
/// token still resumes the session if the app is reopened within 7 days.
#[tauri::command]
fn lock_app(state: State<'_, AppState>, revoke: bool) {
    let has_credentials = state
        .service
        .auth_status()
        .map(|status| status.has_credentials)
        .unwrap_or(true);
    if !has_credentials {
        set_unlocked(&state, true);
        return;
    }
    if revoke {
        let _ = state.service.revoke_all_sessions();
        clear_token(&state.data_dir);
    }
    set_unlocked(&state, false);
}

#[tauri::command]
fn reset_password_with_recovery(
    state: State<'_, AppState>,
    username: String,
    recovery_code: String,
    new_password: String,
) -> Result<SetupResult, String> {
    let result = state
        .service
        .reset_password_with_recovery(&username, &recovery_code, &new_password)
        .map_err(map_error)?;
    clear_token(&state.data_dir);
    set_unlocked(&state, false);
    Ok(result)
}

#[tauri::command]
fn change_password(
    state: State<'_, AppState>,
    current_password: String,
    new_password: String,
) -> Result<(), String> {
    require_unlocked(&state)?;
    state
        .service
        .change_password(&current_password, &new_password)
        .map_err(map_error)?;
    clear_token(&state.data_dir);
    Ok(())
}

#[tauri::command]
fn update_store_profile(
    state: State<'_, AppState>,
    profile: StoreProfile,
) -> Result<AuthStatus, String> {
    require_unlocked(&state)?;
    state
        .service
        .update_store_profile(profile)
        .map_err(map_error)
}

#[tauri::command]
fn set_auto_lock_minutes(state: State<'_, AppState>, minutes: i64) -> Result<AuthStatus, String> {
    require_unlocked(&state)?;
    state
        .service
        .set_auto_lock_minutes(minutes)
        .map_err(map_error)
}

pub fn run() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let store = Arc::new(
                SqliteStore::open(&data_dir.join("bazar-ledger.db"))
                    .map_err(|error| error.to_string())?,
            );
            if let Err(error) = store.maybe_auto_backup(&data_dir.join("backups"), 7) {
                tracing::warn!(error = %error, "automatic backup failed");
            }
            let service = LedgerService::new(store.clone());
            // Stay signed in: a valid 7-day token opens straight to the
            // counter; an expired or tampered one asks for the password.
            let has_credentials = service
                .auth_status()
                .map(|status| status.has_credentials)
                .unwrap_or(true);
            // Login first: no account yet still opens on the sign-in
            // screen, with Create account beside it. Only a valid
            // stay-signed-in token opens straight to the counter.
            let mut unlocked = false;
            let mut session_expired = false;
            if has_credentials {
                if let Some(token) = load_token(&data_dir) {
                match service.resume_session(&token) {
                    Ok(Some(_)) => unlocked = true,
                    Ok(None) => {
                        session_expired = true;
                        clear_token(&data_dir);
                    }
                    Err(_) => clear_token(&data_dir),
                    }
                }
            }
            app.manage(AppState {
                service,
                store,
                data_dir,
                unlocked: std::sync::Mutex::new(unlocked),
                wireless: std::sync::Mutex::new(None),
                session_expired: std::sync::Mutex::new(session_expired),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            auth_status,
            complete_setup,
            create_credentials,
            login,
            lock_app,
            reset_password_with_recovery,
            change_password,
            update_store_profile,
            set_auto_lock_minutes,
            list_parties,
            list_parties_page,
            create_party,
            check_party_duplicates,
            merge_parties,
            update_party,
            pick_party_photo_file,
            set_party_photo,
            remove_party_photo,
            get_party_photo,
            open_file,
            start_wireless_photo,
            wireless_photo_status,
            accept_wireless_photo,
            stop_wireless_photo,
            set_receipt_photo_file,
            get_receipt_photo,
            remove_receipt_photo,
            list_items,
            create_item,
            update_item,
            list_units,
            create_unit,
            update_unit,
            list_price_rules,
            set_price_rule,
            delete_price_rule,
            suggested_price,
            set_party_commission,
            set_item_commission,
            set_unit_kg,
            arot_settings,
            update_arot_settings,
            list_item_unit_kg,
            set_item_unit_kg,
            delete_item_unit_kg,
            preview_sale,
            create_operator_entry,
            update_operator_entry,
            void_operator_entry,
            create_khajna_payout,
            update_khajna_payout,
            void_khajna_payout,
            profit_report,
            save_sale_draft,
            list_sale_drafts,
            delete_sale_draft,
            record_sale,
            list_sales,
            void_sale,
            edit_sale,
            record_payment,
            list_payments,
            void_payment,
            edit_payment,
            opening_balance,
            party_ledger,
            party_ledger_page,
            party_profile,
            dashboard,
            due_follow_up,
            day_close,
            item_activity,
            price_history,
            diagnostics,
            backup_to_file,
            preview_import_file,
            import_backup_file,
            list_auto_backups,
            preview_auto_backup,
            restore_auto_backup,
            export_sales_csv,
            export_daily_summary_pdf,
            export_party_ledger_pdf,
            sync::sync_status,
            sync::sync_set_auto,
            sync::sync_connect_google,
            sync::sync_connect_dropbox,
            sync::sync_connect_onedrive,
            sync::sync_connect_webdav,
            sync::sync_disconnect,
            sync::sync_upload,
            sync::sync_list_remote,
            sync::sync_download_preview,
            sync::sync_download_confirm,
            sync::sync_devices_now,
            sync::sync_conflicts,
            sync::sync_resolve_conflict
        ])
        .run(tauri::generate_context!())
        .expect("error while running Bazar Ledger");
}
