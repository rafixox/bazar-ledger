use thiserror::Error;

#[derive(Debug, Error, PartialEq, Eq)]
pub enum DomainError {
    #[error("amount must be greater than zero")]
    NonPositiveAmount,
    #[error("quantity must be greater than zero")]
    NonPositiveQuantity,
    #[error("price must not be negative")]
    NegativePrice,
    #[error("sale must contain at least one line")]
    EmptySale,
    #[error("name must not be empty")]
    EmptyName,
    #[error("record is already voided")]
    AlreadyVoided,
    #[error("payment direction does not match party kind")]
    DirectionMismatch,
    #[error("invalid decimal value: {0}")]
    InvalidDecimal(String),
    #[error("value is too large")]
    ValueTooLarge,
    #[error("enter a valid phone number, or leave it blank")]
    InvalidPhone,
}
