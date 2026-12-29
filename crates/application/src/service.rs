use crate::ports::Store;
use crate::{
    AppError, AuthStatus, CreateParty, Dashboard, DayClose, Diagnostics, DueFollowUp,
    DuplicateCheck, ItemActivity, ItemView, LedgerEntryView, Page, PartyProfile, PartyView,
    PaymentView, PriceRuleView, RecordPayment, RecordSale, SaleView, SetPriceRule, SetupInput,
    SetupResult, StoreProfile, UnitView,
};
use bazar_domain::{resolve_price, Money, Party, PartyKind, Payment, Quantity, Sale, SaleLine};
use std::sync::Arc;
use uuid::Uuid;

pub struct LedgerService {
    store: Arc<dyn Store>,
}

impl LedgerService {
    pub fn new(store: Arc<dyn Store>) -> Self {
        Self { store }
    }

    pub fn check_party_duplicates(
        &self,
        kind: PartyKind,
        name: &str,
        phone: Option<&str>,
        address: Option<&str>,
    ) -> Result<DuplicateCheck, AppError> {
        self.store
            .check_party_duplicates(kind, name.trim(), phone, address, None)
    }

    pub fn create_party(&self, input: CreateParty) -> Result<PartyView, AppError> {
        let mut party = Party::new(input.kind, &input.name)?;
        party.phone = bazar_domain::validate_phone(input.phone.as_deref())?;
        party.address = clean_optional(input.address.clone());
        let check = self.store.check_party_duplicates(
            input.kind,
            &party.name,
            party.phone.as_deref(),
            party.address.as_deref(),
            None,
        )?;
        if let Some(exact) = check.exact.first() {
            return Err(AppError::Conflict(format!(
                "{} {} is already enrolled with this name and phone; use the existing party instead of enrolling again",
                exact.party.code, exact.party.name
            )));
        }
        if !check.warnings.is_empty() && !input.confirm_distinct {
            let names = check
                .warnings
                .iter()
                .map(|candidate| format!("{} {}", candidate.party.code, candidate.party.name))
                .collect::<Vec<_>>()
                .join(", ");
            return Err(AppError::Conflict(format!(
                "possible duplicate of {names}; review the match or confirm this is a different person"
            )));
        }
        let distinguisher_differs = check.warnings.iter().all(|candidate| {
            let phone_differs = match (&party.phone, &candidate.party.phone) {
                (Some(phone), Some(existing)) => {
                    bazar_domain::normalize_phone(Some(phone))
                        != bazar_domain::normalize_phone(Some(existing))
                }
                (Some(_), None) => true,
                _ => false,
            };
            let address_differs = match (&party.address, &candidate.party.address) {
                (Some(address), Some(existing)) => {
                    bazar_domain::normalize_party_name(address)
                        != bazar_domain::normalize_party_name(existing)
                }
                (Some(_), None) => true,
                _ => false,
            };
            phone_differs || address_differs
        });
        if input.confirm_distinct
            && check
                .warnings
                .iter()
                .any(|candidate| candidate.match_type == "same_name")
            && !distinguisher_differs
        {
            return Err(AppError::Validation(
                "a different person with the same name needs a phone number or village/address to tell them apart"
                    .to_string(),
            ));
        }
        let opening = match input
            .opening_balance
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        {
            Some(amount) => {
                let amount = Money::parse(amount)?;
                if amount.is_negative() {
                    return Err(AppError::Validation(
                        "opening balance must be 0 or more".to_string(),
                    ));
                }
                if amount == Money::zero() {
                    return Err(AppError::Validation(
                        "opening balance must not be zero; leave it blank if there is no opening balance"
                            .to_string(),
                    ));
                } else {
                    let date = input
                        .business_date
                        .clone()
                        .unwrap_or_else(|| chrono::Utc::now().format("%Y-%m-%d").to_string());
                    validate_date(&date)?;
                    Some((amount, date))
                }
            }
            None => None,
        };
        self.store.enroll_party(party, opening)
    }

    pub fn merge_parties(
        &self,
        primary_id: Uuid,
        duplicate_id: Uuid,
        reason: &str,
    ) -> Result<PartyView, AppError> {
        require_reason(reason)?;
        if primary_id == duplicate_id {
            return Err(AppError::Validation(
                "a party cannot be merged into itself".to_string(),
            ));
        }
        self.store
            .merge_parties(primary_id, duplicate_id, reason.trim())
    }

