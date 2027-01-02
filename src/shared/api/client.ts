import { invoke } from "@tauri-apps/api/core";

export type PartyKind = "farmer" | "wholesaler";
export type PaymentDirection = "paid_to_farmer" | "received_from_wholesaler";
export type RecordStatus = "posted" | "voided";
export type ChargeBasis = "percent" | "per_kg" | "fixed";
export type CommissionMode = "per_product" | "full_sale";

export interface Page<T> {
  items: T[]; total: number; limit: number; offset: number;
}
export interface Party {
  id: string; code: string; kind: PartyKind; name: string; phone: string | null;
  address: string | null; active: boolean; merged_into_id: string | null;
  balance: string; revision: number; has_photo: boolean;
  commission_basis?: ChargeBasis | null; commission_rate?: string | null;
}
export interface PartyPhoto {
  party_id: string; mime: string; width: number; height: number;
  byte_size: number; updated_at: string; data_url: string;
}
export interface DuplicateCandidate {
  party: Party; match_type: string; last_activity: string | null;
}
export interface DuplicateCheck {
  exact: DuplicateCandidate[]; warnings: DuplicateCandidate[];
}
export interface Item {
  id: string; name: string; active: boolean; revision: number;
  commission_basis?: ChargeBasis | null; commission_rate?: string | null;
}
export interface Unit {
  id: string; name: string; symbol: string; active: boolean; revision: number;
  kg_per_unit?: string | null;
}
export interface ArotSettings {
  commission_mode?: CommissionMode;
  commission_enabled: boolean; commission_basis: ChargeBasis; commission_rate: string;
  khajna_enabled: boolean; khajna_basis: ChargeBasis; khajna_rate: string;
  khajna_recipient_name: string; khajna_recipient_kind: string; revision: number;
}
export interface ItemUnitKg {
  item_id: string; item_name: string; unit_id: string; unit_name: string;
  kg_per_unit: string; revision: number;
}
export interface SalePreviewLine {
  item_id: string; unit_id: string; line_total: string;
  kg_per_unit: string | null; total_kg: string; missing_kg: boolean;
  commission_amount: string; commission_basis: ChargeBasis | null;
  commission_rate: string | null; commission_source: string;
}
export interface SalePreview {
  gross_total: string; total_kg: string;
  commission_mode?: CommissionMode; commission_basis?: ChargeBasis | null;
  commission_rate?: string | null; commission_source?: string;
  commission_total: string;
  farmer_net_total: string; khajna_total: string; wholesaler_total: string;
  khajna_basis: ChargeBasis | null; khajna_rate: string | null;
  khajna_recipient_name: string | null; khajna_recipient_kind: string | null;
  lines: SalePreviewLine[]; missing_kg_count: number; can_save: boolean;
  warnings: string[];
}
export interface SaleDraftLineInput {
  item_id: string | null; unit_id: string | null;
  quantity: string; unit_price: string; manual_price: boolean;
}
export interface SaleDraftInput {
  id: string | null; farmer_id: string | null; wholesaler_id: string | null;
  business_date: string; note: string; manual_commission: string;
  lines: SaleDraftLineInput[];
}
export interface SaleDraftLine {
  item_id: string | null; item_name: string | null; item_active: boolean;
  unit_id: string | null; unit_name: string | null; unit_active: boolean;
  quantity: string; unit_price: string; manual_price: boolean;
}
export interface SaleDraft {
  id: string;
  farmer_id: string | null; farmer_name: string | null; farmer_code: string | null;
  farmer_active: boolean; farmer_merged: boolean;
  wholesaler_id: string | null; wholesaler_name: string | null; wholesaler_code: string | null;
  wholesaler_active: boolean; wholesaler_merged: boolean;
  business_date: string; note: string; manual_commission: string;
  lines: SaleDraftLine[]; total: string; created_at: string; updated_at: string;
}
export interface OperatorEntryInput {
  kind: string; category: string; amount: string; business_date: string;
  method: string; reference: string | null; note: string | null;
}
export interface OperatorEntry {
  id: string; kind: string; category: string; amount: string;
  business_date: string; method: string; reference: string | null;
  note: string | null; status: RecordStatus; void_reason: string | null;
  revision: number; created_at: string; updated_at: string; has_photo: boolean;
}
export interface KhajnaPayoutInput {
  recipient_name: string; recipient_kind: string; amount: string;
  business_date: string; method: string; reference: string | null; note: string | null;
}
export interface KhajnaPayout {
  id: string; recipient_name: string; recipient_kind: string; amount: string;
  business_date: string; method: string; reference: string | null;
  note: string | null; status: RecordStatus; void_reason: string | null;
  revision: number; created_at: string; updated_at: string; has_photo: boolean;
}
export interface ProfitReport {
  from: string; to: string; gross_total: string; total_kg: string;
  missing_kg_sale_count: number; commission_income: string;
  other_income: string; expenses_total: string; net_profit: string;
  average_commission_per_kg: string | null; average_profit_per_kg: string | null;
  khajna_charged: string; khajna_collected: string; khajna_paid_out: string;
  khajna_owed: string; khajna_collected_not_paid: string;
  expense_categories: Array<{ category: string; total: string; count: number }>;
  other_income_categories: Array<{ category: string; total: string; count: number }>;
  top_items: ItemActivity[];
  top_farmers: Array<{
    party_id: string; party_name: string; party_code: string | null;
    gross_total: string; commission_total: string; khajna_total: string;
    total_kg: string; sale_count: number;
  }>;
  top_wholesalers: Array<{
    party_id: string; party_name: string; party_code: string | null;
    gross_total: string; commission_total: string; khajna_total: string;
    total_kg: string; sale_count: number;
  }>;
  operator_entries: OperatorEntry[]; khajna_payouts: KhajnaPayout[];
}
export interface PriceHistoryPoint {
  date: string; average_price: string; lowest_price: string;
  highest_price: string; sale_count: number; total_kg: string;
  quantity: string; total: string;
}
export interface PriceHistory {
  item_id: string; item_name: string; from: string; to: string;
  basis: "per_kg" | "per_unit"; unit_id: string | null;
  unit_name: string | null; points: PriceHistoryPoint[];
  excluded_line_count: number; current_conversion_line_count: number;
}
export interface PriceRule {
  id: string; item_id: string; unit_id: string;
  wholesaler_id: string | null; price: string;
}
export interface SaleLine {
  id: string; item_id: string; item_name: string; unit_id: string;
  unit_name: string; quantity: string; unit_price: string; line_total: string;
  kg_per_unit?: string | null; total_kg?: string; commission_amount?: string;
  commission_basis?: ChargeBasis | null; commission_rate?: string | null;
  commission_source?: string;
}
export interface Sale {
  id: string; farmer_id: string; farmer_name: string; farmer_code: string | null;
  wholesaler_id: string; wholesaler_name: string; wholesaler_code: string | null; business_date: string; created_at: string;
  total: string; total_kg?: string;
  commission_mode?: CommissionMode; commission_basis?: ChargeBasis | null;
  commission_rate?: string | null; commission_source?: string;
  commission_total?: string;
  farmer_net_total?: string; khajna_total?: string; wholesaler_total?: string;
  commission_override_amount?: string | null;
  commission_override_reason?: string | null;
  khajna_basis?: ChargeBasis | null; khajna_rate?: string | null;
  khajna_recipient_name?: string | null; khajna_recipient_kind?: string | null;
  status: RecordStatus; revision: number;
  note: string | null; lines: SaleLine[];
  farmer_has_photo: boolean; wholesaler_has_photo: boolean;
}
export interface Payment {
  id: string; party_kind: PartyKind; party_id: string; party_name: string; party_code: string | null;
  direction: PaymentDirection; amount: string; method: string;
  reference: string | null;
  business_date: string; created_at: string; status: RecordStatus; revision: number;
  party_has_photo: boolean;
}
export interface LedgerDetailLine {
  item_name: string; quantity: string; unit_name: string; unit_price: string;
  total_kg?: string; commission_amount?: string;
  commission_basis?: ChargeBasis | null; commission_rate?: string | null;
  commission_source?: string;
}
export interface LedgerDetail {
  counterparty: string | null; lines: LedgerDetailLine[];
  method: string | null; reference: string | null; note: string | null;
  edited: boolean; cancelled: boolean;
  gross_total?: string | null;
  commission_mode?: CommissionMode | null;
  commission_basis?: ChargeBasis | null; commission_rate?: string | null;
  commission_source?: string | null; commission_total?: string | null;
  farmer_net_total?: string | null; khajna_total?: string | null;
  wholesaler_total?: string | null; total_kg?: string | null;
  khajna_recipient_name?: string | null;
}
export interface LedgerEntry {
  id: string; party_kind: PartyKind; party_id: string; source_type: string;
  source_id: string; movement_type: string; amount: string;
  business_date: string; created_at: string; reversal_of: string | null;
  running_balance: string;
  detail?: LedgerDetail | null;
}
export interface Dashboard {
  business_date: string; turnover: string; received: string; paid: string;
  farmer_payable: string; wholesaler_outstanding: string; sale_count: number;
  total_kg?: string; commission_total?: string; khajna_total?: string;
  expenses_total?: string; other_income_total?: string; net_profit?: string;
}
export interface DueFollowUpEntry {
  party_id: string; party_code: string; party_kind: PartyKind; party_name: string;
  phone: string | null; active: boolean; balance: string; due_amount: string;
  oldest_due_date: string; age_days: number;
  last_activity_date: string | null; last_payment_date: string | null; has_photo: boolean;
}
export interface DueFollowUp {
  as_of: string; farmer_due_total: string; wholesaler_due_total: string;
  farmer_due_count: number; wholesaler_due_count: number;
  farmer_advance_total: string; wholesaler_advance_total: string;
  farmer_advance_count: number; wholesaler_advance_count: number;
  entries: DueFollowUpEntry[];
}
export interface DayClose {
  business_date: string; turnover: string; received: string; paid: string;
  farmer_payable: string; wholesaler_outstanding: string;
  sale_count: number; cancelled_sale_count: number;
  farmer_payment_count: number; wholesaler_receipt_count: number;
  cancelled_payment_count: number; top_items: ItemActivity[];
  total_kg?: string; commission_total?: string; khajna_charged?: string;
  khajna_collected?: string; khajna_paid_out?: string; khajna_owed?: string;
  expenses_total?: string; other_income_total?: string; net_profit?: string;
  due_follow_up: DueFollowUp; last_backup_at: string | null;
  backup_age_days: number | null; backup_status: string;
}
export interface Diagnostics {
  database_healthy: boolean; schema_version: number;
  last_backup_at: string | null;
  app_version: string; database_path: string | null;
  market_id: string; device_id: string;
}
export interface BackupCounts {
  parties: number; items: number; sales: number; payments: number; ledger_entries: number;
  farmers: number; wholesalers: number; farmer_payments: number; wholesaler_receipts: number; party_photos: number;
  receipt_photos?: number; operator_entries?: number; khajna_payouts?: number; sale_drafts?: number;
}
export interface BackupSummary {
  counts: BackupCounts; turnover: string; received: string; paid: string;
  farmer_payable: string; wholesaler_outstanding: string;
  first_business_date: string | null; last_business_date: string | null;
}
export interface BackupPreview {
  path: string; format: string; app_version: string | null;
  schema_version: number; created_at: string | null; counts: BackupCounts;
  farmer_payable: string; wholesaler_outstanding: string; sales_total: string;
  duplicate_party_groups: number; file_sha256: string;
  summary: BackupSummary; current_summary: BackupSummary;
  store_name: string | null; has_login: boolean;
}
export interface StoreProfile {
  store_name: string; owner_name: string; phone: string | null; address: string | null;
}
export interface AuthStatus {
  setup_complete: boolean; has_credentials: boolean; store: StoreProfile | null;
  username: string | null; auto_lock_minutes: number;
  session_expires_at: number | null; session_expired: boolean;
  unlocked: boolean;
}
export interface SetupResult { status: AuthStatus; recovery_code: string }
export interface SyncConfig {
  provider: string | null; account: string | null; auto_mode: string;
  last_sync_at: string | null; last_synced_sha256: string | null;
  device_id: string; encrypt: boolean;
}
export interface RemoteBackup {
  file: { id: string; name: string; size: number; modified_at: string };
  manifest: { device_name: string; uploaded_at: string; encrypted: boolean } | null;
}
export interface BackupFileResult {
  path: string;
  manifest: { created_at: string; schema_version: number; counts: BackupCounts };
}
export interface ImportResult { safety_backup_path: string; preview: BackupPreview }
export interface AutoBackup { name: string; path: string }
export interface ItemActivity {
  item_name: string; unit_name: string; quantity: string; total: string; sale_count: number;
  total_kg?: string; commission_total?: string;
}

