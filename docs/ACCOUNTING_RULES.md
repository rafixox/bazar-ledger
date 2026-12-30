# Bazar Ledger - Accounting Rules

## 1. Purpose

This document defines the accounting behavior that every UI, local service, API, report, and test must follow. If a business rule is unclear, do not guess. Record an owner decision.

## 2. Parties and balances

### Farmer
A farmer sells goods. The farmer's payable balance represents the amount owed to the farmer.

### Wholesaler
A wholesaler buys goods. The wholesaler's receivable balance represents the amount the operator/market expects to receive from the wholesaler.

### Operator
The operator records transactions and payments. Whether the operator physically holds all funds or only records direct settlements must be confirmed by the owner.

## 3. Sale posting

For each posted sale:
- Increase farmer payable by the sale amount.
- Increase wholesaler receivable by the sale amount.
- Record one sale transaction.
- Do not count it twice in market turnover.

For a line:
`line_total = quantity × unit_price`

For a transaction:
`transaction_total = sum(line_total)`

Use decimal-safe arithmetic and a documented currency rounding policy.

## 4. Payment directions

Two explicit payment directions exist:

### Payment to farmer
- Reduces farmer payable.
- Is recorded as a separate payment event.
- Does not reduce wholesaler receivable automatically.

### Receipt from wholesaler
- Reduces wholesaler receivable.
- Is recorded as a separate receipt event.
- Does not increase farmer payment automatically.

If the operator transfers money from a wholesaler receipt to a farmer, record both events. If the business requires a formal settlement/commission workflow, define it separately.

## 5. Partial payment example

Sale:
- 10 bags of potatoes.
- Rate: ৳400/bag.
- Total: ৳4,000.

Posting:
- Farmer payable increases by ৳4,000.
- Wholesaler receivable increases by ৳4,000.

Wholesaler pays ৳2,500:
- Wholesaler outstanding becomes ৳1,500.

Operator pays farmer ৳3,000:
- Farmer payable becomes ৳1,000.

The two payment events are independent.

## 6. Opening balances

Opening balances must be explicit ledger movements with:
- Party.
- Balance direction.
- Amount.
- Effective date.
- Source/reference.
- Created timestamp.
- Operator.
- Audit history.

Never silently initialize a balance without a ledger entry.

## 7. Editing a posted sale

An edit must be atomic:

1. Preserve the prior transaction version.
2. Reverse the prior financial effects.
3. Apply the corrected transaction effects.
4. Record audit details.
5. Record the audit entry.
6. Commit all changes together.

If any operation fails, roll back the entire edit.

## 8. Voiding

- A posted transaction is voided, not hard-deleted.
- A reversal negates the original financial effect exactly once.
- The original remains visible in history.
- The reason, actor, and timestamp are recorded.
- Reports exclude voided amounts from normal totals while retaining them in audit views.

The same principles apply to payments.

## 9. Units and quantities

- Quantities are meaningful only with their unit.
- Do not combine kg, bag, palla, crate, piece, or maund into one total unless a confirmed conversion exists.
- Conversion factors are item/market-configurable where needed.
- Historical transaction unit labels and conversion context must be preserved.

## 10. Price rules

Price selection:
1. The unit price typed or confirmed at the counter. An operator edit is the
   agreed price and is never silently replaced by a rule.
2. Wholesaler-specific item/unit price, if configured. This is the suggested
   price the counter fills in when the price field is left to the rule.
3. General item/unit default price, used as the suggestion when there is no
   wholesaler-specific rule.

A transaction stores the actual agreed price. Later changes to default prices do not alter historical transactions.

## 11. Reports

Always distinguish:
- Transaction turnover.
- Money received from wholesalers.
- Money paid to farmers.
- Wholesaler outstanding.
- Farmer payable.
- Operator cash balance, only if the cash custody model is confirmed and implemented.

Do not label turnover as cash collected.

## 12. Reconciliation invariants

Tests and diagnostics must verify:
- Every posted sale has corresponding farmer and wholesaler ledger effects.
- Every payment has exactly one appropriate party-balance effect.
- Every reversal negates its source effect exactly once.
- Party balance equals opening balance plus signed ledger movements.
- Report totals reconcile with source records.
- Importing a backup replaces data atomically after validation; a corrupt file changes nothing.

## 13. Arot commission, khajna, and profit

See `docs/AROT_PROFIT_PLAN.md` for cited research. Defaults are off/0;
old sales stay 0 kg, 0 commission, 0 khajna. Dhalta is off: no extra
kg or money is deducted.

- Farmer net = gross − commission. Ledger: `+gross`, `−commission`.
- Wholesaler total = gross + khajna. Ledger: `+gross`, `+khajna`.
- Commission calculation is chosen in Settings, Arot. Per product:
  manual amount with reason, then per line item override, farmer
  override, global setting, otherwise 0. Full sale: manual amount with
  reason, then farmer override, global setting, otherwise 0; one
  commission on total gross or total kg and item rates are not used.
  Basis: percent or taka per kg. Commission never exceeds gross.
  Switching mode affects new sales only; each sale snapshots mode,
  basis, rate, source, kg, and commission. Editing keeps the original
  mode and rates unless changed in the edit dialog with a reason,
  audited before/after. Mixed-mode profit and profile totals sum the
  saved header commission; item summaries allocate full-sale/manual
  commission by kg or gross for reporting only.
- Kg precedence: item+unit pack override, unit default, missing.
  Per-kg charges block saving when kg is missing. Sale lines store
  kg and commission snapshots; later rate changes do not rewrite them.
- Khajna basis: percent, taka per kg, or fixed. Recipient is named
  (samity, market committee, ijaradar, local authority, other).
  Khajna charged/collected is owed onward, never operator profit.
  Collected allocates wholesaler receipts FIFO, khajna before gross
  inside one sale. Still owed = cumulative charged − cumulative paid.
- Profit = commission income + other operator income − expenses.
  Expenses and payouts are separate audited records with optional
  photos; cancelling keeps the record visible as cancelled.
- Money wording stays recorded money, not cash in hand.
