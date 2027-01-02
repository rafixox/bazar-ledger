# Bazar Ledger - UI/UX Guidelines

## 1. Product experience

The app is a market-counter tool. The operator may use it repeatedly during a busy day. The UI must prioritize speed, readability, and confidence.

## 2. Main screen

Primary desktop layout:
- Left: transaction entry.
- Right: recent/live ledger.
- Compact header: market/date, local database status.
- Compact footer/summary: daily turnover, received, paid, outstanding.

Target proportions:
- Entry panel: approximately 40-45%.
- Ledger panel: approximately 55-60%.

Treat proportions as starting points. Validate with actual users and target monitor sizes.

## 3. Transaction workflow

Preferred sequence:
1. Farmer.
2. Wholesaler.
3. Item.
4. Unit.
5. Quantity.
6. Price.
7. Total review.
8. Save.

Requirements:
- Searchable selectors.
- Keyboard navigation.
- Clear selected-value display.
- Price auto-fill from approved precedence rules.
- Obvious manual price override state.
- Immediate total update.
- Save confirmation with transaction reference.
- Prevent accidental double submission.
- Reset only transaction-specific fields after save.

## 4. Visual hierarchy

- Make quantity, price, and total easy to scan.
- Use consistent labels and formatting.
- Use color as a secondary status cue, never the only cue.
- Use clear text for payable, receivable, received, and paid.
- Avoid decorative charts on the primary entry screen.
- Avoid unnecessary animations, nested menus, and confirmation dialogs.

## 5. Ledger

Show the most useful columns:
- Time.
- Farmer.
- Wholesaler.
- Item.
- Quantity and unit.
- Unit price.
- Total.
- Payment/outstanding indicator.

Allow search and filters without hiding the main entry workflow. Clicking a row should open details and available edit actions.

## 6. Screen sizes

Prioritize:
- 1366 x 768.
- 1920 x 1080.

Support smaller windows with a compact or switchable layout. Do not clip save controls or key financial values.

## 7. Language

Support localization. Use proper Bangla fonts and verify Bangla text in:
- Selectors.
- Tables.
- Reports.
- Print/PDF output.
- Validation messages.

Avoid hard-coded UI strings.

## 8. Accessibility

- Keyboard-only support for core entry.
- Visible focus state.
- Adequate contrast.
- Readable text sizes.
- Clear validation messages.
- Confirm irreversible actions.
- Do not rely on color alone.

## 9. Usability validation

Test with someone unfamiliar with the app. Ask them to enroll parties, add an item/unit, enter a sale, edit it, record a partial payment, and find a balance. Measure completion time, clicks, and mistakes. Record findings and resulting changes.

## Custom controls (owner requirement, 2026-12-26)

Never use native/browser/OS dropdowns, date or time pickers, checkboxes,
or browser search components; they feel low-quality. Use the custom
design-system components in `src/shared/ui/` (SearchableSelect,
DatePicker, TimePicker, Checkbox, SearchInput), matching dark/light
themes, keyboard-first, accessible, Bangla/English. The searchable
picker itself is the search; do not duplicate a separate search box next
to a dropdown.

## Session 3 layout rules (2026-12-26)

- Navigation and settings live in a collapsible left drawer (224px
  expanded, 58px icon rail, Ctrl+B, persisted). The top bar is one slim
  strip with the view title and business date. Settings (business date,
  language, theme, density, backup shortcut, database status) sit at the
  drawer bottom.
- Counter and Live Ledger split with a draggable, keyboard-operable
  divider (default 42/58, persisted). Either panel maximizes to full
  width with a slim restore rail; Escape restores. The sale form keeps
  its data across toggles and its total/save bar stays visible.
- Farmer and wholesaler enrollment are separate flows with live duplicate
  warnings. Quick enroll from the counter returns the new party selected.