export interface ProfileTotals {
  sales_total: string; commission_total?: string; farmer_net_total?: string;
  khajna_total?: string; wholesaler_total?: string; total_kg?: string;
  payments_total: string; opening_total: string;
  current_balance: string; sale_count: number; payment_count: number;
  last_activity: string | null;
}
export interface ProfilePriceRule {
  item_name: string; unit_name: string; price: string; wholesaler_specific: boolean;
}
export interface PartyProfile {
  party: Party; enrolled_at: string; totals: ProfileTotals;
  sales: Sale[]; payments: Payment[]; ledger: LedgerEntry[];
  item_summary: ItemActivity[]; price_rules: ProfilePriceRule[];
  has_more_sales: boolean; has_more_payments: boolean; has_more_ledger: boolean;
  total_sales: number; total_payments: number; total_ledger: number;
}

export interface RecordSaleInput {
  farmer_id: string;
  wholesaler_id: string;
  business_date: string;
  note: string | null;
  lines: Array<{
    item_id: string;
    unit_id: string;
    quantity: string;
    unit_price: string | null;
  }>;
  editing_sale_id?: string | null;
  commission_mode?: CommissionMode | null;
  commission_override_amount?: string | null;
  commission_override_reason?: string | null;
}

export interface RecordPaymentInput {
  party_kind: PartyKind;
  party_id: string;
  direction: PaymentDirection;
  amount: string;
  method: string;
  reference: string | null;
  business_date: string;
}

