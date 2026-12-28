# Deep UI/UX audit before v0.6.7 (2026-12-28)

Owner sequence: merge PR #1 (senior PM improvements) to main, then a
deep senior UI/UX audit of the merged app, fix flaws, then release.
Merge commit `9ef8b9f`, feature commits preserved, no squash.

## Headline

The merged day-close screen wasted its first screen on six pale cards
and the party PDF statement showed a bare "Sale" word beside empty
space. Both now read as ruled ledger documents with the real detail.
Shared patterns were fixed at the root: modal focus, tabs, time
picker keyboard, party identity, one-line table rows, filter toolbar.

## Fixed

- Day close: six cards replaced by a ruled figure strip; backup is a
  one-line status row whose button backs up in place; due totals are
  two equation lines (gross due - advance = net); due list capped at
  10 with show all, farmer/wholesaler filter, age chip, direction
  buttons (Pay farmer / Receive from wholesaler) with name and amount
  in the accessible label; Bangla counts; footer totals no longer
  duplicate the strip on Reports.
- Backup health: "recent" now means backed up today (was 7 days),
  age computed on the local date. Owner to confirm threshold.
- Party PDF: movement cell carries counterparty with code, item
  lines with quantity, unit, and price, payment method and receipt
  number, old-due reference, edited/cancelled marks. Date column
  compact, amount/balance columns close together. Reconciliation is
  a compact right-aligned closing block under the table, not full
  width scattered pairs. Signatures 160pt, close to the table.
  Daily summary uses the same closing block and column balance.
- Profile Items and every one-line table: 38px rows (34 compact),
  content vertically centered, multi-line rows grow. Party identity
  is name with code beside it and one meta line, so master, due,
  payments, and ledger rows lost a line each.
- Profile filters: preset chips All dates / Today / Last 7 days /
  This month / Custom with custom from-to date pickers, sized search
  (item, name, receipt no.), tab filter (status/edited, method,
  movement, unit) as a custom searchable picker, clear filters,
  page reset on change. Items and set prices search by item name.
- Accessibility: shared modal focus trap with restore for reason,
  settings, quick enroll, add item/unit, master, payments enroll
  dialogs; shared Tabs with roving tabindex and panel linkage
  (Reports, Master, Profile, Payments); TimePicker focuses the
  selected hour, one tab stop per column, arrow keys, pressed
  toggle buttons instead of invalid listbox nesting; picker no
  longer pops open tabbing past a filled field; icon buttons carry
  titles; status dot semantics; calendar outside-month contrast;
  reduced-motion and forced-colors focus fallbacks.
- Contrast: strong border token for control boundaries, danger
  button text readable in dark mode, custom palette muted and
  accent guaranteed 4.5:1, generated border/danger tokens.
- No ellipsis truncation of picker labels, party names, or ledger
  cells; split ledger columns rebalanced so date and names stop
  wrapping into 4-5 lines at 1366px.
- Copy: merge/deactivate/opening balance/price rules/business date/
  diagnostics jargon replaced with plain words in English and
  Bangla; day summary copy includes advance equations, oldest dues,
  and last backup time; copy failures are reported honestly.
- Due list shows party photos; ledger entries carry structured
  detail from Rust (counterparty, lines, method, reference, note,
  edited, cancelled) used by PDF and profile ledger.

## Left, with reasons

- Dense table icon actions stay 34px (30 compact): owner density
  rule wins over 44px touch targets on a desktop ledger; labels and
  tooltips carry the meaning.
- SAVED stamp stays on ledger rows: owner asked for plain
  Saved/Cancelled labels; quieting it is an owner decision.
- Copy-failure selectable-text fallback dialog: failure is now
  reported honestly; a fallback dialog is backlog.
- Focus on view switch (Record money, profile open, back) still
  lands on body; needs a view-focus convention, backlog.
- Settings tabs still custom markup; keyboard works, panel linkage
  is backlog.

## Evidence

Rendered with fictional dummy data in an isolated HOME: login,
counter split ledger, day close, payments, master, profile filter
bar, Items tab (8 rows visible, centered), settings. PDF samples
rendered and inspected page by page (party ledger English 2 pages,
daily summary 1 page). Tests recorded in CURRENT_STATE.md.
