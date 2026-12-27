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