function dialogLocale(): string {
  return localStorage.getItem("bazar-ledger-locale") === "bn" ? "bn" : "en";
}

function pdfPreferences() {
  return {
    locale: dialogLocale(),
    dateFormat: localStorage.getItem("bazar-ledger-date-format") ?? "d-mmm-yy",
    timeFormat: localStorage.getItem("bazar-ledger-time-format") ?? "12h",
  };
}

export function isDesktop(): boolean {
  return "__TAURI_INTERNALS__" in window;
}

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isDesktop()) {
    throw new Error("Desktop runtime required: open Bazar Ledger as the installed Tauri app to access the local database.");
  }
  return invoke<T>(command, args);
}

export const api = {
  authStatus: () => call<AuthStatus>("auth_status"),
  completeSetup: (input: {
    store_name: string; owner_name: string; phone: string | null;
    address: string | null; username: string; password: string;
  }) => call<SetupResult>("complete_setup", { input }),
  createCredentials: (username: string, password: string) =>
    call<SetupResult>("create_credentials", { username, password }),
  login: (username: string, password: string, staySignedIn: boolean) =>
    call<AuthStatus>("login", { username, password, staySignedIn }),
  lockApp: (revoke: boolean) => call<void>("lock_app", { revoke }),
  syncStatus: () => call<SyncConfig>("sync_status"),
  syncSetAuto: (autoMode: string, encrypt: boolean) =>
    call<SyncConfig>("sync_set_auto", { autoMode, encrypt }),
  syncConnectGoogle: (clientId: string, clientSecret: string) =>
    call<SyncConfig>("sync_connect_google", { clientId, clientSecret }),
  syncDisconnect: () => call<SyncConfig>("sync_disconnect"),
  syncConnectDropbox: (clientId: string, clientSecret: string) =>
    call<SyncConfig>("sync_connect_dropbox", { clientId, clientSecret }),
  syncConnectOnedrive: (clientId: string, clientSecret: string) =>
    call<SyncConfig>("sync_connect_onedrive", { clientId, clientSecret }),
  syncConnectWebdav: (url: string, username: string, password: string) =>
    call<SyncConfig>("sync_connect_webdav", { url, username, password }),
  syncUpload: (passphrase: string | null) =>
    call<{ file_name: string; uploaded_at: string; conflict: boolean; remote_device: string | null }>(
      "sync_upload", { passphrase }),
  syncListRemote: () => call<RemoteBackup[]>("sync_list_remote"),
  syncDownloadPreview: (fileId: string, fileName: string, passphrase: string | null) =>
    call<BackupPreview>("sync_download_preview", { fileId, fileName, passphrase }),
  syncDownloadConfirm: (expectedFileSha256: string | null) =>
    call<string>("sync_download_confirm", { expectedFileSha256 }),
  syncDevicesNow: () =>
    call<Array<{ applied: number; deleted: number; conflicts: number; from_device: string }>>(
      "sync_devices_now"),
  syncConflicts: () =>
    call<Array<{ id: string; entity_type: string; entity_id: string; reason: string; created_at: string }>>(
      "sync_conflicts"),
  syncResolveConflict: (conflictId: string, keepRemote: boolean) =>
    call<void>("sync_resolve_conflict", { conflictId, keepRemote }),
  resetPasswordWithRecovery: (username: string, recoveryCode: string, newPassword: string) =>
    call<SetupResult>("reset_password_with_recovery", { username, recoveryCode, newPassword }),
  changePassword: (currentPassword: string, newPassword: string) =>
    call<void>("change_password", { currentPassword, newPassword }),
  updateStoreProfile: (profile: StoreProfile) =>
    call<AuthStatus>("update_store_profile", { profile }),
  setAutoLockMinutes: (minutes: number) =>
    call<AuthStatus>("set_auto_lock_minutes", { minutes }),
  listParties: (kind: PartyKind | null, search: string) =>
    call<Party[]>("list_parties", { kind, search }),
  listPartiesPage: (
    kind: PartyKind | null,
    search: string,
    includeInactive: boolean,
    limit: number,
    offset: number,
  ) => call<Page<Party>>("list_parties_page", { kind, search, includeInactive, limit, offset }),
  createParty: (
    kind: PartyKind,
    name: string,
    phone: string,
    address: string,
    confirmDistinct = false,
    openingBalance = "",
    businessDate = "",
  ) =>
    call<Party>("create_party", {
      input: {
        kind, name, phone: phone || null, address: address || null,
        confirm_distinct: confirmDistinct,
        opening_balance: openingBalance || null,
        business_date: businessDate || null,
      },
    }),
  checkPartyDuplicates: (kind: PartyKind, name: string, phone: string, address: string) =>
    call<DuplicateCheck>("check_party_duplicates", {
      kind, name, phone: phone || null, address: address || null,
    }),
  mergeParties: (primaryId: string, duplicateId: string, reason: string) =>
    call<Party>("merge_parties", { primaryId, duplicateId, reason }),
  updateParty: (party: Party, active: boolean) =>
    call<Party>("update_party", { id: party.id, name: party.name, phone: party.phone, address: party.address, active }),
  pickPartyPhotoFile: () => call<string | null>("pick_party_photo_file", { locale: dialogLocale() }),
  setPartyPhoto: (id: string, path: string) => call<Party>("set_party_photo", { id, path }),
  removePartyPhoto: (id: string) => call<Party>("remove_party_photo", { id }),
  startWirelessPhoto: (kind: string, id: string) =>
    call<{ url: string; qr_svg: string; expires_in_seconds: number }>("start_wireless_photo", { kind, id, locale: dialogLocale() }),
  wirelessPhotoStatus: () =>
    call<{ state: string; preview_data_url: string | null }>("wireless_photo_status"),
  acceptWirelessPhoto: () => call<void>("accept_wireless_photo"),
  stopWirelessPhoto: () => call<void>("stop_wireless_photo"),
  setReceiptPhoto: (kind: string, id: string, path: string) => call<void>("set_receipt_photo_file", { kind, id, path }),
  getReceiptPhoto: (kind: string, id: string) => call<PartyPhoto | null>("get_receipt_photo", { kind, id }),
  removeReceiptPhoto: (kind: string, id: string) => call<void>("remove_receipt_photo", { kind, id }),
  getPartyPhoto: (id: string) => call<PartyPhoto | null>("get_party_photo", { id }),
  listItems: (search: string) => call<Item[]>("list_items", { search }),
  createItem: (name: string) => call<Item>("create_item", { name }),
  updateItem: (id: string, name: string, active: boolean) =>
    call<Item>("update_item", { id, name, active }),
  listUnits: () => call<Unit[]>("list_units"),
  createUnit: (name: string, symbol: string) => call<Unit>("create_unit", { name, symbol }),
  updateUnit: (id: string, name: string, symbol: string, active: boolean) =>
    call<Unit>("update_unit", { id, name, symbol, active }),
  listPriceRules: () => call<PriceRule[]>("list_price_rules"),
  deletePriceRule: (id: string) => call<void>("delete_price_rule", { id }),
  setPriceRule: (itemId: string, unitId: string, wholesalerId: string | null, price: string) =>
    call<PriceRule>("set_price_rule", { input: { item_id: itemId, unit_id: unitId, wholesaler_id: wholesalerId, price } }),
  suggestedPrice: (itemId: string, unitId: string, wholesalerId: string) =>
    call<PriceRule | null>("suggested_price", { itemId, unitId, wholesalerId }),
  setPartyCommission: (id: string, basis: ChargeBasis | null, rate: string | null) =>
    call<Party>("set_party_commission", { id, basis, rate }),
  setItemCommission: (id: string, basis: ChargeBasis | null, rate: string | null) =>
    call<Item>("set_item_commission", { id, basis, rate }),
  setUnitKg: (id: string, kgPerUnit: string | null) =>
    call<Unit>("set_unit_kg", { id, kgPerUnit }),
  arotSettings: () => call<ArotSettings>("arot_settings"),
  updateArotSettings: (settings: ArotSettings) =>
    call<ArotSettings>("update_arot_settings", { settings }),
  listItemUnitKg: () => call<ItemUnitKg[]>("list_item_unit_kg"),
  setItemUnitKg: (itemId: string, unitId: string, kgPerUnit: string) =>
    call<ItemUnitKg>("set_item_unit_kg", { itemId, unitId, kgPerUnit }),
  deleteItemUnitKg: (itemId: string, unitId: string) =>
    call<void>("delete_item_unit_kg", { itemId, unitId }),
  previewSale: (input: RecordSaleInput) => call<SalePreview>("preview_sale", { input }),
  createOperatorEntry: (input: OperatorEntryInput) =>
    call<OperatorEntry>("create_operator_entry", { input }),
  updateOperatorEntry: (id: string, input: OperatorEntryInput, reason: string) =>
    call<OperatorEntry>("update_operator_entry", { id, input, reason }),
  voidOperatorEntry: (id: string, reason: string) =>
    call<OperatorEntry>("void_operator_entry", { id, reason }),
  createKhajnaPayout: (input: KhajnaPayoutInput) =>
    call<KhajnaPayout>("create_khajna_payout", { input }),
  updateKhajnaPayout: (id: string, input: KhajnaPayoutInput, reason: string) =>
    call<KhajnaPayout>("update_khajna_payout", { id, input, reason }),
  voidKhajnaPayout: (id: string, reason: string) =>
    call<KhajnaPayout>("void_khajna_payout", { id, reason }),
  profitReport: (from: string, to: string) =>
    call<ProfitReport>("profit_report", { from, to }),
  saveSaleDraft: (input: SaleDraftInput) => call<SaleDraft>("save_sale_draft", { input }),
  listSaleDrafts: () => call<SaleDraft[]>("list_sale_drafts"),
  deleteSaleDraft: (id: string) => call<void>("delete_sale_draft", { id }),
  recordSale: (input: RecordSaleInput) => call<Sale>("record_sale", { input }),
  listSales: (
    businessDate: string | null,
    search: string,
    itemId: string | null,
    limit: number,
    offset: number,
  ) => call<Page<Sale>>("list_sales", { businessDate, search, itemId, limit, offset }),
  voidSale: (id: string, reason: string) => call<Sale>("void_sale", { id, reason }),
  editSale: (id: string, input: RecordSaleInput, reason: string) => call<Sale>("edit_sale", { id, input, reason }),
  recordPayment: (input: RecordPaymentInput) => call<Payment>("record_payment", { input }),
  listPayments: (businessDate: string | null, search: string, limit: number, offset: number) =>
    call<Page<Payment>>("list_payments", { businessDate, search, limit, offset }),
  voidPayment: (id: string, reason: string) => call<Payment>("void_payment", { id, reason }),
  editPayment: (
    id: string,
    amount: string,
    method: string,
    reference: string | null,
    businessDate: string,
    reason: string,
  ) => call<Payment>("edit_payment", { id, amount, method, reference, businessDate, reason }),
  openingBalance: (partyId: string, amount: string, businessDate: string, reference: string) =>
    call<LedgerEntry>("opening_balance", { partyId, amount, businessDate, reference }),
  partyLedger: (partyId: string) => call<LedgerEntry[]>("party_ledger", { partyId }),
  partyLedgerPage: (partyId: string, limit: number, offset: number) =>
    call<Page<LedgerEntry>>("party_ledger_page", { partyId, limit, offset }),
  partyProfile: (
    partyId: string,
    from: string | null,
    to: string | null,
    search: string,
    limit: number,
    offset: number,
  ) => call<PartyProfile>("party_profile", { partyId, from, to, search, limit, offset }),
  dashboard: (businessDate: string) => call<Dashboard>("dashboard", { businessDate }),
  dueFollowUp: (asOf: string) => call<DueFollowUp>("due_follow_up", { asOf }),
  dayClose: (businessDate: string) => call<DayClose>("day_close", { businessDate }),
  itemActivity: (from: string, to: string) => call<ItemActivity[]>("item_activity", { from, to }),
  priceHistory: (itemId: string, from: string, to: string) =>
    call<PriceHistory>("price_history", { itemId, from, to }),
  diagnostics: () => call<Diagnostics>("diagnostics"),
  backupToFile: () => call<BackupFileResult | null>("backup_to_file", { locale: dialogLocale() }),
  previewImportFile: () => call<BackupPreview | null>("preview_import_file", { locale: dialogLocale() }),
  importBackupFile: (path: string, expectedFileSha256: string) =>
    call<ImportResult>("import_backup_file", { path, expectedFileSha256 }),
  listAutoBackups: () => call<AutoBackup[]>("list_auto_backups"),
  previewAutoBackup: (name: string) =>
    call<BackupPreview>("preview_auto_backup", { name }),
  restoreAutoBackup: (name: string, expectedFileSha256: string) =>
    call<string>("restore_auto_backup", { name, expectedFileSha256 }),
  exportCsv: (from: string, to: string) =>
    call<string | null>("export_sales_csv", { from, to, locale: dialogLocale() }),
  openFile: (path: string) => call<void>("open_file", { path }),
  exportDailyPdf: (date: string) =>
    call<string | null>("export_daily_summary_pdf", { date, ...pdfPreferences() }),
  exportPartyLedgerPdf: (partyId: string) =>
    call<string | null>("export_party_ledger_pdf", { partyId, ...pdfPreferences() }),
};
