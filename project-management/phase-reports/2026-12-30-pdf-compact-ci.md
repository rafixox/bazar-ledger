# PDF compactness and CI page-count failure (2026-12-30)

TASK-476. CI run 52750416149 on v0.8.4 commit 91ac92b failed
`pdf_reports`: `compact_long_ledger_paginates_with_repeated_structure`
80 rows produced 3 pages (expected 2) and
`dummy_sized_ledger_fits_four_pages` 152 rows produced 6 pages
(expected 4). The release workflow still published v0.8.4.

## Root cause

Not commission detail. Both tests use opening-balance entries with
no commission at all, and both passed locally in the afternoon.
CI ran at 12:31 UTC. The party ledger date column was 96pt wide;
the Bangla date plus time cell at 12 o'clock
("১ ডিসে ২৬ ১২:৩১ অপরাহ্ণ", about 90pt, long format about 105pt)
wrapped to two lines, doubling every row height. Reproduced
exactly by running the tests with a timezone that makes local time
12:xx: 80 rows 3 pages, 152 rows 6 pages.

The layout spec in `docs/PDF_LAYOUT.md` already required date and
time on one line; the column was simply too narrow for Bangla
midday. Test expectations were correct and were not relaxed.

## Fix

- Party date column 96pt to 118pt (`PARTY_DATE_COL_W`), movement
  column keeps 263.28pt, amount/balance 74/76pt. New guard test
  `party_date_time_cell_fits_one_line_at_twelve` checks every
  locale, every date format, and hours 0/11/12/23 fit one line, so
  the suite no longer depends on the clock.
- Commission/khajna detail compacted on inspection of rendered
  samples: previously the sale row and the commission row each
  repeated every item line, the total equation, and the khajna
  line, so a farmer statement showed khajna and printed about
  9 entries per page. Now the sale row shows items once (per-line
  commission on the farmer statement only), the commission row
  shows one gross minus commission equals net equation with the
  mode, and the khajna row shows one gross plus khajna equals
  total equation with the recipient. No cross-party charge detail.
- Short labels: rate "(2.5/kg)" instead of "(2.5 taka/kg)", unit
  "kg" instead of "Kilogram", kg parenthetical only for non-kg
  units, daily per-line farmer net removed (the commission total
  line carries it once), daily items column widened, and daily
  arot total rows print only when money moved instead of a column
  of ৳0.00 lines.
- `pdf_samples` example now configures fictional arot rates
  (commission 2.5/kg, khajna 0.5/kg, bag 50kg, crate 25kg) so
  samples actually show commission and khajna lines.

## Evidence

- Failing tests reproduced at local hour 12 before the fix, pass
  after, at any hour.
- Rendered Bangla samples inspected: farmer ledger with 25 sales,
  commission rows, and payments went from 7 pages to 3; wholesaler
  ledger 7 to 3; daily summary stays 1 page with commission,
  khajna, and net profit in the check block. Samples in
  `~/workspace/your_files/bazar-ledger-pdf-samples/compact-v085/`.
- Full test results recorded in CURRENT_STATE.md for v0.8.5.

## Reasoning

Page-count expectations stayed as written because the compact
ruled ledger is the owner's explicit rule; the layout was wrong,
not the tests. Commission transparency is kept where the farmer
checks it (per-line rate and amount on the sale row, equation on
the commission row) without printing the same facts three times.
