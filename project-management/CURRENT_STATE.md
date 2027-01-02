# Current Project State

Last updated: 2027-01-02 (v0.8.9 post-sale farmer payment)
## Latest (2027-01-02)

Post-sale farmer payment and no raw IDs (TASK-481): owner
screenshot showed raw short ID (6de5ac17) in the sale-saved
snackbar. All four user-facing raw sale-ID displays removed
(sale snackbar, edit-reason title, cancelled snackbar, cancel
confirmation); F/W business codes kept; guard test
src/app/noRawIds.test.ts. Sale success offers Pay farmer now
(farmer net prefilled, editable, method/date, gross/commission/
net/due before/after/wholesaler/items) and Add advance payment
(any farmer picker, amount/method/date/note, current and after
balance), Bangla/English, saving through the existing farmer
payment ledger path. No third wholesaler button; advance note
stored as payment reference; edited sales get no post-sale
buttons. Cargo 108, frontend 214. Report:
phase-reports/2027-01-02-post-sale-farmer-payment.md.
Released in v0.8.9 (commit f95cb3c; CI 53283291554 success;
Release 53283477115 success; published Latest
2027-01-02T10:28:31Z; updater latest.json 0.8.9, 11 platforms,
11 signed; Mac DMG 22,413,187 bytes SHA-256
37ae56102b0e32a597d54ca0622cfd2015306ce249ea9ed2425b3e16887901c7;
Windows setup 7,508,337 bytes SHA-256
5592fe13d5139e339f2db929cacc32887b6269ebbc300de034a160d42863e987;
both OS-unsigned, BLK-012). Owner Mac retest pending.

## Previous (2027-01-02)

Inline commission (TASK-480): Adjust dialog removed. New sale shows
Commission (%) and Commission amount fields plus Add commission;
Settings percent prefills, per-kg shows equivalent percent, fields
sync two ways decimal-safe, Add updates summary/farmer net, unadded
changes block Save sale, applied percent recalculates on line
change and applied amount stays fixed. Cargo 107, frontend 204.
Report: phase-reports/2027-01-02-inline-commission.md.
Released in v0.8.8 (commit 45a5d22; CI 53277326916 success;
Release 53277549548 success on attempt 2 after macOS queue
cancelled once and failed jobs reran; published Latest
2027-01-02T09:46:23Z; updater latest.json 0.8.8, 11 platforms,
11 signed; Mac DMG 22,406,988 bytes SHA-256
bc66463d79068e154cd35fa258d3b749a0b13b1d0e16dd1de384917a567d7756;
Windows setup 7,508,723 bytes SHA-256
18a6820b0e5bf56621a027edd65b22281c54fe7fe24c625da00180e3b96a5ad9;
both OS-unsigned, BLK-012). Owner Mac retest pending.

## Previous (2027-01-02)

Ledger panel density (TASK-479): owner screenshot showed huge
stacked ledger cards at normal width. Card fallback moved from an
896px panel to 560px; columns compact at 896px and 672px panel;
maximized ledger/counter stays maximized in the stacked layout.
Payments/master/reports audited dense, profile/price tables
compact at 900px. Real-app screenshots 1920/1600/1366/1100/900/
800, split, maximized, Extra large, Bangla/English, dark, narrow
cards. Report: phase-reports/2027-01-02-ledger-panel-density.md.
Released in v0.8.7; owner Mac retest pending.

## Previous (2027-01-02)

Button feedback, top-right snackbar, proper messages, sale drafts
(TASK-477/TASK-478): shared ActionButton Done/Try again, snackbar
stack top right taller/wider, localized messages with no raw
validation leak. Commission error root cause was stale preview
error plus fixed-position inline notice plus double error prefix;
Rust bounds proven below/equal/above gross, both modes and bases,
manual 400 on gross 1517.82 saves. Sale drafts schema v13 persist
locally across restart/lock, no ledger/balance/report/profit
effect, list dialog, resume/discard confirmations, stale warning.
Local backups include drafts, cloud strips them. Cargo 107,
frontend 195. Report:
phase-reports/2027-01-02-button-snackbar-drafts.md. Owner Mac
retest pending.

