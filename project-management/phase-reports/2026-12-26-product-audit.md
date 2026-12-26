# Product audit, 2026-12-26

Owner feedback from real Mac testing: the app feels low effort and
confusing. This audit looks at every module as a busy market counter
operator would. For each module: the job, what confuses or slows the
operator, what looks low effort, and the fix a senior product team
would make. Fixes are grouped into waves. Wave 1 is implemented in
this round. Wave 1 is done. The owner then directed a full unclutter and refactor before any new DMG: every task gets its own space and priority, professional icons, then release. Waves 2 and 3 are folded into the refactor plan below.

## Standards used for every module

- One clear primary action per screen. Everything else is quieter.
- The operator always knows: where am I, what date is this, did it save.
- Navigation is places, not actions. Actions live where they are used.
- Settings are not daily work. They do not compete with daily work.
- Money is scannable: right aligned, tabular, totals stand out.
- Empty states teach the next step with a button, not just text.
- Errors say what is missing and how to fix it, in plain words.
- No dead ends: every screen has a way back or a next action.
- Feedback never moves the layout. Confirmations overlay, not push.
- Same component, same spacing, same words everywhere. Bangla and
  English say the same thing. Dark and light both checked.

## Module by module

### First launch and onboarding
Job: get from empty app to first sale fast.
Confusing: the counter shows empty pickers and one hint sentence. The
operator must guess the order: farmer, wholesaler, item, then sale.
Low effort: no guided first steps.
Fix: setup checklist on the counter when data is missing, each step a
button that opens the right enrollment. (Wave 1)

### Drawer and settings
Job: move between places, see business date, change rare settings.
Confusing: six nav items mix places with actions (Enroll farmer,
Enroll wholesaler). Settings fill half the drawer: date, language,
theme, app color, density, reports button, updates, status. Daily
work and rare settings fight for the same space. Reports appears
twice. The top bar repeats the view name and the date.
Low effort: everything dumped in one column.
Fix: nav is four places with shortcuts. Drawer keeps business date,
one Settings button, and database status. Language, theme, app color,
density, and updates move into a Settings dialog. (Wave 1)

### Counter (sale entry)
Job: record a sale in seconds, many times a day.
Confusing: heading repeats the top bar. Save validation says only
"Select" without naming the missing field. Quick enroll buttons sit
between fields and break the form rhythm. Price suggestion is silent:
the operator cannot tell a suggested price from a typed one.
Low effort: form looks like a generic admin form.
Fix wave 1: heading says New sale or Edit sale, validation names the
missing field, setup checklist when data is missing.
Fix wave 2: mark suggested price as suggested, keep quick enroll as a
quiet text action, keyboard flow farmer to save without mouse.

### Live ledger
Job: see what just happened, fix mistakes.
Confusing: names truncate hard at counter width. Edit and void are
icon only, learned by hover. Total and status stamp compete.
Fix wave 2: wider name columns when ledger is maximized already help;
add row click to open profile is done; consider status as text color
only for voided. Keep compact rows and pagination as requested.

### Master data
Job: manage farmers, wholesalers, items, units, price rules.
Confusing: four kinds of data in one screen with tabs; price rules
are the hardest concept and get the least explanation.
Fix wave 2: one-line explanation per tab, price rule form explains
who it applies to in plain words.

### Enrollment (farmer and wholesaler)
Job: add a person in under a minute without duplicates.
Confusing: duplicate warnings are correct but dense. Opening balance
is an accounting term with no example.
Fix wave 2: short example under opening balance, duplicate card shows
the one action that matters first (use existing).

### Profiles
Job: see one party's full story and act on it.
Confusing: many sections, all equal weight. The balance and the next
action (record payment or receipt) should dominate.
Fix wave 2: balance header stronger, primary action next to balance,
sections ordered by daily use.

### Payments
Job: record money paid to farmers and received from wholesalers.
Confusing: two directions in one list; direction words must be
unmistakable. Form defaults decide speed.
Fix wave 2: direction shown as a clear label on every row (partly
done), form remembers last method.

### Reports, backup, import
Job: end of day numbers, safe backup, restore without fear.
Confusing: reports and backup share a screen with many buttons of
equal weight. Import is destructive and must feel different.
Fix wave 2: group into Daily report, Party ledger, Backup and
restore. Import keeps preview, warning, and safety copy.

### Theming dialog
Job: choose app color without breaking readability.
Status: moved to a dialog after owner feedback. Presets, sliders,
hex, light and dark preview, Apply only. Good. Wave 3: name presets
in Bangla too.

### Updater
Job: know a new version exists, install with permission.
Status: drawer section with check, notes, progress, restart prompt.
After settings move, update status also needs a quiet badge on the
Settings button when an update is waiting. (Wave 2)

### Empty, error, loading states
Confusing: notices push the layout down when they appear. Some empty
states are text only.
Fix wave 1: notices overlay at the bottom corner, no layout shift.
Fix wave 2: every empty state gets a next-action button.

### Keyboard
Job: counter speed without mouse.
Status: shortcuts Alt+1 to Alt+4, Ctrl+B drawer, picker arrows.
Fix wave 2: document shortcuts in Settings dialog, visible focus
everywhere (focus ring tidied in the dropdown fix).

