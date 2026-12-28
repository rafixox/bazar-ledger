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

- A4 portrait, 42pt margins, footer reserved below the content area.
  Every page carries store name, app version, and Page X of Y.
- Header: hand-drawn balance logo redrawn as print vectors, store name,
  owner, phone, and address from the setup profile, document title in
  the app language, sale date or period, and generated date and time
  with AM/PM in the user's date and time format preferences.
- Summary band first: the money numbers that matter, labelled in plain
  English or Bangla, taka amounts with lakh grouping, never truncated.
  Bangla documents use Bangla digits.
- Tables: dark green header row repeated on every page, right-aligned
  amounts and quantities with units, left-aligned names in full and
  wrapping, zebra rows and rules that survive black-and-white printing,
  cancelled rows marked in red with the plain word Cancelled.
- Party ledger: party block with name, F/W code, kind, phone, address,
  and the closing balance with its proper label (Payable due, Advance
  paid, Outstanding due, Advance received, Settled). Running balance
  on every row. Prepared by and Received by signature lines at the end.
- Reconciliation block kept together on one page: saved sales total,
  cancelled sales excluded, received and paid totals, and the daily
  total; or opening, added, settled, and closing for a party.
- Empty periods and empty ledgers show a proper empty state inside the
  PDF. Long names and item lists wrap; nothing uses an ellipsis.
- Filenames carry store, document type, party code and name or date,
  for example `রহিম-ট্রেডার্স-party-ledger-F-0001-মোঃ-আব্দুর-রহিম.pdf`.
  The OS save dialog is unchanged.
- Restrained old-app identity: deep green, amber accent, ink text,
  maximum 4pt corner radius, no filler words, no emojis, no em dashes.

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