## Previous (2026-12-30)

PDF compactness CI fix (TASK-476, DONE): CI 52750416149 on v0.8.4
failed pdf_reports (80 rows 3 pages, 152 rows 6 pages) although the
release published. Root cause was the 96pt party date column
wrapping Bangla date plus time at 12 o'clock, doubling every row;
reproduced at local hour 12, not commission detail (tests use
opening balances). Date column now 118pt with a guard test for
every locale/date format/hour; expectations not relaxed.
Commission/khajna PDF detail compacted: sale row items once,
commission/khajna rows one equation each, no cross-party charge,
short rate/unit labels, daily zero arot rows omitted. Sample
farmer ledger with commission 7 pages to 3, daily stays 1 page.
Cargo 103, frontend 183, fmt/clippy/lint/typecheck/build green.
Report: phase-reports/2026-12-30-pdf-compact-ci.md. Released in
v0.8.5; owner Mac retest pending.

Manual commission reason removed (TASK-475, DONE): owner feedback
2026-12-30. Adjust commission dialog is amount only; no reason field
or requirement in UI or Rust. Audit logs still record device, time,
and before/after amounts automatically on sale post/edit. Historical
adjustments with a saved reason keep displaying it beside the amount
when editing; new adjustments carry no reason. Bangla/English help
updated. Screenshot:
docs/screenshots/commission-adjust-amount-only.png. Frontend 183,
arot_profit 10, clippy/fmt/lint/typecheck green. CI pdf_reports page-count tests in fact failed on that commit
(run 52750416149); root cause and fix in TASK-476 / v0.8.5. Released in v0.8.4.

v0.8.3 restore preview dialog (TASK-474, DONE): owner Mac screenshot
showed backup file details expanded inline below Sign in, pushing the
login page down. Backup preview/import/restore is now a proper dialog
everywhere: login Restore backup, Backup drawer import, automatic
backup restore, and cloud download preview. Title Restore backup,
file, created, app/data version, store, sale dates, compact record
counts, money summary, replace warning, understood checkbox, exact
Restore this backup beside Cancel, Escape/backdrop cancel, Tab trap,
focus return, body scrolls inside only, no visible scrollbar, small
800x550 Extra large fits. Login page does not move; Cancel returns to
clean login. Audit: no other inline preview/confirmation expansion
remains; duplicate warnings and merge confirmation already live
inside dialogs; search/filters and counter stay inline. Cargo 102,
pnpm 183. Screenshots: docs/screenshots/restore-dialog-*.png.
Same release row-wise centering: ledger date, farmer, wholesaler,
item/commission, total, Saved, and actions center vertically as one
row even when multi-line items make it tall; actions stay one
horizontal group in a fixed-width column, never a tall vertical
stack. Item commission facts (kg, commission, farmer net, khajna,
wholesaler total) group as wrapped facts. Shared root also centers
payments, master, profile, reports due, expense, and samity rows.
Narrow ledger panels stack with labels via container query.
Screenshots: docs/screenshots/ledger-rows-centered*.png,
payments-profile-rows-centered.png, ledger-rows-small-extra.png.
Commission judgment (same release): Bangladesh arot practice uses
both. Per product is the recommended default because rates often
differ by item and farmer and every line stays transparent
(quantity, kg, price, total, rate, source, commission, farmer net).
Full sale stays in Settings for markets that negotiate one simple
rate for the whole sale: faster at the counter, but item rates are
ignored and line detail is less transparent, so it is never the
default. The counter itself carries no mode selector and no manual
commission fields; mode is a Settings decision, manual amount lives
in a quiet Adjust commission dialog with required reason and audit.
Summary shows Gross, Commission (mode once), Farmer net, Khajna,
Wholesaler total, Total kg once. Historical sales keep their
snapshot mode; editing a sale cannot move it to another mode.
Screenshots: docs/screenshots/commission-sale-clean.png,
commission-adjust-dialog.png, commission-settings-per-default.png,
commission-sale-bangla-small-extra.png.


