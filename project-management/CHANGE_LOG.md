# Change Log

## 2027-01-02 - v0.8.9 post-sale farmer payment, no raw IDs

- No raw internal ID is shown anywhere in the UI; sale messages
  name the farmer and amount, and F/W party codes stay.
- After a sale is saved, Pay farmer now opens with the farmer net
  prefilled beside gross, commission, and due before/after, and
  Add advance payment pays any farmer ahead of the next sale.
  Both save proper ledger payments in Bangla and English.

## 2027-01-02 - v0.8.8 inline commission

- No commission dialog. New sale percent and amount fields update
  each other live beside Add commission; Settings rate prefills,
  per-kg shows equivalent percent, unadded changes are marked and
  block Save sale.

## 2026-12-30 - v0.8.5 PDF compactness CI fix

- Party ledger PDFs no longer balloon around midday: the date
  column now fits Bangla date plus time on one line at 12 o'clock
  in every date format. Commission and khajna detail prints once:
  sale row items, commission row one equation, khajna row one
  equation with recipient; daily zero arot rows are omitted.
  Sample farmer ledger with commission: 7 pages to 3.

## 2026-12-30 - v0.8.3 restore preview dialog

- Backup file details no longer expand inline on the login page.
  Restore backup opens a proper dialog on login, in Backup and
  restore, for automatic backups, and for cloud download preview,
  with compact counts, replace warning, and Restore this backup
  beside Cancel. Escape or Cancel returns to the unchanged page.

## 2026-12-30 - v0.8.2 stale version label fix

- Settings, drawer, and App health no longer show v0.6.0 on a new
  install. Diagnostics, backup manifest, and PDF default version now
  come from the same workspace version as package, Tauri, and the
  desktop crate; the frontend fallback is built from package.json.
  A guard test fails if any version source differs. The updater
  comparison already used the real installed version.

## 2026-12-30 - commission per product or full sale

- Settings, Arot: Commission calculation choice. Per product charges
  each line (item rate, then farmer, then default) with line kg, rate,
  and commission in preview, ledger, receipt, and PDF. Full sale
  charges one commission on total kg or gross (farmer, then default);
  item rates are not used and the app says so. Switching affects new
  sales only; saved sales keep their mode and rates (schema v12).
  Edit keeps the original mode unless changed with a reason. Mixed
  history reconciles in Profit and farmer profiles. Report:
  phase-reports/2026-12-30-commission-modes.md.

## 2026-12-30 - price change graph (review branch, not released)

- Reports -> Price changes and a chart dialog on each Master data
  item: searchable item selector, Today / Last 7 days / Last 30
  days / Custom, daily weighted average price line with
  lowest-highest band, hover/keyboard tooltip and data table
  (average, lowest, highest, sales, kg), summary with latest
  price and taka/percent change vs previous day and range start.
  Per-kg normalization from saved kg snapshots, then today's
  pack/unit kg; non-convertible lines excluded and counted,
  never mixed; no kg anywhere falls back to the dominant unit,
  labelled. Cancelled sales excluded, edited sales current.

## 2026-12-30 - arot profit (review branch, not released)

- Branch feature/arot-profit: kg conversion, farmer commission
  (gross - commission = farmer net), wholesaler khajna
  (gross + khajna, owed to named samity/recipient, never profit),
  expenses/other income, net profit report, schema v11, defaults
  off/0, old sales 0, dhalta off. Shared InputDialog converts
  old due/record/join/expense/payout inline forms to dialogs.
  Report: phase-reports/2026-12-30-arot-profit.md.

## 2026-12-30 - v0.7.8 text field height balance

- Text fields a little taller for UI balance: shared `--field-h`
  42px (36px compact, text-size scaled) for every text/numeric
  input, searchable dropdown, date/time picker, and search field.
  Primary stays 44px, secondary 38px, login field/action 46/48px.
  Picker Add matches its field; dense ledger search/filter and
  pagination keep the 34px table token. Report:
  phase-reports/2026-12-30-text-field-height.md.

## 2026-12-30 - v0.7.7 primary height, secondary fill, photo chooser

