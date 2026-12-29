use crate::DomainError;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PartyKind {
    Farmer,
    Wholesaler,
}
impl PartyKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Farmer => "farmer",
            Self::Wholesaler => "wholesaler",
        }
    }
    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "farmer" => Some(Self::Farmer),
            "wholesaler" => Some(Self::Wholesaler),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Party {
    pub id: Uuid,
    pub kind: PartyKind,
    pub name: String,
    pub phone: Option<String>,
    pub address: Option<String>,
    pub active: bool,
    pub revision: i64,
}
impl Party {
    pub fn new(kind: PartyKind, name: &str) -> Result<Self, DomainError> {
        let name = name.trim();
        if name.is_empty() {
            return Err(DomainError::EmptyName);
        }
        Ok(Self {
            id: Uuid::new_v4(),
            kind,
            name: name.to_string(),
            phone: None,
            address: None,
            active: true,
            revision: 1,
        })
    }
}

fn ascii_digit(ch: char) -> Option<char> {
    match ch {
        '0'..='9' => Some(ch),
        '০'..='৯' => char::from_digit(ch as u32 - '০' as u32, 10),
        _ => None,
    }
}

pub fn normalize_party_name(name: &str) -> String {
    let mut normalized = String::new();
    for ch in name.chars() {
        if let Some(digit) = ascii_digit(ch) {
            normalized.push(digit);
        } else if ch.is_alphanumeric()
            || (('\u{0980}'..='\u{09ff}').contains(&ch) && ch != '।' && ch != '॥')
        {
            normalized.extend(ch.to_lowercase());
        } else {
            normalized.push(' ');
        }
    }
    normalized.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn normalize_phone(phone: Option<&str>) -> String {
    let digits: String = phone
        .unwrap_or_default()
        .chars()
        .filter_map(ascii_digit)
        .collect();
    if let Some(rest) = digits.strip_prefix("880") {
        if rest.len() == 10 {
            return format!("0{rest}");
        }
    }
    if digits.len() == 10 && digits.starts_with('1') {
        return format!("0{digits}");
    }
    digits
}

fn edit_distance(left: &str, right: &str) -> usize {
    let left: Vec<char> = left.chars().collect();
    let right: Vec<char> = right.chars().collect();
    let mut previous: Vec<usize> = (0..=right.len()).collect();
    for (i, left_ch) in left.iter().enumerate() {
        let mut current = vec![i + 1];
        for (j, right_ch) in right.iter().enumerate() {
            let substitution = previous[j] + usize::from(left_ch != right_ch);
            current.push(substitution.min(previous[j + 1] + 1).min(current[j] + 1));
        }
        previous = current;
    }
    previous[right.len()]
}

pub fn names_are_similar(left: &str, right: &str) -> bool {
    let left = normalize_party_name(left);
    let right = normalize_party_name(right);
    if left.is_empty() || right.is_empty() || left == right {
        return false;
    }
    let left_tokens: Vec<&str> = left.split_whitespace().collect();
    let right_tokens: Vec<&str> = right.split_whitespace().collect();
    let shared = left_tokens
        .iter()
        .filter(|token| right_tokens.contains(token))
        .count();
    if shared > 0 && shared == left_tokens.len().min(right_tokens.len()) {
        return true;
    }
    let longest = left.chars().count().max(right.chars().count());
    let allowed = if longest >= 9 { 2 } else { 1 };
    longest >= 5 && edit_distance(&left, &right) <= allowed
}

/// Validate and canonicalize a phone for storage: Bangla digits
/// become Latin; only digits, one leading +, spaces, brackets, and
/// hyphens are allowed. Empty stays empty.
pub fn validate_phone(phone: Option<&str>) -> Result<Option<String>, DomainError> {
    let Some(phone) = phone.map(str::trim).filter(|value| !value.is_empty()) else {
        return Ok(None);
    };
    let mut canonical = String::new();
    let mut digits = 0usize;
    for ch in phone.chars() {
        if let Some(digit) = ascii_digit(ch) {
            canonical.push(digit);
            digits += 1;
        } else if (ch == '+' && canonical.trim().is_empty()) || matches!(ch, ' ' | '-' | '(' | ')')
        {
            canonical.push(ch);
        } else {
            return Err(DomainError::InvalidPhone);
        }
    }
    if !(7..=15).contains(&digits) {
        return Err(DomainError::InvalidPhone);
    }
    Ok(Some(canonical))
}
