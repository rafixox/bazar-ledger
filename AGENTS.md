# Bazar Ledger - Core Agent Rules

**Purpose:** Permanent instructions for every AI coding agent working on this repository.

## 1. Source of truth and startup

Before changing code, read these files in order:

1. `PRD.md`
2. `AGENTS.md`
3. `project-management/CURRENT_STATE.md`
4. `project-management/PROGRESS.md`
5. `project-management/TASKS.md`
6. `project-management/NEXT_STEPS.md`
7. `project-management/BLOCKERS.md`
8. Relevant documents under `docs/`

To run, test, or build locally (especially on a Mac), follow
`HOW_TO_RUN_LOCAL.md` at the repository root. Docker is not used.

Then inspect the repository, current branch, latest commit, and Git working tree. Verify previous progress against actual code and tests. Chat history is not the source of truth.

## 2. Product rules

- The PRD defines product scope and acceptance criteria.
- The product is an offline-first native desktop application for macOS, Windows, and Linux.
- Daily transaction entry, party management, payments, ledgers, reports, backup, and restore must work offline.
- The user must not need a browser, online registration, or technical setup to use the desktop app.
- Keep the main workflow minimal-click and suitable for a market counter.
- Mobile is optional and must not delay the desktop MVP.
- Do not add features outside the approved scope without recording a decision.

## 3. Engineering rules

- Keep business rules in a shared, testable domain/service layer.
- Do not duplicate accounting calculations in the UI; the Rust domain layer owns them.
- Use decimal-safe arithmetic for all monetary values. Never use binary floating point for money.
- Use stable UUIDs for entities (backup files move between computers).
- Use database constraints and transactions to protect financial consistency.
- Do not use a mutable cached balance as the only source of truth.
- Preserve historical item/unit/price snapshots on transaction lines.
- Do not hard-delete posted financial records. Use audited void/reversal operations.
- A financial edit must preserve the old version and record the actor, timestamp, reason where required, and resulting changes.
- A local business write, its ledger entries, and its audit record must commit atomically.
- Backup import must be validated and atomic; a failed import leaves live data untouched.
- Never silently overwrite current data on import; preview, confirm, and save a safety backup first.
- The app is standalone (DEC-007): no server, hosted database, or network dependency may be introduced.
- Do not introduce a dependency without explaining why it is needed.
- Follow existing repository conventions unless there is a documented reason to change them.
- Keep changes focused. Avoid unrelated refactoring.
- No visible scrollbars anywhere (owner rule, 2026-12-27): hide the
  scrollbar track and thumb globally and in every component (main
  window, panels, lists, tables, dropdowns, dialogs, drawer, settings,
  text areas) on macOS, Windows, and Linux, in every theme. Scrolling
  still works by wheel, trackpad, keyboard, and pagination; never
  reserve scrollbar space or add a scrollbar substitute. The global
  CSS lives at the top of `src/app/styles.css` and is guarded by
  `src/app/styles.test.ts`.
- Professional bundled fonts (owner rule, 2026-12-27): IBM Plex Sans
  (English/numbers, tabular figures) plus Noto Sans Bengali, variable
  woff2 subsets bundled offline in `src/assets/fonts/` with OFL
  licenses. No system-font-only UI, no serif brand font, no online
  font loading. Type tokens live at the top of `src/app/styles.css`.

## 4. Data and security rules

- Never delete or reset user, production, or business data without explicit authorization.
- Never overwrite uncommitted user changes.
- Never commit secrets, credentials, tokens, private keys, or real customer data.
- Do not place secrets in desktop client code. There is no server or token.
- Validate inputs in the Rust/domain/API layer, not only in the UI.
- Keep diagnostics free of sensitive business and personal data by default.
- Back up before risky migrations or destructive maintenance.
- Document any data migration and recovery strategy.

## 5. Implementation workflow

For each task:

1. Read the task and its dependencies.
2. Inspect relevant code before editing.
3. State the intended implementation briefly.
4. Implement one logical task at a time.
5. Add/update tests.
6. Run relevant tests, formatting, linting, and builds.
7. Inspect the final diff.
8. Record exact commands and actual results.
9. Update all applicable project-management files.
10. Commit only when appropriate and safe.

Do not mark work `DONE` unless acceptance criteria are met and evidence is recorded.

## 6. Task status vocabulary

Use only:

- `NOT_STARTED`
- `IN_PROGRESS`
- `BLOCKED`
- `IN_REVIEW`
- `DONE`
- `DEFERRED`

A checkbox is not proof of completion. Link each completed task to implementation evidence, tests, or a commit where possible.

## 7. Session and handoff rules

Before stopping for any reason, including token limits:

- Update `PROGRESS.md`.
- Update `CURRENT_STATE.md`.
- Update `TASKS.md`.
- Update `NEXT_STEPS.md`.
- Update `BLOCKERS.md` if blockers exist.
- Update relevant phase report and decision/change logs.
- Record uncommitted changes and exact unfinished work.
- Leave the repository in a safe state.

If work is incomplete, do not disguise it as complete. The next agent must be able to continue without asking the previous agent what happened.

## 8. When to ask the owner

Ask for owner input only when:
- A product/accounting decision is genuinely ambiguous.
- Two requirements conflict.
- A destructive or irreversible operation is requested.
- Required credentials, permissions, or external access are missing.
- A decision materially changes architecture, cost, privacy, or user workflow.

Do not ask for approval for routine, reversible implementation choices that follow the PRD and established conventions. Record assumptions and decisions.

## 9. Final response after a work session

Report:
- Task IDs completed.
- Files/modules changed.
- Tests and commands actually run.
- Pass/fail results.
- Known issues and blockers.
- Current branch/commit and working-tree state.
- Exact next task ID.

