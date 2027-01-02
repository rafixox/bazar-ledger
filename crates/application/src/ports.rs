use crate::{
    AppError, ArotSettings, AuthStatus, Dashboard, DayClose, Diagnostics, DueFollowUp,
    DuplicateCheck, ItemActivity, ItemUnitKg, ItemView, KhajnaPayout, KhajnaPayoutInput,
    LedgerEntryView, LoginResult, OperatorEntry, OperatorEntryInput, Page, PartyPhoto,
    PartyProfile, PartyView, PaymentView, PriceHistory, PriceRuleView, ProfitReport,
    SaleDraftInput, SaleDraftView, SaleView, SetupInput, SetupResult, StoreProfile, UnitView,
};
use bazar_domain::{ChargeBasis, Money, Party, PartyKind, Payment, PriceRule, Sale, Weight};
use uuid::Uuid;

pub trait Store: Send + Sync {
    fn enroll_party(
        &self,
        party: Party,
        opening_balance: Option<(Money, String)>,
    ) -> Result<PartyView, AppError>;
    fn check_party_duplicates(
        &self,
        kind: PartyKind,
        name: &str,
        phone: Option<&str>,
        address: Option<&str>,
        exclude_id: Option<Uuid>,
    ) -> Result<DuplicateCheck, AppError>;
    fn merge_parties(
        &self,
        primary_id: Uuid,
        duplicate_id: Uuid,
        reason: &str,
    ) -> Result<PartyView, AppError>;
    fn update_party(
        &self,
        id: Uuid,
        name: &str,
        phone: Option<String>,
        address: Option<String>,
        active: bool,
    ) -> Result<PartyView, AppError>;
    fn set_party_commission(
        &self,
        id: Uuid,
        basis: Option<ChargeBasis>,
        rate: Option<String>,
    ) -> Result<PartyView, AppError>;
    fn list_parties(
        &self,
        kind: Option<PartyKind>,
        search: &str,
    ) -> Result<Vec<PartyView>, AppError>;
    fn list_parties_page(
        &self,
        kind: Option<PartyKind>,
        search: &str,
        include_inactive: bool,
        limit: i64,
        offset: i64,
    ) -> Result<Page<PartyView>, AppError>;
    fn get_party(&self, id: Uuid) -> Result<PartyView, AppError>;
    fn set_party_photo(&self, id: Uuid, bytes: &[u8]) -> Result<PartyView, AppError>;
    fn remove_party_photo(&self, id: Uuid) -> Result<PartyView, AppError>;
    fn get_party_photo(&self, id: Uuid) -> Result<Option<PartyPhoto>, AppError>;
    fn set_receipt_photo(&self, kind: &str, id: Uuid, bytes: &[u8]) -> Result<(), AppError>;
    fn get_receipt_photo(&self, kind: &str, id: Uuid) -> Result<Option<PartyPhoto>, AppError>;
    fn remove_receipt_photo(&self, kind: &str, id: Uuid) -> Result<(), AppError>;
    fn create_item(&self, name: &str) -> Result<ItemView, AppError>;
    fn update_item(&self, id: Uuid, name: &str, active: bool) -> Result<ItemView, AppError>;
    fn set_item_commission(
        &self,
        id: Uuid,
        basis: Option<ChargeBasis>,
        rate: Option<String>,
    ) -> Result<ItemView, AppError>;
    fn list_items(&self, search: &str) -> Result<Vec<ItemView>, AppError>;
    fn create_unit(&self, name: &str, symbol: &str) -> Result<UnitView, AppError>;
    fn update_unit(
        &self,
        id: Uuid,
        name: &str,
        symbol: &str,
        active: bool,
    ) -> Result<UnitView, AppError>;
    fn list_units(&self) -> Result<Vec<UnitView>, AppError>;
    fn set_unit_kg(&self, id: Uuid, kg_per_unit: Option<Weight>) -> Result<UnitView, AppError>;
    fn arot_settings(&self) -> Result<ArotSettings, AppError>;
    fn update_arot_settings(&self, settings: ArotSettings) -> Result<ArotSettings, AppError>;
    fn list_item_unit_kg(&self) -> Result<Vec<ItemUnitKg>, AppError>;
    fn set_item_unit_kg(
        &self,
        item_id: Uuid,
        unit_id: Uuid,
        kg_per_unit: Weight,
    ) -> Result<ItemUnitKg, AppError>;
    fn delete_item_unit_kg(&self, item_id: Uuid, unit_id: Uuid) -> Result<(), AppError>;
    fn create_operator_entry(
        &self,
        input: OperatorEntryInput,
        amount: Money,
    ) -> Result<OperatorEntry, AppError>;
    fn update_operator_entry(
        &self,
        id: Uuid,
        input: OperatorEntryInput,
        amount: Money,
        reason: &str,
    ) -> Result<OperatorEntry, AppError>;
    fn void_operator_entry(&self, id: Uuid, reason: &str) -> Result<OperatorEntry, AppError>;
    fn list_operator_entries(&self, from: &str, to: &str) -> Result<Vec<OperatorEntry>, AppError>;
    fn create_khajna_payout(
        &self,
        input: KhajnaPayoutInput,
        amount: Money,
    ) -> Result<KhajnaPayout, AppError>;
    fn update_khajna_payout(
        &self,
        id: Uuid,
        input: KhajnaPayoutInput,
        amount: Money,
        reason: &str,
    ) -> Result<KhajnaPayout, AppError>;
    fn void_khajna_payout(&self, id: Uuid, reason: &str) -> Result<KhajnaPayout, AppError>;
    fn list_khajna_payouts(&self, from: &str, to: &str) -> Result<Vec<KhajnaPayout>, AppError>;
    fn profit_report(&self, from: &str, to: &str) -> Result<ProfitReport, AppError>;
    fn set_price_rule(
        &self,
        item_id: Uuid,
        unit_id: Uuid,
        wholesaler_id: Option<Uuid>,
        price: Money,
    ) -> Result<PriceRuleView, AppError>;
    fn list_price_rules(&self) -> Result<Vec<PriceRuleView>, AppError>;
    fn delete_price_rule(&self, id: Uuid) -> Result<(), AppError>;
    fn price_rules(&self) -> Result<Vec<PriceRule>, AppError>;
    fn item_name(&self, id: Uuid) -> Result<String, AppError>;
    fn unit_name(&self, id: Uuid) -> Result<String, AppError>;
    fn get_sale(&self, id: Uuid) -> Result<SaleView, AppError>;
    fn save_sale_draft(&self, input: SaleDraftInput) -> Result<SaleDraftView, AppError>;
    fn list_sale_drafts(&self) -> Result<Vec<SaleDraftView>, AppError>;
    fn delete_sale_draft(&self, id: Uuid) -> Result<(), AppError>;
    fn post_sale(
        &self,
        sale: Sale,
        business_date: &str,
        note: Option<String>,
    ) -> Result<SaleView, AppError>;
    fn list_sales(
        &self,
        business_date: Option<&str>,
        search: &str,
        item_id: Option<Uuid>,
        limit: i64,
        offset: i64,
    ) -> Result<Page<SaleView>, AppError>;
    fn void_sale(&self, id: Uuid, reason: &str) -> Result<SaleView, AppError>;
    fn edit_sale(
        &self,
        sale: Sale,
        business_date: &str,
        note: Option<String>,
        reason: &str,
    ) -> Result<SaleView, AppError>;
    fn post_payment(&self, payment: Payment, business_date: &str) -> Result<PaymentView, AppError>;
    fn list_payments(
        &self,
        business_date: Option<&str>,
        search: &str,
        limit: i64,
        offset: i64,
    ) -> Result<Page<PaymentView>, AppError>;
    fn void_payment(&self, id: Uuid, reason: &str) -> Result<PaymentView, AppError>;
    fn edit_payment(
        &self,
        id: Uuid,
        amount: Money,
        method: &str,
        reference: Option<String>,
        business_date: &str,
        reason: &str,
    ) -> Result<PaymentView, AppError>;
    fn opening_balance(
        &self,
        party_kind: PartyKind,
        party_id: Uuid,
        amount: Money,
        business_date: &str,
        reference: &str,
    ) -> Result<LedgerEntryView, AppError>;
    fn party_ledger(&self, party_id: Uuid) -> Result<Vec<LedgerEntryView>, AppError>;
    fn party_ledger_page(
        &self,
        party_id: Uuid,
        limit: i64,
        offset: i64,
    ) -> Result<Page<LedgerEntryView>, AppError>;
    fn party_profile(
        &self,
        party_id: Uuid,
        from: Option<&str>,
        to: Option<&str>,
        search: &str,
        limit: i64,
        offset: i64,
    ) -> Result<PartyProfile, AppError>;
    fn dashboard(&self, business_date: &str) -> Result<Dashboard, AppError>;
    fn due_follow_up(&self, as_of: &str) -> Result<DueFollowUp, AppError>;
    fn day_close(&self, business_date: &str) -> Result<DayClose, AppError>;
    fn item_activity(&self, from: &str, to: &str) -> Result<Vec<ItemActivity>, AppError>;
    fn price_history(&self, item_id: Uuid, from: &str, to: &str) -> Result<PriceHistory, AppError>;
    fn auth_status(&self) -> Result<AuthStatus, AppError>;
    fn complete_setup(&self, input: SetupInput) -> Result<SetupResult, AppError>;
    fn create_credentials(&self, username: &str, password: &str) -> Result<SetupResult, AppError>;
    fn login(
        &self,
        username: &str,
        password: &str,
        stay_signed_in: bool,
    ) -> Result<LoginResult, AppError>;
    fn resume_session(&self, token: &str) -> Result<Option<AuthStatus>, AppError>;
    fn revoke_session(&self, token: &str) -> Result<(), AppError>;
    fn revoke_all_sessions(&self) -> Result<(), AppError>;
    fn reset_password_with_recovery(
        &self,
        username: &str,
        recovery_code: &str,
        new_password: &str,
    ) -> Result<SetupResult, AppError>;
    fn change_password(&self, current_password: &str, new_password: &str) -> Result<(), AppError>;
    fn update_store_profile(&self, profile: StoreProfile) -> Result<AuthStatus, AppError>;
    fn set_auto_lock_minutes(&self, minutes: i64) -> Result<AuthStatus, AppError>;
    fn diagnostics(&self) -> Result<Diagnostics, AppError>;
    fn export_sales_csv(&self, from: &str, to: &str) -> Result<String, AppError>;
}
