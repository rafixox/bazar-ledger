use bazar_domain::{Money, PartyKind, PaymentDirection, Quantity, RecordStatus};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Page<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub limit: i64,
    pub offset: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PartyView {
    pub id: Uuid,
    pub code: String,
    pub kind: PartyKind,
    pub name: String,
    pub phone: Option<String>,
    pub address: Option<String>,
    pub active: bool,
    pub merged_into_id: Option<Uuid>,
    pub balance: Money,
    pub revision: i64,
    /// True when a stored avatar exists. Photo bytes are never part of
    /// party lists; fetch one party photo on demand.
    #[serde(default)]
    pub has_photo: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PartyPhoto {
    pub party_id: Uuid,
    pub mime: String,
    pub width: i64,
    pub height: i64,
    pub byte_size: i64,
    pub updated_at: String,
    /// Data URL for display only; storage is a binary BLOB.
    pub data_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateParty {
    pub kind: PartyKind,
    pub name: String,
    pub phone: Option<String>,
    pub address: Option<String>,
    #[serde(default)]
    pub confirm_distinct: bool,
    #[serde(default)]
    pub opening_balance: Option<String>,
    #[serde(default)]
    pub business_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuplicateCandidate {
    pub party: PartyView,
    pub match_type: String,
    pub last_activity: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuplicateCheck {
    pub exact: Vec<DuplicateCandidate>,
    pub warnings: Vec<DuplicateCandidate>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ItemView {
    pub id: Uuid,
    pub name: String,
    pub active: bool,
    pub revision: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnitView {
    pub id: Uuid,
    pub name: String,
    pub symbol: String,
    pub active: bool,
    pub revision: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PriceRuleView {
    pub id: Uuid,
    pub item_id: Uuid,
    pub unit_id: Uuid,
    pub wholesaler_id: Option<Uuid>,
    pub price: Money,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SetPriceRule {
    pub item_id: Uuid,
    pub unit_id: Uuid,
    pub wholesaler_id: Option<Uuid>,
    pub price: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaleLineInput {
    pub item_id: Uuid,
    pub unit_id: Uuid,
    pub quantity: String,
    pub unit_price: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecordSale {
    pub farmer_id: Uuid,
    pub wholesaler_id: Uuid,
    pub business_date: String,
    pub note: Option<String>,
    pub lines: Vec<SaleLineInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaleLineView {
    pub id: Uuid,
    pub item_id: Uuid,
    pub item_name: String,
    pub unit_id: Uuid,
    pub unit_name: String,
    pub quantity: Quantity,
    pub unit_price: Money,
    pub line_total: Money,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaleView {
    pub id: Uuid,
    pub farmer_id: Uuid,
    pub farmer_name: String,
    pub farmer_code: Option<String>,
    pub wholesaler_id: Uuid,
    pub wholesaler_name: String,
    pub wholesaler_code: Option<String>,
    pub business_date: String,
    pub created_at: String,
    pub total: Money,
    pub status: RecordStatus,
    pub revision: i64,
    pub note: Option<String>,
    pub lines: Vec<SaleLineView>,
    #[serde(default)]
    pub farmer_has_photo: bool,
    #[serde(default)]
    pub wholesaler_has_photo: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecordPayment {
    pub party_kind: PartyKind,
    pub party_id: Uuid,
    pub direction: PaymentDirection,
    pub amount: String,
    pub method: String,
    pub reference: Option<String>,
    pub business_date: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaymentView {
    pub id: Uuid,
    pub party_kind: PartyKind,
    pub party_id: Uuid,
    pub party_name: String,
    pub party_code: Option<String>,
    pub direction: PaymentDirection,
    pub amount: Money,
    pub method: String,
    pub reference: Option<String>,
    pub business_date: String,
    pub created_at: String,
    pub status: RecordStatus,
    pub revision: i64,
    #[serde(default)]
    pub party_has_photo: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LedgerDetailLine {
    pub item_name: String,
    pub quantity: String,
    pub unit_name: String,
    pub unit_price: Money,
}

/// Real detail behind a ledger movement (audit 2026-12-28): a party
/// statement must show what was sold, to whom, how money was paid,
/// not a bare "Sale" word with empty space beside it.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct LedgerDetail {
    pub counterparty: Option<String>,
    pub lines: Vec<LedgerDetailLine>,
    pub method: Option<String>,
    pub reference: Option<String>,
    pub note: Option<String>,
    pub edited: bool,
    pub cancelled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LedgerEntryView {
    pub id: Uuid,
    pub party_kind: PartyKind,
    pub party_id: Uuid,
    pub source_type: String,
    pub source_id: Uuid,
    pub movement_type: String,
    pub amount: Money,
    pub business_date: String,
    pub created_at: String,
    pub reversal_of: Option<Uuid>,
    pub running_balance: Money,
    #[serde(default)]
    pub detail: Option<LedgerDetail>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Dashboard {
    pub business_date: String,
    pub turnover: Money,
    pub received: Money,
    pub paid: Money,
    pub farmer_payable: Money,
    pub wholesaler_outstanding: Money,
    pub sale_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DueFollowUpEntry {
    pub party_id: Uuid,
    pub party_code: String,
    pub party_kind: PartyKind,
    pub party_name: String,
    pub phone: Option<String>,
    pub active: bool,
    pub balance: Money,
    pub due_amount: Money,
    pub oldest_due_date: String,
    pub age_days: i64,
    pub last_activity_date: Option<String>,
    pub last_payment_date: Option<String>,
    #[serde(default)]
    pub has_photo: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DueFollowUp {
    pub as_of: String,
    pub farmer_due_total: Money,
    pub wholesaler_due_total: Money,
    pub farmer_due_count: i64,
    pub wholesaler_due_count: i64,
    pub farmer_advance_total: Money,
    pub wholesaler_advance_total: Money,
    pub farmer_advance_count: i64,
    pub wholesaler_advance_count: i64,
    pub entries: Vec<DueFollowUpEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DayClose {
    pub business_date: String,
    pub turnover: Money,
    pub received: Money,
    pub paid: Money,
    pub farmer_payable: Money,
    pub wholesaler_outstanding: Money,
    pub sale_count: i64,
    pub cancelled_sale_count: i64,
    pub farmer_payment_count: i64,
    pub wholesaler_receipt_count: i64,
    pub cancelled_payment_count: i64,
    pub top_items: Vec<ItemActivity>,
    pub due_follow_up: DueFollowUp,
    pub last_backup_at: Option<String>,
    pub backup_age_days: Option<i64>,
    pub backup_status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Diagnostics {
    pub database_healthy: bool,
    pub schema_version: i64,
    pub last_backup_at: Option<String>,
    pub app_version: String,
    pub database_path: Option<String>,
    pub market_id: Uuid,
    pub device_id: Uuid,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ItemActivity {
    pub item_name: String,
    pub unit_name: String,
    pub quantity: String,
    pub total: Money,
    pub sale_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfileTotals {
    pub sales_total: Money,
    pub payments_total: Money,
    pub opening_total: Money,
    pub current_balance: Money,
    pub sale_count: i64,
    pub payment_count: i64,
    pub last_activity: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfilePriceRule {
    pub item_name: String,
    pub unit_name: String,
    pub price: Money,
    pub wholesaler_specific: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PartyProfile {
    pub party: PartyView,
    pub enrolled_at: String,
    pub totals: ProfileTotals,
    pub sales: Vec<SaleView>,
    pub payments: Vec<PaymentView>,
    pub ledger: Vec<LedgerEntryView>,
    pub item_summary: Vec<ItemActivity>,
    pub price_rules: Vec<ProfilePriceRule>,
    pub has_more_sales: bool,
    pub has_more_payments: bool,
    pub has_more_ledger: bool,
    pub total_sales: i64,
    pub total_payments: i64,
    pub total_ledger: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoreProfile {
    pub store_name: String,
    pub owner_name: String,
    pub phone: Option<String>,
    pub address: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SetupInput {
    pub store_name: String,
    pub owner_name: String,
    pub phone: Option<String>,
    pub address: Option<String>,
    pub username: String,
    pub password: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthStatus {
    pub setup_complete: bool,
    /// True when a login ID/password exists. No credentials means the
    /// app opens instantly and only prompts to create one.
    pub has_credentials: bool,
    pub store: Option<StoreProfile>,
    pub username: Option<String>,
    pub auto_lock_minutes: i64,
    /// Unix seconds when the stay-signed-in session ends, if one is valid.
    pub session_expires_at: Option<i64>,
    /// True when a stored session token had expired at app start.
    pub session_expired: bool,
    /// True when the desktop session is currently unlocked.
    pub unlocked: bool,
}

/// Result of a password login. The raw session token is for the desktop
/// shell's secure storage only; it is never sent to the UI.
#[derive(Debug, Clone)]
pub struct LoginResult {
    pub status: AuthStatus,
    pub session_token: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SetupResult {
    pub status: AuthStatus,
    /// Shown once to the owner; only its Argon2id hash is stored.
    pub recovery_code: String,
    /// Raw stay-signed-in token for the desktop shell's secure storage.
    /// Never serialized to the UI.
    #[serde(skip)]
    pub session_token: Option<String>,
}