Never claim a build, test, deployment, sync, or migration succeeded unless it was actually verified.
- One height and spacing system (owner rule, 2026-12-27): secondary
  buttons, tabs, chips, dialog actions, close buttons, pagination,
  and drawer items use `--control-h` (38px, 32px compact density).
  Owner 2026-12-30: major filled primary actions are a little taller,
  `--primary-action-h` (44px, 37px compact, scaled by text size), and
  text fields are a little taller also for UI balance: `--field-h`
  (42px, 36px compact, scaled by text size) for every text/numeric
  input, searchable dropdown trigger, date/time picker trigger, and
  search field in every module. The picker Add button beside its
  dropdown and the inset chevron/clear squares match the field;
  secondary buttons beside fields stay 38px and center or
  bottom-align. Login fields stay 46px beside 48px auth actions.
  Dense ledger header search/filter and pagination keep the 34px
  table token. Action rows center buttons instead of stretching
  secondary buttons.
  Secondary and filter controls carry a muted accent-tinted background
  (`--secondary-bg`); selected uses a stronger tint
  (`--selected-strong-bg`) with an accent border, in light, dark, and
  custom themes. Icon-only row actions and text links stay quiet. Only
  exemptions: the inset chevron/clear square inside a picker field,
  the checkbox square, and inline text links. Spacing scale: label
  to field 6px, field group 12px, section/dialog/tab-content 16px,
  button row 8px, tab row 8px, toolbar 12px, card 12px, table cell
  6/8px. Containers own gaps; fields carry no margin. Primary
  buttons are auto width except sale footer, payments save, and auth
  actions. Focus is one single edge, never border plus outline.
  The authoritative layer is at the end of `src/app/styles.css`,
  guarded by `src/app/styles.test.ts`.
- Responsive and text-size proof (owner rule, 2026-12-27): the UI
  must not break or spill out of components on a small screen or at
  a big font size. Settings, Appearance has a Text size choice
  (Small/Default/Large/Extra large) setting `--font-scale` on the
  root; every font-size, `--control-h`, `--field-h`, and `--primary-action-h` scale with it, controls
  use min-height and grow with wrapped text (same row stretches to
  one height), and layout breakpoints respond to text size as well
  as window width (large text stacks the counter and rails the
  drawer at wider windows). Stacked counter scrolls as one page
  with the save bar sticky; the inline split-ratio flex-basis must
  never crush stacked panels. Verify rendered at 800x550, 900x600,
  1024x640, 1366x768, 1920x1080 and Small to Extra large text,
  Bangla and English, before release. Guarded by
  `src/app/styles.test.ts`.

- Compact ruled PDF documents (owner rule, 2026-12-28): generated
  PDFs are traditional print ledger documents, not dashboard cards.
  White page, ink text, hairline rules, double rule at grand totals,
  compact header and summary strip, plain table headers, dense
  readable rows, and no wasted page space. No filled summary cards,
  dark filled header bars, accent ticks, rounded boxes, or zebra
  fills. See `docs/PDF_LAYOUT.md`.

- Dense professional tables (owner screenshot, 2026-12-28): the live
  ledger and every table/list use the shared PartyIdentity (avatar
  fixed left, name and muted code stacked beside it, never centered
  or wrapped under the avatar), top-aligned cells, and the table
  token `--table-control-h` (34px, 30px compact) shared by the
  ledger header, row actions, and pagination. One-item ledger rows
  are about 54px (48px compact); long names, multi-line sales, and
  notes grow only with content. Form fields use `--field-h`; dense ledger controls keep the table token.
  Sales, payments, profile histories, and reports sort by business
  date first, then entry time; imported insertion order never
  decides chronology. Party ledger running balances compute in
  business-date order.
- Logo, default color, login, license (owner, 2026-12-30): the mark is
  abstract ব, deep violet `#3e2a78`, dark `#d6cdf5`, mono black/white.
  Bazar Violet is the full app default; a saved custom color stays.
  Login is a full-window 42/58 split, no language/theme chips or Stay
  signed in toggle, 7-day session automatic, small বাংলা/English link,
  version and update check on sign-in, and a clear Create account
  button that never overwrites an existing account or data. The app is
  proprietary, Copyright (c) 2026 Sebastian, all rights reserved; do
  not add MIT, Apache, or other open-source claims for Bazar Ledger.
- Input/preview/confirmation dialogs (owner, 2026-12-30): any action
  needing input, a file preview, or a confirmation opens in a proper
  dialog over the page, never expands inline and pushes the page
  down. This includes backup restore preview on login, in Backup
  and restore, automatic backups, and cloud download preview.
  Search/filter inputs and the New sale counter workspace stay
  inline. Dialogs trap Tab, Escape/backdrop cancel, focus returns
  to the opener, body scrolls inside only, no visible scrollbar.
- Ledger density follows panel width (owner, 2027-01-02): the live
  ledger is a dense table at normal desktop and split-panel widths;
  columns compact first (panel 896px, then 672px); stacked cards
  only when the ledger panel itself is 560px or narrower. Never a
  window-width card rule above 560px. A maximized counter or ledger
  stays maximized in the stacked layout; only split mode stacks
  both panels.
- Inline commission fields (owner, 2027-01-02): New sale has no
  Adjust commission dialog. Show commission percent and commission
  amount text fields inline with an Add commission button. Percent
  prefills from Settings (per-kg Settings shows the equivalent
  percent for the sale), percent and amount update each other live
  with decimal-safe math, Add applies to summary/farmer net, changed
  but unadded values are marked plainly and block Save sale, an
  applied percent recalculates when lines change, and an applied
  amount stays fixed while its percent equivalent updates. No reason
  field; audit stays automatic.