Report: phase-reports/2026-12-30-restore-dialog.md. Owner Mac
retest: update, Restore backup on login, dialog opens, Cancel and
Escape leave login unchanged, restore dummy after exporting real.

v0.8.2 stale displayed version fix (TASK-473, DONE): owner Mac
screenshot showed Settings, App updates "latest version (v0.6.0)" on
the new v0.8.1 app. Root cause: diagnostics, backup manifest, and PDF
default read `CARGO_PKG_VERSION` in the infrastructure crate, still
0.6.0, while package/Tauri/desktop were 0.8.1. The updater comparison
already used the real Tauri version; only labels/metadata were stale.
Workspace crates now inherit one root `[workspace.package]` version,
frontend fallback is built from package.json, and
`src/app/version.test.ts` fails if package, Tauri, desktop crate,
workspace, or frontend versions differ. Cargo 102, pnpm 180.
Screenshot: docs/screenshots/settings-app-updates-v082.png.
Report: phase-reports/2026-12-30-version-source.md. Owner Mac retest:
update to v0.8.2 and confirm Settings/drawer/App health show v0.8.2.


v0.8.1 commission calculation choice (TASK-472, DONE):
Settings, Arot Per product (item rate, then farmer, then default, line
by line) or Full sale (one commission on total kg/gross, farmer then
default, item rates not used and said plainly). New sales only on
switch; sale snapshots mode/basis/rate/source/kg/commission, schema
v12, existing data migrates per product. Edit keeps original mode and
rates unless changed with reason (audited); cancel reverses. Mixed
history profit/profile/item totals reconcile. Cargo 102, pnpm 177.
Report: phase-reports/2026-12-30-commission-modes.md.

v0.8.0 merged from PR #2 (`feature/arot-profit`) and released:
arot profit system plus the price change graph (Reports ->
Price changes, Master item chart dialog; per-kg normalization
with excluded-line note, dominant-unit fallback labelled,
daily average/min/max/sales/kg, summary changes). Cargo 98,
pnpm 175. Arot profit system with cited plan docs/AROT_PROFIT_PLAN.md, no
government rate embedded, commission/khajna defaults off/0, old
sales 0, dhalta off, schema v11, profit report, expenses/payouts,
and shared InputDialog for old due/record/join/expense/payout so
pages no longer jump. Cargo 93, pnpm 169. Report:
phase-reports/2026-12-30-arot-profit.md. Owner Mac retest and
rate setup pending; defaults remain off/0 until he sets them.


v0.7.8 text fields a little taller for UI balance: shared
`--field-h` 42px (36px compact, text-size scaled) across every
text/numeric input, dropdown/date/time trigger, and search field;
primary stays 44px, secondary 38px, login 46/48px, dense ledger
search/filter/pagination keep 34px. Report:
phase-reports/2026-12-30-text-field-height.md. Cargo 87, pnpm 165.
Owner Mac retest pending.


v0.7.7 major primary buttons 44px (secondary stays 38px, compact
37/32, login 48), secondary/filter controls filled with stronger
selected state, and every photo entry opens a chooser: select from
this device or Wi-Fi phone camera, with existing preview, replace,
and confirmed remove. Cargo 87, pnpm 163. Report:
phase-reports/2026-12-30-primary-secondary-photo-chooser.md.
Owner Mac and real-phone retest pending.

v0.7.6 abstract ব logo, Bazar Violet default, full-window split login with visible Create account and update check, proprietary license, refreshed README/screenshots. Cargo 86, Tauri 5, pnpm 158. Report: phase-reports/2026-12-30-logo-violet-login-license.md. Owner Mac/phone retest pending.
## Latest (2026-12-29)

v0.7.5 login first (owner reversed instant entry): clean sign-in
always, quiet Create account when no account exists (store, username,
password, confirm; recovery once), existing data/login untouched,
restore stays quiet on sign-in. Report:
phase-reports/2026-12-29-login-first.md. Cargo 86, Tauri 5, pnpm 158.
Owner Mac fresh retest pending. v0.7.4 number localization below.


