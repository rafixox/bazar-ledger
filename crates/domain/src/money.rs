use crate::DomainError;
use rust_decimal::{Decimal, RoundingStrategy};
use serde::{Deserialize, Serialize};
use std::fmt;
use std::ops::{Add, Neg, Sub};
use std::str::FromStr;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Money(Decimal);

pub const MAX_MONEY: &str = "999999999999.99";
pub const MAX_QUANTITY: &str = "1000000000";

pub fn normalize_digits(input: &str) -> String {
    input
        .chars()
        .map(|ch| match ch {
            '\u{09e6}'..='\u{09ef}' => char::from_digit(ch as u32 - 0x09e6, 10).unwrap_or(ch),
            _ => ch,
        })
        .collect()
}

/// Canonical decimal text: Latin digits, one dot. One comma is a
/// decimal separator; commas beside a dot or repeated commas are
/// lakh grouping from a pasted amount. Letters, symbols, exponent
/// notation, and extra decimal points are rejected.
fn canonical_decimal(input: &str, max_fraction_digits: usize) -> Result<String, DomainError> {
    let mut text: String = normalize_digits(input.trim())
        .chars()
        .filter(|ch| !ch.is_whitespace() && *ch != '_')
        .collect();
    let commas = text.matches(',').count();
    if text.contains('.') && commas > 0 {
        text = text.replace(',', "");
    } else if commas == 1 {
        text = text.replacen(',', ".", 1);
    } else if commas > 1 {
        text = text.replace(',', "");
    }
    let unsigned = text.strip_prefix('-').unwrap_or(&text);
    let valid = !unsigned.is_empty()
        && unsigned.chars().all(|ch| ch.is_ascii_digit() || ch == '.')
        && unsigned.matches('.').count() <= 1
        && unsigned.chars().any(|ch| ch.is_ascii_digit())
        && !unsigned.ends_with('.');
    if !valid {
        return Err(DomainError::InvalidDecimal(input.to_string()));
    }
    if let Some((_, fraction)) = unsigned.split_once('.') {
        if fraction.len() > max_fraction_digits {
            return Err(DomainError::InvalidDecimal(input.to_string()));
        }
    }
    Ok(text)
}

impl Default for Money {
    fn default() -> Self {
        Self::zero()
    }
}

impl Money {
    pub fn new(value: Decimal) -> Self {
        Self(value.round_dp_with_strategy(2, RoundingStrategy::MidpointAwayFromZero))
    }
    pub fn zero() -> Self {
        Self(Decimal::ZERO)
    }
    pub fn parse(input: &str) -> Result<Self, DomainError> {
        let normalized = canonical_decimal(input, 2)?;
        let value = Decimal::from_str(&normalized)
            .map_err(|_| DomainError::InvalidDecimal(input.to_string()))?;
        if value.abs() > Decimal::from_str(MAX_MONEY).unwrap_or(Decimal::MAX) {
            return Err(DomainError::ValueTooLarge);
        }
        Ok(Self::new(value))
    }
    pub fn positive(input: &str) -> Result<Self, DomainError> {
        let value = Self::parse(input)?;
        if value.0 <= Decimal::ZERO {
            return Err(DomainError::NonPositiveAmount);
        }
        Ok(value)
    }
    pub fn decimal(self) -> Decimal {
        self.0
    }
    pub fn is_positive(self) -> bool {
        self.0 > Decimal::ZERO
    }
    pub fn is_negative(self) -> bool {
        self.0 < Decimal::ZERO
    }
}

impl Add for Money {
    type Output = Self;
    fn add(self, rhs: Self) -> Self {
        Self::new(self.0.checked_add(rhs.0).unwrap_or(Decimal::MAX))
    }
}
impl Sub for Money {
    type Output = Self;
    fn sub(self, rhs: Self) -> Self {
        Self::new(self.0.checked_sub(rhs.0).unwrap_or(Decimal::MIN))
    }
}
impl Neg for Money {
    type Output = Self;
    fn neg(self) -> Self {
        Self(-self.0)
    }
}
impl fmt::Display for Money {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{:.2}", self.0)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Quantity(Decimal);

impl Quantity {
    pub fn new(value: Decimal) -> Result<Self, DomainError> {
        if value > Decimal::from_str(MAX_QUANTITY).unwrap_or(Decimal::MAX) {
            return Err(DomainError::ValueTooLarge);
        }
        let rounded = value.round_dp_with_strategy(3, RoundingStrategy::MidpointAwayFromZero);
        if rounded <= Decimal::ZERO {
            return Err(DomainError::NonPositiveQuantity);
        }
        Ok(Self(rounded))
    }
    pub fn parse(input: &str) -> Result<Self, DomainError> {
        let normalized = canonical_decimal(input, 3)?;
        let value = Decimal::from_str(&normalized)
            .map_err(|_| DomainError::InvalidDecimal(input.to_string()))?;
        Self::new(value)
    }
    pub fn decimal(self) -> Decimal {
        self.0
    }
    pub fn total(self, unit_price: Money) -> Money {
        let product = self
            .0
            .checked_mul(unit_price.decimal())
            .unwrap_or(Decimal::MAX);
        Money::new(product)
    }
}
impl fmt::Display for Quantity {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0.normalize())
    }
}

