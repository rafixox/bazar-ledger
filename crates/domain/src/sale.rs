use crate::{ChargeBasis, CommissionMode, DomainError, Money, PartyKind, Quantity, Weight};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RecordStatus {
    Posted,
    Voided,
}
impl RecordStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Posted => "posted",
            Self::Voided => "voided",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SaleLine {
    pub id: Uuid,
    pub item_id: Uuid,
    pub item_name_snapshot: String,
    pub unit_id: Uuid,
    pub unit_name_snapshot: String,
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
    #[serde(default = "default_commission_source")]
    pub commission_source: String,
}
fn default_commission_source() -> String {
    "none".to_string()
}
impl SaleLine {
    pub fn new(
        item_id: Uuid,
        item_name_snapshot: &str,
        unit_id: Uuid,
        unit_name_snapshot: &str,
        quantity: Quantity,
        unit_price: Money,
    ) -> Result<Self, DomainError> {
        if item_name_snapshot.trim().is_empty() || unit_name_snapshot.trim().is_empty() {
            return Err(DomainError::EmptyName);
        }
        if unit_price.decimal().is_sign_negative() {
            return Err(DomainError::NegativePrice);
        }
        Ok(Self {
            id: Uuid::new_v4(),
            item_id,
            item_name_snapshot: item_name_snapshot.trim().to_string(),
            unit_id,
            unit_name_snapshot: unit_name_snapshot.trim().to_string(),
            quantity,
            unit_price,
            line_total: quantity.total(unit_price),
            kg_per_unit: None,
            total_kg: Weight::zero(),
            commission_amount: Money::zero(),
            commission_basis: None,
            commission_rate: None,
            commission_source: "none".to_string(),
        })
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Sale {
    pub id: Uuid,
    pub farmer_id: Uuid,
    pub wholesaler_id: Uuid,
    pub lines: Vec<SaleLine>,
    pub total: Money,
    #[serde(default)]
    pub total_kg: Weight,
    #[serde(default)]
    pub commission_mode: CommissionMode,
    #[serde(default)]
    pub commission_basis: Option<ChargeBasis>,
    #[serde(default)]
    pub commission_rate: Option<String>,
    #[serde(default = "default_sale_commission_source")]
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
}
fn default_sale_commission_source() -> String {
    "per_product".to_string()
}
impl Sale {
    pub fn new(
        farmer_id: Uuid,
        wholesaler_id: Uuid,
        lines: Vec<SaleLine>,
    ) -> Result<Self, DomainError> {
        if lines.is_empty() {
            return Err(DomainError::EmptySale);
        }
        let total = lines
            .iter()
            .fold(Money::zero(), |acc, line| acc + line.line_total);
        if !total.is_positive() {
            return Err(DomainError::NonPositiveAmount);
        }
        let total_kg = lines
            .iter()
            .fold(Weight::zero(), |acc, line| acc + line.total_kg);
        let commission_total = lines
            .iter()
            .fold(Money::zero(), |acc, line| acc + line.commission_amount);
        Ok(Self {
            id: Uuid::new_v4(),
            farmer_id,
            wholesaler_id,
            lines,
            total,
            total_kg,
            commission_mode: CommissionMode::PerProduct,
            commission_basis: None,
            commission_rate: None,
            commission_source: "per_product".to_string(),
            commission_total,
            farmer_net_total: total - commission_total,
            khajna_total: Money::zero(),
            wholesaler_total: total,
            commission_override_amount: None,
            commission_override_reason: None,
            khajna_basis: None,
            khajna_rate: None,
            khajna_recipient_name: None,
            khajna_recipient_kind: None,
            status: RecordStatus::Posted,
            revision: 1,
        })
    }
    pub fn void(&mut self) -> Result<(), DomainError> {
        if self.status == RecordStatus::Voided {
            return Err(DomainError::AlreadyVoided);
        }
        self.status = RecordStatus::Voided;
        self.revision += 1;
        Ok(())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PaymentDirection {
    PaidToFarmer,
    ReceivedFromWholesaler,
}
impl PaymentDirection {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::PaidToFarmer => "paid_to_farmer",
            Self::ReceivedFromWholesaler => "received_from_wholesaler",
        }
    }
    pub fn party_kind(self) -> PartyKind {
        match self {
            Self::PaidToFarmer => PartyKind::Farmer,
            Self::ReceivedFromWholesaler => PartyKind::Wholesaler,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Payment {
    pub id: Uuid,
    pub party_kind: PartyKind,
    pub party_id: Uuid,
    pub direction: PaymentDirection,
    pub amount: Money,
    pub method: String,
    pub reference: Option<String>,
    pub status: RecordStatus,
    pub revision: i64,
}
impl Payment {
    pub fn new(
        party_kind: PartyKind,
        party_id: Uuid,
        direction: PaymentDirection,
        amount: Money,
        method: &str,
    ) -> Result<Self, DomainError> {
        if direction.party_kind() != party_kind {
            return Err(DomainError::DirectionMismatch);
        }
        if !amount.is_positive() {
            return Err(DomainError::NonPositiveAmount);
        }
        Ok(Self {
            id: Uuid::new_v4(),
            party_kind,
            party_id,
            direction,
            amount,
            method: if method.trim().is_empty() {
                "cash".to_string()
            } else {
                method.trim().to_string()
            },
            reference: None,
            status: RecordStatus::Posted,
            revision: 1,
        })
    }
    pub fn void(&mut self) -> Result<(), DomainError> {
        if self.status == RecordStatus::Voided {
            return Err(DomainError::AlreadyVoided);
        }
        self.status = RecordStatus::Voided;
        self.revision += 1;
        Ok(())
    }
}
