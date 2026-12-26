# 2026-12-26 validation, date/time, simple Payments (v0.2.6)

Owner Mac feedback on v0.2.5, verbatim: "add proper validation, in
field, with proper message" (counter unit and price empty, Save
active, nothing flagged); "show with date time, with AM PM" (ledger
date only); Payments "still look too much confusing... make a simple
solution... easily understandable for any kind of user" (stacked
forms, two generic Save buttons, filler, clipped list, drawer rail
showing shortcut text instead of clean icons).

## Changes

- Inline validation system (`src/shared/validation/`, docs in
  `docs/VALIDATION.md`): save stays enabled and explains the problem;
  error border, icon, plain English/Bangla message under the field;
  blur and save timing, live clear, focus first invalid, notice only
  as backup; warnings (overpayment advance) distinct from errors;
  duplicate warnings separate; aria-invalid/describedby; danger
  token in light/dark/custom themes, focus ring distinct. Applied to
  counter (farmer, wholesaler, item, unit, quantity, price, note,
  quick add), enrollment (name, phone, opening, different-person),
  payments and opening, master item/unit/price rule/merge, profile
  edit/payment/opening/merge/date range, edit/void reason and amount,
  backup import/restore confirmation, reports party and date range,
  settings hex. Rust stays authority; Rust errors map back to fields.
- Date and time: ledger, payments history, profile tabs, reports
  party ledger show "26 Dec 26, 9:41 AM". Date is the selected
  business date; time is the real local entry time from stored UTC
  created_at, never invented. 12 hour AM/PM default, Settings time
  format with 24 hour option and live preview, persisted. Bangla
  numerals with AM/PM. Backup created, diagnostics last backup, and
  enrolled show full date/time; business/daily dates stay date only.
- Payments simple flow: Pay farmer / Receive from wholesaler mode at
  top, picker lists only that kind with code and due label, steps
  1 Who, 2 How much (large amount, full-due button, remaining or
  advance preview), 3 How (method buttons, quiet reference). One
  primary button with exact label, for example "Save payment to
  Abdul Karim", never generic Save. Opening balance and History are
  quiet tabs; history has search, date/time AM/PM, plain direction,
  amount, method, edit/void. No filler copy.
- Drawer rail: square 42px centered icons, tooltip with label and
  shortcut, selected state clear, shortcut text never alone in the
  rail; small-window rail width fixed (a later flex-basis rule was
  overriding the rail). Expanded drawer icons and labels aligned.

## Pre-release test checklist

Automated, run 2026-12-26: cargo fmt --check; clippy --workspace
--all-targets -D warnings; cargo test --workspace 51 passed;
pnpm lint; pnpm typecheck; pnpm test (count in PROGRESS); pnpm build.
New coverage: validator rules each form type, counter missing unit
and price journey with focus, enrollment confirmation message,
payments partial/full-due/advance/receive/opening/history, AM/PM
midnight and noon, 24 hour persistence, Bangla time, backdated
business date with real entry time, import confirmation message.

Manual evidence: screenshots from the real Tauri app under Xvfb with
fictional dummy data (counter validation English and Bangla burgundy,
ledger date/time, payments pay/receive/opening/history, enrollment,
settings time format, drawer rail). Temporary screenshot harness
removed and verified absent by grep.

Not done here: real Mac/Windows install, upgrade, and in-app update
smoke (TASK-1005/1006, IN_REVIEW); OS code signing (BLK-012); PRD
reconciliation (BLK-009).
