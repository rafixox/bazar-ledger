use bazar_domain::DomainError;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error(transparent)]
    Domain(#[from] DomainError),
    #[error("not found: {0}")]
    NotFound(String),
    #[error("validation: {0}")]
    Validation(String),
    #[error("conflict: {0}")]
    Conflict(String),
    #[error("storage: {0}")]
    Storage(String),
}
impl AppError {
    pub fn detail(&self) -> String {
        match self {
            Self::Domain(error) => error.to_string(),
            Self::NotFound(detail)
            | Self::Validation(detail)
            | Self::Conflict(detail)
            | Self::Storage(detail) => detail.clone(),
        }
    }

    pub fn code(&self) -> &'static str {
        match self {
            Self::Domain(_) => "domain",
            Self::NotFound(_) => "not_found",
            Self::Validation(_) => "validation",
            Self::Conflict(_) => "conflict",
            Self::Storage(_) => "storage",
        }
    }
}
