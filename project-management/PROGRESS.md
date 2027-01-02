# Project Progress

Last updated: 2027-01-02 (v0.8.9 post-sale farmer payment)

## 2027-01-02 post-sale farmer payment (v0.8.9)

TASK-481 DONE: no raw internal IDs in UI (four displays removed,
F/W codes kept, guard test); sale success Pay farmer now and Add
advance payment dialogs, Bangla/English, proper ledger entries,
full/partial/advance-due/advance-settled/cancel tests, Rust
reconciliation test, screenshots EN/Bangla dark/dialogs/small
Extra. Cargo 108, frontend 214. Report:
phase-reports/2027-01-02-post-sale-farmer-payment.md. Released
in v0.8.9; owner Mac retest pending.

## 2027-01-02 inline commission (v0.8.8)

TASK-480 DONE: no commission dialog; inline percent/amount fields
with Add commission, Settings prefill, per-kg equivalent percent,
two-way decimal sync, bounds, zero, pending guard, line-change
recalculation, Bangla digits, screenshots EN/Bangla dark/small
Extra. Cargo 107, frontend 204. Report:
phase-reports/2027-01-02-inline-commission.md. Commit 45a5d22;
CI 53277326916 success; Release 53277549548 success attempt 2
(macOS queue cancelled once, failed jobs reran); v0.8.8 published
Latest 2027-01-02T09:46:23Z; updater 0.8.8, 11 platforms, 11
signed. Owner Mac retest pending.

## 2027-01-02 ledger panel density (v0.8.7)

TASK-479 DONE: dense ledger table by panel width, compact columns
at 896px/672px panel, stacked cards only at 560px panel or below,
maximized panel stays maximized when stacked. Payments, master,
reports audited dense; profile/price tables compact at 900px.
Real-app dummy screenshots at 1920, 1600, 1366, 1100, 900, 800,
split/maximized/Extra large/Bangla/English/dark/narrow cards in
docs/screenshots/ledger-*.png. Report:
phase-reports/2027-01-02-ledger-panel-density.md. Owner Mac
retest pending.


## 2026-12-30 restore preview dialog (v0.8.3)

Manual commission reason removed (TASK-475, DONE): owner feedback
2026-12-30. Adjust commission dialog is amount only; no reason field
or requirement in UI or Rust. Audit logs still record device, time,
and before/after amounts automatically on sale post/edit. Historical
adjustments with a saved reason keep displaying it beside the amount
when editing; new adjustments carry no reason. Bangla/English help
updated. Screenshot:
docs/screenshots/commission-adjust-amount-only.png. Frontend 183,
arot_profit 10, clippy/fmt/lint/typecheck green. Local pdf_reports
page-count tests fail on clean main in this sandbox too (pre-existing,
CI green); CI is the release authority. Released in v0.8.4.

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

## 2026-12-30 stale displayed version fix (v0.8.2)

Owner screenshot: Settings, App updates said latest version v0.6.0
while the installed app was v0.8.1 with Arot and commission mode.
Audit of every `CARGO_PKG_VERSION`: infrastructure diagnostics,
backup manifest, and PDF default were stale 0.6.0; desktop PDF and
cloud manifest were real; login and updater comparison already used
the real Tauri version. Fix: one workspace version inherited by
domain/application/infrastructure, package/Tauri/desktop bumped to
0.8.2, frontend fallback from package.json instead of hardcoded
0.2.3/0.3.0, guard test compares every source. Cargo fmt/clippy/test
102, pnpm lint/test 183/build, Tauri cargo check green. Screenshot
docs/screenshots/settings-app-updates-v082.png shows v0.8.2.
Report: phase-reports/2026-12-30-version-source.md.

## 2026-12-30 commission per product or full sale (v0.8.1)

Owner: commission is on every product or on the full sale, add both
options. Settings, Arot Commission calculation: Per product (item,
farmer, default precedence, line commission in preview/ledger/receipt/
PDF) or Full sale (one commission on total kg/gross, farmer then
default, item rates not used, said plainly). New sales only on switch,
schema v12 snapshots, edit keeps original mode/rates unless changed
with reason and audit, cancel reverses, mixed profit/profile totals
reconcile. Cargo 102, pnpm 177. Report:
phase-reports/2026-12-30-commission-modes.md.