/// Decimal-safe kg weight. Zero is allowed for old or missing-kg
/// snapshots; a typed conversion must be positive (checked by callers).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Weight(Decimal);

impl Default for Weight {
    fn default() -> Self {
        Self::zero()
    }
}

impl Weight {
    pub fn new(value: Decimal) -> Result<Self, DomainError> {
        if value.is_sign_negative() {
            return Err(DomainError::NonPositiveQuantity);
        }
        if value > Decimal::from_str(MAX_QUANTITY).unwrap_or(Decimal::MAX) {
            return Err(DomainError::ValueTooLarge);
        }
        Ok(Self(value.round_dp_with_strategy(
            3,
            RoundingStrategy::MidpointAwayFromZero,
        )))
    }
    pub fn zero() -> Self {
        Self(Decimal::ZERO)
    }
    pub fn parse(input: &str) -> Result<Self, DomainError> {
        let normalized = canonical_decimal(input, 3)?;
        let value = Decimal::from_str(&normalized)
            .map_err(|_| DomainError::InvalidDecimal(input.to_string()))?;
        Self::new(value)
    }
    pub fn positive(input: &str) -> Result<Self, DomainError> {
        let value = Self::parse(input)?;
        if value.0 <= Decimal::ZERO {
            return Err(DomainError::NonPositiveQuantity);
        }
        Ok(value)
    }
    pub fn from_quantity(quantity: Quantity, kg_per_unit: Weight) -> Result<Self, DomainError> {
        let product = quantity
            .decimal()
            .checked_mul(kg_per_unit.0)
            .ok_or(DomainError::ValueTooLarge)?;
        Self::new(product)
    }
    pub fn decimal(self) -> Decimal {
        self.0
    }
    pub fn is_positive(self) -> bool {
        self.0 > Decimal::ZERO
    }
    pub fn is_zero(self) -> bool {
        self.0.is_zero()
    }
}
impl Add for Weight {
    type Output = Self;
    fn add(self, rhs: Self) -> Self {
        Self(
            self.0
                .checked_add(rhs.0)
                .unwrap_or(Decimal::MAX)
                .round_dp_with_strategy(3, RoundingStrategy::MidpointAwayFromZero),
        )
    }
}
impl fmt::Display for Weight {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0.normalize())
    }
}

/// How a commission or khajna charge is calculated. Rates are stored
/// as decimal text beside the basis; percent means percent of gross,
/// per_kg means taka per kg, fixed means one taka amount per sale.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum CommissionMode {
    #[default]
    PerProduct,
    FullSale,
}

impl CommissionMode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::PerProduct => "per_product",
            Self::FullSale => "full_sale",
        }
    }

    pub fn parse(value: &str) -> Self {
        match value {
            "full_sale" => Self::FullSale,
            _ => Self::PerProduct,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ChargeBasis {
    Percent,
    PerKg,
    Fixed,
}
impl ChargeBasis {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Percent => "percent",
            Self::PerKg => "per_kg",
            Self::Fixed => "fixed",
        }
    }
    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "percent" => Some(Self::Percent),
            "per_kg" => Some(Self::PerKg),
            "fixed" => Some(Self::Fixed),
            _ => None,
        }
    }
    pub fn charge(self, rate: Decimal, gross: Money, total_kg: Weight) -> Money {
        let amount = match self {
            Self::Percent => {
                gross.decimal().checked_mul(rate).unwrap_or(Decimal::MAX) / Decimal::from(100)
            }
            Self::PerKg => total_kg.decimal().checked_mul(rate).unwrap_or(Decimal::MAX),
            Self::Fixed => rate,
        };
        Money::new(amount)
    }
}
