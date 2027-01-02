use bazar_domain::{
    ChargeBasis, CommissionMode, Money, PartyKind, PaymentDirection, Quantity, RecordStatus, Weight,
};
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
    #[serde(default)]
    pub commission_basis: Option<ChargeBasis>,
    #[serde(default)]
    pub commission_rate: Option<String>,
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
    #[serde(default)]
    pub commission_basis: Option<ChargeBasis>,
    #[serde(default)]
    pub commission_rate: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnitView {
    pub id: Uuid,
    pub name: String,
    pub symbol: String,
    pub active: bool,
    pub revision: i64,
    #[serde(default)]
    pub kg_per_unit: Option<String>,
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
    #[serde(default)]
    pub editing_sale_id: Option<Uuid>,
    #[serde(default)]
    pub commission_mode: Option<CommissionMode>,
    #[serde(default)]
    pub commission_override_amount: Option<String>,
    #[serde(default)]
    pub commission_override_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaleDraftLineInput {
    pub item_id: Option<Uuid>,
    pub unit_id: Option<Uuid>,
    pub quantity: String,
    pub unit_price: String,
    #[serde(default)]
    pub manual_price: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaleDraftInput {
    #[serde(default)]
    pub id: Option<Uuid>,
    pub farmer_id: Option<Uuid>,
    pub wholesaler_id: Option<Uuid>,
    pub business_date: String,
    #[serde(default)]
    pub note: String,
    #[serde(default)]
    pub manual_commission: String,
    pub lines: Vec<SaleDraftLineInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaleDraftLineView {
    pub item_id: Option<Uuid>,
    pub item_name: Option<String>,
    pub item_active: bool,
    pub unit_id: Option<Uuid>,
    pub unit_name: Option<String>,
    pub unit_active: bool,
    pub quantity: String,
    pub unit_price: String,
    pub manual_price: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaleDraftView {
    pub id: Uuid,
    pub farmer_id: Option<Uuid>,
    pub farmer_name: Option<String>,
    pub farmer_code: Option<String>,
    pub farmer_active: bool,
    pub farmer_merged: bool,
    pub wholesaler_id: Option<Uuid>,
    pub wholesaler_name: Option<String>,
    pub wholesaler_code: Option<String>,
    pub wholesaler_active: bool,
    pub wholesaler_merged: bool,
    pub business_date: String,
    pub note: String,
    pub manual_commission: String,
    pub lines: Vec<SaleDraftLineView>,
    pub total: Money,
    pub created_at: String,
    pub updated_at: String,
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
    #[serde(default)]
    pub kg_per_unit: Option<Weight>,
    #[serde(default)]
    pub total_kg: Weight,
    #[serde(default)]
    pub commission_amount: Money,
    #[serde(default)]
    pub commission_basis: Option<ChargeBasis>,
    #[serde(default)]
    pub commission_rate: Option<String>,
    #[serde(default)]
    pub commission_source: String,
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
    #[serde(default)]
    pub total_kg: Weight,
    #[serde(default)]
    pub commission_mode: CommissionMode,
    #[serde(default)]
    pub commission_basis: Option<ChargeBasis>,
    #[serde(default)]
    pub commission_rate: Option<String>,
    #[serde(default)]
    pub commission_source: String,
    #[serde(default)]
    pub commission_total: Money,
    #[serde(default)]
    pub farmer_net_total: Money,
    #[serde(default)]
    pub khajna_total: Money,
    #[serde(default)]
    pub wholesaler_total: Money,
    #[serde(default)]
    pub commission_override_amount: Option<Money>,
    #[serde(default)]
    pub commission_override_reason: Option<String>,
    #[serde(default)]
    pub khajna_basis: Option<ChargeBasis>,
    #[serde(default)]
    pub khajna_rate: Option<String>,
    #[serde(default)]
    pub khajna_recipient_name: Option<String>,
    #[serde(default)]
    pub khajna_recipient_kind: Option<String>,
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
    #[serde(default)]
    pub total_kg: Weight,
    #[serde(default)]
    pub commission_amount: Money,
    #[serde(default)]
    pub commission_basis: Option<ChargeBasis>,
    #[serde(default)]
    pub commission_rate: Option<String>,
    #[serde(default)]
    pub commission_source: String,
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
    #[serde(default)]
    pub gross_total: Option<Money>,
    #[serde(default)]
    pub commission_mode: Option<CommissionMode>,
    #[serde(default)]
    pub commission_basis: Option<ChargeBasis>,
    #[serde(default)]
    pub commission_rate: Option<String>,
    #[serde(default)]
    pub commission_source: Option<String>,
    #[serde(default)]
    pub commission_total: Option<Money>,
    #[serde(default)]
    pub farmer_net_total: Option<Money>,
    #[serde(default)]
    pub khajna_total: Option<Money>,
    #[serde(default)]
    pub wholesaler_total: Option<Money>,
    #[serde(default)]
    pub total_kg: Option<Weight>,
    #[serde(default)]
    pub khajna_recipient_name: Option<String>,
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
    #[serde(default)]
    pub total_kg: Weight,
    #[serde(default)]
    pub commission_total: Money,
    #[serde(default)]
    pub khajna_total: Money,
    #[serde(default)]
    pub expenses_total: Money,
    #[serde(default)]
    pub other_income_total: Money,
    #[serde(default)]
    pub net_profit: Money,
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
    #[serde(default)]
    pub total_kg: Weight,
    #[serde(default)]
    pub commission_total: Money,
    #[serde(default)]
    pub khajna_charged: Money,
    #[serde(default)]
    pub khajna_collected: Money,
    #[serde(default)]
    pub khajna_paid_out: Money,
    #[serde(default)]
    pub khajna_owed: Money,
    #[serde(default)]
    pub expenses_total: Money,
    #[serde(default)]
    pub other_income_total: Money,
    #[serde(default)]
    pub net_profit: Money,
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
    #[serde(default)]
    pub total_kg: Weight,
    #[serde(default)]
    pub commission_total: Money,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfileTotals {
    pub sales_total: Money,
    #[serde(default)]
    pub commission_total: Money,
    #[serde(default)]
    pub farmer_net_total: Money,
    #[serde(default)]
    pub khajna_total: Money,
    #[serde(default)]
    pub wholesaler_total: Money,
    #[serde(default)]
    pub total_kg: Weight,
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

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArotSettings {
    #[serde(default)]
    pub commission_mode: CommissionMode,
    pub commission_enabled: bool,
    pub commission_basis: ChargeBasis,
    pub commission_rate: String,
    pub khajna_enabled: bool,
    pub khajna_basis: ChargeBasis,
    pub khajna_rate: String,
    pub khajna_recipient_name: String,
    pub khajna_recipient_kind: String,
    pub revision: i64,
}
impl Default for ArotSettings {
    fn default() -> Self {
        Self {
            commission_mode: CommissionMode::PerProduct,
            commission_enabled: false,
            commission_basis: ChargeBasis::Percent,
            commission_rate: "0".to_string(),
            khajna_enabled: false,
            khajna_basis: ChargeBasis::Percent,
            khajna_rate: "0".to_string(),
            khajna_recipient_name: String::new(),
            khajna_recipient_kind: "samity".to_string(),
            revision: 1,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ItemUnitKg {
    pub item_id: Uuid,
    pub item_name: String,
    pub unit_id: Uuid,
    pub unit_name: String,
    pub kg_per_unit: String,
    pub revision: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SalePreviewLine {
    pub item_id: Uuid,
    pub unit_id: Uuid,
    pub line_total: Money,
    pub kg_per_unit: Option<Weight>,
    pub total_kg: Weight,
    pub missing_kg: bool,
    pub commission_amount: Money,
    pub commission_basis: Option<ChargeBasis>,
    pub commission_rate: Option<String>,
    pub commission_source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SalePreview {
    pub gross_total: Money,
    pub total_kg: Weight,
    pub commission_mode: CommissionMode,
    pub commission_basis: Option<ChargeBasis>,
    pub commission_rate: Option<String>,
    pub commission_source: String,
    pub commission_total: Money,
    pub farmer_net_total: Money,
    pub khajna_total: Money,
    pub wholesaler_total: Money,
    pub khajna_basis: Option<ChargeBasis>,
    pub khajna_rate: Option<String>,
    pub khajna_recipient_name: Option<String>,
    pub khajna_recipient_kind: Option<String>,
    pub lines: Vec<SalePreviewLine>,
    pub missing_kg_count: i64,
    pub can_save: bool,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OperatorEntryInput {
    pub kind: String,
    pub category: String,
    pub amount: String,
    pub business_date: String,
    pub method: String,
    pub reference: Option<String>,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OperatorEntry {
    pub id: Uuid,
    pub kind: String,
    pub category: String,
    pub amount: Money,
    pub business_date: String,
    pub method: String,
    pub reference: Option<String>,
    pub note: Option<String>,
    pub status: RecordStatus,
    pub void_reason: Option<String>,
    pub revision: i64,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub has_photo: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KhajnaPayoutInput {
    pub recipient_name: String,
    pub recipient_kind: String,
    pub amount: String,
    pub business_date: String,
    pub method: String,
    pub reference: Option<String>,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KhajnaPayout {
    pub id: Uuid,
    pub recipient_name: String,
    pub recipient_kind: String,
    pub amount: Money,
    pub business_date: String,
    pub method: String,
    pub reference: Option<String>,
    pub note: Option<String>,
    pub status: RecordStatus,
    pub void_reason: Option<String>,
    pub revision: i64,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub has_photo: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfitCategoryTotal {
    pub category: String,
    pub total: Money,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfitPartyTotal {
    pub party_id: Uuid,
    pub party_name: String,
    pub party_code: Option<String>,
    pub gross_total: Money,
    pub commission_total: Money,
    pub khajna_total: Money,
    pub total_kg: Weight,
    pub sale_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfitReport {
    pub from: String,
    pub to: String,
    pub gross_total: Money,
    pub total_kg: Weight,
    pub missing_kg_sale_count: i64,
    pub commission_income: Money,
    pub other_income: Money,
    pub expenses_total: Money,
    pub net_profit: Money,
    pub average_commission_per_kg: Option<Money>,
    pub average_profit_per_kg: Option<Money>,
    pub khajna_charged: Money,
    pub khajna_collected: Money,
    pub khajna_paid_out: Money,
    pub khajna_owed: Money,
    pub khajna_collected_not_paid: Money,
    pub expense_categories: Vec<ProfitCategoryTotal>,
    pub other_income_categories: Vec<ProfitCategoryTotal>,
    pub top_items: Vec<ItemActivity>,
    pub top_farmers: Vec<ProfitPartyTotal>,
    pub top_wholesalers: Vec<ProfitPartyTotal>,
    pub operator_entries: Vec<OperatorEntry>,
    pub khajna_payouts: Vec<KhajnaPayout>,
}

/// One business day of an item price graph. Prices are per kg when
/// `basis` is `per_kg`, otherwise per the named unit; units are
/// never mixed into one series.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PriceHistoryPoint {
    pub date: String,
    pub average_price: Money,
    pub lowest_price: Money,
    pub highest_price: Money,
    pub sale_count: i64,
    pub total_kg: Weight,
    pub quantity: String,
    pub total: Money,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PriceHistory {
    pub item_id: Uuid,
    pub item_name: String,
    pub from: String,
    pub to: String,
    /// "per_kg" or "per_unit".
    pub basis: String,
    pub unit_id: Option<Uuid>,
    pub unit_name: Option<String>,
    pub points: Vec<PriceHistoryPoint>,
    /// Sale lines in range left out because they could not be
    /// converted to the graph basis (missing kg weight, or another
    /// unit when no kg conversion exists).
    pub excluded_line_count: i64,
    /// Lines converted with today's kg setting because the sale has
    /// no saved kg snapshot (sales from before schema v11).
    pub current_conversion_line_count: i64,
}
