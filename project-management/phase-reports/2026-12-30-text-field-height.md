# Text field height balance (2026-12-30)

Owner feedback: "increse the textfioeld size a little bit also, so
there are a ui balance" after major primary buttons became 44px and
secondary buttons stayed 38px in v0.7.7.

## Change

- New shared token `--field-h`: 42px normal, 36px compact density,
  multiplied by the text-size scale.
- Applied at the shared CSS root to every text/numeric input,
  searchable dropdown trigger, date/time picker trigger, and search
  field. Textareas start at twice the field height.
- Modules checked rendered: counter and live ledger, payments and
  history, master data and set-price dialog, enrollment dialog,
  farmer profile filters/custom dates, reports daily/party date
  ranges, backup, settings appearance/store/security/cloud/App
  color hex, login, and dialogs.
- Secondary buttons stay 38px (32px compact). Full-due and Show/Hide
  stay secondary height and align beside fields.
- Paired exceptions: picker Add beside its dropdown matches the
  42px field; inset chevron/clear squares sit inside the field with
  matching text padding so they do not overlap.
- Login fields stay 46px beside 48px Sign in/Create account actions.
- Dense ledger header search/filter and pagination keep the 34px
  table token (30px compact) so dense rows do not grow. This is the
  one deliberate field exception.

## Rendered proof

Fictional dummy data, real React app, temporary harness deleted
before commit.

- Payments Bangla 1600x1000: picker, amount, receipt fields and
  picker Add 42px; Save payment 44px; full-due and secondary 38px;
  no horizontal overflow.
- Counter English 1600x1000: farmer/wholesaler/item/unit pickers,
  quantity, price, note, Add, and sale-date picker 42px; Save sale
  44px; secondary 38px; dense ledger search/filter/pagination 34px.
- Login English 1600x1000: username/password 46px; Sign in/Create
  account 48px.
- Add farmer dialog 1600x1000: dialog fields and Master search
  42px; Add farmer 44px; Show inactive and secondary 38px.
- Payments Bangla small Extra large 800x550: fields/Add 54.6px,
  primary 57.2px, full-due/secondary 49.4px; scroll width equals
  viewport width, no horizontal overflow.
- Also rendered and inspected: counter Bangla dark, payments English
  dark compact (field/Add 36px, primary 37px, secondary/full-due
  32px), master Bangla, reports, backup Bangla dark, profile,
  settings Bangla dark, settings store/security/cloud, App color
  with custom burgundy, login Bangla dark custom, dialog Bangla
  compact, and small Extra large counter/master/profile/settings.
  No horizontal overflow, clipping, or wasted-space regression found.
  Radius stays within 4px and no visible scrollbars were introduced.

Screenshots:

- `docs/screenshots/payments-bangla-field-balance.png`
- `docs/screenshots/counter-field-balance.png`
- `docs/screenshots/login-field-balance.png`
- `docs/screenshots/dialog-field-balance.png`
- `docs/screenshots/payments-small-extra-field-balance.png`

## Verification

Local: pnpm 165 passed (27 files), lint, typecheck, build green;
cargo workspace 87 passed, fmt check, clippy `-D warnings`, and
Tauri `cargo check --all-targets` green. CI and release evidence
are recorded in the final delivery report.
