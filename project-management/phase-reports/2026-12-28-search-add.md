# Searchable dropdown Add row (2026-12-28, v0.6.4)

Owner request: in the farmer, wholesaler, and item searchable
dropdowns, when the searched entry is not available, show an Add
button beside the searched name, and the add form must come with
the name already filled.

## Behavior

- Typing a name with no exact match shows an Add row at the bottom
  of the dropdown: `+ Add farmer "Rahim Uddin"`,
  `+ Add wholesaler "Akter Traders"`, `+ Add item "Green chilli"`
  (Bangla labels reuse the existing Add farmer/wholesaler/item
  strings). Full name shown, wraps, never truncated.
- Partial matches keep the Add row at the bottom. An exact match
  (normalized name or F/W code, case/spacing/punctuation/Bangla
  digits ignored) hides the Add row; the existing entry is the
  choice and duplicate prevention stays fully in force.
- Clicking the Add row (or arrow keys + Enter) opens the existing
  add/enroll dialog with the name prefilled, trimmed, Bangla or
  English preserved exactly, still editable. Focus moves to the
  next useful field (phone for parties, symbol for units).
  Duplicate warnings/blocking run on the prefilled name unchanged.
- Saving auto-selects the new entry in the original dropdown and
  returns to the original form with every other field preserved
  (sale lines, quantity, price, note, payment amount). Focus moves
  to the next logical field. New item unit/price suggestion rules
  run as before.
- Cancelling returns to the original form with typed data and the
  search text intact; reopening the picker shows the search and
  the Add row again.
- The side Add button beside a picker also carries the typed name
  into the form when a search is present.

## Picker audit

Wired (entry pickers): counter New sale and edit sale farmer,
wholesaler, item, and unit; Payments pay/receive party and old-due
party; Master data price-rule item, unit, and wholesaler (saving
returns to the price-rule dialog with the new entry selected and
rule fields preserved). Unit got the same behavior for
consistency.

Left unchanged (pure filter/merge pickers, where creating from the
dropdown would be unclear or wrong): Live ledger item filter,
Reports party-ledger picker, Master data join pickers, profile
join picker. Settings/auth/sync/method pickers are not searchable
entry pickers and are unchanged.

## Evidence

- 12 new tests: no-match Add row, partial keeps Add at bottom,
  exact match hides it (case/spacing/punctuation/code), keyboard
  arrows + Enter, cancel keeps search text, Bangla name preserved,
  empty database still offers Add, counter farmer prefilled save
  auto-selects and preserves quantity/note, cancel preserves,
  counter item prefilled save auto-selects, payments farmer
  prefilled save preserves amount, price-rule item returns to the
  rule dialog selected with price preserved. Existing enrollment
  duplicate tests unchanged and green.
- Full run 2026-12-28: cargo test 70 passed, cargo fmt --check,
  cargo clippy -D warnings, pnpm lint, pnpm typecheck, pnpm test
  136 passed, pnpm build. All green.
- Screenshots (fictional data, harness deleted before commit):
  docs/screenshots/search-add-farmer.png,
  search-add-wholesaler.png, search-add-item.png,
  search-add-prefilled.png (name filled, phone focused),
  search-add-selected.png (F-0011 Rahim Uddin selected, focus on
  wholesaler), search-add-small-xlarge.png (800x550, Extra large,
  Add row full, no overflow), search-add-bangla-dark.png.
- Design rules held: custom control only, max 4px radius, no
  visible scrollbars, one control height, dropdown portal above
  dialogs, plain EN/BN labels, small window and Extra large text
  checked in the screenshot above.

## Leftovers

- Owner Mac retest pending: update in-app, search a new farmer,
  wholesaler, and item; partial vs exact; keyboard Add; prefilled
  form; save auto-select; cancel keeps search; Payments and
  price-rule paths; small window with Extra large text.
- BLK-009 (PRD.md missing) and BLK-012 (OS signing certificates)
  unchanged.