    pub fn update_party(
        &self,
        id: Uuid,
        name: &str,
        phone: Option<String>,
        address: Option<String>,
        active: bool,
    ) -> Result<PartyView, AppError> {
        if name.trim().is_empty() {
            return Err(bazar_domain::DomainError::EmptyName.into());
        }
        let existing = self.store.get_party(id)?;
        if existing.merged_into_id.is_some() {
            return Err(AppError::Conflict(
                "this party was merged into another party and can no longer be edited or reactivated"
                    .to_string(),
            ));
        }
        let phone = bazar_domain::validate_phone(phone.as_deref())?;
        let address = clean_optional(address);
        let check = self.store.check_party_duplicates(
            existing.kind,
            name.trim(),
            phone.as_deref(),
            address.as_deref(),
            Some(id),
        )?;
        if let Some(exact) = check.exact.first() {
            return Err(AppError::Conflict(format!(
                "{} {} is already enrolled with this name and phone",
                exact.party.code, exact.party.name
            )));
        }
        self.store
            .update_party(id, name.trim(), phone, address, active)
    }

    pub fn get_party(&self, id: Uuid) -> Result<PartyView, AppError> {
        self.store.get_party(id)
    }

    pub fn set_party_photo(&self, id: Uuid, bytes: &[u8]) -> Result<PartyView, AppError> {
        self.store.set_party_photo(id, bytes)
    }

    pub fn remove_party_photo(&self, id: Uuid) -> Result<PartyView, AppError> {
        self.store.remove_party_photo(id)
    }

    pub fn get_party_photo(&self, id: Uuid) -> Result<Option<crate::PartyPhoto>, AppError> {
        self.store.get_party_photo(id)
    }

    pub fn set_receipt_photo(&self, kind: &str, id: Uuid, bytes: &[u8]) -> Result<(), AppError> {
        self.store.set_receipt_photo(kind, id, bytes)
    }

    pub fn get_receipt_photo(
        &self,
        kind: &str,
        id: Uuid,
    ) -> Result<Option<crate::PartyPhoto>, AppError> {
        self.store.get_receipt_photo(kind, id)
    }

    pub fn remove_receipt_photo(&self, kind: &str, id: Uuid) -> Result<(), AppError> {
        self.store.remove_receipt_photo(kind, id)
    }

    pub fn list_parties(
        &self,
        kind: Option<PartyKind>,
        search: &str,
    ) -> Result<Vec<PartyView>, AppError> {
        self.store.list_parties(kind, search.trim())
    }

    pub fn list_parties_page(
        &self,
        kind: Option<PartyKind>,
        search: &str,
        include_inactive: bool,
        limit: i64,
        offset: i64,
    ) -> Result<Page<PartyView>, AppError> {
        self.store.list_parties_page(
            kind,
            search.trim(),
            include_inactive,
            limit.clamp(1, 500),
            offset.max(0),
        )
    }

    pub fn create_item(&self, name: &str) -> Result<ItemView, AppError> {
        if name.trim().is_empty() {
            return Err(bazar_domain::DomainError::EmptyName.into());
        }
        self.store.create_item(name.trim())
    }

    pub fn update_item(&self, id: Uuid, name: &str, active: bool) -> Result<ItemView, AppError> {
        if name.trim().is_empty() {
            return Err(bazar_domain::DomainError::EmptyName.into());
        }
        self.store.update_item(id, name.trim(), active)
    }

    pub fn list_items(&self, search: &str) -> Result<Vec<ItemView>, AppError> {
        self.store.list_items(search.trim())
    }

    pub fn create_unit(&self, name: &str, symbol: &str) -> Result<UnitView, AppError> {
        if name.trim().is_empty() {
            return Err(bazar_domain::DomainError::EmptyName.into());
        }
        let symbol = if symbol.trim().is_empty() {
            name.trim()
        } else {
            symbol.trim()
        };
        self.store.create_unit(name.trim(), symbol)
    }

    pub fn update_unit(
        &self,
        id: Uuid,
        name: &str,
        symbol: &str,
        active: bool,
    ) -> Result<UnitView, AppError> {
        if name.trim().is_empty() {
            return Err(bazar_domain::DomainError::EmptyName.into());
        }
        let symbol = if symbol.trim().is_empty() {
            name.trim()
        } else {
            symbol.trim()
        };
        self.store.update_unit(id, name.trim(), symbol, active)
    }

    pub fn list_units(&self) -> Result<Vec<UnitView>, AppError> {
        self.store.list_units()
    }

