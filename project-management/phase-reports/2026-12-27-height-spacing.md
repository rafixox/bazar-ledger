# Height and spacing system audit (2026-12-27)

Owner feedback: check all components, mainly buttons, must look the
same height in the system; then from the Cloud WebDAV screenshot, use
proper gapping between components in the whole system. Tabs good,
labels touching, gaps uneven, Connect button taller, focus double
edge.

## Method

Rendered measurement, not CSS reading: the real React app rendered
locally with a mocked Tauri bridge and fictional data (Rahim
Traders), every visible button/input/trigger/tab measured with
getBoundingClientRect, plus vertical gaps between stacked siblings.
Screens: counter, live ledger, payments, master tabs, profile,
reports, backup, settings six tabs (Appearance, Store profile,
Security, Cloud sync Google and WebDAV, App updates, Keyboard
shortcuts), sync connected with conflict inbox, enrollment, edit
sale, counter dropdown, login, expired login, setup wizard steps,
Bangla dark burgundy, Bangla settings, compact density, 900x600,
1000px rail, collapsed rail, 1920x1080.

## Heights found wrong (before)

- Setup wizard step chips 32.8px beside 38px controls.
- Drawer rail nav 42px at 901-1100px window width.
- Icon-only row buttons 32px beside 38px text buttons; compact
  density icon buttons stayed 38px and chevrons stayed 30px because
  derived tokens were computed at :root and never rescaled.
- Master Add button stayed 38px in compact density (hardcoded
  min-height 38px beat the token).
- Party name links forced to 38px tall by the global button height,
  inflating ledger rows and clipping wrapped names.
- Connect (and every primary) full width from a global
  `.primary { width: 100% }`, looking taller/heavier than fields.

## Gaps found wrong (before)

- `.sync-settings` had no container gap at all: hint, provider,
  fields, and Connect spaced only by field margins (uneven, labels
  touching).
- Field margins doubled container gaps: drawer sale-date to
  Settings 16px vs button to button 8px; payments recent head to
  rows 28px; settings tabs to content 24px; compact density field
  groups 13/17px; profile rows to actions 4px.
- Label to field 4px (touching) while group gaps were 8px.
- Settings/master tab rows 4px gap, labels touching.
- Focus drew border plus outline: a double edge on inputs and
  picker fields.

## System (after)

Tokens, authoritative layer at the end of `src/app/styles.css`,
rule recorded in `AGENTS.md`, guarded by `src/app/styles.test.ts`
(no hardcoded height/spacing literals in the system layer):

- `--control-h: 38px`, compact density 32px. Every button, input,
  dropdown trigger, date/time picker, search box, tab, chip, Add
  button, dialog action, close X, pagination, drawer item, login,
  setup control: same height, width may differ. Icon buttons square
  at the same height. Exemptions by design: inset chevron/clear
  square inside a picker (`--icon-btn-inset`, token-derived, 30/24),
  checkbox square, inline text links (natural text height).
- Spacing: label to field 6 (`--gap-label`), field group 12
  (`--gap-field`), section/dialog/tab-content 16 (`--gap-section`,
  `--gap-dialog`), button row 8 (`--gap-button`), tab row 8
  (`--gap-tab`), toolbar 12, card padding 12, table cell 6/8.
  Containers own gaps; fields carry no margin.
- Primary width rule: auto width; full width only sale footer,
  payments save, auth actions. Connect WebDAV is now auto width,
  38px, same as its fields.
- Focus: one single inset edge, never border plus outline.

## Evidence (after)

Every measured screen: controls only 38px (32px compact), inset
chevrons 30/24, search inner input 36/30 inside its 38/32 box,
text links natural height. Stacked gaps only 12px (field group)
and 16px (dialog/section) on every screen, both languages, light,
dark burgundy, compact, small, rail, and wide windows.
Screenshots refreshed with fictional data: counter-light,
payments-light, master-light, reports-light, settings-sync-light
(WebDAV), login-light, setup-store-light, counter-bangla-dark in
`docs/screenshots/`.

Tests: `pnpm test` 118 passed (6 new guard tests), `pnpm lint`,
`pnpm typecheck`, `pnpm build` pass; `cargo test --workspace`
70 passed. Version 0.6.1.
