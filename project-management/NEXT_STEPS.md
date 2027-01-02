# Next Steps - Agent Handoff

## Mandatory reading

1. `PRD.md` (still missing - BLK-009; ask owner, do not fabricate)
2. `AGENTS.md`
3. `project-management/CURRENT_STATE.md`
4. `project-management/PROGRESS.md`
5. `project-management/TASKS.md`
6. `project-management/BLOCKERS.md`
7. `docs/ARCHITECTURE.md`, `docs/ACCOUNTING_RULES.md`, `docs/DECISIONS.md`,
   `docs/BACKUP_FORMAT.md`


## Immediate (2027-01-02)

TASK-481 post-sale farmer payment and no raw IDs, released in
v0.8.9. Sebastian Mac retest: update in-app, save a new sale and
confirm the snackbar shows farmer name and farmer net with no raw
ID plus Pay farmer now and Add advance payment; pay full and
partial, add advance to a farmer with due and a settled farmer,
cancel a dialog with no entry, cancel/edit a sale with names and
amounts only. Bangla/English, dark/light, small Extra large.
Earlier retests still pending: v0.8.8 inline commission, v0.8.7
ledger density, v0.8.6 drafts/snackbar/button animation, v0.8.5
compact PDFs, arot rates/pack weights with his own market numbers,
real-phone Wi-Fi camera. Blockers unchanged: BLK-009 PRD missing,
BLK-012 OS signing certificates, live cloud provider setup.

## Product shape (do not regress)

Standalone local desktop app (DEC-007): no server, no hosted DB, no sync, no
server URL/token anywhere. Local SQLite is the only store; portability is the
`.bazarledger` backup file. Custom design-system controls only, no native
dropdown/date/time/checkbox/search components (OS file dialogs are fine).

## Startup checklist

- [ ] `git status --short --branch` and `git log --oneline -5`
- [ ] `cargo test --workspace` and `pnpm build`
- [ ] Check CI status on `rafixox/bazar-ledger`

## Senior PM branch awaiting owner review

Branch `feature/senior-pm-improvements` builds TASK-425, TASK-426,
TASK-430, TASK-433, and the safe recorded-money part of TASK-429.
Status is IN_REVIEW on the branch only. Sebastian reviews the research
report, screenshots, and app behavior, then decides merge or changes.
Do not merge, tag, or release before that decision. Other backlog items
remain NOT_STARTED.

## v0.7.8 owner retest

Update or install v0.7.8. Check Payments Bangla amount/search/picker
fields balance Save payment and secondary controls; counter
farmer/wholesaler/item/unit/quantity/price/note fields and Add
buttons; login fields beside Sign in/Create account and Show;
dialog/enrollment fields beside Cancel/Save; Master search beside
Add and tabs; profile filters/date/search beside presets; Reports
date/search; Settings fields beside tabs/save; small window Extra
large for clipping. Dense ledger header search/filter intentionally
stays tighter than form fields.

## v0.7.7 owner retest

Update or install v0.7.7. Check Save sale, Save payment, dialog Save
changes, Record payment are a little taller and secondary buttons
are unchanged; Old due/History, method choices, date presets, tabs,
and Show inactive have a background with a stronger selected state,
light/dark/Bangla. Camera icon on a sale and a payment, and Add or
Change photo in profile edit, open Select from this device and
Wi-Fi phone camera. Try a device JPG, then the QR flow with a real
phone on the same Wi-Fi (allow the firewall/private-network prompt
if shown), crop, send, Accept; close the session on phone and
desktop and rescan. HEIC files are not accepted directly; export
JPG first if the phone saves HEIC.

## v0.7.6 owner retest

Update or install v0.7.6. Check violet logo/default (custom color kept), split login light/dark/Bangla/small, Create account with and without an account, no chips/Stay toggle, automatic 7-day session, login version/update/Later, counter/ledger/payments/master/profile/reports/backup/settings, PDF header, wireless phone page. README and license on GitHub.

## Next task

**BLK-009 reconciliation when the owner shares PRD.md**: compare interim
assumptions (DEC-006, BLK-001..008) against the PRD and record changes.
Until then, in order:

1. Owner Mac retest of v0.6.6: in-app update; with dummy data check
   live ledger newest date first, about twice the rows visible,
   avatar left with name/code stacked, quiet actions, tight header
   and pagination, maximized and small Extra large, Bangla dark,
   master/payments/profile tables; generate daily 26 Dec 2026 and
   F-0001 party PDFs in Bangla and English, check page counts,
   totals, grayscale print. Then decide PR #1 merge or changes.
   Then v0.6.4
   checks: search a new farmer,
   wholesaler, and item and use the Add row (name prefilled, save
2. Owner review of `feature/senior-pm-improvements` (rebased onto
   v0.6.6): research report, Day close and dues, due ageing, backup
   warning, copy receipt text, commission and cash-custody
   decisions. Merge only after approval.
3. Owner Mac retest of v0.6.4: search a new farmer, wholesaler, and
   item and use the Add row (name prefilled, save
   auto-selects, cancel keeps search); partial vs exact match;
   Payments and price-rule paths; small window Extra large;
   screenshots. (v0.6.3 clean New sale counter checks still open.)
4. Phase A cloud backup sync (TASK-456): owner creates Google Cloud
   OAuth client per setup steps in docs when delivered; then B and C.
5. BLK-012: owner adds Apple and Windows signing secrets
   (`docs/CODE_SIGNING.md`), dispatch the release workflow, verify signed
   and notarized installers on real machines.
6. TASK-1005/1006 manual smoke: fresh install, upgrade, and
   uninstall/reinstall per OS using `docs/RELEASE_CHECKLIST.md`, record
   OS version, artifact, and result, then close the tasks.

## Handoff requirements

Before stopping, update PROGRESS, CURRENT_STATE, TASKS, NEXT_STEPS, BLOCKERS,
CHANGE_LOG, and the relevant phase report. Never claim completion without evidence.

## v0.7.2 owner retest

Update in-app; edit profile dialog and dirty cancel; advance amount fully visible; date presets one outline; drawer Backup and restore; Reports has no backup tab; sign-in restore preview/confirm and export sign-in rule; fresh data opens instantly with create-login prompt, Later, Settings create, restart token, Lock now; wireless phone close and desktop close both disconnect and ask rescan.

## v0.7.3 owner retest

Set prices trash: cancel/Escape keeps price, Delete set price removes, Undo restores. Stop party/item/unit, remove photo, cancel sale/payment, disconnect cloud, reset color, discard dirty dialog: each asks once with exact wording.

## v0.8.6 owner retest

Update in-app; New sale Cancel/Drafts/Save draft/Save sale; save a
draft, close and reopen the app, resume it, discard one; unsaved
Cancel asks, empty Cancel silent; Adjust commission 400 on gross
1517.82 saves, above gross shows Bangla message under the field;
button Done/Try again; snackbar top right success and error in
Bangla and English, small window.

## v0.8.7 owner retest

Update in-app; split view at normal Mac window shows dense ledger
table, not huge cards; maximize ledger at about 900px wide shows
dense rows; drag the split divider narrower and wider, columns
compact before cards appear; cards only when the ledger panel is
very narrow; Bangla/English, dark, Extra large text.

## v0.8.8 owner retest

Update in-app; New sale commission percent prefills from Settings,
type percent and amount both ways, press Add commission, check
summary and farmer net; change quantity after adding; try amount
above gross and zero; Bangla, dark, small Extra large.