    pub fn set_price_rule(&self, input: SetPriceRule) -> Result<PriceRuleView, AppError> {
        let price = Money::positive(&input.price)?;
        let item = self
            .store
            .list_items("")?
            .into_iter()
            .find(|item| item.id == input.item_id)
            .ok_or_else(|| AppError::NotFound(format!("item {}", input.item_id)))?;
        if !item.active {
            return Err(AppError::Validation(format!(
                "item {} is inactive",
                item.name
            )));
        }
        let unit = self
            .store
            .list_units()?
            .into_iter()
            .find(|unit| unit.id == input.unit_id)
            .ok_or_else(|| AppError::NotFound(format!("unit {}", input.unit_id)))?;
        if !unit.active {
            return Err(AppError::Validation(format!(
                "unit {} is inactive",
                unit.name
            )));
        }
        if let Some(wholesaler_id) = input.wholesaler_id {
            let wholesaler = self.store.get_party(wholesaler_id)?;
            if wholesaler.kind != PartyKind::Wholesaler {
                return Err(AppError::Validation(
                    "price rule party must be a wholesaler".to_string(),
                ));
            }
            if !wholesaler.active || wholesaler.merged_into_id.is_some() {
                return Err(AppError::Validation(format!(
                    "wholesaler {} is inactive",
                    wholesaler.name
                )));
            }
        }
        self.store
            .set_price_rule(input.item_id, input.unit_id, input.wholesaler_id, price)
    }

    pub fn list_price_rules(&self) -> Result<Vec<PriceRuleView>, AppError> {
        self.store.list_price_rules()
    }

    pub fn delete_price_rule(&self, id: Uuid) -> Result<(), AppError> {
        self.store.delete_price_rule(id)
    }

    pub fn suggested_price(
        &self,
        item_id: Uuid,
        unit_id: Uuid,
        wholesaler_id: Uuid,
    ) -> Result<Option<PriceRuleView>, AppError> {
        let rules = self.store.list_price_rules()?;
        Ok(rules
            .iter()
            .find(|rule| {
                rule.item_id == item_id
                    && rule.unit_id == unit_id
                    && rule.wholesaler_id == Some(wholesaler_id)
            })
            .or_else(|| {
                rules.iter().find(|rule| {
                    rule.item_id == item_id
                        && rule.unit_id == unit_id
                        && rule.wholesaler_id.is_none()
                })
            })
            .cloned())
    }

    pub fn record_sale(&self, input: RecordSale) -> Result<SaleView, AppError> {
        let business_date = input.business_date.clone();
        let note = clean_optional(input.note.clone());
        let sale = self.build_sale(&input)?;
        self.store.post_sale(sale, &business_date, note)
    }

    pub fn edit_sale(
        &self,
        id: Uuid,
        input: RecordSale,
        reason: &str,
    ) -> Result<SaleView, AppError> {
        require_reason(reason)?;
        let business_date = input.business_date.clone();
        let note = clean_optional(input.note.clone());
        let mut sale = self.build_sale(&input)?;
        sale.id = id;
        self.store
            .edit_sale(sale, &business_date, note, reason.trim())
    }

    fn build_sale(&self, input: &RecordSale) -> Result<Sale, AppError> {
        validate_date(&input.business_date)?;
        let farmer = self.store.get_party(input.farmer_id)?;
        let wholesaler = self.store.get_party(input.wholesaler_id)?;
        if farmer.kind != PartyKind::Farmer || wholesaler.kind != PartyKind::Wholesaler {
            return Err(AppError::Validation(
                "sale requires a farmer and a wholesaler".to_string(),
            ));
        }
        for party in [&farmer, &wholesaler] {
            if !party.active || party.merged_into_id.is_some() {
                return Err(AppError::Validation(format!(
                    "{} is inactive and cannot be used in a new sale",
                    party.name
                )));
            }
        }
        let items = self.store.list_items("")?;
        let units = self.store.list_units()?;
        for line in &input.lines {
            let item = items
                .iter()
                .find(|item| item.id == line.item_id)
                .ok_or_else(|| AppError::NotFound(format!("item {}", line.item_id)))?;
            if !item.active {
                return Err(AppError::Validation(format!(
                    "item {} is inactive",
                    item.name
                )));
            }
            let unit = units
                .iter()
                .find(|unit| unit.id == line.unit_id)
                .ok_or_else(|| AppError::NotFound(format!("unit {}", line.unit_id)))?;
            if !unit.active {
                return Err(AppError::Validation(format!(
                    "unit {} is inactive",
                    unit.name
                )));
            }
        }
        let rules = self.store.price_rules()?;
        let mut lines = Vec::with_capacity(input.lines.len());
        for line in &input.lines {
            let manual = match &line.unit_price {
                Some(value) if !value.trim().is_empty() => Some(Money::positive(value)?),
                _ => None,
            };
            let resolved = resolve_price(
                &rules,
                line.item_id,
                line.unit_id,
                input.wholesaler_id,
                manual,
            )
            .ok_or_else(|| AppError::Validation("no price rule and no manual price".to_string()))?;
            lines.push(SaleLine::new(
                line.item_id,
                &self.store.item_name(line.item_id)?,
                line.unit_id,
                &self.store.unit_name(line.unit_id)?,
                Quantity::parse(&line.quantity)?,
                resolved.price,
            )?);
        }
        Ok(Sale::new(input.farmer_id, input.wholesaler_id, lines)?)
    }