- Major filled primary actions 44px (compact 37px); secondary stays
  38px (compact 32px); login actions 48px. Secondary and filter
  controls get a muted fill, selected gets a stronger tint and
  accent border. Every photo entry (party, sale receipt, payment
  receipt) opens a chooser: select from this device or Wi-Fi phone
  camera, existing preview, replace, confirmed remove. Report:
  phase-reports/2026-12-30-primary-secondary-photo-chooser.md.

## 2026-12-30 - v0.7.6 logo, violet, split login, license

- Abstract ব logo, Bazar Violet default, split login with Create account and update check, proprietary all-rights-reserved license, refreshed README/screenshots. Report: phase-reports/2026-12-30-logo-violet-login-license.md.

## 2026-12-29 - v0.7.5 login first, create account

- Startup always sign-in; Create account quiet when no account
  exists; existing data and logins untouched; instant-entry prompt
  and wizard removed. Report: phase-reports/2026-12-29-login-first.md.

## 2026-12-29 - v0.7.4 number localization and numeric validation

- Every module: Bangla digits with lakh grouping in Bangla UI,
  Latin lakh in English (counter, ledger, payments, master,
  enrollment, profiles, reports, dashboard, counts, pagination,
  dates/times, backup preview, settings, cloud, color, confirm
  dialogs, copy text, snackbars, PDFs).
- Every numeric field accepts only valid numbers: letters/symbols
  blocked with under-field BN/EN message, Bangla digits and comma
  decimal accepted, money 2 / quantity 3 decimal places, Rust
  rejects the same. CSV/backup/storage stay canonical Latin.
  Report: phase-reports/2026-12-29-number-localization.md.

## 2026-12-28 - v0.6.7 day close, dues, UI/UX audit fixes