- Icons are the hand-drawn set in `src/shared/ui/icons.tsx`. No emojis, no
  native controls, no em dashes in user-facing copy. Ledger rows use
  ruled lines, tabular numerals, and stamp-style status labels.
- Corner radius is at most 4px anywhere in the interface (owner rule,
  2026-12-26). Tokens: `--radius-sm: 2px` for small elements (chips,
  calendar days, picker options, checkbox, status mark, stamps) and
  `--radius: 4px` for inputs, buttons, panels, popovers, and modals.
  No pill shapes, no percentage radius. Sharp ledger-like corners are
  deliberate. A test in `src/app/styles.test.ts` fails if a larger or
  percentage radius returns. The app icon artwork may keep the OS icon
  mask; in-app surfaces follow the 4px rule.

## No visible scrollbars (owner rule, 2026-12-27)

No scrollbar track or thumb is visible anywhere in the system: main
window, counter and ledger panels, master lists, payments history,
reports, profile tabs, dropdown panels, date picker, dialogs,
settings, app color dialog, drawer, tables, text areas, and
diagnostics views, on macOS, Windows, and Linux, in light, dark, and
custom themes. Scrolling still works by mouse wheel, trackpad,
keyboard (arrows, Page Up/Down, focus scrolls into view), and
pagination. Content uses the full width with no layout shift from
scrollbar space and no clipped right edge. Keyboard focus stays
visible and scrolls into view; dropdown keyboard navigation is
unchanged. No scrollbar substitute that looks like a scrollbar.
Implementation: one global rule at the top of `src/app/styles.css`
(`scrollbar-width: none`, `-ms-overflow-style: none`,
`*::-webkit-scrollbar { display: none; width: 0; height: 0; }`),
guarded by `src/app/styles.test.ts`.

## Dense tables (owner screenshot, 2026-12-28)

The owner called the live ledger "messed up": about 110px rows, seven
visible, avatars and codes centered above or below wrapped names,
middle-aligned cells, oversized actions, header, and pagination, and
non-chronological order after dummy import. The fix is one shared
table system, not a ledger-only patch:

- Shared `PartyIdentity`: avatar fixed at the left, semibold name and
  muted code stacked beside it, optional meta under the code. Used in
  the live ledger, master data, payments, and profile. Long Bangla
  and English names wrap in full; nothing truncates.
- Top-aligned cells on one baseline rhythm. Date and time stack
  tight; item name is semibold with the muted calculation beside it;
  notes sit under the line; total is right-aligned tabular with a
  fixed-slot status stamp under it. Cancelled rows are muted with a
  red stamp and struck amount only, never a full-row strike.
- Dense table token `--table-control-h` (34px, 30px compact density,
  scaled by text size) shared by the ledger header controls, quiet
  square row actions, pagination, and the dense ledger header
  search/filter. Form fields use `--field-h` (42px, 36px compact).
  One-item ledger rows measure 54px (48px compact);
  multi-line sales and long names grow only with content.
- Chronology is business date first, then entry time, in the live
  ledger, payments, profile histories, and reports. Imported
  insertion order never decides order. Party ledger running
  balances compute in business-date order; daily PDFs print in
  entry order.
- Rendered proof: `docs/screenshots/ledger-dense-wide.png` (14 rows
  visible at 1600x1000, before 7), `ledger-dense-split.png`,
  `ledger-dense-small-xlarge.png`, `ledger-dense-bangla-dark.png`,
  `tables-dense-lists.png`.

## Major actions, field balance, and secondary background (owner, 2026-12-30)

- Major filled primary actions only (Save sale/payment/receipt, Sign in,
  Create account, dialog Save changes, Record payment/receipt, Export and
  Restore backup, Update now, filled destructive confirms) are a little
  taller: `--primary-action-h` 44px, 37px compact density, scaled by text
  size. Login actions keep their taller auth height.
