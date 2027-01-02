# Inline commission fields (TASK-480, v0.8.8)

Owner feedback 2027-01-02: no dialog for commission. Show two
text fields and an Add commission button in New sale; percent
auto-fills from Settings, amount auto-fills from percent and sale
total, editing amount changes percent and editing percent changes
amount.

## Implementation

- Adjust commission dialog removed from New sale and Edit sale.
- Inline compact row: Commission (%), Commission amount (BDT),
  Add commission. Enter in either field presses Add commission.
- Percent prefills from Settings. Per-product preview amount
  prefills with its equivalent percent; full-sale percent rate
  prefills directly; per-kg Settings explains that the percent is
  the same commission as a percent of this sale.
- Two-way sync is decimal-safe (BigInt paisa/thousandths, no float
  money): gross 1517.82, 5% = 75.89, 10% = 151.78, amount 400 =
  26.354%. Bangla digits type and display; storage stays canonical.
- Add commission applies to summary and farmer net with button
  Done/Try again animation and top-right snackbar. Zero is allowed.
  Percent over 100 and amount over gross show plain localized
  messages under the field. No reason field; audit stays automatic;
  historical reasons still display beside the applied amount.
- Changed but unadded values are marked plainly and block Save
  sale. Save draft stores the proposed amount so typing is not lost.
- Line changes: applied percent recalculates amount; applied
  amount stays fixed and percent equivalent updates. Never a silent
  stale total. Use Settings commission clears the manual amount.
- Draft resume and Edit sale prefill amount and equivalent percent.

## Proof

- Frontend 204 tests, lint, typecheck, build green. Cargo fmt,
  clippy, workspace 107 tests, Tauri check green (existing unused
  keyring dependency warning only).
- Screenshots inspected, fictional data, temporary harness deleted:
  docs/screenshots/commission-inline-english.png,
  commission-inline-bangla-dark.png,
  commission-inline-small-extra.png.
- Owner Mac retest pending after release.
