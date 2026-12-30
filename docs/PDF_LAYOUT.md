# PDF layout system

Daily summary and party ledger PDFs share one A4 document system in
`crates/infrastructure/src/pdf.rs`. The profile PDF button generates the
same party ledger document. There are no other generated PDFs in the app.

## Research findings

Facts from the sources below, separated from the choices made here:

- A khata or party statement answers one question: how much is owed, and
  how was that figure reached. It lists transactions in date order with a
  running balance, an opening balance, period totals, and a closing
  balance that reconciles: opening plus additions minus settlements
  equals closing.
- Bangladeshi khata products such as TallyKhata treat the downloadable,
  printable account report as proof the customer or supplier can check,
  not as a screen dump.
- Financial statement formatting guidance is consistent: company and
  document title with the reporting period first, repeat table headers
  when a table splits across pages, left-align labels, right-align
  numbers, keep totals with their table, and put page numbers in the
  footer.
- Print layout needs a real page box: A4 with print-safe margins, a
  reserved footer area, rows that do not split, and a totals block that
  never lands alone on the next page.
- Bangla cannot be drawn one codepoint at a time. Conjuncts, reph, and
  pre-base vowel signs such as ি, ে, and ৈ need OpenType GSUB/GPOS
  shaping with the embedded font, or the text renders broken even when
  the font contains the glyphs. Selectable text additionally needs a
  ToUnicode map so copy and search return the original Unicode.
- Krilla writes PDFs with subset embedded fonts and, through its
  simple-text shaping (rustybuzz, a HarfBuzz port), shapes complex
  scripts. It deliberately has no layout engine: tables, page breaks,
  headers, and footers are the caller's job, which is why the layout
  lives in `pdf.rs` as measured draw operations.

Sources:

- https://vyaparkit.com/tools/customer-ledger
- https://www.tallykhata.com/en/khata-features/
- https://jahangir.design/work/tallykhata
- https://blog.techaccountingpro.com/p/opinionated-guide-on-financial-statement
- https://urltodoc.com/blog/designing-an-html-invoice-that-prints-correctly
- https://pub.dev/packages/bangla_pdf/versions/1.3.0
- https://docs.rs/krilla/latest/krilla/
- https://github.com/harfbuzz/harfrust

## Choices for Bazar Ledger

Owner feedback on v0.6.5 (2026-12-28): the card-style layout read as
generic AI design and wasted space. PDFs are compact ruled ledger
documents, not dashboard cards. Do not return to filled summary cards,
dark filled table header bars, accent ticks, rounded boxes, zebra
fills, large padding, or large empty page areas.

- A4 portrait, 32pt margins, footer reserved below the content area.
  Every page carries store name, app version, and Page X of Y.
- White page, ink text, thin hairline rules, and a double rule above
  and below grand totals. The single brand green is used only for the
  small abstract ব logo in deep violet and one header rule.
- Compact header: logo, store name, owner, phone, and address in tight
  lines; document title in the app language; sale date or period;
  generated date and time with AM/PM in the user preferences.
- Summary is a compact ruled strip, not a card: small plain labels,
  taka amounts with lakh grouping, never truncated. Bangla documents
  use Bangla digits. Party summary shows opening, added, and settled;
  closing balance sits with the party name, and period sits in the
  header, so nothing is repeated to fill space.
- Tables: plain semibold header text between hairlines, repeated on
  every page; compact 8.5pt rows; date and time on one line;
  right-aligned amounts and quantities with units; left-aligned names
  in full and wrapping; cancelled rows marked plainly in red with the
  word Cancelled, readable in black-and-white printing.
- Party ledger entries read in business-date order, with the running
  balance recomputed in that order, so later edits and cancellations
  do not distort the period or the balance sequence. Party name, F/W
  code, kind, phone, address, and closing balance under its proper
  due or advance label. Prepared by and Received by signature lines.
- Reconciliation is a full-width ruled table kept together on one
  page: saved sales total, cancelled sales excluded, received and
  paid totals, and the daily total; or opening, added, settled, and
  closing for a party.
- Empty periods and empty ledgers show a proper empty state inside the
  PDF. Long names and item lists wrap; nothing uses an ellipsis.
- Density proof from the fresh dummy backup: farmer F-0001 with 152
  entries went from 9 pages (12 rows on page 1, 20 rows on later
  pages, totals alone on page 9) to 4 pages (43 rows on page 1, 52
  rows on full later pages). Dummy daily summary for 26 Dec 2026 went
  from 3 pages to 2 pages.
- Filenames carry store, document type, party code and name or date,
  for example `রহিম-ট্রেডার্স-party-ledger-F-0001-মোঃ-আব্দুর-রহিম.pdf`.
  The OS save dialog is unchanged.
- No filler words, no emojis, no em dashes.

## Bangla shaping

IBM Plex Sans and Noto Sans Bengali (regular and semibold, SIL OFL,
licenses in `crates/infrastructure/assets/fonts/`) are embedded and
subset by krilla, fully offline. Text is split into single-script runs
before shaping so Bengali conjuncts and vowel signs form correctly
while Latin names, codes, and digits use IBM Plex Sans. Widths are
measured with rustybuzz on the same fonts, so wrapping, right
alignment, and table columns match what is drawn. Line breaking never
splits a Bengali cluster. ToUnicode maps keep the text selectable and
searchable.

Regenerate the sample set with fictional data:

```sh
cargo run -p bazar-infrastructure --example pdf_samples -- pdf-samples
```

- Party ledger date column is 118pt so date plus time stays on one
  line in every locale and date format, including Bangla at 12
  o'clock ("৩১ ডিসে ২০২৬ ১২:৩১ অপরাহ্ণ"). At 96pt it wrapped around
  midday and doubled every row height (CI failure 2026-12-30, 80 rows
  3 pages instead of 2). Guarded by
  `party_date_time_cell_fits_one_line_at_twelve`.
- Arot detail stays compact: the sale row shows item lines once
  (per-line commission on the farmer statement only), the commission
  row shows one gross minus commission equals net equation, and the
  khajna row shows one gross plus khajna equals total equation with
  the recipient. Neither row repeats the items or the other party's
  charge. Kg parentheticals print only for non-kg units, rates print
  short as (2.5/kg), and daily arot total rows print only when money
  moved, never as a column of zero lines.