## 2026-12-30 price change graph (IN_REVIEW, same branch)

Owner asked for a professional day-by-day price change graph.
Reports -> Price changes tab plus a chart dialog on each Master
data item row: searchable item selector, Today / Last 7 days /
Last 30 days / Custom ranges, daily weighted average line with
lowest-highest band, hover and keyboard tooltip (date, average,
lowest, highest, sales, kg), summary (latest, vs previous day,
vs range start in taka and percent with arrow and text, highest
and lowest day), and a newest-first data table. Rust aggregates
posted sales by business date, decimal-safe, cancelled excluded,
edited sales at current values. Prices normalize per kg (saved
kg snapshot first, then today's pack/unit kg); lines that cannot
convert are excluded and counted, never mixed. With no kg at
all the graph falls back to the dominant unit, clearly labelled.
Custom SVG in the design system, lakh and Bangla digits, chosen
date format, light/dark/custom, small Extra large, no visible
scrollbars. Cargo 98, pnpm 175. Screenshots
docs/screenshots/price-graph-*.png. Not merged/released.

## 2026-12-30 arot profit branch (IN_REVIEW)

feature/arot-profit from v0.7.8 main: cited arot plan, kg,
commission, khajna/samity, expenses, profit, schema v11,
defaults off/0, old 0, dhalta off, InputDialog conversions.
Cargo 93, pnpm 169. Not merged/released; owner PR review next.
Report: phase-reports/2026-12-30-arot-profit.md.

## 2026-12-30 v0.7.8

Text fields 42px (36px compact) between secondary 38px and primary
44px at the shared field root; login 46/48px; dense ledger controls
keep 34px. Rendered audit across modules, Bangla/English, light/dark,
violet/custom, compact, and small Extra large. Cargo 87, pnpm 165.

## 2026-12-30 v0.7.7

Primary action height 44px, secondary/filter background fill with
stronger selected state, photo chooser (device or Wi-Fi) everywhere.
Cargo 87, pnpm 163.

## 2026-12-30 v0.7.6

Abstract ব logo and Bazar Violet default everywhere; split login, visible Create account, login update check; proprietary license; README/screenshots refreshed. Cargo 86, Tauri 5, pnpm 158.
Timezone: Asia/Dhaka

## 2026-12-28 v0.6.6

Dense professional tables and chronology plus compact ruled PDFs in
one release (TASK-465, TASK-466). Ledger one-item rows 54px, 14
visible at 1600x1000; dummy F-0001 PDF 9 pages to 4. Cargo 77,
pnpm 139. Owner Mac retest pending. Senior-PM PR #1 rebased onto
v0.6.6 main, not merged.

## Overall status

- Current phase: standalone local app complete for MVP scope; Phase 10 release readiness
- Current task: BLK-009 PRD reconciliation (waiting on owner); full QA session done (TASK-1201), report in phase-reports/2026-12-26-qa-session.md; cargo 49 tests, pnpm 36 tests
- Overall status: `IN_PROGRESS`
- Repository: public `rafixox/bazar-ledger`, branch `main`
- Product shape: **standalone, no server** (DEC-007). Backup-file portability.

## Phase summary

| Phase | Name | Status | Evidence |
|---|---|---|---|
| 00 | Discovery and product decisions | IN_PROGRESS | Interim decisions DEC-006; PRD missing BLK-009 |
| 01 | Repository and desktop foundation | DONE | Tauri 2 + React/TS + Rust workspace; installer workflow verified per platform (TASK-108) |
| 02 | Local database foundation | DONE | SQLite schema v3, WAL/FULL, FKs, backup-before-migration, migration tests |
| 03 | Master data | DONE | Parties/items/units/price rules + item/unit edit UI (`dbc7daf`) |
| 04 | Transaction entry and live ledger | DONE | Two-panel counter, multi-line sale, custom searchable pickers, Alt+1..4, duplicate-submit guard |
| 05 | Accounting and party ledgers | DONE | Domain + DB tests reconcile sale/payment/partial/opening/void |
| 06 | Editing, reversals, and audit | DONE | Edit = preserve prior version, reverse ledger effects, repost, revision++ |
| 07 | Dashboard and reports | DONE | Dashboard, item activity by unit, party ledger, CSV export; PDF deferred TASK-707 |
| 08 | Backup, restore, and portability | DONE | `.bazarledger` export/import with manifest+SHA-256, preview, safety backup; auto daily backup (7) |
| 09 | Server synchronization | DEFERRED (out of scope) | DEC-007: owner removed server; sync code deleted `6857904`, BLK-011 closed |
| 10 | Cross-platform release readiness | IN_PROGRESS | Release workflow builds Linux/macOS/Windows installers; unsigned; upgrade/install tests pending |
| 11 | Post-MVP enhancements | DEFERRED | Post-MVP |

## Verified session 2 (2026-12-26)

- Commits: `25d68d7` sync materialization (history, superseded by DEC-007),
  `6857904` standalone pivot (server/contracts/sync removed, schema v3),
  `80ecc95` clippy fix, `4925a48` backup-file export/import,
  `dbc7daf` custom design-system controls + item/unit edit,
  `024f3ee` installer verification workflow, `9b39d4c` Windows/macOS icons,
  `11f1fbe` diagnostics wrap fix. Docs/PM/screenshots commit follows.
- Server hardening (per-device credentials/TLS) was implemented locally then
  discarded uncommitted per DEC-007; it is not product scope.
- `cargo fmt --all --check`, clippy `-D warnings`: passed.
- `cargo test --workspace`: 16 passed (7 domain, 9 infrastructure).
- `pnpm lint`, `pnpm test` (11 passed), `pnpm build`: passed.
- Grep: no native controls in `src/`; no server URL/token/pending-sync UI.
- CI green: runs 51914336544, 51914683071, 51914953822, 51914969455, 51915923224.
- Release dispatch 51914971464: Linux + macOS built, Windows failed
  (missing icon.ico) → fixed `9b39d4c`; re-dispatch 51915926982:
  **all three installer jobs success** with artifacts. TASK-108 DONE.
- Screenshots refreshed from real Tauri app (Xvfb, fictional data, demo patch reverted).

## Blockers

- BLK-009 PRD.md missing (owner action). BLK-001..008 open interim decisions.
- BLK-010 resolved. BLK-011 resolved out-of-scope (DEC-007).

## Session 3 (2026-12-26)

- Upgrade/fresh-install automated tests, enrollment with duplicate
  prevention and merge (schema v4), PDF reports, signing-ready release
  workflow, resizable panels, hand-drawn logo/icons/plain copy, left
  drawer. Commits `eb79b63`..`3ab586e`, all pushed.
- Cargo 31 tests, pnpm 24 tests, clippy/lint/typecheck/build passed.
  Release dispatch 51917961196 success on all three platforms unsigned.
- Details: `phase-reports/2026-12-26-session-3.md`.

## 2026-12-26 radius rule and party profiles

- DEC-011/TASK-411 DONE: max 4px corner radius everywhere, tokens
  `--radius-sm: 2px` / `--radius: 4px`, guard test. Commit `4abe466`.
- TASK-412 DONE: farmer and wholesaler profile pages, all sections with
  empty states, Rust `party_profile` totals (voided excluded), date
  range, search, load more, in-place actions, name-click entry points.
- Cargo 32 tests, pnpm 28 tests, fmt/clippy/lint/typecheck/build passed.
  Screenshots: counter-light, farmer-profile, wholesaler-profile,
  farmer-profile-empty (fictional data, real Tauri app under Xvfb).

## Next action

1. BLK-009: reconcile when owner shares PRD.md.
2. BLK-012: owner adds signing secrets, then verify signed installers.
3. TASK-1005/1006 manual smoke on real macOS/Windows machines.

## 2026-12-26 brand revert and compact ledger

- Owner rejected the new khata UI: keep old UI and font. Reverts
  `1386af3` and `3976954` restore `2923d70` exactly (empty diff proof).
- TASK-414/415/416 IN_PROGRESS: compact vertical space, icon-only row
  actions, proper pagination, responsive any window size.
- TASK-414/415/416 DONE: compact single-line ledger rows (15 full rows
  plus pagination visible at 1366x768, was about 4 tall rows), icon-only
  row actions with tooltips and aria-labels across ledger, payments,
  master data, and price rules, proper pagination with range, page
  numbers, and custom page-size picker on live ledger, payments, master
  data parties/items/units/price rules, profile histories, and reports
  activity/party ledger. Sales, payments, parties, party ledger, and
  profile histories paginate at query level in Rust with totals.
  Responsive checked with real Tauri screenshots at 900x600, 1366x768
  light and dark, and 1920x1080 (fictional data, temp home). Minimum
  window lowered to 760x520. Commits `23392da`, `6689ef2` plus
  screenshot and responsive fix commit. Tests: cargo 50 passed, pnpm 39
  passed, clippy, fmt, lint, typecheck, build passed.
- TASK-417 IN_PROGRESS: custom theme feature requested by owner. Old UI
  remains the default; custom color is a user option in drawer settings.
- DEC-012: frontend package manager is pnpm 10.15.0, pinned in
  package.json with pnpm-lock.yaml. CI, release workflow, Tauri
  commands, README, and docs use pnpm only.

## 2026-12-26 custom theme, ledger names and item filter

- TASK-417 DONE: drawer Settings App color with 8 preset swatches and a
  custom picker (HSL sliders, hex validation, light and dark preview,
  apply/cancel/reset). Palette generation in
  `src/shared/theme/palette.ts`: secondary hue +42, tertiary hue +180,
  primary-tinted surfaces, WCAG AA contrast guard, semantic colors kept
  distinct from the primary. Extreme primaries auto-adjust lightness
  with a plain note. Reset removes all generated variables and returns
  exactly to the old UI. Custom color is stored on the device only and
  does not travel in `.bazarledger` backups. Palette tests cover pure
  red/yellow/black/white/neon and all presets in light and dark.
- TASK-418 DONE: party names in live ledger, payments, and master data
  are plain text links with subtle hover underline, no outline box.
  Farmer F-code and wholesaler W-code show beside names in the live
  ledger (also payments and master data) without taller rows. Live
  ledger has a custom searchable item filter (All items default, clear)
  applied at query level in Rust with search, date, and pagination;
  changing it resets to page 1. Sale and payment views now carry party
  codes. Search already matched F/W codes and is regression tested.
- Verification: cargo fmt/clippy clean, cargo test 50 passed, pnpm
  lint/typecheck/test 44 passed/build, pnpm tauri build debug pass,
  grep clean for native select/date/time/checkbox/search/color inputs
  and native prompts. Screenshots from the real Tauri app at 1366x768
  with fictional data: counter-light, counter-dark, default-light,
  custom-indigo-light, custom-burgundy-dark, custom-amber-light.
  15 full ledger rows plus pagination visible at 1366x768.
- pnpm migration CI green: run 51947494024 for `ed49619`.
- TASK-419 IN_PROGRESS: in-app updater requested by owner, user
  permission only, never silent.

- TASK-419 updater: official Tauri updater and process plugins,
  endpoint GitHub Releases latest.json, public key in tauri.conf.json,
  private key and password only in GitHub Actions secrets
  TAURI_SIGNING_PRIVATE_KEY and TAURI_SIGNING_PRIVATE_KEY_PASSWORD
  (names verified with gh secret list, values never printed). Drawer
  App updates section: quiet auto check on start (can turn off),
  manual check any time, version and notes, Update now, Later, Skip
  this version, download progress, install, ask before restart.
  Signature verification is enforced by the plugin and cannot be
  disabled. Version bumped to 0.2.0 in tauri.conf.json, package.json,
  and Cargo packages. Docs in docs/UPDATER.md including key custody
  and the real-machine smoke checklist. OS code signing stays BLK-012.
- Mac build fix: release workflow manual step used
  `pnpm tauri build -- --target universal-apple-darwin`, passing the
  target flag to cargo. Fixed to `pnpm tauri build ${{ matrix.args }}`.
  Bundle identifier changed from com.bazarledger.app to
  com.rafixox.bazarledger before first real install, because an
  identifier ending in .app is not recommended on macOS and changing
  it later would move the app data folder.
- Sebastian installed the Mac build and is testing on a real machine.
  First real-machine feedback: App color picker was squeezed in the
  narrow drawer, and dropdowns opened past the drawer with clipped
  labels. Fixes: App color now opens in a wide dialog (drawer keeps a
  compact swatch row with Change and reset; presets, sliders, hex,
  light and dark preview side by side; Apply only changes the app,
  Cancel and Escape change nothing). Dropdown popovers now match the
  trigger width, flip up when space below is tight, keep the selected
  value visible, and opening one closes the others. Drawer no longer
  scrolls sideways. Release v0.2.0 published with latest.json and
  signed updater bundles for Linux, macOS, and Windows.
- DEC-013: package name changed back to com.bazarledger.app for all
  platforms by Sebastian's explicit decision, despite the Tauri .app
  suffix warning. Data from the com.rafixox.bazarledger test build
  does not carry over automatically; export a .bazarledger backup and
  import it, or start fresh. One manual install is needed for this
  identifier change; in-app updates work after that.
- Product audit done: project-management/phase-reports/2026-12-26-product-audit.md
  Wave 1 implemented: drawer decluttered to four-place nav, business
  date, Settings button, database status; language, theme, app color,
  density, and updates moved to a Settings dialog; notices overlay
  without layout shift; counter heading is New sale, validation names
  the missing field, setup checklist with action buttons when farmer,
  wholesaler, or item data is missing. Version 0.2.1 for Mac retest.
  Note: 0.2.1 uses package name com.bazarledger.app, so it needs one
  manual install over the 0.2.0 test build and a backup import if
  test data matters. Later updates work inside the app.

## 2026-12-26 product overhaul refactor

Refactor before DMG per owner direction. Commits `963c906` to
`aca56b8`: design system, navigation, counter, master, payments,
reports, journey test, pagination fix, Master data tabs with dialogs
and separate merge, hidden-dialog fix. Cargo 51 passed, pnpm 56
passed, lint/typecheck/build/clippy/fmt green. Screenshots refreshed
light/dark/Bangla/small. Releasing v0.2.2 for Mac updater test.

## 2026-12-26 dummy data backup

Generated a one-month fictional dummy backup for owner testing through
the real service and backup export code (throwaway generator, not
committed; dummy file not committed). 30 business days
2026-11-21 to 2026-12-24, 20 farmers, 12 wholesalers, 18 items,
237 posted sales, 254 posted payments/receipts, turnover
BDT 2,562,846. Verified by preview, import into a fresh store,
diagnostics healthy, totals reconcile, and export round trip.


## 2026-12-26 polish round v0.2.4

Owner Mac feedback rounds combined into one release: spacing tokens and
whole-UI gap audit, import/restore preview redesign with labeled counts
and current vs after-import money comparison, date format setting
(default 12 Dec 26), picker code beside name with due/advance labels and
right-side Add button, counter form rhythm, button hierarchy and
selected states, plain profile name links, profile sub tabs with filter
tables and staggered overview. Cargo 51 passed, pnpm 80 passed,
lint/typecheck/build/clippy/fmt green. Screenshots refreshed from the
real app with fictional dummy data. Detail:
project-management/phase-reports/2026-12-26-polish-round.md


## 2026-12-26 validation, date/time, simple Payments v0.2.6

Owner Mac feedback on v0.2.5: counter unit/price empty with Save
active and nothing flagged; ledger date only, wants date time with
AM PM; Payments confusing stacked forms. Inline validation system
(save explains, error border/icon/plain EN/BN message under field,
focus first invalid, warnings distinct), date/time "26 Dec 26,
9:41 AM" from real entry time with 12/24 hour setting, Payments
redesigned Pay farmer / Receive from wholesaler with 1 Who 2 How
much 3 How, full-due button, remaining preview, exact save label,
quiet Opening/History tabs, drawer rail square icons fixed.
Cargo 51 passed, pnpm 100 passed, lint/typecheck/build/clippy/fmt
green. Screenshots from real app, fictional dummy data, harness
removed and verified absent, original app data restored (md5 match).
Detail: phase-reports/2026-12-26-validation-datetime-payments.md

## 2026-12-27 no visible scrollbars v0.2.7

Owner rule: remove scrollbars from the whole system and every
component, and record it in code memory. One global CSS rule hides
track and thumb for WebKit, Firefox, and legacy engines; scrolling by
wheel, trackpad, keyboard, focus, and pagination unchanged; no
reserved scrollbar space. Rule added to AGENTS.md and
docs/UI_UX_GUIDELINES.md, guarded by styles.test.ts. Cargo 51 passed,
pnpm 102 passed, lint/typecheck/build/clippy/fmt green. Detail:
phase-reports/2026-12-27-no-scrollbars.md

## 2026-12-27 combined round v0.2.7

Payments full-width with due summary/recent, drawer rail fix, party
photos (BLOB, 256px, at most 30 KB, schema v6), dropdown portal
above dialogs, one button-height token, ledger full-info no
truncation with small cards, plain labels (Saved/Cancelled), edit
Cancel at bottom with Save changes. Cargo 56 passed, pnpm 106
passed, lint/typecheck/build/clippy/fmt green. Detail:
phase-reports/2026-12-27-combined-round.md

## 2026-12-27 token, font, Settings tabs v0.3.0

7-day stay-signed-in token, bundled IBM Plex Sans + Noto Sans
Bengali, Settings five tabs, Alt shortcuts removed. Cargo 62,
pnpm 112, Xvfb journey setup/login/resume/expired. Detail:
phase-reports/2026-12-27-token-font-settings.md


## 2026-12-28 senior PM branch

Branch `feature/senior-pm-improvements` from v0.6.4 main `7d54c32`.
Research report with Bangladesh aratdar, khata, and mandi sources.
Built P0: due follow-up ageing, day closing check, backup health, copy
receipt and balance text. No schema change. No merge, tag, or release.
Owner review required. Detail:
phase-reports/2026-12-28-senior-pm-improvements.md

- 2026-12-28 v0.7.2: profile edit dialog, wireless QR disconnect/rescan, segmented outline removal, Backup drawer, sign-in restore, instant entry/create-login prompt. See phase-reports/2026-12-28-edit-dialog-backup-drawer.md.

- 2026-12-28 v0.7.3: destructive confirmation audit, exact confirm dialogs, Undo for set price/stopped party/sale line.

## 2026-12-30 PDF compactness CI fix v0.8.5

TASK-476 DONE. CI 52750416149 failed pdf_reports on v0.8.4 because
the 96pt party date column wrapped Bangla date plus time at 12
o'clock, doubling row height (80 rows 3 pages, 152 rows 6 pages;
reproduced at local hour 12). Date column 118pt plus guard test;
commission/khajna PDF detail compacted to one equation row each,
sample farmer ledger 7 pages to 3. Cargo 103, frontend 183.
Detail: phase-reports/2026-12-30-pdf-compact-ci.md

## 2027-01-02 button feedback, snackbar, proper messages, sale drafts

TASK-477/TASK-478 implemented for v0.8.6: shared ActionButton
success Done/failure Try again, top-right taller/wider snackbar
stack, proper localized messages with no raw validation leak,
commission root cause fixed (stale preview error, fixed-position
inline notice, double error prefix; Rust bounds proven below,
equal, above gross in both modes and bases). Sale drafts schema
v13: Save sale primary, Save draft secondary, Cancel quiet with
exact unsaved confirmation, multiple drafts in local DB across
restart/lock, no ledger/balance/report/profit effect, list dialog,
resume/discard confirmations, stale warning. Cargo 107, frontend
195, fmt/clippy/lint/typecheck/build clean. Detail:
phase-reports/2027-01-02-button-snackbar-drafts.md
