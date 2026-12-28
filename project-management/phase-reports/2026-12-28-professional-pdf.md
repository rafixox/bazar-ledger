# Professional PDF layout (2026-12-28)

Owner feedback: the generated PDFs looked low effort and not
professional. Fix them with a proper layout after deep research.

## Before audit

Inventory: exactly two generated documents exist. Daily summary PDF and
party ledger PDF from Reports; the profile button generates the same
party ledger. No other PDF export exists in the app.

Rendered with realistic fictional Bangla data, the old documents were a
plain Helvetica text dump: no tables, no alignment, no summary
hierarchy, internal movement codes such as `farmer_payable_increase`,
ISO dates, ungrouped amounts, and every Bangla name replaced by
question marks with an apology note. Title lines overflowed the page.

Before pages: `docs/screenshots/pdf-daily-before.png`,
`docs/screenshots/pdf-ledger-before.png`.

## Research

Full notes and sources in `docs/PDF_LAYOUT.md`. Headline: a khata
statement must show how the closing figure was reached (opening,
additions, settlements, closing, running balance); statement design
repeats table headers across pages, right-aligns numbers, keeps totals
together, and footers carry page numbers; Bangla needs OpenType
GSUB/GPOS shaping with the embedded font, not codepoint drawing.

## What changed

- One shared A4 layout system in `crates/infrastructure/src/pdf.rs`:
  store header with vector logo, owner, phone, address; document title
  in the app language; sale date or period; generated date and time
  with AM/PM in the user date and time preferences.
- Summary band with the money numbers first, plain labels, taka with
  lakh grouping, Bangla digits in Bangla documents.
- Tables with repeating dark green headers, right-aligned amounts and
  quantities with units, full wrapping names, zebra rows readable in
  grayscale, cancelled rows marked plainly.
- Party block with name, F/W code, kind, phone, address, and closing
  balance under its proper due or advance label; running balance per
  row; Prepared by and Received by signature lines.
- Reconciliation block kept on one page for both documents.
- Empty daily and empty ledger states inside the PDF.
- Footer on every page: store, Bazar Ledger version, Page X of Y.
- Professional filenames with store, document, party code and name or
  date. Save dialog unchanged.
- Krilla writes the PDF with subset embedded IBM Plex Sans and Noto
  Sans Bengali (OFL licenses bundled, fully offline). Text is split
  into single-script runs and shaped, so conjuncts such as ক্ষ and কৃ
  and vowel signs render correctly. Widths are measured with
  rustybuzz on the same fonts. ToUnicode maps keep text selectable.
  DEC-009 is superseded by DEC-013.
- Sample generator kept in the repo:
  `cargo run -p bazar-infrastructure --example pdf_samples -- <dir>`
  writes daily, empty, farmer, wholesaler, and empty-ledger PDFs in
  English and Bangla from fictional data.

After pages: `docs/screenshots/pdf-daily-after.png`,
`docs/screenshots/pdf-ledger-bangla-after.png`,
`docs/screenshots/pdf-daily-empty-bangla.png`.

## Verification

- Rendered and visually inspected: daily English and Bangla, farmer
  ledger Bangla, wholesaler ledger, empty daily Bangla, empty ledger,
  multi-page farmer ledger pages 2 and 3 with repeated table header,
  continuation header, reconciliation block, signature lines, and
  Page X of Y. Grayscale render checked.
- `pdffonts`: IBM Plex Sans and Noto Sans Bengali embedded, subset,
  with Unicode maps. `pdftotext` returns Bangla labels and names.
  Known limit: extraction inserts spaces inside some conjunct
  clusters, so searching a conjunct name may not match even though the
  printed text is correct and selectable.
- Tests: cargo 75 passed, pnpm 136 passed, lint, typecheck, build,
  clippy with warnings denied, fmt check. Tauri shell compiles.

## Owner retest

Update in-app, then generate: daily summary for a day with Bangla
farmer, wholesaler, and item names; a farmer and a wholesaler party
ledger with a long period; an empty day. Check Bangla names, totals
against the app, page numbers, and print or print-preview in
grayscale. Send screenshots or the PDFs if anything looks off.
