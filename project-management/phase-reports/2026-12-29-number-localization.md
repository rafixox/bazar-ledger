# 2026-12-29 number localization and numeric validation

Owner (screenshot of ledger calculation in Latin digits): "add proper
locatzetio fro numbar aloso, asloa dd perpe valieod for under filels
to type only number and degits" and "make sure all field/moduel got
theses refactores". Full inventory, not spot fixes. v0.7.4.

## Shared root

- Display: `formatMoney` / `formatQuantity` / `formatCount` /
  `localizeDigits` in `src/shared/i18n/messages.ts`. Bangla UI shows
  Bangla digits with lakh grouping (৳৩৮,৩৪৪.০০, ৮ পাল্লা × ৬৪.৭৯);
  English keeps Latin digits, same lakh grouping. Exact decimal-text
  formatting, no binary float, no `toFixed`/`toLocaleString` left in
  `src` (grep clean; only DatePicker/TimePicker `Intl` with bn-BD).
- Input: shared `TextField numeric="money|quantity|phone"` +
  `sanitizeNumericInput`. Typing/pasting letters or symbols removes
  them and shows a plain message under the field (BN/EN), clearing
  live. Bangla digits accepted and shown as Bangla digits while
  typing; form state and Rust stay canonical Latin. One decimal
  separator, dot or comma (64,79 = 64.79; one comma is always the
  decimal separator, commas beside a dot or repeated commas are lakh
  grouping from a pasted amount). Money max 2 decimal places,
  quantity max 3; extra places, second decimal point, negative,
  empty-required each get their own under-field message; save focuses
  the first invalid field. No grouping while typing (cursor never
  fights); totals and displays are grouped.
- Rust authority: `Money::parse`/`Quantity::parse` canonicalize the
  same way and reject letters, symbols, exponent notation, second
  decimal point, and excess decimal places (no silent rounding).
  Manual price and opening/old-due reject negative. Party and store
  phone validated in Rust (`validate_phone`): Bangla digits stored
  canonical Latin, letters rejected.

## Module checklist (display / input)

- Counter + edit sale: line count, quantity, price, total, remove-line
  confirm quantity localized; quantity/price numeric fields. Done.
- Live ledger: calculation quantity/price/line total, total, date/time,
  pagination localized. Done.
- Payments, opening/old due, history: amounts, remaining/advance
  preview, counts, pagination localized; amount/opening numeric. Done.
- Master data farmers/wholesalers/items/units/set prices: phone,
  balance, price localized; set-price numeric. Done.
- Enrollment: duplicate phone/balance localized; phone + opening
  numeric. Done.
- Party profiles + edit profile: counts, tab badges, quantities,
  sales count, phone, balance localized; amount dialog + edit phone
  numeric. Done.
- Reports day close, dues, daily, party ledger, App health: quantity,
  counts, age days, phone, schema, app version localized. Done.
- Dashboard footer figures, drawer version, update badge, panel
  resize percent localized. Done.
- Search/filter: Bangla-digit query matches Latin phone/code/amount
  and back (SearchableSelect filter normalizes digits/grouping);
  result counts via pagination localized. Done.
- Pagination range, page buttons, page-size buttons, aria labels
  localized. Done.
- Dates/times: already bn-BD in DatePicker/TimePicker/date format;
  Settings date/time option examples and auto-lock minutes localized.
- Backup preview/restore, auto backups: counts, duplicate groups,
  schema, app version, money, dates localized; filenames/paths stay
  canonical. Done.
- Settings, cloud sync, custom color: sync preview counts and dates
  localized; store phone numeric + validated on save with focus;
  color slider values and preview money localized; hex code stays
  canonical (letters A-F are the value). Done.
- Login, setup, create-login prompt: message numbers already Bangla;
  username/password/recovery code are credentials, not numeric-only,
  stay canonical. Done.
- Wireless QR dialog + phone page: no display numbers except the
  typed address; IP/port/token URL stay Latin so they can be typed
  exactly. Phone page text has no digits. Done.
- Confirmation dialogs, snackbars, copy receipt/balance/day summary:
  amounts/quantities/counts/dates/store phone localized; party codes
  (F-0001), sale short IDs, user references stay canonical. Done.
- Validation messages with numbers: Bangla digits; Rust error detail
  digits localized. Done.
- PDFs: money, quantity, counts lakh-grouped with Bangla digits;
  party/store phone, dates, times, page numbers, footer version
  localized; party codes and user references canonical. Done.

## Storage, backup, CSV, sync

Display localization never touches stored values. SQLite, backup
files, cloud-sync payloads, and calculations stay canonical Latin
digits with dot decimals. CSV export stays canonical Latin digits,
dot decimals, ISO dates, no lakh grouping, even when the sale was
typed with Bangla digits and a comma decimal (tested: ৮ × ৬৪,৭৯
exports 518.32, no Bangla digits in the file).

## Verification

- cargo test --workspace: 85 passed. Tauri cargo test: 5 passed.
- cargo fmt --check, clippy --workspace --all-targets -D warnings.
- pnpm lint, typecheck, test (155 passed), build.
- Native-control grep clean; toFixed/toLocaleString grep clean.
- Screenshots (fictional mock data, harness not committed):
  docs/screenshots/number-localization-counter-ledger-bangla.png,
  number-localization-counter-typed-bangla.png,
  number-validation-letters-bangla.png,
  number-localization-payments-bangla.png,
  number-localization-counter-english.png.
- PDF samples regenerated in your_files/bazar-ledger-pdf-samples;
  daily-summary-bn rendered and inspected (Bangla digits, lakh
  grouping, phone, quantity, counts, page number).

Owner Mac retest pending: Bangla counter/ledger, typing Bangla
digits and letters in quantity/price/payment, English unchanged,
in-app update to v0.7.4.
