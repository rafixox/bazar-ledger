use crate::ports::Store;
use crate::{
    AppError, CreateParty, Dashboard, Diagnostics, DuplicateCheck, ItemActivity, ItemView,
    LedgerEntryView, PartyProfile, PartyView, PaymentView, PriceRuleView, RecordPayment,
    RecordSale, SaleView, SetPriceRule, UnitView,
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
        party.phone = input.phone.clone().filter(|value| !value.trim().is_empty());
        party.address = input
            .address
            .clone()
            .filter(|value| !value.trim().is_empty());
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
        if input.confirm_distinct
            && check
                .warnings
                .iter()
                .any(|candidate| candidate.match_type == "same_name")
            && party.phone.is_none()
            && party.address.is_none()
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
                if amount == Money::zero() {
                    None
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

    pub fn list_parties(
        &self,
        kind: Option<PartyKind>,
        search: &str,
    ) -> Result<Vec<PartyView>, AppError> {
        self.store.list_parties(kind, search.trim())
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
        self.store
            .set_price_rule(input.item_id, input.unit_id, input.wholesaler_id, price)
    }

    pub fn list_price_rules(&self) -> Result<Vec<PriceRuleView>, AppError> {
        self.store.list_price_rules()
    }

    pub fn suggested_price(
        &self,
        item_id: Uuid,
        unit_id: Uuid,
        wholesaler_id: Uuid,
    ) -> Result<Option<PriceRuleView>, AppError> {
        let rules = self.store.price_rules()?;
        Ok(
            resolve_price(&rules, item_id, unit_id, wholesaler_id, None).map(|resolved| {
                PriceRuleView {
                    id: Uuid::nil(),
                    item_id,
                    unit_id,
                    wholesaler_id: Some(wholesaler_id),
                    price: resolved.price,
                }
            }),
        )
    }

    pub fn record_sale(&self, input: RecordSale) -> Result<SaleView, AppError> {
        let business_date = input.business_date.clone();
        let note = input.note.clone();
        let sale = self.build_sale(&input)?;
        self.store.post_sale(sale, &business_date, note)
    }

    pub fn edit_sale(
        &self,
        id: Uuid,
        input: RecordSale,
        reason: &str,
    ) -> Result<SaleView, AppError> {
        let business_date = input.business_date.clone();
        let note = input.note.clone();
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
        let rules = self.store.price_rules()?;
        let mut lines = Vec::with_capacity(input.lines.len());
        for line in &input.lines {
            let manual = match &line.unit_price {
                Some(value) if !value.trim().is_empty() => Some(Money::parse(value)?),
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
        limit: i64,
    ) -> Result<Vec<SaleView>, AppError> {
        self.store
            .list_sales(business_date, search.trim(), limit.clamp(1, 500))
    }

    pub fn void_sale(&self, id: Uuid, reason: &str) -> Result<SaleView, AppError> {
        self.store.void_sale(id, reason.trim())
    }

    pub fn record_payment(&self, input: RecordPayment) -> Result<PaymentView, AppError> {
        validate_date(&input.business_date)?;
        let party = self.store.get_party(input.party_id)?;
        if party.kind != input.party_kind {
            return Err(AppError::Validation("party kind mismatch".to_string()));
        }
        let mut payment = Payment::new(
            input.party_kind,
            input.party_id,
            input.direction,
            Money::positive(&input.amount)?,
            &input.method,
        )?;
        payment.reference = input.reference;
        self.store.post_payment(payment, &input.business_date)
    }

    pub fn list_payments(
        &self,
        business_date: Option<&str>,
        limit: i64,
    ) -> Result<Vec<PaymentView>, AppError> {
        self.store.list_payments(business_date, limit.clamp(1, 500))
    }

    pub fn void_payment(&self, id: Uuid, reason: &str) -> Result<PaymentView, AppError> {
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
        validate_date(business_date)?;
        self.store.edit_payment(
            id,
            Money::positive(amount)?,
            method.trim(),
            reference,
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
        let amount = Money::parse(amount)?;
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
        self.store.party_profile(
            party_id,
            from,
            to,
            search.trim(),
            limit.clamp(1, 200),
            offset.max(0),
        )
    }

    pub fn dashboard(&self, business_date: &str) -> Result<Dashboard, AppError> {
        validate_date(business_date)?;
        self.store.dashboard(business_date)
    }

    pub fn item_activity(&self, from: &str, to: &str) -> Result<Vec<ItemActivity>, AppError> {
        validate_date(from)?;
        validate_date(to)?;
        self.store.item_activity(from, to)
    }

    pub fn diagnostics(&self) -> Result<Diagnostics, AppError> {
        self.store.diagnostics()
    }

    pub fn export_sales_csv(&self, from: &str, to: &str) -> Result<String, AppError> {
        validate_date(from)?;
        validate_date(to)?;
        self.store.export_sales_csv(from, to)
    }
}

fn validate_date(value: &str) -> Result<(), AppError> {
    let parts: Vec<&str> = value.split('-').collect();
    let valid = parts.len() == 3
        && parts[0].len() == 4
        && parts[1].len() == 2
        && parts[2].len() == 2
        && parts
            .iter()
            .all(|part| part.chars().all(|ch| ch.is_ascii_digit()));
    if valid {
        Ok(())
    } else {
        Err(AppError::Validation(format!(
            "invalid business date: {value}"
        )))
    }
}
