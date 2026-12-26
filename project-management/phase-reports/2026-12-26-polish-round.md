# 2026-12-26 polish round (v0.2.4)

Owner feedback on v0.2.3, verbatim: "fix gapping, check othes ui also";
"these looks too low effort" (import preview); "add seeting to show date
formete, use 12 dec 26 defult"; "show id deside anem, aslo show due
advance(give perpe name),,, move the add butttom to the dripdown right
side"; "there are some issues with the gaping aslo, fix that" (counter);
"buttons seleced sated is not working proply, plsetest all feaues before
release"; "remove outline from name inf lfow system, aslo use
staggered_grid_view so emplty space wont effect"; "or make sub fliter
table to kae organized".

## Changes

- Spacing tokens: --space-1..5 (4/8/12/16/24), --gap-button 8,
  --gap-toolbar 12, --gap-tab 4, --gap-form 8, --gap-section 12,
  --gap-card 12, --gap-dialog 8, --gap-drawer 4, --gap-icon 8,
  --pad-control-x 12, cell padding 6/8. Action groups, tabs, toolbars,
  drawer, forms, dialogs, tables use tokens; guard tests in styles.test.
- Import/restore preview: filename, created, app/schema version, business
  date range, labeled counts (farmers, wholesalers, items, sales, farmer
  payments, wholesaler receipts), money comparison current vs after
  import, distinct replace warning with safety steps, checkbox on its own
  line, Cancel quiet + Replace data danger right-aligned with gap,
  disabled danger readable. Backend summary in backup preview; old
  manifests still preview. Checksum gate, safety backup, atomic replace
  unchanged.
- Date format setting: custom dropdown with live preview of the business
  date. Options 12 Dec 26 (default), 12 Dec 2026, 2026-12-12,
  12/12/2026, 12-12-2026. Persisted locally, applies immediately to
  drawer, header, ledger, payments, profiles, reports, backup preview,
  diagnostics, pickers, enrollment. Bangla month and numerals localized.
  Internal data, backup files, CSV, and API stay ISO. PDF dates stay ISO
  for now (Latin font limit, DEC-009).
- Pickers: code beside name closed and in rows, due/advance label with
  amount (Payable due / Advance paid / Outstanding due / Advance
  received / Settled; Bangla market words), phone/address in row meta,
  search by name, code, phone. Compact Add button on the right of the
  dropdown, same height, icon plus label, tooltip; below-dropdown enroll
  links removed. Counter item/unit quick add dialog; payments enroll
  dialog; master price-rule add opens the matching dialog.
- Counter form: one form rhythm, quantity/price labels and heights
  aligned, suggested-price note on the label line, Add line to Note gap,
  item section padding, sticky total/save.
- Buttons: one primary per view, selected/toggle tint with accent ring
  and aria-pressed, danger quiet for deactivate/void, hover/active/
  focus/disabled states. Profile Record payment/receipt is the primary;
  edit/opening/merge/PDF secondary; deactivate danger.
- Profiles: plain name links with code, no outline chips. Sub tabs
  Overview, Selling/Buying, Payments/Receipts, Ledger, Items, Price
  rules (wholesaler), Details with counts and keyboard arrows. Overview
  is staggered summary plus recent activity with View all; long lists are
  filter tables with columns, pagination, formatted dates, right-aligned
  amounts.

## Pre-release test checklist

Automated, all passing 2026-12-26: cargo fmt --check; clippy
--workspace --all-targets -D warnings; cargo test --workspace 51 passed
(accounting, enrollment duplicates, journey, PDF, QA regressions, store
backup round trip, upgrade/fresh install); pnpm lint; pnpm typecheck;
pnpm test 80 passed (controls, date format, party due/advance, profile
tabs, reports preview, styles guards, theme contrast, update state,
App, counter, master, enrollment, ledger, pagination, reason dialog);
pnpm build.

Covered by automated tests: enrollment and duplicate prevention,
counter multi-line and price suggestion/manual override, edit and void
with reason, payment/receipt partial settlement, master CRUD, merge,
deactivate, profiles, filters, reports, PDF, CSV, backup export/import,
auto backup restore preview, diagnostics, settings language/theme/app
color/date format/density, dropdown/date/time/checkbox keyboard use,
pagination, search, empty states, shortcuts, drawer and panel resize,
Bangla/English, light/dark/custom themes.

Manual evidence: screenshots from the real Tauri app under Xvfb with the
fictional one-month dummy data at 900x600, 1366x768, 1920x1080, drawer
expanded/rail, ledger maximized, Bangla and English, light/dark/burgundy.
Temporary screenshot harness removed and verified absent by grep.

Not done here: real Mac/Windows install, upgrade, and in-app update
smoke (TASK-1005/1006, IN_REVIEW); OS code signing (BLK-012); PRD
reconciliation (BLK-009).
