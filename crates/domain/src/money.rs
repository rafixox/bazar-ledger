use crate::DomainError;
use rust_decimal::{Decimal, RoundingStrategy};
use serde::{Deserialize, Serialize};
use std::fmt;
use std::ops::{Add, Neg, Sub};
use std::str::FromStr;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Money(Decimal);

impl Money {
    pub fn new(value: Decimal) -> Self {
        Self(value.round_dp_with_strategy(2, RoundingStrategy::MidpointAwayFromZero))
    }
    pub fn zero() -> Self {
        Self(Decimal::ZERO)
    }
    pub fn parse(input: &str) -> Result<Self, DomainError> {
        Decimal::from_str(input.trim())
            .map(Self::new)
            .map_err(|_| DomainError::InvalidDecimal(input.to_string()))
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
        Self::new(self.0 + rhs.0)
    }
}
impl Sub for Money {
    type Output = Self;
    fn sub(self, rhs: Self) -> Self {
        Self::new(self.0 - rhs.0)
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
        let rounded = value.round_dp_with_strategy(3, RoundingStrategy::MidpointAwayFromZero);
        if rounded <= Decimal::ZERO {
            return Err(DomainError::NonPositiveQuantity);
        }
        Ok(Self(rounded))
    }
    pub fn parse(input: &str) -> Result<Self, DomainError> {
        let value = Decimal::from_str(input.trim())
            .map_err(|_| DomainError::InvalidDecimal(input.to_string()))?;
        Self::new(value)
    }
    pub fn decimal(self) -> Decimal {
        self.0
    }
    pub fn total(self, unit_price: Money) -> Money {
        Money::new(self.0 * unit_price.decimal())
    }
}
impl fmt::Display for Quantity {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0.normalize())
    }
}
