# Bazar Ledger - UI/UX Guidelines

## 1. Product experience

The app is a market-counter tool. The operator may use it repeatedly during a busy day. The UI must prioritize speed, readability, and confidence.

## 2. Main screen

Primary desktop layout:
- Left: transaction entry.
- Right: recent/live ledger.
- Compact header: market/date, local status, sync state.
- Compact footer/summary: daily turnover, received, paid, outstanding, pending sync.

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
