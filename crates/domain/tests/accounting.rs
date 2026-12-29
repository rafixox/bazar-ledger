#![allow(clippy::expect_used)]

use bazar_domain::{
    balance, opening_balance_entry, payment_entry, resolve_price, reverse_entry, sale_entries,
    validate_phone, Money, PartyKind, Payment, PaymentDirection, PriceRule, PriceSource, Quantity,
    Sale, SaleLine,
};
use uuid::Uuid;

fn money(value: &str) -> Money {
    Money::positive(value).expect("valid money")
}

fn sale(farmer: Uuid, wholesaler: Uuid) -> Sale {
    let line = SaleLine::new(
        Uuid::new_v4(),
        "Potato",
        Uuid::new_v4(),
        "bag",
        Quantity::parse("10").expect("quantity"),
        money("400"),
    )
    .expect("line");
    Sale::new(farmer, wholesaler, vec![line]).expect("sale")
}

#[test]
fn sale_increases_farmer_payable_and_wholesaler_receivable_equally() {
    let farmer = Uuid::new_v4();
    let wholesaler = Uuid::new_v4();
    let sale = sale(farmer, wholesaler);
    assert_eq!(sale.total, money("4000"));
    let entries = sale_entries(&sale);
    assert_eq!(balance(&entries, PartyKind::Farmer, farmer), money("4000"));
    assert_eq!(
        balance(&entries, PartyKind::Wholesaler, wholesaler),
        money("4000")
    );
}

#[test]
fn partial_payments_are_independent() {
    let farmer = Uuid::new_v4();
    let wholesaler = Uuid::new_v4();
    let sale = sale(farmer, wholesaler);
    let mut entries = sale_entries(&sale);
    let receipt = Payment::new(
        PartyKind::Wholesaler,
        wholesaler,
        PaymentDirection::ReceivedFromWholesaler,
        money("2500"),
        "cash",
    )
    .expect("receipt");
    let payment = Payment::new(
        PartyKind::Farmer,
        farmer,
        PaymentDirection::PaidToFarmer,
        money("3000"),
        "cash",
    )
    .expect("payment");
    entries.push(payment_entry(&receipt));
    entries.push(payment_entry(&payment));
    assert_eq!(
        balance(&entries, PartyKind::Wholesaler, wholesaler),
        money("1500")
    );
    assert_eq!(balance(&entries, PartyKind::Farmer, farmer), money("1000"));
}

#[test]
fn opening_balance_and_reversal_reconcile() {
    let farmer = Uuid::new_v4();
    let opening = opening_balance_entry(PartyKind::Farmer, farmer, Uuid::new_v4(), money("750"))
        .expect("opening");
    let reversal = reverse_entry(&opening, "opening_balance_void", opening.source_id);
    assert_eq!(reversal.reversal_of, Some(opening.id));
    assert_eq!(
        balance(&[opening, reversal], PartyKind::Farmer, farmer),
        Money::zero()
    );
}

#[test]
fn voiding_twice_is_rejected() {
    let mut sale = sale(Uuid::new_v4(), Uuid::new_v4());
    sale.void().expect("first void");
    assert!(sale.void().is_err());
}

#[test]
fn decimal_money_rounds_half_away_from_zero_without_floats() {
    assert!(Money::parse("10.005").is_err());
    let line_total = Quantity::parse("2.5")
        .expect("quantity")
        .total(Money::parse("33.33").expect("price"));
    assert_eq!(line_total.to_string(), "83.33");
    assert!(Money::positive("0").is_err());
    assert!(Quantity::parse("-1").is_err());
}

#[test]
fn manual_price_wins_then_wholesaler_rule_then_general_rule() {
    let item = Uuid::new_v4();
    let unit = Uuid::new_v4();
    let wholesaler = Uuid::new_v4();
    let rules = vec![
        PriceRule {
            id: Uuid::new_v4(),
            item_id: item,
            unit_id: unit,
            wholesaler_id: None,
            price: money("100"),
        },
        PriceRule {
            id: Uuid::new_v4(),
            item_id: item,
            unit_id: unit,
            wholesaler_id: Some(wholesaler),
            price: money("90"),
        },
    ];
    let resolved = resolve_price(&rules, item, unit, wholesaler, Some(money("80"))).expect("price");
    assert_eq!(resolved.source, PriceSource::Manual);
    assert_eq!(resolved.price, money("80"));
    let specific = resolve_price(&rules, item, unit, wholesaler, None).expect("price");
    assert_eq!(specific.source, PriceSource::WholesalerSpecific);
    assert_eq!(specific.price, money("90"));
    let general = resolve_price(&rules[..1], item, unit, wholesaler, None).expect("price");
    assert_eq!(general.source, PriceSource::GeneralDefault);
    let manual = resolve_price(&[], item, unit, wholesaler, Some(money("80"))).expect("price");
    assert_eq!(manual.source, PriceSource::Manual);
    assert!(resolve_price(&[], item, unit, wholesaler, None).is_none());
}

#[test]
fn payment_direction_must_match_party() {
    assert!(Payment::new(
        PartyKind::Farmer,
        Uuid::new_v4(),
        PaymentDirection::ReceivedFromWholesaler,
        money("10"),
        "cash"
    )
    .is_err());
}

#[test]
fn bangla_digits_and_huge_values_are_handled_safely() {
    assert_eq!(
        Money::parse("\u{09e7}\u{09e6}\u{09e6}")
            .expect("money")
            .to_string(),
        "100.00"
    );
    assert_eq!(
        Quantity::parse("\u{09e8}.\u{09eb}")
            .expect("quantity")
            .to_string(),
        "2.5"
    );
    assert!(Money::parse("99999999999999999999999999999").is_err());
    assert!(Quantity::parse("99999999999999999999999999999").is_err());
    assert!(Money::positive("0.001").is_err());
    assert!(Quantity::parse("0.0004").is_err());
}

#[test]
fn comma_decimal_grouping_and_junk_are_handled() {
    assert_eq!(Money::parse("64,79").expect("comma").to_string(), "64.79");
    assert_eq!(
        Money::parse("\u{09ec}\u{09ea},\u{09ed}\u{09ef}")
            .expect("bangla comma")
            .to_string(),
        "64.79"
    );
    assert_eq!(
        Money::parse("38,344.00").expect("grouped").to_string(),
        "38344.00"
    );
    assert_eq!(
        Money::parse("1,00,000").expect("lakh grouped").to_string(),
        "100000.00"
    );
    assert_eq!(
        Quantity::parse("8,5").expect("qty comma").to_string(),
        "8.5"
    );
    for bad in ["12a", "1.2.3", "1e3", "12/3", "", ".", "10."] {
        assert!(Money::parse(bad).is_err(), "{bad}");
    }
    assert!(Quantity::parse("1.2345").is_err());
    assert!(Money::positive("-5").is_err());
}

#[test]
fn phone_validation_canonicalizes_bangla_digits() {
    assert_eq!(
        validate_phone(Some("\u{09e6}\u{09e7}\u{09ed}\u{09e6}\u{09e6}\u{09e6}\u{09e6}\u{09e6}\u{09e7}\u{09e6}\u{09e7}"))
            .expect("phone"),
        Some("01700000101".to_string())
    );
    assert!(validate_phone(Some("01700abc101")).is_err());
    assert!(validate_phone(Some("123")).is_err());
    assert_eq!(validate_phone(Some("  ")).expect("blank"), None);
}