v0.7.4 proper number localization in every module (Bangla digits +
lakh grouping, English Latin lakh) and numeric-only validation in
every numeric field (shared TextField sanitizer, Bangla/comma input,
under-field BN/EN messages, Rust authority). Storage/backup/CSV/sync
stay canonical Latin. Report:
phase-reports/2026-12-29-number-localization.md. Cargo 85, Tauri 5,
pnpm 155. Owner Mac retest pending.

## 2026-12-28

v0.7.3 destructive confirmation for delete/remove/cancel/stop/join/
restore/reset/discard, with Undo snackbars where safely restorable
(set price, stopped party, sale line). Report:
phase-reports/2026-12-28-destructive-confirmation.md.


v0.7.2 edit dialog, QR disconnect/rescan, segmented outlines removed,
advance clipping fixed, Backup and restore moved to the left drawer,
sign-in restore (export requires sign-in), and instant entry with a
create-login prompt when the database has no login. Store profile is
optional. Report: phase-reports/2026-12-28-edit-dialog-backup-drawer.md.
Owner Mac/phone/fresh retest pending.


v0.7.1 profile alignment and tabs, v0.7.0 wireless phone photo,
v0.6.9 borderless profile/snackbar/toggle chips, v0.6.8 audit P0s.
Wireless Option A owner approved: temporary LAN HTTP server, random
port, 128-bit-plus token, QR, 5 minute expiry, phone capture page
EN/BN with crop/retake/upload, desktop waiting/received/accept/
retake/remove. Party photo uses existing 256px/30KB pipeline.
Receipt photos for sales/payments: schema v10, max 1200px/250KB,
in backups, never cloud-synced, not embedded in PDFs. Profile:
payable top right without border, filter baseline aligned, compact
snackbar with PDF Open, toggle chips, edit baselines, one primary
action, Overview/Recent separate tabs, count badges. Audit backlog:
copy fallback dialog, view focus, Settings tab linkage. Owner phone
test pending: same Wi-Fi QR party and receipt photo on Android and
iPhone, firewall prompt if any.


v0.6.7 senior PM merge + deep UI/UX audit: PR #1 merged to main
(`9ef8b9f`, feature commits preserved). Day close and dues, FIFO due
ageing with advance separated, backup health (recent = backed up
today, owner to confirm), copy receipt/balance/day summary. Audit
fixes: ruled day-close strip and backup line, due equations, capped
filtered due list with age chips, party PDF movement detail with
compact closing block, 38px centered one-line table rows, party code
beside name, profile filter presets/search/tab filters, modal focus
trap, shared tabs, TimePicker keyboard, contrast tokens, plain copy.
Report: phase-reports/2026-12-28-ui-ux-audit.md. Cargo 81, pnpm 142,
fmt/clippy/lint/typecheck/build green. Owner Mac retest pending with
dummy data: day close 26 Dec, oldest dues W-0008/F-0010 at 61 days,
advance equations, copy summary, party PDF detail, profile Items
rows and filters.

v0.6.6 dense tables, chronology, compact PDFs: owner rejected the
v0.6.5 PDF card design as generic AI design with wasted space and
called the live ledger messed up (about 110px rows, seven visible,
centered avatars/codes, non-chronological order). PDFs are now
compact ruled ledger documents (dummy F-0001 152 entries: 9 pages to
4; dummy daily: 3 pages to 2). Tables share PartyIdentity (avatar
left, name/code stacked) and a dense table token (34px header,
actions, pagination; 54px one-item rows; 14 visible at 1600x1000).
Sales, payments, profile, and reports sort by business date first.
Reports: phase-reports/2026-12-28-compact-pdf.md,
phase-reports/2026-12-28-dense-tables.md. Cargo 77, pnpm 139,
fmt/clippy/lint/typecheck/build green. Owner Mac retest pending:
update in-app, check ledger density and order with dummy data,
generate daily and F-0001 PDFs in Bangla and English.

