use crate::ports::Store;
use crate::{
    AppError, ArotSettings, AuthStatus, CreateParty, Dashboard, DayClose, Diagnostics, DueFollowUp,
    DuplicateCheck, ItemActivity, ItemUnitKg, ItemView, KhajnaPayout, KhajnaPayoutInput,
    LedgerEntryView, OperatorEntry, OperatorEntryInput, Page, PartyProfile, PartyView, PaymentView,
    PriceHistory, PriceRuleView, ProfitReport, RecordPayment, RecordSale, SaleDraftInput,
    SaleDraftView, SalePreview, SalePreviewLine, SaleView, SetPriceRule, SetupInput, SetupResult,
    StoreProfile, UnitView,
};
use bazar_domain::{
    resolve_price, ChargeBasis, CommissionMode, Money, Party, PartyKind, Payment, Quantity, Sale,
    SaleLine, Weight,
};
use rust_decimal::Decimal;
use std::str::FromStr;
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

    pub fn set_party_commission(
        &self,
        id: Uuid,
        basis: Option<ChargeBasis>,
        rate: Option<String>,
    ) -> Result<PartyView, AppError> {
        let party = self.store.get_party(id)?;
        if party.kind != PartyKind::Farmer {
            return Err(AppError::Validation(
                "commission override is only for farmers".to_string(),
            ));
        }
        let rate = validate_charge_rate(basis, rate, false)?;
        self.store.set_party_commission(id, basis, rate)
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

    pub fn set_item_commission(
        &self,
        id: Uuid,
        basis: Option<ChargeBasis>,
        rate: Option<String>,
    ) -> Result<ItemView, AppError> {
        let rate = validate_charge_rate(basis, rate, false)?;
        self.store.set_item_commission(id, basis, rate)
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

    pub fn set_unit_kg(&self, id: Uuid, kg_per_unit: Option<String>) -> Result<UnitView, AppError> {
        let weight = match kg_per_unit
            .as_deref()
            .map(str::trim)
            .filter(|v| !v.is_empty())
        {
            Some(value) => Some(Weight::positive(value).map_err(|_| {
                AppError::Validation("kg per unit must be more than 0".to_string())
            })?),
            None => None,
        };
        self.store.set_unit_kg(id, weight)
    }

    pub fn arot_settings(&self) -> Result<ArotSettings, AppError> {
        self.store.arot_settings()
    }

    pub fn update_arot_settings(
        &self,
        mut settings: ArotSettings,
    ) -> Result<ArotSettings, AppError> {
        // Per product is the recommended default; Full sale stays a
        // Settings choice for markets that negotiate one simple rate.
        if settings.commission_basis == ChargeBasis::Fixed {
            return Err(AppError::Validation(
                "commission basis must be percent or taka per kg".to_string(),
            ));
        }
        settings.commission_rate = validate_charge_rate(
            Some(settings.commission_basis),
            Some(settings.commission_rate.clone()),
            false,
        )?
        .unwrap_or_else(|| "0".to_string());
        settings.khajna_rate = validate_charge_rate(
            Some(settings.khajna_basis),
            Some(settings.khajna_rate.clone()),
            true,
        )?
        .unwrap_or_else(|| "0".to_string());
        settings.khajna_recipient_name = settings.khajna_recipient_name.trim().to_string();
        settings.khajna_recipient_kind = match settings.khajna_recipient_kind.trim() {
            "samity" | "market_committee" | "ijaradar" | "local_authority" | "other" => {
                settings.khajna_recipient_kind.trim().to_string()
            }
            _ => "samity".to_string(),
        };
        if settings.khajna_enabled
            && parse_rate(&settings.khajna_rate)? > Decimal::ZERO
            && settings.khajna_recipient_name.is_empty()
        {
            return Err(AppError::Validation(
                "khajna recipient name is required when khajna is on".to_string(),
            ));
        }
        self.store.update_arot_settings(settings)
    }

    pub fn list_item_unit_kg(&self) -> Result<Vec<ItemUnitKg>, AppError> {
        self.store.list_item_unit_kg()
    }

    pub fn set_item_unit_kg(
        &self,
        item_id: Uuid,
        unit_id: Uuid,
        kg_per_unit: &str,
    ) -> Result<ItemUnitKg, AppError> {
        let weight = Weight::positive(kg_per_unit)
            .map_err(|_| AppError::Validation("kg per pack must be more than 0".to_string()))?;
        self.store.set_item_unit_kg(item_id, unit_id, weight)
    }

    pub fn delete_item_unit_kg(&self, item_id: Uuid, unit_id: Uuid) -> Result<(), AppError> {
        self.store.delete_item_unit_kg(item_id, unit_id)
    }

    pub fn create_operator_entry(
        &self,
        input: OperatorEntryInput,
    ) -> Result<OperatorEntry, AppError> {
        let (input, amount) = validate_operator_entry(input)?;
        self.store.create_operator_entry(input, amount)
    }

    pub fn update_operator_entry(
        &self,
        id: Uuid,
        input: OperatorEntryInput,
        reason: &str,
    ) -> Result<OperatorEntry, AppError> {
        require_reason(reason)?;
        let (input, amount) = validate_operator_entry(input)?;
        self.store
            .update_operator_entry(id, input, amount, reason.trim())
    }

    pub fn void_operator_entry(&self, id: Uuid, reason: &str) -> Result<OperatorEntry, AppError> {
        require_reason(reason)?;
        self.store.void_operator_entry(id, reason.trim())
    }

    pub fn list_operator_entries(
        &self,
        from: &str,
        to: &str,
    ) -> Result<Vec<OperatorEntry>, AppError> {
        validate_date(from)?;
        validate_date(to)?;
        validate_range(from, to)?;
        self.store.list_operator_entries(from, to)
    }

    pub fn create_khajna_payout(&self, input: KhajnaPayoutInput) -> Result<KhajnaPayout, AppError> {
        let (input, amount) = validate_khajna_payout(input)?;
        self.store.create_khajna_payout(input, amount)
    }

    pub fn update_khajna_payout(
        &self,
        id: Uuid,
        input: KhajnaPayoutInput,
        reason: &str,
    ) -> Result<KhajnaPayout, AppError> {
        require_reason(reason)?;
        let (input, amount) = validate_khajna_payout(input)?;
        self.store
            .update_khajna_payout(id, input, amount, reason.trim())
    }

    pub fn void_khajna_payout(&self, id: Uuid, reason: &str) -> Result<KhajnaPayout, AppError> {
        require_reason(reason)?;
        self.store.void_khajna_payout(id, reason.trim())
    }

    pub fn list_khajna_payouts(&self, from: &str, to: &str) -> Result<Vec<KhajnaPayout>, AppError> {
        validate_date(from)?;
        validate_date(to)?;
        validate_range(from, to)?;
        self.store.list_khajna_payouts(from, to)
    }

    pub fn profit_report(&self, from: &str, to: &str) -> Result<ProfitReport, AppError> {
        validate_date(from)?;
        validate_date(to)?;
        validate_range(from, to)?;
        self.store.profit_report(from, to)
    }

    pub fn preview_sale(&self, input: RecordSale) -> Result<SalePreview, AppError> {
        let sale = self.build_sale(&input)?;
        Ok(preview_from_sale(&sale))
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

    pub fn save_sale_draft(&self, mut input: SaleDraftInput) -> Result<SaleDraftView, AppError> {
        validate_date(&input.business_date)?;
        input.note = input.note.trim().to_string();
        input.manual_commission = input.manual_commission.trim().to_string();
        if input.note.chars().count() > 500 {
            return Err(AppError::Validation("note is too long".to_string()));
        }
        if input.lines.is_empty() || input.lines.len() > 50 {
            return Err(AppError::Validation(
                "draft must have between 1 and 50 lines".to_string(),
            ));
        }
        if !input.manual_commission.is_empty() {
            let amount = Money::parse(&input.manual_commission)?;
            if amount.is_negative() {
                return Err(AppError::Validation(
                    "manual commission must be 0 or more".to_string(),
                ));
            }
        }
        let mut has_content = input.farmer_id.is_some()
            || input.wholesaler_id.is_some()
            || !input.note.is_empty()
            || !input.manual_commission.is_empty();
        for line in &mut input.lines {
            line.quantity = line.quantity.trim().to_string();
            line.unit_price = line.unit_price.trim().to_string();
            if line.quantity.chars().count() > 32 || line.unit_price.chars().count() > 32 {
                return Err(AppError::Validation("draft number is too long".to_string()));
            }
            if !line.quantity.is_empty() {
                Quantity::parse(&line.quantity)?;
            }
            if !line.unit_price.is_empty() {
                let price = Money::parse(&line.unit_price)?;
                if price.is_negative() {
                    return Err(AppError::Validation(
                        "unit price must not be negative".to_string(),
                    ));
                }
            }
            has_content |= line.item_id.is_some()
                || line.unit_id.is_some()
                || !line.quantity.is_empty()
                || !line.unit_price.is_empty();
        }
        if !has_content {
            return Err(AppError::Validation("draft is empty".to_string()));
        }
        if let Some(id) = input.farmer_id {
            if self.store.get_party(id)?.kind != PartyKind::Farmer {
                return Err(AppError::Validation(
                    "sale requires a farmer and a wholesaler".to_string(),
                ));
            }
        }
        if let Some(id) = input.wholesaler_id {
            if self.store.get_party(id)?.kind != PartyKind::Wholesaler {
                return Err(AppError::Validation(
                    "sale requires a farmer and a wholesaler".to_string(),
                ));
            }
        }
        let items = self.store.list_items("")?;
        let units = self.store.list_units()?;
        for line in &input.lines {
            if let Some(id) = line.item_id {
                if !items.iter().any(|item| item.id == id) {
                    return Err(AppError::NotFound(format!("item {id}")));
                }
            }
            if let Some(id) = line.unit_id {
                if !units.iter().any(|unit| unit.id == id) {
                    return Err(AppError::NotFound(format!("unit {id}")));
                }
            }
        }
        self.store.save_sale_draft(input)
    }

    pub fn list_sale_drafts(&self) -> Result<Vec<SaleDraftView>, AppError> {
        self.store.list_sale_drafts()
    }

    pub fn delete_sale_draft(&self, id: Uuid) -> Result<(), AppError> {
        self.store.delete_sale_draft(id)
    }

    pub fn record_sale(&self, input: RecordSale) -> Result<SaleView, AppError> {
        if input.editing_sale_id.is_some() {
            return Err(AppError::Validation(
                "editing sale id is only for sale preview and edit".to_string(),
            ));
        }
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
        let original = self.store.get_sale(id)?;
        let business_date = input.business_date.clone();
        let note = clean_optional(input.note.clone());
        let mut sale =
            self.build_sale_with_mode(&input, Some(original.commission_mode), Some(&original))?;
        sale.id = id;
        self.store
            .edit_sale(sale, &business_date, note, reason.trim())
    }

    fn build_sale(&self, input: &RecordSale) -> Result<Sale, AppError> {
        if let Some(editing_sale_id) = input.editing_sale_id {
            let original = self.store.get_sale(editing_sale_id)?;
            return self.build_sale_with_mode(
                input,
                Some(original.commission_mode),
                Some(&original),
            );
        }
        self.build_sale_with_mode(input, None, None)
    }

    fn build_sale_with_mode(
        &self,
        input: &RecordSale,
        requested_mode: Option<CommissionMode>,
        original: Option<&SaleView>,
    ) -> Result<Sale, AppError> {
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
        let settings = self.store.arot_settings()?;
        let kg_overrides = self.store.list_item_unit_kg()?;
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
            let quantity = Quantity::parse(&line.quantity)?;
            let item = items
                .iter()
                .find(|item| item.id == line.item_id)
                .ok_or_else(|| AppError::NotFound(format!("item {}", line.item_id)))?;
            let unit = units
                .iter()
                .find(|unit| unit.id == line.unit_id)
                .ok_or_else(|| AppError::NotFound(format!("unit {}", line.unit_id)))?;
            let kg_per_unit = kg_overrides
                .iter()
                .find(|row| row.item_id == line.item_id && row.unit_id == line.unit_id)
                .and_then(|row| Weight::positive(&row.kg_per_unit).ok())
                .or_else(|| {
                    unit.kg_per_unit
                        .as_deref()
                        .and_then(|value| Weight::positive(value).ok())
                });
            let mut sale_line = SaleLine::new(
                line.item_id,
                &item.name,
                line.unit_id,
                &unit.name,
                quantity,
                resolved.price,
            )?;
            sale_line.kg_per_unit = kg_per_unit;
            sale_line.total_kg = match kg_per_unit {
                Some(weight) => Weight::from_quantity(quantity, weight)?,
                None => Weight::zero(),
            };
            lines.push(sale_line);
        }
        let mut sale = Sale::new(input.farmer_id, input.wholesaler_id, lines)?;
        sale.commission_mode = requested_mode.unwrap_or(settings.commission_mode);
        let manual_commission_present = input
            .commission_override_amount
            .as_deref()
            .map(str::trim)
            .is_some_and(|value| !value.is_empty());
        let mut original_lines: Vec<_> =
            original.map(|sale| sale.lines.clone()).unwrap_or_default();
        match sale.commission_mode {
            _ if manual_commission_present => {}

            CommissionMode::PerProduct => {
                // Per product: item rate first, then farmer rate, then
                // the default arot rate. Each line keeps its own
                // basis, rate, source, kg, and commission snapshot.
                sale.commission_source = "per_product".to_string();
                for line in &mut sale.lines {
                    let item = items
                        .iter()
                        .find(|item| item.id == line.item_id)
                        .ok_or_else(|| AppError::NotFound(format!("item {}", line.item_id)))?;
                    let preserved = if original
                        .is_some_and(|sale| sale.commission_mode == CommissionMode::PerProduct)
                    {
                        original_lines
                            .iter()
                            .position(|original_line| original_line.item_id == line.item_id)
                            .map(|position| original_lines.remove(position))
                            .filter(|original_line| {
                                original_line.commission_source != "manual"
                                    && (original_line.commission_source != "farmer"
                                        || original
                                            .is_some_and(|sale| sale.farmer_id == input.farmer_id))
                            })
                            .map(|original_line| {
                                (
                                    original_line.commission_basis,
                                    original_line.commission_rate,
                                    original_line.commission_source,
                                )
                            })
                    } else {
                        None
                    };
                    let (basis, rate, source) = if let Some((basis, rate, source)) = preserved {
                        (basis, rate, source)
                    } else if let (Some(basis), Some(rate)) =
                        (item.commission_basis, item.commission_rate.clone())
                    {
                        (Some(basis), Some(rate), "item".to_string())
                    } else if let (Some(basis), Some(rate)) =
                        (farmer.commission_basis, farmer.commission_rate.clone())
                    {
                        (Some(basis), Some(rate), "farmer".to_string())
                    } else if settings.commission_enabled {
                        (
                            Some(settings.commission_basis),
                            Some(settings.commission_rate.clone()),
                            "global".to_string(),
                        )
                    } else {
                        (None, None, "none".to_string())
                    };
                    if let (Some(basis), Some(rate)) = (basis, rate) {
                        let rate_decimal = parse_rate(&rate)?;
                        if basis == ChargeBasis::PerKg
                            && rate_decimal > Decimal::ZERO
                            && line.kg_per_unit.is_none()
                        {
                            return Err(AppError::Validation(format!(
                                "kg weight is missing for {} in {}; set kg per unit or a pack kg weight before saving",
                                line.item_name_snapshot, line.unit_name_snapshot
                            )));
                        }
                        line.commission_amount =
                            basis.charge(rate_decimal, line.line_total, line.total_kg);
                        line.commission_basis = Some(basis);
                        line.commission_rate = Some(rate);
                        line.commission_source = source;
                    } else {
                        line.commission_source = "none".to_string();
                    }
                }
                sale.commission_total = sale
                    .lines
                    .iter()
                    .fold(Money::zero(), |acc, line| acc + line.commission_amount);
            }
            CommissionMode::FullSale => {
                // Full sale: one commission on the whole sale. Item
                // rates are not used in this mode; farmer rate first,
                // then the default arot rate.
                let preserved = original
                    .filter(|sale| {
                        sale.commission_mode == CommissionMode::FullSale
                            && sale.commission_source != "manual"
                            && (sale.commission_source != "farmer"
                                || sale.farmer_id == input.farmer_id)
                    })
                    .map(|sale| {
                        (
                            sale.commission_basis,
                            sale.commission_rate.clone(),
                            sale.commission_source.clone(),
                        )
                    });
                let (basis, rate, source) = if let Some((basis, rate, source)) = preserved {
                    (basis, rate, source)
                } else if let (Some(basis), Some(rate)) =
                    (farmer.commission_basis, farmer.commission_rate.clone())
                {
                    (Some(basis), Some(rate), "farmer".to_string())
                } else if settings.commission_enabled {
                    (
                        Some(settings.commission_basis),
                        Some(settings.commission_rate.clone()),
                        "global".to_string(),
                    )
                } else {
                    (None, None, "none".to_string())
                };
                for line in &mut sale.lines {
                    line.commission_amount = Money::zero();
                    line.commission_basis = None;
                    line.commission_rate = None;
                    line.commission_source = "full_sale".to_string();
                }
                sale.commission_source = source;
                if let (Some(basis), Some(rate)) = (basis, rate) {
                    let rate_decimal = parse_rate(&rate)?;
                    if basis == ChargeBasis::PerKg
                        && rate_decimal > Decimal::ZERO
                        && sale.lines.iter().any(|line| line.kg_per_unit.is_none())
                    {
                        return Err(AppError::Validation(
                            "kg weight is missing for a sale line; set kg per unit or a pack kg weight before saving full sale commission per kg"
                                .to_string(),
                        ));
                    }
                    sale.commission_total = basis.charge(rate_decimal, sale.total, sale.total_kg);
                    sale.commission_basis = Some(basis);
                    sale.commission_rate = Some(rate);
                }
            }
        }
        // Manual commission override: direct amount only, no reason.
        // Audit logs record device, time, and before/after amounts.
        // A historical reason, when present, is kept for display.
        let override_amount = input
            .commission_override_amount
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty());
        let override_reason = clean_optional(input.commission_override_reason.clone());
        if let Some(amount_text) = override_amount {
            let amount = Money::parse(amount_text)?;
            if amount.is_negative() {
                return Err(AppError::Validation(
                    "manual commission must be 0 or more".to_string(),
                ));
            }
            if amount > sale.total {
                return Err(AppError::Validation(
                    "commission cannot be more than the sale total".to_string(),
                ));
            }
            // Keep line snapshots proportional for reporting: scale is
            // avoided; the manual amount is stored on the header and
            // line commission is cleared to the manual source marker.
            for line in &mut sale.lines {
                line.commission_amount = Money::zero();
                line.commission_basis = None;
                line.commission_rate = None;
                line.commission_source = "manual".to_string();
            }
            sale.commission_total = amount;
            sale.commission_basis = None;
            sale.commission_rate = None;
            sale.commission_source = "manual".to_string();
            sale.commission_override_amount = Some(amount);
            sale.commission_override_reason = override_reason;
        } else if override_reason.is_some() {
            // Historical reason without an amount is not a valid override.
            return Err(AppError::Validation(
                "manual commission amount is required".to_string(),
            ));
        }
        if sale.commission_total > sale.total {
            return Err(AppError::Validation(
                "commission cannot be more than the sale total".to_string(),
            ));
        }
        sale.farmer_net_total = sale.total - sale.commission_total;
        // Khajna: wholesaler gross plus fee, owed to named recipient.
        if settings.khajna_enabled {
            let rate_decimal = parse_rate(&settings.khajna_rate)?;
            if rate_decimal > Decimal::ZERO {
                if settings.khajna_recipient_name.trim().is_empty() {
                    return Err(AppError::Validation(
                        "khajna recipient name is required when khajna is on".to_string(),
                    ));
                }
                if settings.khajna_basis == ChargeBasis::PerKg
                    && sale.lines.iter().any(|line| line.kg_per_unit.is_none())
                {
                    return Err(AppError::Validation(
                        "kg weight is missing for a sale line; set kg per unit or a pack kg weight before saving khajna per kg"
                            .to_string(),
                    ));
                }
                sale.khajna_total =
                    settings
                        .khajna_basis
                        .charge(rate_decimal, sale.total, sale.total_kg);
                sale.khajna_basis = Some(settings.khajna_basis);
                sale.khajna_rate = Some(settings.khajna_rate.clone());
                sale.khajna_recipient_name = Some(settings.khajna_recipient_name.clone());
                sale.khajna_recipient_kind = Some(settings.khajna_recipient_kind.clone());
            }
        }
        sale.wholesaler_total = sale.total + sale.khajna_total;
        Ok(sale)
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

    pub fn price_history(
        &self,
        item_id: Uuid,
        from: &str,
        to: &str,
    ) -> Result<PriceHistory, AppError> {
        validate_date(from)?;
        validate_date(to)?;
        validate_range(from, to)?;
        self.store.price_history(item_id, from, to)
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

fn parse_rate(value: &str) -> Result<Decimal, AppError> {
    let normalized = bazar_domain::normalize_digits(value.trim()).replace(',', ".");
    Decimal::from_str(&normalized)
        .map_err(|_| AppError::Validation("rate must be a number".to_string()))
}

fn validate_charge_rate(
    basis: Option<ChargeBasis>,
    rate: Option<String>,
    allow_fixed: bool,
) -> Result<Option<String>, AppError> {
    let Some(basis) = basis else {
        return Ok(None);
    };
    if basis == ChargeBasis::Fixed && !allow_fixed {
        return Err(AppError::Validation(
            "commission basis must be percent or taka per kg".to_string(),
        ));
    }
    let text = rate.unwrap_or_else(|| "0".to_string());
    let text = text.trim().to_string();
    if text.is_empty() {
        return Err(AppError::Validation("rate is required".to_string()));
    }
    // Reuse decimal parsing rules: Bangla digits ok, letters rejected,
    // at most 3 decimal places for percent/per-kg, 2 for fixed taka.
    let max_fraction = if basis == ChargeBasis::Fixed { 2 } else { 3 };
    let normalized = bazar_domain::normalize_digits(&text).replace(',', ".");
    let fraction_len = normalized.split('.').nth(1).map(|f| f.len()).unwrap_or(0);
    if fraction_len > max_fraction {
        return Err(AppError::Validation(
            "rate has too many decimal places".to_string(),
        ));
    }
    let value = parse_rate(&text)?;
    if value.is_sign_negative() {
        return Err(AppError::Validation("rate must be 0 or more".to_string()));
    }
    if basis == ChargeBasis::Percent && value > Decimal::from(100) {
        return Err(AppError::Validation(
            "percent rate cannot be more than 100".to_string(),
        ));
    }
    if value > Decimal::from(1_000_000_000) {
        return Err(AppError::Validation("rate is too large".to_string()));
    }
    Ok(Some(value.normalize().to_string()))
}

fn validate_method(method: &str) -> Result<String, AppError> {
    match method.trim() {
        "" | "cash" => Ok("cash".to_string()),
        "bank" | "mobile_banking" | "cheque" => Ok(method.trim().to_string()),
        _ => Err(AppError::Validation(
            "how paid must be cash, bank, mobile banking, or cheque".to_string(),
        )),
    }
}

fn validate_operator_entry(
    mut input: OperatorEntryInput,
) -> Result<(OperatorEntryInput, Money), AppError> {
    validate_date(&input.business_date)?;
    input.kind = match input.kind.trim() {
        "expense" | "other_income" => input.kind.trim().to_string(),
        _ => {
            return Err(AppError::Validation(
                "entry kind must be expense or other income".to_string(),
            ))
        }
    };
    input.category = input.category.trim().to_string();
    if input.category.is_empty() || input.category.chars().count() > 80 {
        return Err(AppError::Validation(
            "category is required and must be 80 characters or less".to_string(),
        ));
    }
    input.method = validate_method(&input.method)?;
    input.reference = clean_optional(input.reference);
    input.note = clean_optional(input.note);
    let amount = Money::positive(&input.amount)?;
    Ok((input, amount))
}

fn validate_khajna_payout(
    mut input: KhajnaPayoutInput,
) -> Result<(KhajnaPayoutInput, Money), AppError> {
    validate_date(&input.business_date)?;
    input.recipient_name = input.recipient_name.trim().to_string();
    if input.recipient_name.is_empty() {
        return Err(AppError::Validation(
            "khajna recipient name is required".to_string(),
        ));
    }
    input.recipient_kind = match input.recipient_kind.trim() {
        "samity" | "market_committee" | "ijaradar" | "local_authority" | "other" => {
            input.recipient_kind.trim().to_string()
        }
        _ => "samity".to_string(),
    };
    input.method = validate_method(&input.method)?;
    input.reference = clean_optional(input.reference);
    input.note = clean_optional(input.note);
    let amount = Money::positive(&input.amount)?;
    Ok((input, amount))
}

fn preview_from_sale(sale: &Sale) -> SalePreview {
    let missing_kg_count = sale
        .lines
        .iter()
        .filter(|line| line.kg_per_unit.is_none())
        .count() as i64;
    let mut warnings = Vec::new();
    if missing_kg_count > 0 {
        warnings.push("kg weight is missing for a sale line; total kg is incomplete".to_string());
    }
    SalePreview {
        gross_total: sale.total,
        total_kg: sale.total_kg,
        commission_mode: sale.commission_mode,
        commission_basis: sale.commission_basis,
        commission_rate: sale.commission_rate.clone(),
        commission_source: sale.commission_source.clone(),
        commission_total: sale.commission_total,
        farmer_net_total: sale.farmer_net_total,
        khajna_total: sale.khajna_total,
        wholesaler_total: sale.wholesaler_total,
        khajna_basis: sale.khajna_basis,
        khajna_rate: sale.khajna_rate.clone(),
        khajna_recipient_name: sale.khajna_recipient_name.clone(),
        khajna_recipient_kind: sale.khajna_recipient_kind.clone(),
        lines: sale
            .lines
            .iter()
            .map(|line| SalePreviewLine {
                item_id: line.item_id,
                unit_id: line.unit_id,
                line_total: line.line_total,
                kg_per_unit: line.kg_per_unit,
                total_kg: line.total_kg,
                missing_kg: line.kg_per_unit.is_none(),
                commission_amount: line.commission_amount,
                commission_basis: line.commission_basis,
                commission_rate: line.commission_rate.clone(),
                commission_source: line.commission_source.clone(),
            })
            .collect(),
        missing_kg_count,
        can_save: true,
        warnings,
    }
}
