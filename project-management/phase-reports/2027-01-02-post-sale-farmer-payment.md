# Post-sale farmer payment and no raw IDs (TASK-481)

Date: 2027-01-02. Owner feedback with Mac screenshot: the sale-saved
snackbar showed a raw short ID `(6de5ac17)`. Owner asked for no ID
anywhere in the UI, plus two buttons after a sale: pay the farmer
with needed information prefilled, and add an advance payment to any
farmer with a proper ledger entry after.

## Raw ID audit

Four user-facing raw sale-ID displays found and removed:

- Sale-saved snackbar `sale.id.slice(0, 8)`.
- Edit-reason dialog title `editing.id.slice(0, 8)`.
- Cancelled-sale snackbar `sale.id.slice(0, 8)`.
- Cancel-sale confirmation body `{id}` placeholder.

Sale success now reads `Sale saved: {farmer} · Farmer net {amount}`;
edited sale `Changes saved: {farmer} · {gross}` with no post-sale
payment buttons, so an edit cannot trigger an accidental second
payment. Cancel messages name farmer, wholesaler, and amount.
Receipt text, profile, payments, reports, backup, sync, and PDF
paths audited: remaining ID uses are internal keys, props, and API
arguments. OAuth client ID labels in sync settings are user-entered
provider setup fields, kept. Party codes F-0001/W-0001 are business
codes the owner asked to show beside names; kept.

Guard: `src/app/noRawIds.test.ts` walks non-test `src/**/*.ts(x)`
and fails on `.id.slice(`, an ID interpolated into notify/title/
body/label/text, or a `{id}` message placeholder; it also asserts
F/W codes stay in party options and the post-sale dialog.

## Sale success actions

The snackbar now supports multiple actions on a second row under
the text (grid layout, close stays top right, actions wrap).
Action notices stay 15 seconds; hover/focus still pauses dismissal.
A new sale offers exactly two buttons, Bangla and English:

- Pay farmer now / এখন কৃষককে টাকা দিন
- Add advance payment / অগ্রিম পরিশোধ যোগ করুন

Senior decision: no third wholesaler-receipt button. The owner
asked for two farmer buttons; a third would clutter the snackbar,
and wholesalers commonly stay on credit. Receive from wholesaler
remains in Payments and the wholesaler profile.

## Pay farmer now dialog

Prefilled amount is the farmer net from this sale, editable.
Summary shows wholesaler name/W-code, item lines with quantity and
unit, gross total, commission, farmer net, due before this sale
(balance captured before saving), due after this sale (before plus
net), and balance after the typed payment. Method chips
Cash/Bank/Mobile banking/Cheque (remembered), custom date picker
prefilled with the sale date, optional receipt number. Primary
label: Save payment to {farmer}. Balance previews use exact BigInt
paisa arithmetic (`addMoneyAmounts`, `balanceAfterFarmerPayment`),
no binary floating point.

## Add advance payment dialog

Searchable farmer picker, starts on the sale farmer, changeable to
any active farmer; options show name, F-code, due/advance label,
phone/address where present. Amount starts empty. Current balance
and balance-after preview, method chips, custom date picker,
optional note/receipt field. Overpayment and advance warnings
reuse the existing localized messages.

Senior decision: the payment model has a free-text `reference`, not
a separate note column. The advance dialog labels it
Note / receipt no. (optional) and stores it as the payment
reference instead of adding a schema migration for this patch.

Both dialogs save through the existing Rust-backed
`api.recordPayment` (farmer, paid_to_farmer), the same ledger path
as Payments and profile, so ledger, balances, profile, due list,
dashboard, and reports move together. Success snackbar names the
farmer and amount, no ID. Cancel/Escape/backdrop closes with no
entry. Primary is the shared ActionButton, so Done/Try again
animation applies. Small Extra-large (800x550) uses a two-column
summary/fields layout with pinned actions; body scrolls inside
only, no visible scrollbar.

Edge: if commission equals gross, farmer net is zero and the pay
amount prefills 0; validation requires a positive amount, so the
operator edits it or uses Add advance payment instead.

## Tests

- Frontend 214 passed (35 files), including new
  PostSalePaymentDialog tests: full-net payment leaves earlier due,
  partial payment, advance to a farmer with due, advance to a
  settled farmer, cancel with no recordPayment call; SaleEntry
  integration: exact success text, raw ID absent, two actions,
  Pay opens prefilled dialog; snackbar multi-action test; no-raw-ID
  guard; exact decimal balance previews.
- Rust: new store test
  `post_sale_full_payment_then_advance_reconciles_ledger_profile_and_due`
  proves sale 4000, pay full net to zero, advance 700 by mobile
  banking, ledger running balance -700, profile -700, dashboard
  paid 4700 and farmer payable -700, due follow-up advance 700
  with the farmer absent from due entries.
- Lint, typecheck, build, fmt, clippy, cargo tests, Tauri check:
  see CURRENT_STATE.md for the release evidence line.

## Screenshots (fictional data, real components and CSS)

- docs/screenshots/sale-success-actions-english.png
- docs/screenshots/sale-success-actions-bangla.png (dark)
- docs/screenshots/pay-farmer-now-dialog.png
- docs/screenshots/add-advance-payment-dialog.png
- docs/screenshots/post-sale-payment-small-extra.png (800x550,
  Extra large)

Screenshot harness files were deleted before commit and verified
absent from git status.

## Owner Mac retest

Update in-app. Save a new sale: snackbar top right shows farmer
name and farmer net, no raw ID, with Pay farmer now and Add
advance payment. Pay full and partial; check ledger, profile, and
due list. Add advance to the sale farmer and another farmer, one
with due and one settled; check balance-after preview and profile.
Cancel either dialog: no payment entry. Cancel and edit a sale:
names and amounts only, no raw ID. Bangla/English, dark/light,
small window Extra large.