v0.6.5 professional PDFs: daily summary and party ledger share one A4
layout system with store header and logo, summary band, repeating
table headers, reconciliation totals, signature lines, and Page X of Y
footers. IBM Plex Sans and Noto Sans Bengali are embedded and subset
offline; Bangla conjuncts and vowel signs shape correctly and text is
selectable. Documents follow app language and date/time preferences.
DEC-009 superseded by DEC-013; research in docs/PDF_LAYOUT.md; report
phase-reports/2026-12-28-professional-pdf.md. Cargo 75, pnpm 136.
Owner Mac retest pending: generate daily and party PDFs with Bangla
names and a long period.

Branch `feature/senior-pm-improvements` rebased onto main v0.6.5 is in
review: senior PM research, Reports Day close and dues, FIFO due ageing
with advance separated, backup health, and copy receipt text. No schema
change, no merge, no tag, no release. Sebastian must review and decide
merge. Report:
phase-reports/2026-12-28-senior-pm-improvements.md.

v0.6.4 searchable dropdown Add row: farmer, wholesaler, item, and
unit entry pickers show `+ Add farmer "name"` when the searched
entry has no exact match; the add form opens with the name
prefilled, saving auto-selects and preserves the original form,
cancelling keeps the search text. Filter/merge pickers unchanged.
Report: phase-reports/2026-12-28-search-add.md. Cargo 70,
pnpm 136. Owner Mac retest pending.

## Earlier (2026-12-27)

v0.6.3 remove add-three-things banner: New sale counter starts
clean with the sale form and live ledger, no setup checklist
banner, no replacement, no gap; Add paths stay beside pickers,
empty dropdowns, Master data, setup wizard. Report:
phase-reports/2026-12-27-remove-banner.md. Cargo 70, pnpm 124.
Owner Mac retest pending.

v0.6.2 responsive and text-size proof: Text size setting
(Small/Default/Large/Extra large) scales every font-size and the
control-height token; controls grow with wrapped text; counter
stacks and drawer rails by window width and text size; stacked
counter scrolls as one page with sticky save bar. Rendered matrix
800x550 to 1920x1080, Small to Extra large, Bangla/English, zero
overflow/clipping. Report:
phase-reports/2026-12-27-responsive-text-size.md. Cargo 70,
pnpm 123. Owner Mac retest pending: small window, Extra large.

v0.6.1 height and spacing system: rendered audit of every screen,
one --control-h (38/32 compact) for all controls, one spacing scale
(label 6, field group 12, section/dialog 16, button/tab row 8),
primary auto-width rule, single-edge focus, guard tests. Report:
phase-reports/2026-12-27-height-spacing.md. Cargo 70, pnpm 118.
Owner Mac retest pending.

Cloud sync A/B/C shipped: v0.4.0 Google Drive, v0.5.0 Dropbox/
OneDrive/WebDAV, v0.6.0 multi-device merge with conflict inbox.
Owner provider setup required for live use (docs/CLOUD_SYNC.md).

v0.4.0 Phase A cloud backup sync: Google Drive on owner's own OAuth
client, upload/download with preview/checksum/conflict marker,
optional encryption, auto modes. Report:
phase-reports/2026-12-27-cloud-sync-a.md. Live connect blocked on
owner Google Cloud setup (docs/CLOUD_SYNC.md). Phase B next.

v0.3.0: 7-day stay-signed-in token (hash in SQLite schema v8, OS
secure storage, revoke on lock/password change/recovery/import),
IBM Plex Sans + Noto Sans Bengali bundled offline, Settings in five
tabs, Alt+1..4 shortcuts removed. Report:
phase-reports/2026-12-27-token-font-settings.md. Cargo 62, pnpm 112.
Owner Mac retest pending. Cloud sync phases A/B/C next (TASK-456..458),
owner provider/OAuth setup required, no server of ours.

v0.2.9: local login (Argon2id, rate limit, recovery code shown once,
Lock now, auto-lock), first-run/upgrade store setup wizard, store
name in drawer/top bar/reports/PDF, schema v7. Report:
phase-reports/2026-12-27-login-setup.md. Cargo 60, pnpm 109.
Owner Mac retest pending: update in-app, setup once, save recovery
code, lock/login.

## Previous (2026-12-26)

