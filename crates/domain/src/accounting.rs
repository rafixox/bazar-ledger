use crate::{DomainError, Money, PartyKind, Payment, Sale};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LedgerEntry {
    pub id: Uuid,
    pub party_kind: PartyKind,
    pub party_id: Uuid,
    pub source_type: String,
    pub source_id: Uuid,
    pub movement_type: String,
    pub amount: Money,
    pub reversal_of: Option<Uuid>,
}

fn entry(
    party_kind: PartyKind,
    party_id: Uuid,
    source_type: &str,
    source_id: Uuid,
    movement_type: &str,
    amount: Money,
) -> LedgerEntry {
    LedgerEntry {
        id: Uuid::new_v4(),
        party_kind,
        party_id,
        source_type: source_type.to_string(),
        source_id,
        movement_type: movement_type.to_string(),
        amount,
        reversal_of: None,
    }
}

pub fn sale_entries(sale: &Sale) -> Vec<LedgerEntry> {
    let mut entries = vec![entry(
        PartyKind::Farmer,
        sale.farmer_id,
        "sale",
        sale.id,
        "farmer_payable_increase",
        sale.total,
    )];
    if sale.commission_total.is_positive() {
        entries.push(entry(
            PartyKind::Farmer,
            sale.farmer_id,
            "sale",
            sale.id,
            "farmer_commission",
            -sale.commission_total,
        ));
    }
    entries.push(entry(
        PartyKind::Wholesaler,
        sale.wholesaler_id,
        "sale",
        sale.id,
        "wholesaler_receivable_increase",
        sale.total,
    ));
    if sale.khajna_total.is_positive() {
        entries.push(entry(
            PartyKind::Wholesaler,
            sale.wholesaler_id,
            "sale",
            sale.id,
            "wholesaler_khajna",
            sale.khajna_total,
        ));
    }
    entries
}

pub fn payment_entry(payment: &Payment) -> LedgerEntry {
    let movement = match payment.party_kind {
        PartyKind::Farmer => "farmer_payment",
        PartyKind::Wholesaler => "wholesaler_receipt",
    };
    entry(
        payment.party_kind,
        payment.party_id,
        "payment",
        payment.id,
        movement,
        -payment.amount,
    )
}

pub fn opening_balance_entry(
    party_kind: PartyKind,
    party_id: Uuid,
    source_id: Uuid,
    amount: Money,
) -> Result<LedgerEntry, DomainError> {
    if amount == Money::zero() {
        return Err(DomainError::NonPositiveAmount);
    }
    Ok(entry(
        party_kind,
        party_id,
        "opening_balance",
        source_id,
        "opening_balance",
        amount,
    ))
}

pub fn reverse_entry(original: &LedgerEntry, source_type: &str, source_id: Uuid) -> LedgerEntry {
    LedgerEntry {
        id: Uuid::new_v4(),
        party_kind: original.party_kind,
        party_id: original.party_id,
        source_type: source_type.to_string(),
        source_id,
        movement_type: format!("{}_reversal", original.movement_type),
        amount: -original.amount,
        reversal_of: Some(original.id),
    }
}

pub fn balance(entries: &[LedgerEntry], party_kind: PartyKind, party_id: Uuid) -> Money {
    entries
        .iter()
        .filter(|entry| entry.party_kind == party_kind && entry.party_id == party_id)
        .fold(Money::zero(), |acc, entry| acc + entry.amount)
}
