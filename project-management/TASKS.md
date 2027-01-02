# Bazar Ledger - Task Registry

## How to use this file

- Keep task IDs stable once created.
- Use only the approved status vocabulary.
- A checked box means verified completion, not merely attempted work.
- Add dependencies, acceptance criteria, verification, and evidence for each task.
- Keep this file aligned with `PROGRESS.md` and `CURRENT_STATE.md`.

Status vocabulary: `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `IN_REVIEW`, `DONE`, `DEFERRED`.

## Phase 00 - Discovery and product decisions

- [x] TASK-001 `DONE` - Inspect repository, branch, and working tree.
- [ ] TASK-002 `BLOCKED` - Review PRD and produce product glossary.
- [x] TASK-003 `DONE` - Confirm payment and settlement model.
- [x] TASK-004 `DONE` - Confirm multi-item transaction behavior.
- [x] TASK-005 `DONE` - Confirm single-device MVP assumption.
- [x] TASK-006 `DONE` - Confirm opening balances and migration needs.
- [x] TASK-007 `DONE` - Confirm languages, currency, timezone, and local protection.
- [x] TASK-008 `DONE` - Approve desktop architecture.
- [x] TASK-009 `DONE` - Approve main-screen wireframe.
- [x] TASK-010 `DONE` - Record decisions and phase report.

## Phase 01 - Repository and desktop foundation

- [x] TASK-101 `DONE` - Initialize or inspect repository structure.
- [x] TASK-102 `DONE` - Configure Tauri desktop shell.
- [x] TASK-103 `DONE` - Configure Rust application/domain layer.
- [x] TASK-104 `DONE` - Configure TypeScript frontend.
- [x] TASK-105 `DONE` - Add application logging and error handling.
- [x] TASK-106 `DONE` - Configure formatting, linting, and tests.
- [x] TASK-107 `DONE` - Add developer setup documentation.
- [x] TASK-108 `DONE` - Verify development build and platform build strategy (release run 51915926982: Linux/macOS/Windows installers built).

## Phase 02 - Local database foundation

- [x] TASK-201 `DONE` - Select and document SQLite access strategy.
- [x] TASK-202 `DONE` - Implement local database initialization.
- [x] TASK-203 `DONE` - Implement schema migration framework.
- [x] TASK-204 `DONE` - Define UUID and timestamp conventions.
- [x] TASK-205 `DONE` - Implement database transaction helpers.
- [x] TASK-206 `DONE` - Add backup-before-migration behavior.
- [x] TASK-207 `DONE` - Add database persistence and migration tests.

## Phase 03 - Master data

- [x] TASK-301 `DONE` - Farmer model and repository.
- [x] TASK-302 `DONE` - Farmer management UI.
- [x] TASK-303 `DONE` - Wholesaler model and repository.
- [x] TASK-304 `DONE` - Wholesaler management UI.
- [x] TASK-305 `DONE` - Item model and repository.
- [x] TASK-306 `DONE` - Item management UI and quick-create flow (edit + active toggle, `dbc7daf`).
- [x] TASK-307 `DONE` - Unit and item-unit configuration (edit + active toggle, `dbc7daf`).
- [x] TASK-308 `DONE` - Default item/unit pricing.
- [x] TASK-309 `DONE` - Wholesaler-specific price rules.
- [x] TASK-310 `DONE` - Master data validation and tests.

## Phase 04 - Transaction entry and live ledger

- [x] TASK-401 `DONE` - Transaction and transaction-line domain model.
- [x] TASK-402 `DONE` - Decimal-safe calculation service.
- [x] TASK-403 `DONE` - Two-panel main screen layout.
- [x] TASK-404 `DONE` - Farmer and wholesaler searchable selectors.
- [x] TASK-405 `DONE` - Item and unit selection.
- [x] TASK-406 `DONE` - Quantity, suggested price, and override inputs.
- [x] TASK-407 `DONE` - Local transaction save.
- [x] TASK-408 `DONE` - Live recent-transaction ledger.
- [x] TASK-409 `DONE` - Keyboard workflow and duplicate-submit prevention (Alt+1..4, picker keyboard, guard; `dbc7daf`).
- [x] TASK-410 `DONE` - Transaction workflow tests.
- [x] TASK-411 `DONE` - Maximum 4px corner radius across the UI (DEC-011, radius tokens + guard test).
- [x] TASK-412 `DONE` - Farmer and wholesaler profile pages: overview, selling/buying history, payments/receipts, ledger, item summary, wholesaler price rules, details, empty states, in-place actions, entry from master data, live ledger, payments, and reports.

## Phase 05 - Accounting and party ledgers

- [x] TASK-501 `DONE` - Document and implement accounting domain rules.
- [x] TASK-502 `DONE` - Ledger entry model and posting service.
- [x] TASK-503 `DONE` - Farmer payable ledger.
- [x] TASK-504 `DONE` - Wholesaler receivable ledger.
- [x] TASK-505 `DONE` - Opening balance entries.
- [x] TASK-506 `DONE` - Payment to farmer.
- [x] TASK-507 `DONE` - Receipt from wholesaler.
- [x] TASK-508 `DONE` - Partial/full settlement behavior.
- [x] TASK-509 `DONE` - Balance reconciliation tests.

## Phase 06 - Editing, reversals, and audit

- [x] TASK-601 `DONE` - Audit log model and service.
- [x] TASK-602 `DONE` - Transaction edit workflow.
- [x] TASK-603 `DONE` - Transaction void/reversal workflow.
- [x] TASK-604 `DONE` - Payment edit workflow.
- [x] TASK-605 `DONE` - Payment void/reversal workflow.
- [x] TASK-606 `DONE` - Atomic recalculation and rollback tests (edit/void reversal tests in infrastructure suite).
- [x] TASK-607 `DONE` - Revision metadata and conflict groundwork.

## Phase 07 - Dashboard and reports

- [x] TASK-701 `DONE` - Daily dashboard metrics.
- [x] TASK-702 `DONE` - Daily item activity grouped by unit.
- [x] TASK-703 `DONE` - Date-range transaction search.
- [x] TASK-704 `DONE` - Farmer and wholesaler reports.
- [x] TASK-705 `DONE` - Outstanding and payment reports.
- [x] TASK-706 `DONE` - CSV export.
- [x] TASK-707 `DONE` - PDF reports: daily summary and party ledger export from Reports (English/Latin font, DEC-009), saved via OS save dialog, tested totals and pagination (`7bcf225`). Receipt printing remains BLK-008.
- [x] TASK-708 `DONE` - Report reconciliation tests.

## Phase 08 - Backup, restore, and portability

- [x] TASK-801 `DONE` - Manual backup.
- [x] TASK-802 `DONE` - Automatic backup and retention.
- [x] TASK-803 `DONE` - Backup verification.
- [x] TASK-804 `DONE` - Safe restore workflow.
- [x] TASK-805 `DONE` - Full data export.
- [x] TASK-806 `DONE` - Backup/restore integration tests.

## Phase 09 - Server synchronization (OUT OF SCOPE, DEC-007)

Owner decision 2026-12-26: standalone local app, no server/hosted DB/sync.
Sync server, contracts, client, and outbox were removed in `6857904`; schema
v3 dropped sync tables preserving business data. Earlier sync work
(`25d68d7` materialization) is history only. Do not reintroduce without a
new owner decision. Portability is the `.bazarledger` backup file (Phase 08).

- TASK-901..910 `DEFERRED` (out of scope per DEC-007).

## Phase 10 - Cross-platform release readiness

- [x] TASK-1001 `DONE` - macOS build and installer (universal, run 51915926982; unsigned).
- [x] TASK-1002 `DONE` - Windows build and installer (run 51915926982; unsigned).
- [x] TASK-1003 `DONE` - Linux build and package (run 51915926982).
- [ ] TASK-1004 `IN_PROGRESS` - Versioning and release notes.
- [x] TASK-1005 `IN_REVIEW` - Upgrade and migration tests automated for schema v1/v2/v3 to v4 with data, backup-before-migration, failed-migration recovery, newer-schema refusal (`eb79b63`, `3f08b58`). Manual upgrade smoke on real macOS/Windows machines still pending (RELEASE_CHECKLIST).
- [x] TASK-1006 `IN_REVIEW` - Fresh-install tests automated: empty app-data creation, defaults, first sale/payment, backup to reinstall to import round-trip, frontend first-run states (`eb79b63`). Manual fresh install and uninstall/reinstall per OS still pending real machines (RELEASE_CHECKLIST).
- [ ] TASK-1007 `NOT_STARTED` - Release acceptance report.

## Task detail template

For each substantial task, add or link a detail section:

```markdown
### TASK-XXX - Task title
- Status:
- Owner/agent:
- Dependencies:
- Objective:
- Files/modules:
- Acceptance criteria:
  - [ ] ...