    pub fn list_sales(
        &self,
        business_date: Option<&str>,
        search: &str,
        item_id: Option<Uuid>,
        limit: i64,
        offset: i64,
    ) -> Result<Page<SaleView>, AppError> {
        if let Some(date) = business_date {
            validate_date(date)?;
        }
        self.store.list_sales(
            business_date,
            search.trim(),
            item_id,
            limit.clamp(1, 100_000),
            offset.max(0),
        )
    }

    pub fn void_sale(&self, id: Uuid, reason: &str) -> Result<SaleView, AppError> {
        require_reason(reason)?;
        self.store.void_sale(id, reason.trim())
    }

    pub fn record_payment(&self, input: RecordPayment) -> Result<PaymentView, AppError> {
        validate_date(&input.business_date)?;
        let party = self.store.get_party(input.party_id)?;
        if party.kind != input.party_kind {
            return Err(AppError::Validation("party kind mismatch".to_string()));
        }
        if party.merged_into_id.is_some() {
            return Err(AppError::Validation(format!(
                "{} was merged into another party; record the payment on the surviving party",
                party.name
            )));
        }
        let mut payment = Payment::new(
            input.party_kind,
            input.party_id,
            input.direction,
            Money::positive(&input.amount)?,
            &input.method,
        )?;
        payment.reference = clean_optional(input.reference);
        self.store.post_payment(payment, &input.business_date)
    }

    pub fn list_payments(
        &self,
        business_date: Option<&str>,
        search: &str,
        limit: i64,
        offset: i64,
    ) -> Result<Page<PaymentView>, AppError> {
        if let Some(date) = business_date {
            validate_date(date)?;
        }
        self.store.list_payments(
            business_date,
            search.trim(),
            limit.clamp(1, 100_000),
            offset.max(0),
        )
    }

    pub fn void_payment(&self, id: Uuid, reason: &str) -> Result<PaymentView, AppError> {
        require_reason(reason)?;
        self.store.void_payment(id, reason.trim())
    }

    pub fn edit_payment(
        &self,
        id: Uuid,
        amount: &str,
        method: &str,
        reference: Option<String>,
        business_date: &str,
        reason: &str,
    ) -> Result<PaymentView, AppError> {
        require_reason(reason)?;
        validate_date(business_date)?;
        self.store.edit_payment(
            id,
            Money::positive(amount)?,
            method.trim(),
            clean_optional(reference),
            business_date,
            reason.trim(),
        )
    }

    pub fn opening_balance(
        &self,
        party_id: Uuid,
        amount: &str,
        business_date: &str,
        reference: &str,
    ) -> Result<LedgerEntryView, AppError> {
        validate_date(business_date)?;
        let party = self.store.get_party(party_id)?;
        if party.merged_into_id.is_some() {
            return Err(AppError::Validation(format!(
                "{} was merged into another party; use the surviving party",
                party.name
            )));
        }
        let amount = Money::parse(amount)?;
        if amount.is_negative() {
            return Err(AppError::Validation(
                "opening balance must be 0 or more".to_string(),
            ));
        }
        if amount == Money::zero() {
            return Err(AppError::Validation(
                "opening balance must not be zero".to_string(),
            ));
        }
        self.store.opening_balance(
            party.kind,
            party_id,
            amount,
            business_date,
            reference.trim(),
        )
    }

    pub fn party_ledger(&self, party_id: Uuid) -> Result<Vec<LedgerEntryView>, AppError> {
        self.store.party_ledger(party_id)
    }

    pub fn party_ledger_page(
        &self,
        party_id: Uuid,
        limit: i64,
        offset: i64,
    ) -> Result<Page<LedgerEntryView>, AppError> {
        self.store
            .party_ledger_page(party_id, limit.clamp(1, 500), offset.max(0))
    }