- Senior PM improvements merged (PR #1): Reports Day close and
  dues, FIFO due ageing with advance separated, backup health,
  copy sale/payment receipt, balance proof, and day summary.
- Deep UI/UX audit fixes: ruled day-close strip, backup line,
  due equations and filtered capped due list, party PDF movement
  detail and compact reconciliation, compact centered table rows,
  profile filter presets and tab filters, modal focus, shared tabs,
  TimePicker keyboard, contrast and plain-copy fixes.
  Report: phase-reports/2026-12-28-ui-ux-audit.md.

## 2026-12-28 - v0.6.6 dense tables, chronology, compact PDFs

- Owner screenshot: live ledger rows about 110px, seven visible,
  centered avatars/codes, oversized actions/header/pagination,
  non-chronological order. Shared PartyIdentity, dense table token
  (34px header/actions/pagination, 54px one-item rows, 14 visible
  at 1600x1000), top-aligned cells, business-date-first sorting
  everywhere. Same release as the compact ruled PDF redesign below.
  Cargo 77, pnpm 139.

## 2026-12-28 - v0.6.6 compact ruled PDF layout

- Owner feedback: v0.6.5 PDFs looked like generic AI card design
  with wasted space. Rebuilt as compact traditional ledger
  documents: white page, hairline rules, double rule at grand
  totals, ruled summary strip, plain table headers, dense rows,
  date and time on one line. Dummy F-0001 152 entries went from
  9 pages to 4 pages; dummy daily summary from 3 pages to 2 pages.
  Shaped Bangla, totals, repeated headers, and selectable text kept.

## 2026-12-28 - Fresh dummy 2-month backup delivered (not in repo)

- New fictional backup `bazar-ledger-dummy-2-months-2026-12-28.bazarledger`
  for testing all use cases on v0.6.5 and the senior PM branch:
  28 Oct to 27 Dec 2026, Fridays light or empty, Bangla conjunct and
  long English names, party photos, settled and advance parties,
  old and recent dues, empty party/item/day, large and small sales,
  edited and cancelled records, notes and receipt references.
  Generated through the real service and backup export (generator
  deleted, not committed), verified by preview, fresh import, dummy
  login, diagnostics, totals reconciliation, re-export round trip,
  and rendered Bangla daily and party ledger PDFs. Schema 9.
  Import replaces current data and login after preview and safety
  backup; export a real backup first.

## 2026-12-28 - v0.6.5 professional PDF layout

- Daily summary and party ledger PDFs rebuilt as proper A4 documents:
  store header with logo, summary band, tables with repeating headers,
  reconciliation totals, signature lines, Page X of Y. Embedded IBM
  Plex Sans and Noto Sans Bengali with correct Bangla shaping; app
  language and date/time preferences honored; professional filenames.
  Cargo 75, pnpm 136.

## 2026-12-28 - v0.6.4 searchable dropdown Add row

- Farmer, wholesaler, item, and unit entry pickers show an Add row
  beside the searched name when there is no exact match; the add
  form opens with the name prefilled, saving auto-selects and
  preserves the original form, cancelling keeps the search text.
  Exact matches hide the Add row; duplicate prevention unchanged.
  Filter/merge pickers left unchanged. Cargo 70, pnpm 136.

## 2026-12-27 - Dummy 2-month backup delivered (not in repo)

- Fictional 2-month backup generated through the real service and
  backup export, verified by fresh import, login, diagnostics, and
  re-export round trip. File kept outside the repo in
  your_files/bazar-ledger-dummy/. Store Rahim Traders (Dummy),
  username dummy. Import replaces current data after preview and
  safety backup; login changes to the dummy login.

## 2026-12-27 - v0.6.3 remove add-three-things banner

- New sale counter starts clean: setup checklist banner removed
  completely, no replacement, no gap. Add paths stay beside the
  pickers, in empty dropdowns, and in Master data. Cargo 70,
  pnpm 124.

## 2026-12-27 - v0.6.2 responsive and text-size proof

- Text size setting (Small/Default/Large/Extra large) scales type
  and control height; no text out of components at small screen or
  big font; counter stacks and drawer rails by width and text
  size; rendered matrix evidence. Cargo 70, pnpm 123.

## 2026-12-27 - v0.6.1 height and spacing system

- Rendered audit of every screen; one control height (38/32) and
  one spacing scale system-wide, sync gapping fixed, primary
  auto-width, single-edge focus, guard tests. Cargo 70, pnpm 118.

## 2026-12-27 - v0.3.0 token, font, Settings tabs

- Stay signed in for 7 days, bundled professional fonts, Settings
  tabs, Alt drawer shortcuts removed. Cargo 62, pnpm 112.

## 2026-12-26 - Full QA session

- `a777200` docs: start full QA session task tracking
- `e5ccd74` fix: manual price wins, merged and inactive guards, real date validation
- `3ea07d0` fix: restore rollback safety, live-file guards, schema v5 indexes
- `b7b2dbf` fix: custom reason dialogs, busy guards, stale state and price autofill

Module-by-module report with bugs, fixes, and verification:
`project-management/phase-reports/2026-12-26-qa-session.md`.
Verification: cargo fmt/clippy `-D warnings` pass, cargo test 49 passed,
pnpm lint/typecheck/test (36)/build pass, Tauri cargo check pass, CI green.

## 2026-12-26 - First full implementation session

All commits pushed to `rafixox/bazar-ledger` on `main`, feature by feature (repo created private, made public 2026-12-26 at owner's request after a secret scan found no sensitive filenames or high-confidence secret patterns):

- `c9d9d5f` docs: add Bazar Ledger project documentation pack (PRD missing recorded as BLK-009)
- `aa2882e` feat: scaffold Tauri 2 React TypeScript and Rust workspace
- `5e324e3` feat: add decimal-safe accounting domain core (7 tests)
- `acda020` feat: add application service layer and sync contracts
- `a698e28` feat: add SQLite persistence backup restore and sync outbox (5 tests)
- `eaf785d` feat: add Axum sync server with PostgreSQL event store (2 tests)
- `c060995` feat: add Tauri commands and dark light counter UI (Bangla/English)
- `bdf462f` ci: add Rust frontend Tauri and PostgreSQL checks

Verification: rustc/cargo 1.101.0; `cargo test --workspace` 14 passed;
clippy `-D warnings` passed; frontend build/lint/test (2) passed.
CI run 51912125785 passed all 4 jobs including tauri-linux and postgres-sync.

## 2026-12-26 - Follow-up in same session

- `dc58305` docs: note public repo and passing CI evidence (repo made public after secret scan)
- `d3172b4` feat: add audited sale and payment edit workflows (TASK-602/604/606)
- `86dd13b` feat: add automatic daily backup with retention (TASK-802)
- `dad13b4` docs: add README screenshots (5 images, fictional sample data only)
- `bdabe17` fix: label payment direction clearly in payment list

Verification: `cargo test --workspace` 16 passed (7 domain, 7 infrastructure,
2 server); clippy `-D warnings` passed; frontend build/lint/test passed;
local `cargo check --manifest-path src-tauri/Cargo.toml` passed after installing
GUI libraries; CI runs through `86dd13b` all passed (rust, frontend,
tauri-linux, postgres-sync). A local release binary build
(`pnpm tauri build -- --no-bundle`) was started but stopped after ~7 minutes
under LTO before completion, so no local release binary is claimed; installer
verification remains Phase 10 / TASK-108.

## 2026-12-26 - Session 2: standalone pivot, backup file, custom controls

Owner decisions: standalone local app with no server/hosted DB/sync
(DEC-007, BLK-011 closed out-of-scope); custom design-system controls only,
no native dropdown/date/time/checkbox/search components.

- `25d68d7` feat: materialize pulled sync events into local ledger (superseded by DEC-007; history only)
- `6857904` refactor: make Bazar Ledger a standalone local app without server sync (schema v3)
- `80ecc95` fix: clear clippy warnings after sync removal
- `4925a48` feat: add self-contained backup file export and import (`.bazarledger`, manifest + SHA-256)
- `dbc7daf` feat: replace native controls with custom design-system pickers (+ item/unit edit, Alt+1..4)
- `024f3ee` ci: verify desktop installers on manual release runs
- `9b39d4c` fix: add Windows and macOS app icons for installers
- `11f1fbe` fix: wrap long diagnostics values inside the panel
- docs: standalone README/docs, refreshed screenshots, PM evidence

Verification: `cargo fmt --check` passed; clippy `-D warnings` passed;
`cargo test --workspace` 16 passed; `pnpm lint` passed; `pnpm test` 11
passed; `pnpm build` passed; grep proof no native controls in `src/`.
CI green runs 51914336544, 51914683071, 51914953822, 51914969455,
51915923224. Installer evidence in
`phase-reports/2026-12-26-session-2-standalone.md`.

## 2026-12-26 session 3

- `eb79b63` test: cover schema upgrades and fresh install
- `6bfeef7` feat: resizable counter ledger panels and minimal shell
- `3f08b58` feat: farmer and wholesaler enrollment with duplicate prevention
- `7bcf225` feat: daily summary and party ledger PDF reports
- `849222f` ci: signing-ready release workflow and install smoke checklist
- `a815e05` feat: hand-drawn logo, icon set, and plain human copy
- `2109c20` docs: refreshed screenshots and counter save bar fix
- `3ab586e` feat: left drawer navigation and settings

Verification: cargo fmt/clippy/test (31 passed), pnpm lint/typecheck/test
(24 passed)/build, CI green on pushed commits, release dispatch
51917961196 success on Linux/macOS/Windows unsigned. Screenshots from the
real Tauri app under Xvfb with fictional data; temporary initial-state
patch reverted and verified absent from the tree. Details in
`phase-reports/2026-12-26-session-3.md`.

## 2026-12-26 radius rule and party profiles

- `4abe466` style: cap corner radius at 4px across the UI (DEC-011,
  TASK-411). Tokens `--radius-sm: 2px` and `--radius: 4px` used for every
  border-radius; status dot no longer a circle; in-app logo mark corner
  at most 4px at display size; guard test `src/app/styles.test.ts` fails
  on any radius above 4px or percentage radius. pnpm test 26 passed at
  that stage.
- Party profiles (TASK-412): farmer profile (overview, selling history,
  payments to farmer, ledger, items sold, details) and wholesaler
  profile (overview, buying history, receipts, ledger, items bought,
  price rules, details), every section present with a plain empty state,
  totals from the Rust `party_profile` query (voided excluded, date range
  and search, paginated histories), in-place edit/payment/receipt/
  opening balance/merge/deactivate/PDF actions, entry by clicking names
  in master data, live ledger, and payments, plus View profile in
  reports. Back returns to the origin view.

Verification: cargo fmt --check, clippy -D warnings, cargo test
--workspace 32 passed, src-tauri cargo check, pnpm lint/typecheck/test
(28 passed)/build, grep proof for native controls, em dashes, and
tokenized radius. Screenshots refreshed from the real Tauri app under
Xvfb with fictional data: counter-light (4px radius), farmer-profile,
wholesaler-profile, farmer-profile-empty. Temporary screenshot seed and
initial-state patch reverted and verified absent; original app data
restored.


## v0.2.4 (2026-12-26)

Spacing system, redesigned backup import/restore preview, date format
setting (12 Dec 26 default), picker ID beside name with due/advance
labels and right-side Add, counter form fixes, button hierarchy and
selected states, profile sub tabs with filter tables.


## v0.2.5 (2026-12-26)

Square icon buttons (width equals height, never stretched), design
system compliance pass: tabs, profile header, and overview sections on
shared tokens with no container stretch or voids.


## v0.2.6 (2026-12-26)

Proper in-field validation with plain messages, date and time with
AM/PM in ledger and payment rows, simple Pay farmer / Receive from
wholesaler payments flow, drawer rail icon fix.

## v0.2.7 (2026-12-27)

No visible scrollbars anywhere. Payments uses full width with due
summary and recent payments; drawer rail fixed. Party photos stored
small in the database (256px, at most 30 KB, travel in backups).
Dropdowns open above dialogs, never clipped; all buttons one
height. Ledger shows all info fully, no truncation, small-screen
cards. Plain labels: Saved, Cancelled, Total sales, Old due.
Edit Cancel sits beside Save changes at the bottom.

## v0.2.8 (2026-12-27)

Everything in v0.2.7 (macOS release builds cancelled in runner
queue, never published) plus row hover highlight on all tables and
lists. Update from v0.2.6 goes straight to v0.2.8.

## v0.2.9 (2026-12-27)

Store setup wizard on first run and once after upgrading: store name,
owner, optional phone/address, username and password, language,
theme, sale date. Login screen on every start with the store name;
password hashed with Argon2id on this computer only, wrong tries
rate limited, recovery code shown once at setup. Lock now in the
drawer, optional auto-lock, change password in Settings. Store name
shows in the drawer, top bar, and report/PDF headers. Backup preview
warns when the login will change. Dropdown popovers in dialogs no
longer stretch to the window width.


## Unreleased branch feature/senior-pm-improvements (2026-12-28)

Senior PM research and P0 improvements for owner review: Reports Day
close and dues, oldest-due follow-up with advance separated, backup
health, copy sale/payment/balance/day-summary receipt text. No schema
change. Not merged, tagged, or released.

- 2026-12-28 v0.7.2: profile edit dialog, wireless QR disconnect/rescan, segmented outline removal, Backup drawer, sign-in restore, instant entry/create-login prompt. See phase-reports/2026-12-28-edit-dialog-backup-drawer.md.

- 2026-12-28 v0.7.3: destructive confirmation audit, exact confirm dialogs, Undo for set price/stopped party/sale line.

- 2027-01-02 v0.8.6: button success/failure animation, top-right
  snackbar, proper Bangla/English messages, commission error fix,
  sale drafts (schema v13). See
  phase-reports/2027-01-02-button-snackbar-drafts.md.

- 2027-01-02 v0.8.7: ledger density follows panel width; dense
  table at normal and split widths, compact columns first, stacked
  cards only at a 560px-or-narrower ledger panel; maximized ledger
  stays maximized under 1100px. See
  phase-reports/2027-01-02-ledger-panel-density.md.
