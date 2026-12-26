# QA session report - 2026-12-26

Owner request, verbatim: "pls test all module, one mhy one, check onter lonks,
adta flow, states, and imporvemts if any, imporve cod"

Method: baseline verified at `d949060` (cargo 32 tests, npm 28 tests, CI green),
then three parallel read-only audits (Rust backend, frontend, interlinks/data
flow) plus direct code reading of every module. Every confirmed bug was fixed
with a regression test. Fixes landed in feature commits on `main`:

- `a777200` docs: start full QA session task tracking
- `e5ccd74` fix: manual price wins, merged and inactive guards, real date validation
- `3ea07d0` fix: restore rollback safety, live-file guards, schema v5 indexes
- `b7b2dbf` fix: custom reason dialogs, busy guards, stale state and price autofill

## Module by module

### 1. Domain (money, quantity, sale, ledger, pricing)

Tested: decimal rounding, sale totals, ledger effects, payment direction,
void/reversal, price precedence, zero/negative/huge/rounding inputs.

Bugs fixed:
- Manual counter price was silently ignored when a price rule existed. The
  preview total and the saved total could differ. Manual price now wins;
  wholesaler rule then general rule are suggestions only (`e5ccd74`).
- Bangla digits (for example ১০০) were rejected in money/quantity. They are
  now normalized before parsing, in Rust and in the counter preview.
- Huge decimal inputs could panic on overflow. Money is capped at
  999,999,999,999.99 and quantity at 1,000,000,000 with a clear error;
  arithmetic uses checked operations.
- Tiny values that round to zero (0.001 money, 0.0004 quantity) are rejected
  and covered by tests.

### 2. Application service (use cases, duplicates, merge, aggregates)

Tested: every use case, error paths, duplicate checks, merge, profile totals,
dashboard aggregates, reconciliation (sale increases farmer payable and
wholesaler receivable equally; payments never settle the other side; balance
equals opening plus signed movements).

Bugs fixed:
- Date validation was shape-only: `2026-02-31` and `2026-99-99` passed. Real
  calendar validation now, plus from/to range checks and list-date validation.
- Blank edit/void/merge reasons were accepted. A reason is now required so the
  audit history stays clear.
- Inactive or merged parties, items, and units could be used in new sales.
  New sales now require active parties/items/units. Payments and opening
  balances to a merged party are blocked with a pointer to the surviving
  party; settling an inactive party with a balance is still allowed.
- Price rules accepted a farmer as the wholesaler and inactive items/units.
  All references are now validated. Price rules can also be deleted, and the
  suggested-price response is the real rule instead of a fabricated one.
- Zero opening balance at enrollment was silently dropped. It now explains
  itself. Confirming a same-name different person now requires a phone or
  address that actually differs from the matched party.
- Duplicate check ignored address. Same name plus same address is now its own
  warning type, and a merged party's duplicate card points at the surviving
  party instead of offering reactivation.

### 3. Infrastructure and SQLite (schema, migrations, backup)

Tested: schema v1 to current migrations with data, constraints, atomicity,
indexes, queries, backup snapshot, `.bazarledger` round trip, legacy `.db`
import, corrupt and wrong files, safety backup before import.

Bugs fixed:
- A merged-away party could be reactivated as a live duplicate with zero
  balance. Update now refuses merged parties in the service and in SQL.
- Merge balance check ran after commit. It now runs inside the transaction;
  merging an already-merged party or into an inactive primary is refused, and
  merge no longer force-reactivates the primary.
- Backup, export, or restore could target the live data file and destroy it.
  All three now refuse the live path.
- A failed import could leave the app with a closed database and the bad file
  in place. Import now stages, migrates, and integrity-checks a copy first,
  swaps with rollback, reopens the previous data on failure, and gives the
  imported data a fresh device identity for this machine.
- Import preview to confirm had a file-swap gap. Preview now carries the file
  SHA-256 and confirm aborts if the file changed.
- Backup validation only checked 3 tables; it now checks the full required
  table set. Manifest format version below 1 is rejected, and manifest and
  database entry sizes are capped.
- Export replaced the destination by deleting it first; a failed rename lost
  the previous backup. Replace now rolls back. `last_backup_at` is written
  before the snapshot so the backup file contains it, and reverted on failure.
- Automatic backup used the UTC date (wrong before 06:00 in Dhaka), never
  refreshed during the day, and a corrupt file blocked new backups. It now
  uses the local date and refreshes today's file atomically at startup.