Old UI and font are the default (khata brand rejected and reverted).
Compact ledger with icon actions, pagination, and responsive layout
done. Custom theming is a user option in drawer Settings (preset or any
primary color, generated palette, contrast guard, reset to old UI,
device-only storage). Live ledger shows plain party names with F/W
codes and a query-level item filter. Frontend package manager is pnpm
10.15.0 only. In-app updater (TASK-419) is in progress.

## QA session (2026-12-26)

Full module-by-module QA done: domain, application, SQLite/backup, PDF/CSV,
Tauri commands, shell, counter/live ledger, master data/enrollment/profiles,
payments/reports, custom controls, state/races, end-to-end interlinks.
Report: `project-management/phase-reports/2026-12-26-qa-session.md`.
Key fixes: manual price beats price rules, merged parties cannot be
reactivated or transacted, restore/import rollback safety with preview
checksum, custom reason dialogs instead of native prompts, busy guards
against double submits, stale-state and price-autofill fixes, schema v5
indexes. Tests: cargo 49 passed, pnpm 36 passed, clippy/lint/typecheck/build
pass, CI green.

## Repository

- Repository: public GitHub `rafixox/bazar-ledger` (https://github.com/rafixox/bazar-ledger; created private, made public 2026-12-26 at owner's request after secret scan)
- Local path: `~/workspace/bazar-ledger`
- Branch: `main`
- Application version: 0.1.0
- PRD: **missing** (BLK-009); interim decisions in `docs/DECISIONS.md` DEC-006

## Product shape (DEC-007, owner decision 2026-12-26)

Standalone local desktop app. **No server, no hosted database, no sync, no
online registration.** Local SQLite inside the installed Tauri app is the only
data store. Portability is file-based: one-click backup to a
`.bazarledger` file the owner keeps, import that file later (preview,
confirm, safety backup first), edit, and re-backup. Do not reintroduce a
server/sync without a new owner decision.

## Architecture

- Rust workspace: `crates/domain` (pure accounting, decimal-safe money/quantity),
  `crates/application` (use cases + Store port),
  `crates/infrastructure` (SQLite, backup-file export/import, auto backup),
  `src-tauri` (Tauri 2 desktop shell + typed commands, excluded from workspace so
  headless CI can test the core without GUI libraries).
- Frontend: feature-sliced React + TypeScript (`src/features/*`, `src/shared/*`),
  dark/light/system themes, Bangla/English i18n, two-panel counter layout.
- Custom design-system controls only (`src/shared/ui/`): SearchableSelect,
  DatePicker, TimePicker, Checkbox, SearchInput. No native/browser/OS
  dropdowns, date/time pickers, checkboxes, or search components anywhere
  (owner requirement). OS file dialogs for backup/import/CSV are allowed.
- No accounting logic in UI; the domain/application layer owns it.

## Verified implementation

- Master data: farmers, wholesalers, items, units (seeded kg/bag/crate/piece/maund/palla),
  general + wholesaler-specific price rules with documented precedence;
  item/unit edit + active toggle with revision/audit.
- Sales: header + multi-line, snapshots, atomic sale + 2 ledger entries + audit.
- Payments/receipts: separate explicit events, partial settlement, void with reversal.
- Audited sale/payment edits: prior version preserved, ledger effects reversed,
  reposted, revision++.
- Opening balances, party ledgers with running balance, dashboard, item activity
  grouped by unit (incompatible units never combined), CSV export.
- Backup file: `bazar-ledger-backup-YYYY-MM-DD-HHMM.bazarledger` (zip with
  `database.sqlite` snapshot + `manifest.json` counts/versions + SHA-256),
  atomic temp+rename write. Import validates manifest/checksum/integrity/schema,
  previews counts/totals, requires confirmation, saves a safety backup of
  current data first, replaces atomically; corrupt/wrong-version files fail
  clearly with live data untouched. Legacy plain `.db` backups import through
  the same flow. Replace-only; no merge. See `docs/BACKUP_FORMAT.md`.
- Automatic daily local backup with retention (7), restore from those files.
- Diagnostics: database health, data file path, schema/app version, last backup.
  No sync/server fields anywhere.
- Keyboard: Alt+1..4 view shortcuts, full picker keyboard support,
  duplicate-submit guard, farmer picker autofocus on counter.

## Database

- Local only: SQLite, schema version 3 (`PRAGMA user_version`), WAL,
  synchronous=FULL, FKs on. Schema v3 dropped the former sync tables
  (DEC-007) while preserving business data; backup-before-migration retained.

## Tests (2026-12-26 session 2, actually run)

- `cargo fmt --all --check`: passed.
- `cargo clippy --workspace --all-targets -- -D warnings`: passed.
- `cargo test --workspace`: **16 passed** (7 domain, 9 infrastructure incl.
  backup round-trip, corrupt-import, safety-backup, legacy `.db`, schema-v3
  migration preserving data), 0 failed.
- `pnpm lint`, `pnpm test` (**11 passed**: 2 i18n + 9 custom-controls),
  `pnpm build`: passed.
- Grep proof: `src/` contains no `<select`, `type="date"`, `type="time"`,
  `type="checkbox"`, or `type="search"`.
- CI green on `6857904` (after clippy fix `80ecc95`), `4925a48` (run
  51914683071), `dbc7daf` (run 51914953822), `024f3ee` (run 51914969455),
  `9b39d4c` (run 51915923224).
- Installer verification (TASK-108): release workflow dispatch run
  51914971464 built Linux + macOS (universal) installers; Windows failed on
  missing `icons/icon.ico`, fixed in `9b39d4c` (full icon set generated).
  Re-dispatch run 51915926982: **all three jobs success**, installer
  artifacts uploaded for Linux/macOS/Windows (unsigned). Details in
  `phase-reports/2026-12-26-session-2-standalone.md`.
- README screenshots refreshed from the real Tauri app under Xvfb with
  fictional sample data only (temporary demo patch reverted, not committed).

## Known gaps

- PRD.md missing (BLK-009), owner to share; reconcile interim assumptions then.
- BLK-001..008 product questions open with safe interim approaches.
- Code signing ready but blocked on owner certificates (BLK-012);
  installers are unsigned until secrets are added.
- Manual install/upgrade smoke on real macOS/Windows machines pending
  (TASK-1005/1006 IN_REVIEW; checklist in `docs/RELEASE_CHECKLIST.md`).
- PDF Bangla fixed 2026-12-28 (DEC-013); extraction may split conjunct clusters.
- Merge-import intentionally not implemented; backup import is replace-only
  and reports duplicate groups in the preview.

## Session 3 state

Schema v4 with party codes and duplicate prevention. Enrollment, merge,
PDF reports, resizable panels, left drawer, hand-drawn logo and icons are
in. Cargo 31 tests and pnpm 24 tests pass; CI green; release dispatch
51917961196 built unsigned installers on Linux, macOS, and Windows.
Evidence in `phase-reports/2026-12-26-session-3.md`.

## Handoff

Read `NEXT_STEPS.md` and `BLOCKERS.md`. Exact next task: BLK-009
reconciliation when the owner shares PRD.md. Until then, BLK-012 signing
secrets and the manual per-OS smoke checklist are the open items.

## Latest state (2026-12-26)

- DEC-011: maximum border radius 4px across the whole UI
  (`--radius-sm: 2px`, `--radius: 4px`, guard test). Commit `4abe466`.
- TASK-412 DONE: farmer and wholesaler profile pages with all sections,
  empty states, Rust-computed totals, and in-place actions. Totals come
  from the `party_profile` service query, never UI sums. Notes are not
  stored in the schema, so profiles show a Details section only.
- Open blockers unchanged: BLK-009 (PRD.md missing), BLK-012 (signing
  certificates from the owner), TASK-1005/1006 manual OS smoke.

## Brand identity rejected, compact ledger work (2026-12-26)

Owner rejected the khata brand identity UI and asked to keep the old UI
and font exactly as at `2923d70`. Brand commits `677b7d5` and `910e07e`
reverted in `1386af3` and `3976954`; tree verified identical to
`2923d70` before compactness work. Do not reintroduce khata colors or
bundled brand fonts. Done: TASK-414 compact live ledger with
icon-only row actions, TASK-415 proper pagination, TASK-416 responsive
layout for any window size, all on the old UI.

## Product overhaul refactor (2026-12-26)

Owner installed v0.2.1 on Mac and judged the app low effort and
confusing, then directed: unclutter and refactor the whole app first,
separate every task into its own space with priority, professional
icons, only then build the DMG. Wave 2 items folded into the refactor.
Done and pushed: shared Section/EmptyState and icon rules (`963c906`),
operator-day navigation Counter Alt+1, Payments Alt+2, Master data
Alt+3, Reports Alt+4 with purpose lines, Settings sections, update
badge, updater auto-check on launch (`e5a3d05`), counter suggested
price marking and ledger empty states (`d85d705`), master data,
enrollment and profile spaces (`4800835`), payments direction labels,
remembered method, reports grouping (`4b3629d`), Rust operator journey
test enroll, sell, pay, receipt, edit, void, report, backup, import
(`32a746a`).

Owner Mac feedback on Master data: cluttered, confusing, text not
showing. Root cause of invisible page-size text: the picker input had
62px right padding inside a 76px box. Fixed app-wide (`c90b9be`):
readable segmented Rows per page 10/25/50/100, default 25, pagination
hidden at zero rows, count only for short lists. Master data rebuilt
as one panel with Farmers, Wholesalers, Items, Units, Price rules
tabs, list first, search, one primary add/enroll button opening a
dialog, merge removed from the main flow into a separate warning
dialog (`ddd20a1`). Hidden Settings dialog visibility bug fixed
(`230f7a6`), master list scrolls with pagination visible (`cffb162`),
payment row actions kept inside the panel (`aca56b8`).

Verification: cargo fmt --check, clippy -D warnings, cargo test
--workspace 51 passed, pnpm lint, typecheck, test 56 passed, build.
Screenshots from the real Tauri app under Xvfb with fictional seed
data (seed example removed after use, initial-view patch reverted):
counter light/dark/Bangla dark, master light/dark/small 900x600,
payments, reports, pagination closeup in docs/screenshots.
Version 0.2.2 release follows this state. Blockers unchanged:
BLK-009 PRD.md missing, BLK-012 OS signing certificates.

## Empty states, selected colors, spacing, Reports tabs (2026-12-26)

Owner Mac feedback rounds on v0.2.2, all addressed in v0.2.3:
proper empty states everywhere (dropdowns show a real message and an
enroll action instead of a blank dash, ledger hides its table header
when empty, filtered and truly empty states differ with clear
actions); selected states use a readable tint with an accent marker
instead of solid dark green, so Alt shortcuts stay visible in light,
dark, and custom themes, with a WCAG AA contrast guard test; filler
copy removed (nav purpose lines, group labels, obvious helper text);
one control height token `--control-h` (38px, 32px compact) for
inputs, dropdowns, pickers, search, tabs, and buttons; Master data
and Reports fill the content width; Reports reorganized like Master
data into Daily report, Party ledger, Backup and restore, and
Diagnostics tabs with one primary action each. Selectable platform
builds in the Release workflow: manual runs tick macOS by default,
Windows and Linux off, artifacts only, never touching latest.json;
version tags always build all platforms. The v0.2.2 macOS job waited
about 30 minutes in GitHub's runner queue, then built in about
9 minutes; Linux took about 4.5 minutes, Windows about 6.5.
Backlog TASK-422 to TASK-436 recorded in BACKLOG.md, NOT_STARTED,
awaiting owner go-ahead per item.


## v0.2.6 (2026-12-26)

Inline field validation everywhere (docs/VALIDATION.md): save stays
enabled and explains, message under field EN/BN, focus first invalid.
Ledger/payments/profile/reports rows show business date plus real
local entry time, 12 hour AM/PM default, 24 hour in Settings.
Payments is one job at a time: Pay farmer / Receive from wholesaler,
steps Who/How much/How, full-due button, remaining preview, exact
save label; Opening balance and History are quiet tabs. Drawer rail
square centered icons, shortcut never alone in rail.
