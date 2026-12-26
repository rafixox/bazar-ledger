use crate::Money;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PriceRule {
    pub id: Uuid,
    pub item_id: Uuid,
    pub unit_id: Uuid,
    pub wholesaler_id: Option<Uuid>,
    pub price: Money,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PriceSource {
    WholesalerSpecific,
    GeneralDefault,
    Manual,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct ResolvedPrice {
    pub price: Money,
    pub source: PriceSource,
}

pub fn resolve_price(
    rules: &[PriceRule],
    item_id: Uuid,
    unit_id: Uuid,
    wholesaler_id: Uuid,
    manual: Option<Money>,
) -> Option<ResolvedPrice> {
    if let Some(price) = manual {
        return Some(ResolvedPrice {
            price,
            source: PriceSource::Manual,
        });
    }
    if let Some(rule) = rules.iter().find(|rule| {
        rule.item_id == item_id
            && rule.unit_id == unit_id
            && rule.wholesaler_id == Some(wholesaler_id)
    }) {
        return Some(ResolvedPrice {
            price: rule.price,
            source: PriceSource::WholesalerSpecific,
        });
    }
    if let Some(rule) = rules.iter().find(|rule| {
        rule.item_id == item_id && rule.unit_id == unit_id && rule.wholesaler_id.is_none()
    }) {
        return Some(ResolvedPrice {
            price: rule.price,
            source: PriceSource::GeneralDefault,
        });
    }
    None
}