- Schema v5 adds indexes for payments by date, ledger by kind, audit by
  entity, opening balances, and case-insensitive item/unit names. Party list
  balances are batch-loaded instead of one ledger scan per party.
  Diagnostics uses quick_check instead of a full integrity scan on every
  refresh.
- Search LIKE wildcards were not escaped: searching `%` matched everything.
  Patterns are escaped everywhere, and party search also matches address.
- Duplicate item names were allowed and duplicate units leaked raw SQLite
  errors. Both now return friendly conflict messages.

### 4. PDF and CSV

Tested: content against ledger data, empty data, long names, Bangla honesty,
file naming.

Bugs fixed:
- Item activity and profile item summary counted lines, not sales. A sale with
  two lines of the same item counted twice. Distinct sales are counted now.
- CSV had no UTF-8 BOM (Bangla names broke in Excel), no formula-injection
  guard, and no note column. All three fixed.
- PDF lines were silently truncated at 112 characters, which could cut off
  amounts. Lines now wrap. The non-Latin note also triggers for item,
  payment, address, and phone text, not only sale party names.
- Daily PDF silently capped at 500 sales/payments. The cap is now 100,000 and
  the export uses the selected business date instead of the report range end.

### 5. Tauri commands and DTOs

Tested: all 36 commands traced against client wrappers, DTOs, service, store,
and every frontend caller. No command was unwired.

Bugs fixed:
- Sale note and payment reference were write-only and erased on edit. They are
  in the DTOs, displayed in ledger/payments/profile, loaded into the edit
  form, and preserved.
- Errors reached the UI as raw English with code prefixes, including SQL text
  and UUIDs. The UI now shows a localized headline and hides unsafe detail.
  File dialog titles are localized. Record sale/payment inputs are typed on
  the client instead of `unknown`.

### 6. Frontend shell (drawer, navigation, shortcuts, theme, language, date)

Tested: drawer expand/collapse/persist, all views, Alt+1..4, theme, language,
business date state, status indicators.

Bugs fixed:
- Refresh was all-or-nothing and racy: one failing call left all state stale,
  and rapid date changes could resolve out of order. Refresh now applies
  partial results with a sequence guard.
- Notices never dismissed. Success notices clear after 5 seconds, errors
  after 12, both still dismissible.
- The business date never rolled over at midnight. It now follows the day
  unless the operator picked a different date.
- Alt shortcuts fired while a modal was open; they no longer do. The drawer
  backup button said "Backup to file" but only navigated; it now says
  "Reports and backup". The database status dot showed red before first load;
  it is neutral until diagnostics arrive. Two nav items claimed
  `aria-current`; only one does now. Dashboard labels said "today" for the
  selected date; they say "selected date" in English and Bangla.

### 7. Counter and live ledger

Tested: sale end to end, price autofill and override, duplicate submit, form
reset, resizable/maximize/minimize panels, form preservation, ledger refresh
after save/edit/void.

Bugs fixed:
- Quick-enroll modal was nested inside the sale form, so enrolling could also
  submit the sale. The modal is now outside the form, with a regression test.
- Price autofill went stale when wholesaler, item, or unit changed, and async
  suggestions could overwrite newer input or the wrong line. Lines now track
  manual versus suggested price with stable ids and sequence guards; changing
  wholesaler re-suggests; after save the kept line re-suggests.
- Editing a sale wiped its note and could not change the business date. The
  note loads, and edit starts from the sale date in the drawer so the date can
  be moved deliberately. Edit reversals are dated on the original date so the
  old date nets to zero.
- An inactive first party could be auto-selected while hidden from the picker.
  Only active parties auto-select.
- View switches unmounted forms and lost in-progress entry. Main views stay
  mounted and hidden, so counter, payments, master data, and reports drafts
  survive navigation, language, theme, and date changes.

### 8. Master data, enrollment, profiles

Tested: CRUD, deactivate/reactivate, duplicate warnings, merge, profile
sections and empty states, navigation and back, counterparty links.

Bugs fixed:
- Enrollment opening balance was dated today instead of the selected business
  date. The business date is passed through from counter and master data.
- A failed duplicate check silently unblocked enrollment. It now blocks with
  a clear message; the backend guard remains as the second line.
- "Use existing" in master data left the form filled. It clears now.
- Merged parties showed as merely inactive with an Activate button. They show
  as merged with no activate/edit actions, in master data and profile.
- Profile load-more dead-ended at 200 rows. The service cap is 10,000 and
  profile loads are sequence-guarded against stale responses.
