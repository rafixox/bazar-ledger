# Compact ruled PDF layout (2026-12-28)

Owner feedback on the v0.6.5 samples: generic AI design, a lot of
space wasted, use space properly. Accepted plainly. The v0.6.5 layout
used a pale filled summary card, dark green filled table header bars,
orange section ticks, rounded boxes, zebra fills, large padding, and
tall rows.

Before pages: `docs/screenshots/pdf-daily-card-v065.png`,
`docs/screenshots/pdf-ledger-card-v065.png`.

## What changed

- Traditional print ledger document: white page, ink text, hairline
  rules, double rule at grand totals, small plain labels, tabular
  right-aligned amounts. Brand green only in the small monochrome
  balance logo and one header rule.
- 32pt A4 margins, compact store and document header, summary as a
  ruled strip, plain semibold table headers between hairlines,
  compact 8.5pt rows, date and time on one line, full-width ruled
  reconciliation, compact signature lines.
- No filled summary card, dark header bars, orange ticks, rounded
  boxes, or zebra fills. Rule recorded in `AGENTS.md` and
  `docs/PDF_LAYOUT.md`.
- Party summary no longer repeats closing balance, entry count, and
  period already shown with the party name and header.
- Party ledger entries now read in business-date order with the
  running balance recomputed in that order. Later edits and
  cancellations no longer distort the period; dummy F-0001 period is
  correctly 28 Oct 26 to 27 Dec 26.
- Kept from v0.6.5: shaped Bangla with embedded IBM Plex Sans and
  Noto Sans Bengali, lakh grouping, taka, repeated table headers,
  running balance, reconciliation totals, cancelled marking, Page X
  of Y, language and date/time preferences, professional filenames,
  selectable text, empty states, long names wrapping, grayscale.

After pages: `docs/screenshots/pdf-daily-after.png`,
`docs/screenshots/pdf-ledger-bangla-after.png`,
`docs/screenshots/pdf-daily-empty-bangla.png`.

## Density proof

Fresh dummy backup, same data before and after:

- Farmer F-0001, 152 entries: 9 pages to 4 pages. Rows per page went
  from 12 on page 1 and 20 on later pages, with totals alone on
  page 9, to 43 on page 1 and 52 on full later pages.
- Wholesaler W-0001, 170 entries: 4 pages.
- Daily summary 26 Dec 2026: 3 pages to 2 pages.
- Sample farmer and wholesaler ledgers with 34 entries each: 3 pages
  to 1 page including reconciliation and signatures.

## Verification

Rendered and visually inspected: dummy daily English pages 1 and 2,
dummy farmer Bangla pages 1 and 4, grayscale farmer page 1, sample
daily English and Bangla, farmer Bangla, wholesaler English, empty
daily Bangla, and empty ledger Bangla. A missing middle-dot glyph in
Bangla date lines was found in render and replaced with a comma.

Full verification with the combined v0.6.6 release: cargo fmt
--check, clippy -D warnings, cargo test 77 passed; pnpm lint,
typecheck, test 139 passed, build. PDF tests assert compact
pagination (80 entries 2 pages, 152 entries 4 pages), Bangla font
embedding and selectable text, totals reconciliation, and empty
states. Shipped in the same release as dense tables
(phase-reports/2026-12-28-dense-tables.md).

## Owner retest

Update in-app to v0.6.6. Generate the daily summary for 26 Dec 2026
and the F-0001 party ledger from the dummy data in Bangla and
English. Check page counts, Bangla names, totals against the app,
and grayscale print preview. Send screenshots or PDFs if anything
still wastes space.
