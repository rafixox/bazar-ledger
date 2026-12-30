# Arot profit system and input dialogs (2026-12-30, review branch)

Branch: `feature/arot-profit` from v0.7.8 main (`bbf76e9`).
Status: IN_REVIEW. Not merged, not tagged, not released. v0.7.8 main
is undisturbed.

## Research

`docs/AROT_PROFIT_PLAN.md` is the cited plan. No single Bangladesh
government commission rate exists for the app to embed; percent and
taka-per-kg commission both occur, khajna/hasil is separate money
owed onward (samity, market committee, local authority, ijaradar),
and dhalta stays off with no extra weight or money deduction.

## Equations

- Gross `G` from sale lines. Farmer commission `C`: farmer net
  `G - C`. Khajna `K` charged to the wholesaler: wholesaler total
  `G + K`, owed onward to the named recipient, never operator profit.
- Ledger: farmer `+G`, `-C`; wholesaler `+G`, `+K`. Edit/cancel
  reverses and reposts atomically.
- Net profit = commission income + other operator income - operator
  expenses. Khajna charged/collected/paid/owed reported separately.
  Recorded money only; no cash-in-hand claim.
- Commission precedence: manual per-sale amount with reason, farmer
  override, item override per line, global setting, else 0. Override
  rate 0 exempts. Kg precedence: item+unit pack override, unit
  default, else missing (blocks per-kg charges, warns otherwise).
  Snapshots on header and lines; later rate/conversion changes never
  rewrite history.
- Defaults off/0 everywhere. Schema v11 backfills old sales to
  0 kg / 0 charge with farmer net and wholesaler total equal to the
  old gross. Migration column adds are guarded so a reset
  user_version re-migrates without duplicate-column failure or
  clobbering commission snapshots.

## Surfaces

Settings Arot tab (rates, recipient, equations, dhalta-off note),
sale preview with kg/commission/farmer net/khajna/wholesaler total
and manual commission with reason, Master kg weights and item/unit
overrides, farmer commission override in edit details, live ledger,
profile totals, receipt copy, compact ruled PDF, CSV columns,
Reports Profit tab (range, net profit, kg average, khajna
charged/collected/paid/owed, top items/farmers/wholesalers,
expenses/other income/khajna payouts with photo, edit, confirmed
cancel, audit), dashboard/footer net profit, day close.
Local backup keeps photos/login; cloud copy strips party/receipt
photos, sessions and login hashes. Device sync carries arot
settings, kg weights, operator entries and payouts, never photos
or credentials.

## Input dialogs (owner screenshot 2026-12-30)

The Add old due inline form pushed profile filters and tabs down
with a generic Save and no party name. Short record forms now open
in the shared `InputDialog` over the page, which does not move:
title names the action, subtitle names party/recipient, exact
primary label beside Cancel, Escape/backdrop cancel, Tab trapped,
focus returns to the opening button. Converted: profile Record
payment/receipt, Add old due, Join; profit Add/Edit expense, other
income, Record/Edit khajna payout. Already dialogs and audited:
enrollment, item, unit, kg weight, set price, master join, edit
details, reason/confirm/photo dialogs. Staying inline by design:
counter sale form, payments page forms, search, filters, settings
tabs including Arot rates.

## Screenshots (fictional, working progress)

- docs/screenshots/arot-settings-bangla-dark-working-progress.png
- docs/screenshots/arot-sale-preview-bangla-dark-working-progress.png
- docs/screenshots/arot-profit-bangla-dark-working-progress.png
- docs/screenshots/arot-settings-english-light-working-progress.png
- docs/screenshots/arot-sale-preview-english-light-working-progress.png
- docs/screenshots/arot-profit-english-light-working-progress.png
- docs/screenshots/arot-profit-small-extra-working-progress.png
- docs/screenshots/dialog-old-due-bangla-dark-working-progress.png
- docs/screenshots/dialog-record-payment-bangla-dark-working-progress.png
- docs/screenshots/dialog-khajna-payout-bangla-dark-working-progress.png
- docs/screenshots/dialog-old-due-bangla-small-extra-working-progress.png

## Verification

Cargo workspace 93 passed, pnpm 169 passed (29 files), lint, typecheck, build, cargo fmt --check, clippy -D warnings, and Tauri check passed (existing unused keyring manifest warning).
Owner review and Mac retest pending; exact checklist is in the
pull request.