- Text fields are a little taller also, for balance between the
  secondary and primary heights: `--field-h` 42px, 36px compact,
  scaled by text size. The shared root covers every text/numeric
  input, searchable dropdown trigger, date/time picker trigger, and
  search field in counter, payments, master data, enrollment,
  profiles, reports, backup, settings, dialogs, and login forms.
  Textareas start at twice the field height.
- Secondary, quiet, utility, icon, chip, tab, and segmented controls
  keep `--control-h` (38px, 32px compact). Action rows center buttons
  on one baseline; secondary buttons never stretch to the primary
  height. Paired exceptions: the picker Add button beside its
  dropdown matches the 42px field, and inset chevron/clear squares
  sit inside the field. Full-due and Show/Hide stay secondary height.
- Login fields stay 46px beside 48px Sign in/Create account actions.
  Dense ledger header search/filter and pagination keep the 34px
  table token (30px compact) so dense rows do not grow.
- Secondary and filter controls carry a background: unselected uses the
  muted accent-tinted `--secondary-bg`, hover `--secondary-hover-bg`,
  selected `--selected-strong-bg` with an accent border. This covers
  Payments Old due/History and method choices, date presets, master,
  profile, report, and settings tabs, and the Show inactive toggle, in
  light, dark, and custom themes. Icon-only row actions and text links
  stay quiet with no fill. Radius stays within 4px.

## Arot surfaces

Settings has an Arot tab (commission/khajna rates, recipient,
equations, dhalta-off note). Master data has unit kg, item commission
override, and a Kg weights tab. New sale shows live line kg and a
Rust preview: gross, total kg, commission, farmer net, khajna with
recipient, wholesaler total, plus inline commission percent and
amount fields with Add commission (no dialog, no reason field;
percent prefills from Settings, per-kg shows equivalent percent,
fields update each other, unadded changes are marked plainly).
Reports has a Profit tab; day close and footer show net profit and
khajna owed. Same tokens: fields 42px, primary 44px, secondary 38px,
compact 36/37/32px, dense table controls 34px, radius max 4px, no
visible scrollbars, custom controls only, Bangla/English labels.

## Button result, snackbar, sale drafts (owner, 2027-01-02)

- Major action buttons share one ActionButton root. On success the
  clicked/submitted button briefly shows a check and Done with a
  success tint; on failure it shows Try again with a danger tint and
  a short shake, then returns to its exact label. The save itself is
  never delayed. Keyboard form submit counts. Reduced motion removes
  shake/pop and keeps label/tint. The snackbar status/alert announces
  the result to screen readers.
- Completed-action messages are a snackbar stack at the top right:
  taller and wider than the old bottom notice, readable text, icon,
  close button, and an action button where one exists (Undo, Open).
  Success, error, and info are distinct tinted surfaces, never a
  giant solid red block. At most three stack; hover/focus pauses
  auto-dismiss. Small windows use full width at the top with margin.
  Inline form errors stay in place under their field; they are not
  snackbars.
- New sale actions: Save sale primary, Save draft secondary, Cancel
  quiet, plus Drafts (count). Empty or already-saved forms cancel
  silently; unsaved typing asks an exact discard confirmation with
  safe Cancel focused. Drafts persist in the local database across
  restart and lock, show a saved-time indicator, and open in a list
  dialog with farmer, wholesaler, items, total, sale date, and saved
  time. Resume restores every field and warns plainly when a party,
  item, or unit has gone inactive or merged. Edit sale has no draft
  actions.

## Ledger density by panel width (owner rule, 2027-01-02)

Huge stacked ledger cards at a normal desktop width are a bug.
The live ledger is a dense table by default; density follows the
ledger panel width, not the window. Columns compact first at a
896px panel and again at 672px; stacked cards with full labels
appear only at a 560px-or-narrower panel. A maximized ledger or
counter stays maximized at small widths; only split mode stacks
both panels. Other tables (payments, master, reports, profiles)
stay dense rows and compact columns instead of card fallbacks.
