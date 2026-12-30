# Commission per product or full sale (2026-12-30)

Owner feedback: "the commiton on every perdout or on full sell, so add
bitn option" — commission is charged on every product in some markets
and on the full sale in others, so both options now exist.

## What shipped in code

- Settings, Arot: **Commission calculation** choice, custom searchable
  dropdown, plain help under it in English and Bangla.
  - **Per product / প্রতি পণ্যে** (default, v0.8.0 behaviour): each sale
    line uses item rate first, then farmer rate, then the default rate.
    Line kg, rate, source, and commission show in the New sale preview,
    live ledger, farmer profile ledger, copy receipt, and daily/party
    PDFs.
  - **Full sale / পুরো বিক্রিতে**: one commission on the whole sale,
    percent of total gross or taka per kg on total sale kg. Farmer rate
    first, then default. Item rates are not used, and settings, sale
    preview, receipt, and profile say so plainly.
- Switching the setting affects new sales only. Every sale snapshots
  mode, basis, rate, source, kg, and commission (schema v12; existing
  settings and sales migrate as per product, totals untouched).
- Edit sale keeps the original mode and rates. The edit dialog can
  change the mode; saving needs a reason and the audit record keeps
  before/after. Cancel reverses commission with the sale.
- Manual commission amount with reason still wins in both modes.
- Profit report and farmer profile totals sum saved header commission,
  so mixed per-product and full-sale history reconciles. Item summaries
  allocate full-sale/manual commission by kg (per-kg) or gross
  (percent/manual) for reporting only, exact to the taka; stored
  snapshots stay as charged.
- CSV export adds commission_mode, commission_basis, commission_rate,
  commission_source, and line_commission_amount, canonical digits.

## Tests

New Rust tests in `crates/infrastructure/tests/arot_profit.rs`:
per-product mixed item/farmer/default rates (item 0 exemption beats
farmer), full-sale total kg ignoring item rates, mode switch keeps
history and mixed profit/profile/item totals reconcile, edit keeps
original mode and rates unless changed with reason, cancel reverses.
Frontend: Arot settings Bangla full-sale label and help, receipt text
per product and Bangla full sale, edit-sale mode change preview.

Local results before release: cargo fmt/clippy clean, cargo test
workspace 102 passed, pnpm lint/typecheck/test/build recorded in
CURRENT_STATE at release.

## Screenshots

docs/screenshots/commission-settings-full-sale-english-light.png,
commission-sale-per-product-english-light.png,
commission-sale-full-sale-english-light.png,
commission-settings-full-sale-bangla-dark.png,
commission-sale-full-sale-bangla-dark.png. Fictional data, real
components. Example: Potato 10 bag 500 kg at item 3/kg = 1500 plus
Onion 100 kg at farmer 10% = 500, per-product total 2000, farmer net
7000. Same sale full-sale at farmer 1/kg on 600 kg = 600, farmer net
8400, item rates not used.

## Owner retest

Update in-app. Settings, Arot: switch Commission calculation between
Per product and Full sale and read the help line. New sale with two
items: per product shows commission on each line; full sale shows one
commission line and the item-rates note. Save one sale in each mode,
check live ledger, farmer profile, copy receipt, daily PDF, and
Reports, Profit totals. Edit the first sale after switching settings:
it keeps its mode unless changed in the edit dialog with a reason.
Old sales keep their commission. Bangla and dark check included.
