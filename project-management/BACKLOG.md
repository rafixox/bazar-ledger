# Backlog - Smart Features

Owner decision, 2026-12-26: add all 15 features to the backlog first.
Owner decision, 2026-12-28: act as senior product manager, research the
category, add necessary features and solutions in a new branch. Branch
`feature/senior-pm-improvements` builds TASK-425, TASK-426, TASK-430,
and TASK-433 in safe form, plus the safe recorded-money part of
TASK-429. Those items are `IN_REVIEW` on the branch only. Do not merge
or release until Sebastian reviews. Other items remain `NOT_STARTED`.

Rules for every item when its turn comes:

- Works fully offline on the one computer. No server, no hosted
  database, no online registration (DEC-007).
- Uses data the app already records wherever possible. New stored data
  needs a schema note and a backup format check.
- Money stays decimal-safe and computed in Rust. The UI never sums
  money on its own.
- Custom design-system controls only, dark and light, Bangla and
  English, maximum 4px radius, plain copy, no emojis.
- Feature commit per task, tests, screenshots, PM files updated.

Effort key: S is about a day, M is a few days, L is a week or more.
Impact is judged for a busy market counter operator.

## Tier 1 - daily counter value

### TASK-422 Smart price suggestion - NOT_STARTED, awaiting go-ahead

- Problem: the operator must remember going rates. A wrong price is
  the most common costly mistake.
- Offline behavior: at the counter, for the chosen item, unit, and
  wholesaler, show the recent market range from this app's own sales:
  low, average, high, plus the last price for this farmer and
  wholesaler pair. One tap fills the price. A typed price far outside
  the range shows a quiet outlier note, never a block.
- Existing data: sale lines with item, unit, price, date snapshots.
- Data needed: none new. Query windows: today, last 7 days, last 30
  days, chosen in Rust.
- Acceptance: suggestion appears only when history exists; tap fills
  price and marks it suggested; typed price still wins; outlier note
  at an agreed threshold; Bangla and English; journey test.
- Effort M. Impact high. Dependencies: price rules already done.

### TASK-423 Mistake guard - NOT_STARTED, awaiting go-ahead

- Problem: one extra zero in quantity or price, a double save, or
  farmer and wholesaler swapped can quietly corrupt balances.
- Offline behavior: before saving, check for quantity or price about
  10 times the recent norm for that item, price far outside the
  recent range, an identical sale saved in the last minute, and a
  party pair that looks swapped. Show one plain confirmation listing
  what looks unusual. The operator can always confirm and save.
  Never a hard block.
- Existing data: recent sales for norms and duplicate check.
- Data needed: none new. Thresholds fixed in Rust first, settings
  later only if asked.
- Acceptance: each check has a test; normal sales save with no extra
  step; confirmation names the exact values; cancel keeps the form.
- Effort M. Impact high. Dependencies: TASK-422 range query helps.

### TASK-424 Frequent pair memory - NOT_STARTED, awaiting go-ahead

- Problem: the same farmers sell to the same wholesalers most days,
  but every sale starts from empty pickers.
- Offline behavior: picker lists put recent and frequent parties
  first. After picking a farmer, show their usual wholesalers and
  items as one-tap chips. A repeat last sale action copies the
  previous sale into the form for editing before save.
- Existing data: sale history by farmer, wholesaler, item.
- Data needed: none new. Ordering computed in Rust.
- Acceptance: repeat sale takes a few taps; order is stable and
  explained by recency; new parties still easy to find by search.
- Effort M. Impact high. Dependencies: none. Closes the deferred
  recent-parties-first item from the product audit.

### TASK-425 Due radar - IN_REVIEW on feature/senior-pm-improvements

- Problem: money owed hides in party lists. The operator cannot see
  who is oldest, biggest, or over a safe limit.
- Offline behavior: one screen listing wholesaler dues and farmer
  payables by age of the oldest unpaid movement, amount, and an
  optional per-party credit limit with over-limit marking. Tap a
  party to open the profile or record a receipt.