### Bangla, dark mode, window sizes
Status: full Bangla labels, dark and light, responsive breakpoints,
compact ledger. Wave 2: screenshot pass of every module in Bangla
dark at 1366x768 and 900x600.

## Engineering audit

- State: views stay mounted so forms survive navigation. Good.
- Feedback: every save notifies. Notices auto-clear. Wave 1 stops
  layout shift from notices.
- Integrity: Rust owns money, void and audited edit, backup preview
  with checksum. Strong. Keep.
- Performance: query-level pagination. Party lists for pickers load
  fully; fine at market scale, watch at thousands of parties.
- Accessibility: custom controls have ARIA, focus trap in dialogs,
  labels on icon actions. Wave 2: focus return audit on all dialogs.
- Tests: unit and regression tests per module. Wave 1 adds dialog and
  dropdown behavior tests. Wave 2: one journey test enroll, sell,
  pay, receipt, edit, void, backup, import in Rust.
- Observability: diagnostics in app, PM files current. Keep.

## Waves

Wave 1, confusion killers (this round):
1. Drawer declutter: four-place nav, Settings dialog, business date
   stays visible, database status stays visible.
2. Notices overlay, no layout shift.
3. Counter heading and named validation, setup checklist with
   action buttons when data is missing.

Wave 2, polish and consistency:
- Suggested price marking, quick enroll as quiet action.
- Master data tab explanations, price rule plain words.
- Profile balance header and primary action placement.
- Payments direction labels and remembered method.
- Reports grouping. Empty states with buttons.
- Update badge on Settings button. Shortcuts list in Settings.
- Journey test in Rust. Bangla dark screenshot pass.

Wave 3, nice to have:
- Bangla preset color names. Density presets per view.
- Recent parties first in pickers. Daily closing checklist.

## Refactor plan after owner direction (2026-12-26)

Owner direction: first unclutter and refactor the whole app, properly
divide and separate every task, give each its own space and priority,
add professional icons to avoid confusion, then build the DMG. No rush
build until the refactor is verified. This supersedes wave 2 release
timing.

### Information architecture, operator day order
1. Counter is the primary place: New sale on the left, Live ledger on
   the right. Nothing else competes with recording a sale.
2. Payments is second: money out to farmers, money in from
   wholesalers, opening balances separated below.
3. Master data is third: people, items and units, price rules, each
   in its own panel with a plain explanation. Enrollment lives here
   and as quick enroll from the counter.
4. Reports and backup is fourth: daily numbers, party ledger, backup
   and restore, diagnostics. Destructive import is visually separate.
5. Profiles are a detail place reached from any party name, with the
   balance and the next money action first.
6. Settings is rare work in one dialog: language, theme, app color,
   density, shortcuts, updates. The drawer keeps only places, business
   date, Settings, and database status.

### Refactor tasks by priority
- R1 Shared design system: one SectionHeader, EmptyState, and icon set
  with documented rules. Remove dead CSS and duplicated patterns.
- R2 Shell and navigation: grouped places with purpose labels, update
  badge on Settings, shortcuts listed in Settings.
- R3 Counter and ledger: suggested price marked, quiet quick enroll,
  empty ledger teaches the next step.
- R4 Master data, enrollment, profiles: explanations, opening balance
  example, profile balance and primary action first, empty states with
  actions.
- R5 Payments and reports: direction labels with icons, remembered
  method, reports grouped by job, backup separated from restore.
- R6 Backend proof: Rust journey test enroll, sell, pay, receipt, edit,
  void, backup, import. Commands stay thin, Rust owns money.
- R7 Verify, screenshots light/dark/Bangla at 1366x768 and 900x600,
  then version bump, tag, release, DMG. Manual install once from
  0.2.0 because of the package name change; updater after that.

### Wave 3 disposition
- Bangla preset color names: do in R2 settings polish if clean.
- Recent parties first in pickers: backend ordering change, defer to a
  focused task so picker behavior stays predictable in this refactor.
- Daily closing checklist: reports grouping in R5 covers the numbers;
  a checklist is new scope, defer until owner asks.
- Density presets per view: skip, one density setting is clearer.

## Refactor completion evidence (2026-12-26)

All refactor tasks R1 to R6 landed as feature commits `963c906`,
`e5a3d05`, `d85d705`, `4800835`, `4b3629d`, `32a746a`, plus owner Mac
Master data feedback round `c90b9be` (pagination), `ddd20a1` (Master
tabs and dialogs, merge separated), `230f7a6` (hidden dialog),
`cffb162` (master list scroll), `aca56b8` (payment rows). Wave 3:
Bangla preset color names deferred, recent parties first deferred to
backend ordering task, daily closing checklist deferred as new scope,
per-view density skipped by design. Verification: cargo 51 passed,
pnpm 56 passed, lint/typecheck/build/clippy/fmt green, grep proofs
clean. Screenshots: docs/screenshots counter light/dark/Bangla dark,
master light/dark/small, payments, reports, pagination closeup.
