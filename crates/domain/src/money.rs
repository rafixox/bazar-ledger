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

impl Money {
    pub fn new(value: Decimal) -> Self {
        Self(value.round_dp_with_strategy(2, RoundingStrategy::MidpointAwayFromZero))
    }
    pub fn zero() -> Self {
        Self(Decimal::ZERO)
    }
    pub fn parse(input: &str) -> Result<Self, DomainError> {
        let normalized = normalize_digits(input.trim());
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
        let normalized = normalize_digits(input.trim());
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
