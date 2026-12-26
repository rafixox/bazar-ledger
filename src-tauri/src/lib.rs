use bazar_application::{
    AppError, CreateParty, Dashboard, Diagnostics, ItemActivity, ItemView, LedgerEntryView,
    LedgerService, PartyView, PaymentView, PriceRuleView, RecordPayment, RecordSale, SaleView,
    SetPriceRule, UnitView,
};
use bazar_domain::PartyKind;
use bazar_infrastructure::SqliteStore;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{Manager, State};
use uuid::Uuid;

pub struct AppState {
    service: LedgerService,
    store: Arc<SqliteStore>,
}

fn map_error(error: AppError) -> String {
    format!("{}: {}", error.code(), error)
}

#[tauri::command]
fn list_parties(
    state: State<'_, AppState>,
    kind: Option<PartyKind>,
    search: String,
) -> Result<Vec<PartyView>, String> {
    state.service.list_parties(kind, &search).map_err(map_error)
}

#[tauri::command]
fn create_party(state: State<'_, AppState>, input: CreateParty) -> Result<PartyView, String> {
    state.service.create_party(input).map_err(map_error)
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
    state
        .service
        .update_party(id, &name, phone, address, active)
        .map_err(map_error)
}

#[tauri::command]
fn list_items(state: State<'_, AppState>, search: String) -> Result<Vec<ItemView>, String> {
    state.service.list_items(&search).map_err(map_error)
}

#[tauri::command]
fn create_item(state: State<'_, AppState>, name: String) -> Result<ItemView, String> {
    state.service.create_item(&name).map_err(map_error)
}

#[tauri::command]
fn list_units(state: State<'_, AppState>) -> Result<Vec<UnitView>, String> {
    state.service.list_units().map_err(map_error)
}

#[tauri::command]
fn create_unit(
    state: State<'_, AppState>,
    name: String,
    symbol: String,
) -> Result<UnitView, String> {
    state.service.create_unit(&name, &symbol).map_err(map_error)
}

#[tauri::command]
fn list_price_rules(state: State<'_, AppState>) -> Result<Vec<PriceRuleView>, String> {
    state.service.list_price_rules().map_err(map_error)
}

#[tauri::command]
fn set_price_rule(
    state: State<'_, AppState>,
    input: SetPriceRule,
) -> Result<PriceRuleView, String> {
    state.service.set_price_rule(input).map_err(map_error)
}

#[tauri::command]
fn suggested_price(
    state: State<'_, AppState>,
    item_id: Uuid,
    unit_id: Uuid,
    wholesaler_id: Uuid,
) -> Result<Option<PriceRuleView>, String> {
    state
        .service
        .suggested_price(item_id, unit_id, wholesaler_id)
        .map_err(map_error)
}

#[tauri::command]
fn record_sale(state: State<'_, AppState>, input: RecordSale) -> Result<SaleView, String> {
    state.service.record_sale(input).map_err(map_error)
}

#[tauri::command]
fn list_sales(
    state: State<'_, AppState>,
    business_date: Option<String>,
    search: String,
    limit: i64,
) -> Result<Vec<SaleView>, String> {
    state
        .service
        .list_sales(business_date.as_deref(), &search, limit)
        .map_err(map_error)
}

#[tauri::command]
fn void_sale(state: State<'_, AppState>, id: Uuid, reason: String) -> Result<SaleView, String> {
    state.service.void_sale(id, &reason).map_err(map_error)
}

#[tauri::command]
fn edit_sale(
    state: State<'_, AppState>,
    id: Uuid,
    input: RecordSale,
    reason: String,
) -> Result<SaleView, String> {
    state.service.edit_sale(id, input, &reason).map_err(map_error)
}

#[tauri::command]
fn record_payment(
    state: State<'_, AppState>,
    input: RecordPayment,
) -> Result<PaymentView, String> {
    state.service.record_payment(input).map_err(map_error)
}

#[tauri::command]
fn list_payments(
    state: State<'_, AppState>,
    business_date: Option<String>,
    limit: i64,
) -> Result<Vec<PaymentView>, String> {
    state
        .service
        .list_payments(business_date.as_deref(), limit)
        .map_err(map_error)
}

#[tauri::command]
fn void_payment(
    state: State<'_, AppState>,
    id: Uuid,
    reason: String,
) -> Result<PaymentView, String> {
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
    state.service.party_ledger(party_id).map_err(map_error)
}

#[tauri::command]
fn dashboard(state: State<'_, AppState>, business_date: String) -> Result<Dashboard, String> {
    state.service.dashboard(&business_date).map_err(map_error)
}

#[tauri::command]
fn item_activity(
    state: State<'_, AppState>,
    from: String,
    to: String,
) -> Result<Vec<ItemActivity>, String> {
    state.service.item_activity(&from, &to).map_err(map_error)
}

#[tauri::command]
fn diagnostics(state: State<'_, AppState>) -> Result<Diagnostics, String> {
    state.service.diagnostics().map_err(map_error)
}

#[tauri::command]
fn backup_database(state: State<'_, AppState>, destination: String) -> Result<String, String> {
    state
        .store
        .backup_to(&PathBuf::from(destination))
        .map_err(map_error)
}

#[tauri::command]
fn restore_database(state: State<'_, AppState>, source: String) -> Result<String, String> {
    state
        .store
        .restore_from(&PathBuf::from(source))
        .map(|path| path.display().to_string())
        .map_err(map_error)
}

#[tauri::command]
fn export_sales_csv(
    state: State<'_, AppState>,
    from: String,
    to: String,
    destination: String,
) -> Result<String, String> {
    let csv = state.service.export_sales_csv(&from, &to).map_err(map_error)?;
    std::fs::write(&destination, csv).map_err(|error| error.to_string())?;
    Ok(destination)
}

#[tauri::command]
fn sync_now(
    state: State<'_, AppState>,
    base_url: String,
    token: Option<String>,
) -> Result<serde_json::Value, String> {
    let pushed = state
        .store
        .push_to_server(&base_url, token.as_deref())
        .map_err(map_error)?;
    let pulled = state
        .store
        .pull_from_server(&base_url, token.as_deref())
        .map_err(map_error)?;
    Ok(serde_json::json!({
        "accepted": pushed.accepted.len(),
        "duplicates": pushed.duplicates.len(),
        "conflicts": pushed.conflicts.len(),
        "pulled": pulled.events.len(),
        "checkpoint": pulled.checkpoint
    }))
}

pub fn run() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();
    tauri::Builder::default()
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
            app.manage(AppState { service, store });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_parties,
            create_party,
            update_party,
            list_items,
            create_item,
            list_units,
            create_unit,
            list_price_rules,
            set_price_rule,
            suggested_price,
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
            dashboard,
            item_activity,
            diagnostics,
            backup_database,
            restore_database,
            export_sales_csv,
            sync_now
        ])
        .run(tauri::generate_context!())
        .expect("error while running Bazar Ledger");
}