- Existing data: ledger movements with dates and balances.
- Data needed: optional credit limit per party, one new column.
  Aging buckets computed in Rust from movement dates.
- Acceptance: totals match profile balances; oldest first sort;
  limit warning is visual plus text, not color alone; empty state
  teaches the next step.
- Effort M. Impact high. Dependencies: party profiles done.

### TASK-426 Day closing - IN_REVIEW on feature/senior-pm-improvements

- Problem: end of day has no single check that the day is complete
  and backed up.
- Offline behavior: a closing screen for the business date: turnover,
  received, paid, farmer payable, wholesaler outstanding, top items
  and parties, unusual entries from the mistake guard, then one tap
  backup to file and a plain text summary to share or copy.
- Existing data: dashboard, item activity, payments for the date.
- Data needed: none new. A closed-day marker only if the owner wants
  locking, which needs a separate decision.
- Acceptance: numbers match Reports for the same date; backup button
  uses the existing export; summary text is plain Bangla and English.
- Effort M. Impact high. Dependencies: reports grouping done.

## Tier 2 - insight and reach

### TASK-427 Party health - NOT_STARTED, awaiting go-ahead

- Problem: the operator cannot tell at a glance who pays reliably.
- Offline behavior: on each profile, average days to settle, biggest
  single due ever, total traded, and a plain reliability note based
  on settlement speed. No score without an explanation beside it.
- Existing data: sales, payments, ledger dates per party.
- Data needed: none new. Settlement matching rule must be defined in
  Rust and documented, since payments are not tied to single sales.
- Acceptance: figures reproducible from ledger; empty profile shows
  plain no-history text; rule documented in ACCOUNTING_RULES.
- Effort M. Impact medium. Dependencies: TASK-425 aging helps.

### TASK-428 Item intelligence - NOT_STARTED, awaiting go-ahead

- Problem: price and demand patterns per item are invisible.
- Offline behavior: per item, price trend, quantity by day, best
  selling days, top buyers, and this week against last week. Simple
  bars drawn by the app, no chart library unless justified.
- Existing data: sale lines with dates, quantities, prices, buyers.
- Data needed: none new. Aggregation in Rust, unit-safe: never mix
  incompatible units.
- Acceptance: totals match item activity report; unit shown on every
  figure; works with one day of data without fake trends.
- Effort M. Impact medium. Dependencies: item activity report done.

### TASK-429 Cash truth - IN_REVIEW partly on feature/senior-pm-improvements; cash-in-hand not built

- Problem: turnover looks like income, but cash in hand is different.
- Offline behavior: one panel separating turnover, cash received,
  cash paid out, still owed both ways, and net cash position for the
  day, week, and month. Plain words, no accounting jargon.
- Existing data: dashboard and payment totals.
- Data needed: none new.
- Acceptance: every figure traces to Reports; period switch keeps
  the same definitions; Bangla labels checked with the owner.
- Effort S. Impact medium. Dependencies: none.

### TASK-430 Receipt sharing - IN_REVIEW on feature/senior-pm-improvements

- Problem: farmers and wholesalers ask for proof of a sale, payment,
  or balance, and the operator retypes it into chat apps.
- Offline behavior: from a sale, payment, or profile, build a plain
  text receipt in Bangla or English with date, parties, items,
  total, paid, and due. Copy button and share through the operating
  system share sheet where available. The app itself sends nothing
  and needs no account.
- Existing data: sale, payment, and profile details.
- Data needed: optional business name and phone in settings.
- Acceptance: text is correct in both languages; due amount matches
  profile; no network use by the app.
- Effort S. Impact medium. Dependencies: none. WhatsApp and SMS are
  reached through copy or OS share, not an integration.

### TASK-431 Fuzzy Bangla search - NOT_STARTED, awaiting go-ahead

- Problem: names are typed with spelling variations in Bangla and
  English, so exact search misses people at the counter.
- Offline behavior: party and item search matches by code, phone
  digits, name parts, and close spelling in both scripts. Exact
  matches rank first. Search stays local and instant.