    pub fn party_profile(
        &self,
        party_id: Uuid,
        from: Option<&str>,
        to: Option<&str>,
        search: &str,
        limit: i64,
        offset: i64,
    ) -> Result<PartyProfile, AppError> {
        if let Some(from) = from {
            validate_date(from)?;
        }
        if let Some(to) = to {
            validate_date(to)?;
        }
        if let (Some(from), Some(to)) = (from, to) {
            validate_range(from, to)?;
        }
        self.store.party_profile(
            party_id,
            from,
            to,
            search.trim(),
            limit.clamp(1, 10_000),
            offset.max(0),
        )
    }

    pub fn dashboard(&self, business_date: &str) -> Result<Dashboard, AppError> {
        validate_date(business_date)?;
        self.store.dashboard(business_date)
    }

    pub fn due_follow_up(&self, as_of: &str) -> Result<DueFollowUp, AppError> {
        validate_date(as_of)?;
        self.store.due_follow_up(as_of)
    }

    pub fn day_close(&self, business_date: &str) -> Result<DayClose, AppError> {
        validate_date(business_date)?;
        self.store.day_close(business_date)
    }

    pub fn item_activity(&self, from: &str, to: &str) -> Result<Vec<ItemActivity>, AppError> {
        validate_date(from)?;
        validate_date(to)?;
        validate_range(from, to)?;
        self.store.item_activity(from, to)
    }

    pub fn diagnostics(&self) -> Result<Diagnostics, AppError> {
        self.store.diagnostics()
    }

    pub fn export_sales_csv(&self, from: &str, to: &str) -> Result<String, AppError> {
        validate_date(from)?;
        validate_date(to)?;
        validate_range(from, to)?;
        self.store.export_sales_csv(from, to)
    }
    pub fn auth_status(&self) -> Result<AuthStatus, AppError> {
        self.store.auth_status()
    }
    pub fn complete_setup(&self, input: SetupInput) -> Result<SetupResult, AppError> {
        self.store.complete_setup(input)
    }
    pub fn create_credentials(
        &self,
        username: &str,
        password: &str,
    ) -> Result<SetupResult, AppError> {
        self.store.create_credentials(username, password)
    }
    pub fn login(
        &self,
        username: &str,
        password: &str,
        stay_signed_in: bool,
    ) -> Result<crate::LoginResult, AppError> {
        self.store.login(username, password, stay_signed_in)
    }
    pub fn resume_session(&self, token: &str) -> Result<Option<AuthStatus>, AppError> {
        self.store.resume_session(token)
    }
    pub fn revoke_session(&self, token: &str) -> Result<(), AppError> {
        self.store.revoke_session(token)
    }
    pub fn revoke_all_sessions(&self) -> Result<(), AppError> {
        self.store.revoke_all_sessions()
    }
    pub fn reset_password_with_recovery(
        &self,
        username: &str,
        recovery_code: &str,
        new_password: &str,
    ) -> Result<SetupResult, AppError> {
        self.store
            .reset_password_with_recovery(username, recovery_code, new_password)
    }
    pub fn change_password(&self, current: &str, new: &str) -> Result<(), AppError> {
        self.store.change_password(current, new)
    }
    pub fn update_store_profile(&self, profile: StoreProfile) -> Result<AuthStatus, AppError> {
        self.store.update_store_profile(profile)
    }
    pub fn set_auto_lock_minutes(&self, minutes: i64) -> Result<AuthStatus, AppError> {
        self.store.set_auto_lock_minutes(minutes)
    }
}

fn validate_date(value: &str) -> Result<(), AppError> {
    let parsed = chrono::NaiveDate::parse_from_str(value, "%Y-%m-%d")
        .map_err(|_| AppError::Validation(format!("invalid business date: {value}")))?;
    if parsed.format("%Y-%m-%d").to_string() != value {
        return Err(AppError::Validation(format!(
            "invalid business date: {value}"
        )));
    }
    Ok(())
}

fn validate_range(from: &str, to: &str) -> Result<(), AppError> {
    if from > to {
        return Err(AppError::Validation(
            "from date must not be after to date".to_string(),
        ));
    }
    Ok(())
}

fn require_reason(reason: &str) -> Result<(), AppError> {
    if reason.trim().is_empty() {
        return Err(AppError::Validation(
            "a reason is required so the audit history stays clear".to_string(),
        ));
    }
    Ok(())
}

fn clean_optional(value: Option<String>) -> Option<String> {
    value
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}