- Item/unit forms cleared before the save result, losing input on error. They
  clear only on success, like payments.

### 9. Payments and reports

Tested: payment, receipt, opening balance, direction labels, daily summary,
party ledger, date filters, totals against Rust.

Bugs fixed:
- No in-flight guard on payment, merge, import, restore, or profile actions:
  a double click could post two payments. A shared busy guard with a ref now
  covers payments, master data, reports, profile, and ledger void.
- Payment and opening forms cleared amounts before success. They clear only
  after the record posts, and the toast shows the posted amount.
- Automatic-backup restore was one click with no preview. It now previews
  counts and balances and requires the same understood confirmation as file
  import, with checksum verification.
- Reports kept pre-import ledger, activity, and auto-backup state. Import and
  restore clear local report state, refetch auto backups, and clear any
  in-progress sale edit or open profile from the old data.
- Method and movement labels were raw English or snake_case. They are
  localized, including reversals. Money formatting follows the UI language,
  with Bangla digits in Bangla and the minus sign before the taka sign. Two
  corrupted Bangla strings (reports, ledger) are fixed, with a test that
  fails on replacement characters.

### 10. Custom controls

Tested: SearchableSelect, DatePicker, TimePicker, Checkbox, SearchInput for
keyboard, focus, click-outside, empty, disabled, and Bangla states. Grep proof:
zero native select/date/time/checkbox/search controls in `src/`, and now also
zero `window.prompt`, `window.confirm`, or `alert(`.

Bugs fixed:
- Edit and void flows used native `window.prompt`, and cancelling the
  edit-reason prompt still performed the edit. A custom ReasonDialog now
  handles sale edit, sale void, payment edit (amount and reference), and
  payment void. Cancel and Escape abort; a reason is required.
- Checkbox toggled twice on Space (keydown handler plus native button click).
  It toggles once now.
- SearchableSelect Home/End/Page keys could highlight disabled options, and
  typing highlighted the first row even if disabled. They skip disabled rows.
  Clear and options aria labels are localized.
- DatePicker accepted impossible dates by rolling over (2026-02-31 became
  March 3). Parsing validates the real calendar date. Month/year aria labels
  are localized and the Today button disables outside the allowed range.

### 11. State overall

Covered above: stale data after mutations, refresh triggers, loading/error/
empty states, double-click races, state after import, and state after
language/theme/date changes mid-flow. Form drafts survive view switches;
report state does not survive import; profile and refresh responses cannot
overwrite newer state.

### 12. End-to-end interlinks

Scripted in Rust regression tests: enroll farmer and wholesaler, opening
balance, sale, dashboard and both profiles reconcile, payment and receipt,
edit sale across dates, void sale and totals revert, price rule into counter
pricing with manual override, backup export, checksum-verified import into a
fresh database, failed import leaves current data usable, and live-file
refusals. Frontend tests cover quick-enroll form isolation, inactive
auto-select, reason dialog cancel/required, duplicate enrollment, profile
sections, controls, i18n, and styles.

## Verification

- `cargo fmt --all --check`: pass
- `cargo clippy --workspace --all-targets -- -D warnings`: pass
- `cargo test --workspace`: 49 passed (was 32)
- `cargo check` in `src-tauri`: pass
- `npm run lint`: pass
- `npm run typecheck`: pass
- `npm test`: 36 passed (was 28)
- `npm run build`: pass
- CI: green on the frontend batch commit; the intermediate backup commit
  failed the Tauri check because the command layer had not been updated yet,
  which the next commit fixed
- Grep proofs: no native controls, no window.prompt/confirm/alert, no emojis,
  no em dashes in UI/README/docs, border radius only via the 2px/4px tokens

## Left, with honest reasons

- BLK-009: PRD.md is still missing; interim assumptions stand.
- BLK-012: signing still needs the owner's Apple and Windows certificates.
- Manual macOS/Windows install, upgrade, and uninstall smoke still needs real
  machines (TASK-1005/1006 stay IN_REVIEW).
- PDF still uses a Latin font; Bangla names show as ? with an in-document
  note, while full names remain in the app and CSV (DEC-009). Embedding a
  Bangla font is a separate decision because of installer size and licensing.
- Opening balances have no edit/void flow; a wrong opening balance is
  corrected with a compensating opening entry so history stays explicit.
- Lists show the latest 500 sales and payments in the shell; older records
  remain reachable through profiles, reports, CSV, and PDF.