- Existing data: party name, code, phone; item names.
- Data needed: a normalized search key per party and item, computed
  in Rust, stored or derived at query time.
- Acceptance: agreed test names in both scripts find the right party;
  ranking tests; no slowdown with thousands of parties.
- Effort M. Impact medium. Dependencies: duplicate name
  normalization already exists to build on.

## Tier 3 - control and scale

### TASK-432 Audit timeline - NOT_STARTED, awaiting go-ahead

- Problem: edits, voids, merges, imports, and backups are recorded
  but hard to review in one place.
- Offline behavior: one timeline screen: what changed, when, why,
  and before and after values, filterable by party, sale, or type.
  Read-only. Actor is the device operator until roles exist.
- Existing data: audit logs, edit history, backup events.
- Data needed: backup and import events may need audit rows if not
  already recorded.
- Acceptance: every edit and void in tests appears with reason;
  timeline never allows changing history.
- Effort M. Impact medium. Dependencies: TASK-434 roles would add
  the who.

### TASK-433 Backup health - IN_REVIEW on feature/senior-pm-improvements

- Problem: a backup habit fails silently until the file is needed.
- Offline behavior: show last backup age in the drawer and Reports,
  warn plainly when the last export is older than an agreed number
  of days, verify the automatic backup integrity on a schedule, and
  remind before risky actions like import.
- Existing data: automatic daily backups, diagnostics, export times.
- Data needed: last export time stored in app settings.
- Acceptance: warning appears and clears correctly in tests;
  integrity check result shown in diagnostics; no nagging more than
  once a day.
- Effort S. Impact medium. Dependencies: backup format done.

### TASK-434 Excel import - NOT_STARTED, awaiting go-ahead

- Problem: starting from an existing notebook or spreadsheet means
  retyping every farmer, wholesaler, and opening balance.
- Offline behavior: import a CSV or Excel file of parties with
  opening balances. Preview first: new, duplicate, and invalid rows
  separated, duplicates use the existing duplicate rules, nothing is
  written until the operator confirms. Safety backup before import.
- Existing data: enrollment and duplicate prevention.
- Data needed: a documented template file. Excel parsing needs a
  dependency decision; CSV first if the owner agrees.
- Acceptance: preview counts match the file; duplicates never
  created silently; failed import leaves data untouched; codes
  assigned in file order.
- Effort L. Impact medium. Dependencies: duplicate prevention done.

### TASK-435 Roles and PIN - NOT_STARTED, awaiting go-ahead

- Problem: counter staff and the owner share one open app, so voids,
  edits, and exports have no gate.
- Offline behavior: operator and owner roles with a PIN stored as a
  salted hash on the device. Daily entry needs no PIN. Voids, edits,
  merge, import, and export can require the owner PIN, set by the
  owner. Forgotten PIN recovery must be designed before building,
  since there is no server to reset it.
- Existing data: audit logs gain the actor.
- Data needed: role and PIN hash in app settings, actor on audit
  rows.
- Acceptance: wrong PIN never locks daily entry; gated actions
  record who approved; recovery path documented and tested.
- Effort L. Impact medium. Dependencies: TASK-432 timeline shows the
  actor. Security review before release.

### TASK-436 Print receipts - NOT_STARTED, awaiting go-ahead

- Problem: some markets still hand over paper receipts and due slips.
- Offline behavior: print a sale receipt, payment receipt, and due
  slip on thermal paper and A4, with business name, logo, parties,
  items, totals, paid, and due. Bangla text must render correctly,
  which the current PDF path cannot do yet.
- Existing data: sale, payment, profile, logo assets.
- Data needed: business name, phone, and printer paper setting.
  Bangla font embedding decision needed for size and license.
- Acceptance: printed output checked on a real thermal printer and
  A4; Bangla names correct; totals match the screen.
- Effort L. Impact medium. Dependencies: TASK-430 receipt content;
  Bangla PDF font decision from DEC-009.
