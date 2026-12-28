# Dense professional tables and chronology (2026-12-28)

Owner screenshot feedback (dummy data, 460 sales): "this ui looks
messed up, pls fix propely like prpfetioal app, try to use space
optmizely like senord ui ux desiner, choost optmize bu decisons".
Rows were about 110px with seven visible; avatars and codes centered
above or below wrapped names; cells middle-aligned; date, item, and
total columns wasted space; actions, header, and pagination were
oversized; order was non-chronological (16 Nov, 15 Nov, then 21 Dec)
because lists sorted by insertion time after dummy import.

## Decisions

- One shared `PartyIdentity` component: avatar fixed left, semibold
  name and muted code stacked beside it, optional meta under the
  code. Wired into live ledger, master data, payments recent and
  history, profile recent and selling table. Picker options already
  used avatar-left and now share the avatar token.
- Dense table token separate from form controls: `--table-control-h`
  34px (30px compact), `--table-row-min` 54px (48px compact), cell
  padding 6/8px, all scaled by text size. Ledger header search,
  item filter, maximize, row actions, and pagination share the
  table height. Form controls keep 38px.
- Top-aligned cells, fixed column rhythm (date 10, farmer 18.5,
  wholesaler 18.5, item 29, total 15, actions 9 percent), item name
  semibold with muted calculation beside it, note under the line,
  right tabular total with fixed-slot stamp, quiet square actions.
  Cancelled rows muted, red stamp, struck amount only.
- Sorting fixed at the query root: sales, payments, and profile
  histories order by business date desc, entry time desc, id desc.
  Party ledger entries and running balances compute in business
  date order. Daily PDF rows print in entry order. CSV exports in
  business-date order. Regression test inserts 16 Nov, 15 Nov,
  21 Dec in that order and asserts 21 Dec first everywhere.
- Old eight-column breakpoints no longer hide today's date, total,
  or actions columns at split widths.

## Measured rendered proof

Headless Chromium with the real components and CSS, dummy-shaped
rows (long Bangla conjunct names, multi-line sale, cancelled,
edited, notes):

- 1600x1000 ledger: one-item rows 54px, multi-line 74px, header
  34px, actions 34px, 14 rows visible (owner screenshot: about
  110px rows, 7 visible).
- 1100x800 split: rows 54-74px, 10 rows visible.
- Compact density: one-item rows 48px, header/actions 30px.
- 800x650 Extra large text: no horizontal overflow, amounts do not
  break mid-number, names wrap in full.
- Bangla dark and master/payments/profile lists inspected:
  `docs/screenshots/ledger-dense-*.png`,
  `docs/screenshots/tables-dense-lists.png`.

## Tests

Cargo and pnpm counts recorded in CURRENT_STATE after the combined
v0.6.6 verification. New: sorting regression in
`crates/infrastructure/tests/qa_regressions.rs`, dense table guards
in `src/app/styles.test.ts`.

## Owner retest

Update in-app to v0.6.6, open the counter with the dummy data:
newest sale date first, about twice the rows visible, avatar left
with name and code stacked, quiet actions, tight header and
pagination. Check maximized ledger, small window with Extra large
text, Bangla dark, master data, payments history, and a farmer
profile. Send a screenshot if any row still wastes space.
