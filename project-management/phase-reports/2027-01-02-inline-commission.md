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
- Commit 45a5d22 pushed to main; tag v0.8.8 pushed.
- CI 53277326916 completed success.
- Release 53277549548: Linux and Windows succeeded first attempt;
  macOS queue cancelled after 15 minutes; failed jobs reran and
  attempt 2 completed success (macOS, Linux, Windows).
- GitHub release v0.8.8 published Latest 2027-01-02T09:46:23Z:
  https://github.com/rafixox/bazar-ledger/releases/tag/v0.8.8
- Public updater latest.json verified: version 0.8.8, 11
  platforms, 11 signed entries.
- Mac DMG downloaded: 22,406,988 bytes, SHA-256
  bc66463d79068e154cd35fa258d3b749a0b13b1d0e16dd1de384917a567d7756.
- Windows setup downloaded: 7,508,723 bytes, SHA-256
  18a6820b0e5bf56621a027edd65b22281c54fe7fe24c625da00180e3b96a5ad9.
- Both installers OS-unsigned; BLK-012 unchanged.
- Owner Mac retest pending.