- Verification commands:
- Actual results:
- Evidence/commit:
- Notes:
```


## Session evidence (2026-12-26)

- Commits pushed to `rafixox/bazar-ledger` (created private, made public 2026-12-26 after secret scan): `c9d9d5f` docs, `aa2882e` scaffold, `5e324e3` domain, `acda020` application/contracts, `a698e28` SQLite/backup/outbox, `eaf785d` Axum/PostgreSQL sync server, `c060995` Tauri commands + dark/light UI, `bdf462f` CI.
- Rust: `rustc 1.101.0 (4fe83d837 2026-12-22)`, `cargo 1.101.0`.
- `cargo test --workspace`: 14 tests passed (7 domain, 5 infrastructure, 2 server), 0 failed.
- `cargo clippy --workspace --all-targets -- -D warnings`: passed.
- `pnpm build`, `pnpm test` (2 passed), `pnpm lint`: passed.
- CI run 51912125785: rust, frontend, tauri-linux, and postgres-sync (live PostgreSQL) jobs all passed.
- Remaining known gaps: PRD.md missing (BLK-009), automatic backup (TASK-802), remote sync events are recorded/conflict-checked locally but not yet materialized into local business tables (BLK-011), PostgreSQL live check only in CI, macOS/Windows installers unverified.

## Session 2 evidence (2026-12-26, standalone pivot)

- `25d68d7` feat: materialize pulled sync events into local ledger (superseded by DEC-007; history only).
- `6857904` refactor: make Bazar Ledger a standalone local app without server sync (schema v3, sync tables dropped, data preserved; migration test).
- `80ecc95` fix: clear clippy warnings after sync removal (CI 51914336544 success).
- `4925a48` feat: add self-contained backup file export and import (CI 51914683071 success).
- `dbc7daf` feat: replace native controls with custom design-system pickers (CI 51914953822 success; TASK-306/307/409).
- `024f3ee` ci: verify desktop installers on manual release runs (CI 51914969455 success).
- `9b39d4c` fix: add Windows and macOS app icons for installers (CI 51915923224 success; also carried the staged `docs/API_SPECIFICATION.md` deletion from the standalone docs sweep).
- `11f1fbe` fix: wrap long diagnostics values inside the panel.
- Tests: `cargo test --workspace` 16 passed; clippy `-D warnings` passed; `pnpm lint`/`pnpm test` (11)/`pnpm build` passed; grep proof no native controls in `src/`.
- Installers: release dispatch 51914971464 built Linux + macOS, Windows failed on missing `icon.ico` (fixed `9b39d4c`); re-dispatch 51915926982 all three jobs success with artifacts (TASK-108/1001/1002/1003 DONE, unsigned).
- Screenshots refreshed from the real Tauri app under Xvfb (fictional data; temporary demo patch reverted, never committed).

## Session 3 evidence (2026-12-26)

- `eb79b63` test: cover schema upgrades and fresh install (TASK-1005/1006 automated; CI 51917233354 success).
- `6bfeef7` feat: resizable counter ledger panels and minimal shell (CI 51917379437 success).
- `3f08b58` feat: farmer and wholesaler enrollment with duplicate prevention, schema v4, merge (CI 51917787770 success).
- `7bcf225` feat: daily summary and party ledger PDF reports (TASK-707; CI 51917913247 success).
- `849222f` ci: signing-ready release workflow and install smoke checklist (CI 51917955014 success; release dispatch 51917961196 all three platforms success unsigned).
- `a815e05` feat: hand-drawn logo, icon set, and plain human copy (CI 51918413515 success).
- `2109c20` docs: refreshed screenshots and counter save bar fix.
- `3ab586e` feat: left drawer navigation and settings.
- Tests at session end: cargo workspace 31 passed, clippy `-D warnings` passed, pnpm lint/typecheck/build passed, pnpm test 24 passed. Layout visually checked at 1366x768 and 1920x1080 with fictional data.

## QA session (2026-12-26)

- [x] TASK-1201 `DONE` - Full module-by-module QA: domain, application, SQLite/backup, PDF/CSV, Tauri commands, shell, counter/live ledger, master data/enrollment/profiles, payments/reports, custom controls, state/races, end-to-end interlinks. Baseline at `d949060`: cargo 32 tests passed, pnpm 28 tests passed, tree clean, CI green. Findings so far include manual price override ignored when a price rule exists, sale note/payment reference erased on edit, merged party reactivation, native window.prompt in edit/void flows, double-submit gaps on payments, and restore failure leaving the database closed. Fixes land in feature commits with regression tests; full report in `project-management/phase-reports/2026-12-26-qa-session.md`. Done: commits `e5ccd74`, `3ea07d0`, `b7b2dbf`; cargo 49 tests, pnpm 36 tests, CI green.

## Compact ledger and responsive (2026-12-26)

- [x] TASK-414 `DONE` - Compact live ledger vertical space and
  icon-only row actions on the old UI (brand identity rejected by
  owner, reverted `1386af3`/`3976954`, old UI at `2923d70` kept).
- [x] TASK-415 `DONE` - Proper pagination for live ledger and
  long lists, query-level in Rust where data grows.
- [x] TASK-416 `DONE` - Responsive layout at small, 1366x768,
  1920x1080, and large window sizes.
- [x] TASK-417 `DONE` - Custom theming: user picks any primary
  color, system generates secondary, tertiary, surfaces, and semantic
  palette with contrast guard, on top of the old default UI. Preset
  swatches plus custom HSL sliders and hex field (no native color
  input), light and dark preview, reset returns exactly to the old UI.
  Stored on device only, not in backup files (docs/CUSTOM_THEME.md).
- [x] TASK-418 `DONE` - Live ledger plain party names (no outline box),
  farmer F-code and wholesaler W-code beside names, and filter by item
  with a custom searchable picker at query level in Rust.
- [ ] TASK-419 `DONE` (v0.2.0/v0.2.1 released, latest.json signed) - In-app updater with user permission:
  Tauri updater plugin, GitHub Releases latest.json, signed updater
  bundles, never silent.
- [x] TASK-420 `DONE` - Product overhaul refactor: task separation,
  operator-day navigation, professional icon rules, suggested price,
  direction labels, reports grouping, empty states, update badge,
  journey test. Commits `963c906`..`32a746a`.
- [x] TASK-421 `DONE` - Master data tabs (Farmers, Wholesalers, Items,
  Units, Price rules), add/enroll/edit dialogs, merge in separate
  warning dialog, readable segmented pagination app-wide, default 25
  per page, hidden at zero rows. Commits `c90b9be`, `ddd20a1`,
  `230f7a6`, `cffb162`, `aca56b8`. Cargo 51, pnpm 56 passed.
- [x] TASK-437 `DONE` - Polish round v0.2.4: spacing tokens, import
  preview, date format setting, picker ID/due/Add, counter form rhythm,
  button states, profile sub tabs and plain names. Evidence in
  phase-reports/2026-12-26-polish-round.md.
- [x] TASK-438 `DONE` - Inline validation system-wide, EN/BN field
  messages, focus first invalid. docs/VALIDATION.md.
- [x] TASK-439 `DONE` - Date and time AM/PM default, 24 hour setting,
  ledger/payments/profile/reports/backup/diagnostics surfaces.
- [x] TASK-440 `DONE` - Simple Payments flow and drawer rail fix.
  Evidence: phase-reports/2026-12-26-validation-datetime-payments.md.
  Cargo 51, pnpm 100 passed.
- [ ] TASK-422..436 `NOT_STARTED` - Smart feature backlog, 15 items in
  three tiers, awaiting owner go-ahead per item. Full detail in
  `project-management/BACKLOG.md`. Do not implement without go-ahead.
- [x] TASK-441 `DONE` - No visible scrollbars anywhere (owner rule
  2026-12-27): global hide in styles.css, AGENTS.md + UI guidelines
  code memory, guard test. Evidence:
  phase-reports/2026-12-27-no-scrollbars.md.
- [x] TASK-442 `DONE` - Payments full-width layout with due summary
  and recent payments; drawer rail root-cause fix.
- [x] TASK-443 `DONE` - Party photos: SQLite BLOB, Rust resize to
  256px and at most 30 KB, schema v6, backup travel, avatars with
  initials fallback. Proof tests in party_photos.rs.
- [x] TASK-444 `DONE` - Dropdown/date/time portal above dialogs,
  never clipped; one control-height token for all buttons/inputs.
- [x] TASK-445 `DONE` - Ledger full info, no truncation, stacked
  lines, small-screen labeled cards.
- [x] TASK-446 `DONE` - Plain user-friendly labels EN/BN (Saved,
  Cancelled, Total sales, Old due, Set prices, Add farmer...).
- [x] TASK-447 `DONE` - Edit sale Cancel moved to bottom pair with
  Save changes; unsaved-changes confirm.
  Evidence for TASK-442..447:
  phase-reports/2026-12-27-combined-round.md. Cargo 56, pnpm 106.
- [x] TASK-448 `DONE` - Row hover highlight on every table/list
  (live ledger, party, payments, master, profile, reports,
  dropdowns) with one --row-hover token, guard test. Shipped in
  v0.2.8 because v0.2.7 macOS builds were cancelled in the GitHub
  runner queue three times; v0.2.8 contains the full v0.2.7 round.
- [x] TASK-449 `DONE` - Local login with Argon2id password hash,
  rate-limited tries, recovery code shown once, Lock now, auto-lock
  Off/5/15/30, change password with current password. Schema v7.
- [x] TASK-450 `DONE` - First-run/upgrade setup wizard (store, login,
  language/theme/date), EN/BN, custom controls, inline validation.
- [x] TASK-451 `DONE` - Store identity in drawer, top bar, rail
  tooltip, Reports and PDF headers; Settings store profile edit;
  backup preview store/login warning, lock after import.
  Evidence for TASK-449..451:
  phase-reports/2026-12-27-login-setup.md. Cargo 60, pnpm 109.
- [x] TASK-452 `DONE` - 7-day access token session: stay
  signed in checkbox (default on), fixed 7-day expiry, token hash
  only in SQLite, raw token in OS secure storage with protected
  file fallback, revoke on Lock now / password change / recovery
  reset / backup import, session valid-until in Settings.
- [x] TASK-453 `DONE` - Professional bundled fonts: IBM Plex Sans +
  Noto Sans Bengali variable woff2 offline with OFL licenses, type
  tokens, tabular numbers, serif brand removed.
- [x] TASK-454 `DONE` - Settings organized in tabs: Appearance,
  Store profile, Security, App updates, Keyboard shortcuts.
- [x] TASK-455 `DONE` - Alt+1..4 drawer shortcuts removed (labels,
  tooltips, bindings, docs); Ctrl+B, Esc, Tab, Enter, arrows kept
  and listed accurately.
  Evidence for TASK-452..455:
  phase-reports/2026-12-27-token-font-settings.md. Cargo 62, pnpm 112.
- [x] TASK-456 `DONE` - Phase A: cloud backup sync abstraction
  in Rust, Google Drive provider (owner OAuth setup required),
  connect/disconnect, upload/download with preview and safety
  backup, auto sync options, conflict marker, mock tests.
- [x] TASK-457 `DONE` - Phase B: Dropbox, OneDrive, WebDAV
  providers on the same contract, one active provider.
- [x] TASK-458 `DONE` - Phase C: multi-device event sync
  design and merge engine with conflict inbox, no server.
  Evidence: phase-reports/2026-12-27-cloud-sync-a.md. Cargo 67, pnpm 112.
  Evidence: phase-reports/2026-12-27-cloud-sync-b.md.
  Evidence: phase-reports/2026-12-27-cloud-sync-c.md. Cargo 70, pnpm 112.

- [x] TASK-459 `DONE` - Height and spacing system audit: rendered
  measurement of every screen, one --control-h (38/32) for all
  buttons/inputs/tabs/dialogs/drawer/login/setup, one spacing scale
  (label 6, field group 12, section/dialog 16, button/tab row 8),
  sync container gap, primary auto-width rule, single-edge focus.
  Evidence: phase-reports/2026-12-27-height-spacing.md. Cargo 70,
  pnpm 118. v0.6.1.

- [x] TASK-460 `DONE` - Responsive and text-size proof: Text size
  setting scales type and control height, controls grow with
  wrapped text, counter stacks and drawer rails by width and text
  size, stacked counter one-page scroll with sticky save bar,
  rendered matrix 800x550-1920x1080 Small-Extra large EN/BN zero
  overflow/clipping. Evidence:
  phase-reports/2026-12-27-responsive-text-size.md. Cargo 70,
  pnpm 123. v0.6.2.

- [x] TASK-461 `DONE` - Remove add-three-things banner from New
  sale: setup checklist removed completely, no replacement or
  gap, Add paths stay beside pickers/empty dropdowns/Master data,
  dead CSS and i18n keys removed, regression test. Evidence:
  phase-reports/2026-12-27-remove-banner.md. Cargo 70, pnpm 124.
  v0.6.3.

- [x] TASK-462 `DONE` - Searchable dropdown Add row: farmer,
  wholesaler, item (and unit) entry pickers show
  `+ Add farmer "name"` when the searched entry has no exact
  match; add form opens with the name prefilled, save
  auto-selects and preserves the original form, cancel keeps the
  search text. Filter/merge pickers left unchanged. Evidence:
  phase-reports/2026-12-28-search-add.md. Cargo 70, pnpm 136.
  v0.6.4.

- [x] TASK-463 `DONE` - Professional PDF layout: research-backed A4
  daily summary and party ledger with store header, summary band,
  repeating table headers, reconciliation, signature lines, page
  numbers, embedded IBM Plex Sans and Noto Sans Bengali with shaped
  Bangla, app language and date/time preferences, professional
  filenames. Evidence: docs/PDF_LAYOUT.md,
  phase-reports/2026-12-28-professional-pdf.md. Cargo 75, pnpm 136.
  v0.6.5.

- [x] TASK-465 `DONE` - Compact ruled PDF layout: owner rejected the
  v0.6.5 card design as generic AI design with wasted space. PDFs are
  now traditional print ledger documents with hairline rules, compact
  header and summary strip, plain table headers, dense readable rows,
  business-date-order party entries, and no dashboard cards. Dummy
  F-0001 152 entries: 9 pages to 4 pages. Evidence:
  docs/PDF_LAYOUT.md, phase-reports/2026-12-28-compact-pdf.md.
  Cargo 77, pnpm 139. v0.6.6.

- [x] TASK-466 `DONE` - Dense professional tables and chronology:
  owner screenshot showed about 110px ledger rows, seven visible,
  centered avatars/codes, oversized actions/header/pagination, and
  non-chronological order after dummy import. Shared PartyIdentity
  (avatar left, name/code stacked), dense table token (34px header,
  actions, pagination; 54px one-item rows), top-aligned cells, and
  business-date-first sorting in ledger, payments, profile, and
  reports. Rendered: 14 rows visible at 1600x1000. Evidence:
  docs/UI_UX_GUIDELINES.md, phase-reports/2026-12-28-dense-tables.md,
  docs/screenshots/ledger-dense-*.png. Cargo 77, pnpm 139. v0.6.6.

- [ ] TASK-464 `IN_REVIEW` - Senior PM branch
  `feature/senior-pm-improvements`: category research, due follow-up
  with FIFO ageing and advance separated, day closing check, backup
  health, copy sale/payment/balance/day-summary receipt text, Record
  money preselect from due row. No schema change, no commission or
  cash-in-hand claim. Evidence:
  phase-reports/2026-12-28-senior-pm-improvements.md. Cargo 74, pnpm 139. Owner review and
  merge decision required; do not tag or release from this branch.
- [x] TASK-467 `DONE` - v0.7.6 abstract ব logo, Bazar Violet default, split login/Create/update, proprietary license, README/screenshots. Evidence: phase-reports/2026-12-30-logo-violet-login-license.md. Cargo 86, Tauri 5, pnpm 158.

- [x] TASK-468 `DONE` - v0.7.7 major primary height 44px, secondary
  filter background fill, photo chooser device/Wi-Fi everywhere.
  Evidence: phase-reports/2026-12-30-primary-secondary-photo-chooser.md,
  docs/screenshots/payments-bangla-primary-secondary.png,
  photo-chooser-en.png, photo-chooser-bn.png. Cargo 87, pnpm 163.

- [x] TASK-469 `DONE` - v0.7.8 text field height balance: shared
  `--field-h` 42px (36px compact, text-size scaled) for every
  text/numeric input, dropdown/date/time trigger, and search field;
  primary stays 44px, secondary 38px, login field/action 46/48px,
  dense ledger search/filter/pagination keep 34px table token.
  Evidence: phase-reports/2026-12-30-text-field-height.md,
  docs/screenshots/payments-bangla-field-balance.png,
  counter-field-balance.png, login-field-balance.png,
  dialog-field-balance.png, payments-small-extra-field-balance.png.
  Cargo 87, pnpm 165.

- [x] TASK-470 `DONE` - Arot profit system merged in PR #2
  and released in v0.8.0: cited research, kg/commission/khajna/samity,
  expenses/profit, defaults off/0, old records 0, dhalta off,
  schema v11, plus shared InputDialog for old due/record/join/
  expense/payout. Evidence:
  phase-reports/2026-12-30-arot-profit.md. Cargo 93, pnpm 169.
  Owner Mac retest and rate setup pending.

- [x] TASK-471 `DONE` - Price change graph merged in PR #2
  and released in v0.8.0: Reports Price changes tab and Master item
  chart dialog, item selector, Today/7/30/Custom, daily weighted
  average with min/max band, tooltip and table with sales and kg,
  per-kg normalization (snapshot then current kg), excluded lines
  counted never mixed, dominant-unit fallback labelled, summary
  latest/previous/range-start/highest/lowest. Evidence:
  docs/screenshots/price-graph-english-light.png,
  price-graph-bangla-dark.png, price-graph-small-extra.png,
  price-graph-selector.png, price-graph-tooltip.png.
  Cargo 98, pnpm 175. Owner Mac retest pending.

- [x] TASK-472 `DONE` - Commission calculation choice: Settings,
  Arot Per product (item, then farmer, then default, line preview,
  ledger, receipt, PDF) or Full sale (one commission on total kg or
  gross, farmer then default, item rates ignored and said plainly).
  Switch affects new sales only; history snapshots mode/basis/rate/
  source/kg/commission, schema v12. Edit keeps original mode/rates
  unless changed with reason and audit; cancel reverses. Mixed-mode
  profit/profile/item totals reconcile. Evidence:
  phase-reports/2026-12-30-commission-modes.md,
  docs/screenshots/commission-*.png. Cargo 102, pnpm 177. Released in v0.8.1; owner Mac retest pending.

- [x] TASK-473 `DONE` - Stale displayed version fix: owner screenshot
  showed Settings, App updates "latest version (v0.6.0)" on v0.8.1.
  Infrastructure crate version had stayed 0.6.0, so diagnostics,
  backup manifest, and PDF default were stale; login and updater
  comparison already used the real Tauri version. Workspace crates
  inherit one root version, frontend fallback comes from
  package.json, guard test compares package/Tauri/desktop/workspace/
  frontend. Evidence: phase-reports/2026-12-30-version-source.md,
  docs/screenshots/settings-app-updates-v082.png. Cargo 102,
  pnpm 180. Released in v0.8.2; owner Mac retest pending.

- [x] TASK-474 `DONE` - Restore preview dialog: owner screenshot
  showed backup details expanded inline on login. Backup preview,
  import, automatic restore, and cloud download preview now open in
  a proper dialog (title, file, created, versions, store, dates,
  compact counts, money, warning, Restore this backup beside
  Cancel, Escape/backdrop, focus trap/return, internal scroll, no
  visible scrollbar, small Extra large). Login does not move.
  Evidence: phase-reports/2026-12-30-restore-dialog.md,
  docs/screenshots/restore-dialog-*.png. Cargo 102, pnpm 183.
  Released in v0.8.3; owner Mac retest pending.

- [x] TASK-475 `DONE` - Manual commission reason removed: Adjust
  commission dialog amount only, no reason field/requirement in UI
  or Rust; audit device/time/before-after automatic; historical
  reasons still display. Evidence:
  docs/screenshots/commission-adjust-amount-only.png. Frontend 183,
  arot_profit 10. Released in v0.8.4; owner Mac retest pending.

- [x] TASK-476 `DONE` - PDF page-count CI failure fix: CI run
  52750416149 on v0.8.4 failed pdf_reports (80 rows 3 pages, 152
  rows 6 pages) while release published. Root cause was not
  commission: the 96pt party date column wrapped Bangla date plus
  time at 12 o'clock, doubling every row. Date column widened to
  118pt with a deterministic guard test for every locale/date
  format/hour. Commission/khajna PDF detail also compacted: sale
  row items once, commission/khajna rows one equation each, no
  cross-party charge detail, short rate/unit labels, no redundant
  kg parenthetical, daily zero arot rows omitted. Sample farmer
  ledger with commission: 7 pages to 3. Evidence:
  phase-reports/2026-12-30-pdf-compact-ci.md. Released in v0.8.5.

- [x] TASK-477 `DONE` - Owner feedback 2027-01-02: primary
  button success/failure animation, snackbar top right taller/wider,
  proper localized messages with no raw validation leak, and manual
  commission 400 on gross 1517.82 (Full sale 5 percent, missing kg)
  investigation. Cargo 107, frontend 195, screenshots in
  docs/screenshots, CI 53252671782 success, release workflow
  53252822740 success, v0.8.6 published Latest, updater
  latest.json 0.8.6 with 11 platforms, 11 signed. Owner Mac
  retest pending.

- [x] TASK-478 `DONE` - Sale drafts: Save sale primary,
  Save draft secondary, quiet Cancel with exact unsaved-discard
  confirmation (empty form silent). Multiple drafts persist in the
  local database across restart and lock, never touch ledger,
  balances, reports, or profit. Draft list dialog shows farmer,
  wholesaler, items, total, sale date, and saved time; resume and
  discard confirm, stale parties/items/prices revalidate with a
  plain warning, edit-sale stays separate. Bangla/English, keyboard,
  small Extra large, button animation and top-right snackbar apply.

  Released in v0.8.6 with TASK-477 evidence above; owner Mac
  retest pending.

- [x] TASK-479 `DONE` - Owner screenshot 2027-01-02: live ledger
  showed huge stacked cards, about 2.5 sales visible, at a normal
  desktop width. Root cause: the card fallback triggered at a
  896px ledger panel and maximized ledger was ignored in the
  stacked layout under 1100px, so the ledger fell below the
  counter. Fix: ledger density follows panel width; dense table
  default, compact columns at panel 896px and 672px, stacked
  cards only at panel 560px or below; maximized counter/ledger
  stays maximized when stacked (split still stacks both).
  Payments, master, reports rows audited dense with no card
  fallback; profile and price tables compact at 900px.
  Real-app screenshots with fictional dummy data at 1920, 1600,
  1366, 1100, 900, 800, split, maximized, Extra large, Bangla and
  English, dark, and narrow-panel cards:
  docs/screenshots/ledger-dense-900-bangla.png,
  ledger-dense-split-bangla.png,
  ledger-dense-extra-large-bangla.png,
  ledger-cards-narrow-panel-bangla.png.
  Evidence: phase-reports/2027-01-02-ledger-panel-density.md.
  Released in v0.8.7; owner Mac retest pending.

- [x] TASK-480 `DONE` - Owner feedback 2027-01-02: no dialog for
  commission. New sale inline Commission (%) and Commission amount
  fields with Add commission; Settings percent prefills, per-kg
  equivalent percent explained, two-way decimal-safe sync, Add
  updates summary/farmer net, zero/bounds validation, unadded
  changes block Save sale, applied percent recalculates on line
  change, applied amount stays fixed, Bangla digits, no reason.
  Cargo 107, frontend 204, screenshots
  docs/screenshots/commission-inline-*.png. Evidence:
  phase-reports/2027-01-02-inline-commission.md. Released in
  v0.8.8 (commit 45a5d22; CI 53277326916 success; Release
  53277549548 success attempt 2 after macOS queue cancel/rerun;
  published Latest; updater 0.8.8, 11 signed); owner Mac retest
  pending.

- [x] TASK-481 `DONE` - Owner screenshot 2027-01-02: sale-saved
  snackbar showed raw short ID (6de5ac17). Removed all four
  user-facing raw sale-ID displays (sale snackbar, edit-reason
  title, cancelled snackbar, cancel confirmation); F/W business
  codes kept; guard test src/app/noRawIds.test.ts. Sale success
  now offers Pay farmer now (farmer net prefilled, editable,
  method/date, gross/commission/net/due before/after/wholesaler/
  items) and Add advance payment (any farmer picker, amount/
  method/date/note, current and after balance), Bangla/English,
  both saving proper farmer payments through the existing ledger
  path. No third wholesaler button (clutter; credit is normal).
  Advance note stored as payment reference, no schema migration.
  Edited sales get no post-sale buttons. Cargo 108, frontend 214, screenshots
  docs/screenshots/sale-success-actions-*.png,
  pay-farmer-now-dialog.png, add-advance-payment-dialog.png,
  post-sale-payment-small-extra.png. Evidence:
  phase-reports/2027-01-02-post-sale-farmer-payment.md. Released
  in v0.8.9 (commit f95cb3c; CI 53283291554 success; Release
  53283477115 success; published Latest; updater 0.8.9, 11
  signed); owner Mac retest pending.
