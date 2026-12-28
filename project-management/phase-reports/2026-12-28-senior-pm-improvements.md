# Senior product review and necessary improvements

Date: 2026-12-28
Branch: `feature/senior-pm-improvements`
Base: main `7d54c32`, v0.6.4
Status: branch review only. P0 work is built on this branch. Do not
merge, tag, or release until Sebastian reviews it.

## Executive decision

Bazar Ledger already records the central sale well: farmer, wholesaler,
item lines, quantity, price, payment, receipt, old due, profile, ledger,
report, backup, and restore. The weak part of the operator day is what
happens after entry:

1. Who still owes money, how old is that due, and who should be followed
   up first?
2. Is the day complete, and can the operator prove the totals?
3. Can a farmer or wholesaler receive clear proof without retyping?
4. Is the last backup recent enough if this computer fails?

Those four jobs are the P0 work on this branch. They use existing ledger
data, need no schema change, and do not invent commission, cash custody,
interest, tax, expense, return, or role rules.

The largest category gap is still commission and market charges.
Bangladesh research shows that aratdar work commonly includes commission,
labour, weighing, grading, transport, advances, and buyer credit. The
rate, payer, base, rounding, and accounting treatment vary. Building a
default from another market would create wrong money. This report gives
Sebastian a decision-ready design, but the branch does not post commission.

## Research method and evidence labels

Research was checked on 2026-12-28. Three labels are used:

- **Verified research:** a study or official product page says it.
- **Vendor claim:** a product page says it; this is positioning evidence,
  not independent proof of quality or adoption.
- **Assumption:** a product inference for Bazar Ledger that Sebastian or
  real operators still need to confirm.

### Bangladesh aratdar and wholesale market evidence

- Fish marketing research describes aratdars connecting suppliers and
  buyers, with commission commonly reported around 3 to 6 percent in the
  studied systems, seasonal advances to suppliers, and short-term buyer
  credit. This proves commission and credit matter; it does not prove a
  safe default for Sebastian's market.
  Source: https://www.researchgate.net/publication/342038797_Marketing_of_Fish_in_Bangladesh
- Coastal fish marketing research also describes credit links between
  traders, suppliers, and buyers. Credit is part of the trading system,
  not an occasional exception.
  Source: https://assets.publishing.service.gov.uk/media/57a08cf940f0b652dd0016a6/R7969b.pdf
- Shrimp and prawn seed marketing research describes fixed commission by
  quantity, cash payment to beparies, credit supply to farmers, and
  aratdars hiring labour for loading, unloading, weighing, and grading.
  Source: https://ageconsearch.umn.edu/nanna/record/208668/files/11037-40655-1-PB.pdf?withWatermark=0&withMetadata=0&registerDownload=1&version=1
- Potato market research describes aratdars, commission charges, credit
  links, cold-storage receipt trading, and weighing practice affecting
  farmer outcomes.
  Source: https://www.banglajol.info/index.php/BJAR/article/view/92408/59592
- Jashore summer tomato research describes local aratdars selling for a
  fixed commission. Costs include loading and unloading, weight loss,
  rent, wages, mobile cost, and commission. Spoilage, transport, and
  packaging are major problems.
  Source: https://ijarit.online/index.php/journal/article/download/373/167
- Sylhet agricultural marketing research confirms that intermediaries
  and market functions differ by place and commodity. One national rule
  should not be assumed.
  Source: https://journals.bpatc.gov.bd/bjpa/article/download/21/16/39

Product conclusion: arrival, lot, weighing, grading, negotiated or
auction price, commission, labour, transport, advance, partial payment,
buyer credit, spoilage, and settlement are real operator jobs. Bazar
Ledger currently covers price, sale, payment, receipt, and due. It does
not yet model the physical lot journey or market charges.

### Bangladesh khata product evidence

- TallyKhata's official feature page emphasizes customer and supplier
  lists, transaction messages with due balance, old-balance reminders,
  report download, print, share, and backup. Vendor claim, but it shows
  what Bangladeshi small-business users are taught to expect: due proof,
  reminder, report, and backup.
  Source: https://www.tallykhata.com/en/khata-features/
- TallyKhata's home page presents the same job in plain terms: keep
  accounts, know dues, send transaction messages, and keep data safe.
  Source: https://www.tallykhata.com/en/home-eng/
- HishabPati's feature page emphasizes outstanding dues, reminders,
  Bangla and English invoices, expenses, reports, offline use, and party
  balances. Vendor claim.
  Source: https://www.hishabpati.com/en/features/
- HishabPati's store example repeats dues, reminders, invoices, expenses,
  and reports as the daily control loop. Vendor claim.
  Source: https://www.hishabpati.com/en/the-ultimate-solution-for-managing-your-electronics-store-hishabpati/

Product conclusion: a Bangladeshi ledger is judged by due visibility,
proof to the other party, reminders, reports, and backup safety. A sale
form alone is not enough.

### Indian khata, billing, and mandi evidence

- KhataBook-style products center credit and debit ledgers, payment
  reminders, reports, and backup. Vyapar-style products add billing,
  inventory, and tax. Tax and GST scope should not be copied into a
  Bangladesh aratdar product without a local reason.
  Source: https://auspoapps.com/guides/khatabook-vs-vyapar-ledger-or-billing
- MandiGrow's commission-agent page describes farmer arrival, lots,
  weighing, auction or sale booking, commission, market fee, labour
  deductions, farmer patti or receipt, buyer invoice, party khata,
  advances, and buyer dues. Vendor claim, useful as a workflow map.
  Source: https://www.mandigrow.com/commission-agent-billing-software
- MandiGrow's feature list repeats gate entry, lot management, weighing,
  auction, billing, party ledger, and reports. Vendor claim.
  Source: https://www.mandigrow.com/features
- Mandi Ledger's arhtiya app page emphasizes dues ageing, reminders,
  farmer patti, buyer statement, and daily closing views. Vendor claim.
  Source: https://apps.surgesoftware.co.in/mandi-commission-agent-app/

Product conclusion: commission-agent software separates physical flow,
money flow, and proof. Bazar Ledger should learn that separation without
copying Indian tax forms or charge rules.

## Personas

### Counter operator

Runs the market counter during the busy period. Needs fast farmer,
wholesaler, item, quantity, price, and save. Cannot stop to interpret
accounting words. Main risk: wrong party, wrong price, extra zero,
duplicate entry, or forgetting who still owes money.

Jobs:

- Record a sale before the next farmer arrives.
- Pay a farmer partly or fully without losing the remaining due.
- Receive from a wholesaler and know the remaining due.
- Answer "how much is my due?" with proof.
- Close the day and know whether backup is safe.

### Owner or aratdar

Owns relationships, credit risk, commission income, staff trust, and cash
or bank movement. Needs due ageing, old dues, day totals, backup health,
and dispute proof. Main risk: credit grows quietly, commission is not
recorded, or the only data copy is on one computer.

Jobs:

- See biggest and oldest dues first.
- Decide who gets more credit.
- Check the day without reading every sale.
- Keep a backup file outside the computer.
- Review edits and cancellations when a dispute starts.

### Farmer

Brings produce, may take advance, and expects clear quantity, price,
deduction, payment, and remaining payable. Main risk: weighing, grading,
commission, or spoilage deduction is not explained.

Jobs:

- Know what sold, at what price, and what remains payable.
- Receive proof that can be checked later.
- Trust that old due and new sale are not mixed silently.

### Wholesaler or buyer

Buys on cash or short credit, may pay partly, and needs a clear due
statement. Main risk: a payment is recorded against the wrong party or
an old due is chased after it was paid.

Jobs:

- Know total bought, paid, and still due.
- Receive a receipt or balance proof.
- Settle old dues in parts without confusion.

### Helper or staff member

May enter sales or payments while the owner is away. Needs a simple flow
and clear limits. Main risk: edit, cancel, merge, import, or export
without owner knowledge.

Jobs:

- Enter daily work fast.
- Avoid destructive actions.
- Leave a record the owner can review.

## Jobs to be done

1. When produce arrives, record who brought it and who bought it before
   details are forgotten.
2. When price is agreed, record quantity, unit, and price exactly once.
3. When money moves, record payment or receipt separately from the sale.
4. When only part is paid, keep the remaining due visible and dated.
5. When a party asks for proof, copy a clear receipt or balance text.
6. When the day ends, check sales, received, paid, dues, cancelled
   records, top items, and backup in one place.
7. When dues age, follow up oldest and biggest first.
8. When a mistake is found, edit or cancel with reason and audit.
9. When the computer fails, restore from a backup file the owner kept.
10. When commission or charges apply, show every deduction plainly and
    never hide it inside the sale price.

## Operator-day map

| Stage | Real work | Current Bazar Ledger | Gap or risk |
|---|---|---|---|
| Arrival and lot | Farmer, item, quantity, condition | Farmer and item in sale form | No lot identity, arrival time, grade, or unsold quantity |
| Weighing | Gross, tare, net, unit | Quantity and unit on sale line | No weighing proof or weight-loss record |
| Grading | Quality and rejected quantity | Note only | Grade and damage not structured |
| Price | Auction or negotiated price | Manual price, set-price suggestion | No auction bids or price history panel |
| Sale | Farmer to wholesaler through operator | Multi-line sale, snapshots, audit | Strong |
| Commission and charges | Commission, labour, market fee, transport | Not modeled | Biggest accounting gap; owner rule needed |
| Farmer payment | Full, partial, advance | Separate payment, advance label | Strong; due age was missing |
| Wholesaler credit | Full, partial, old due | Separate receipt, old due | Strong; follow-up order was missing |
| Returns and spoilage | Damage, return, weight loss | Note or cancel/edit only | No safe return model yet |
| Proof | Receipt, patti, balance message | PDF report, profile | Copyable receipt text was missing |
| Day close | Totals, cash count, backup | Dashboard and reports split | No one closing check |
| Due follow-up | Oldest, biggest, phone, reminder | Party lists and profiles | No ageing or priority list |
| Dispute | Edit, cancel, reason, history | Audit, edit, cancel | No single audit timeline |
| Backup | File, restore, cloud copy | Backup file, auto backup, own cloud | Backup age not prominent |
| Staff control | Roles, PIN, approval | One local login | No operator and owner separation |

## Current module audit

### Strong

- Counter and live ledger: multi-line sale, searchable add with prefilled
  name, price suggestion, manual price wins, snapshots, edit and cancel
  with reason, full names and codes, item filter, pagination.
- Payments: beginner flow, pay farmer or receive from wholesaler, partial
  settlement, advance wording, method, receipt number, history.
- Master data and enrollment: duplicate prevention, codes, photos,
  join duplicate, stop using, price rules.
- Profiles: overview, selling or buying, payments or receipts, ledger,
  items, set prices, details, empty states, Rust totals.
- Reports: daily totals, item activity, party ledger, CSV, daily PDF,
  party ledger PDF.
- Backup and restore: preview, checksum, safety copy, replace-only
  import, auto backups, legacy database import.
- Local login and store setup: Argon2id, recovery code, 7-day session,
  lock now, auto-lock, store identity.
- Cloud: user's own Google Drive, Dropbox, OneDrive, or WebDAV; no
  server of ours; credentials and photos do not sync.
- Design system: custom controls, portal dropdowns, no visible
  scrollbars, maximum 4px radius, one control height, token gapping,
  Bangla and English, dark and light, custom theme, text sizes.

### Missing or weak

- Due ageing and follow-up priority.
- One day-closing check with counts, top items, dues, and backup state.
- Copyable sale, payment, and balance receipt text.
- Backup age warning where the operator closes the day.
- Commission, labour, transport, market fee, and expense accounting.
- Lot, weighing, grading, unsold quantity, return, damage, spoilage.
- Credit limit and over-limit warning.
- Audit timeline for edits, cancellations, joins, imports, and backups.
- Smart price range, mistake guard, frequent pair memory.
- Fuzzy Bangla and English search.
- Excel or CSV party import wizard.
- Roles beyond one login.
- Print-ready Bangla receipt on thermal paper or A4.
- Bangla names in PDF still render as question marks.

### Risky if built carelessly

- Commission: wrong payer, base, rate, rounding, or tax treatment makes
  every balance wrong.
- Cash position: received minus paid is not physical cash unless the
  operator actually holds the money and every cash movement is recorded.
- Returns and spoilage: a return can double-count turnover or hide a
  loss if it is treated as a negative sale without rules.
- Expenses: labour and transport may be operator cost, farmer deduction,
  wholesaler charge, or pass-through money. Each choice changes profit
  and party balances differently.
- Credit limit: a hard block can stop real market work; a warning is
  safer until Sebastian decides.
- Roles and PIN: forgotten PIN recovery is hard in a local app with no
  server. Security design must come before UI.
- Reminder sending: the app should not send messages by itself or need
  an account. Copy text is safer than direct WhatsApp or SMS sending.
- Print receipts: Bangla font, paper size, and real printer proof are
  required. A screen preview is not print proof.

## Gap analysis against backlog TASK-422 to TASK-436

| Task | Decision on this branch | Reason |
|---|---|---|
| TASK-422 Smart price suggestion | P1, not built | Useful, but price history needs careful outlier rules |
| TASK-423 Mistake guard | P1, not built | Useful, but thresholds need real sale patterns |
| TASK-424 Frequent pair memory | P1, not built | Speed gain, lower money risk than dues |
| TASK-425 Due radar | P0, built without credit limit | Direct credit control; credit limit needs owner rule |
| TASK-426 Day closing | P0, built as closing check | Daily control and backup check; no day locking |
| TASK-427 Party health | P2, not built | Needs settlement matching explanation |
| TASK-428 Item intelligence | P2, not built | Insight after daily control is strong |
| TASK-429 Cash truth | Partly built with safe wording | Recorded received and paid shown; no cash-in-hand claim |
| TASK-430 Receipt sharing | P0, built as copy text | Proof without account or sending |
| TASK-431 Fuzzy Bangla search | P1, not built | Needs agreed Bangla test names |
| TASK-432 Audit timeline | P1, not built | Dispute value; needs event design |
| TASK-433 Backup health | P0, built in closing check | Prevents silent backup failure |
| TASK-434 Excel import | P2, not built | Onboarding value; duplicate risk needs preview design |
| TASK-435 Roles and PIN | P2, decision first | Recovery and security design required |
| TASK-436 Print receipts | P2, not built | Bangla PDF and printer proof required |

## P0 built on this branch

### P0-1 Due follow-up with ageing

Problem: dues hide in party lists. The operator cannot see oldest due,
biggest due, last payment, or phone in one priority list.

Impact: high. Credit is central in aratdar work. Old dues are money at
risk and farmer payables are trust at risk.

Effort: medium. Rust FIFO ageing from ledger entries, Reports workspace,
Bangla and English labels, profile and payment actions.

Risk: low if totals reconcile. Ageing must explain that payments clear
the oldest due first. Advance must offset later sales.

Accounting impact: read-only. No new ledger entries. Farmer due total
and wholesaler due total must match dashboard balances for positive dues.

Built scope:

- Wholesaler dues and farmer payables in one follow-up list.
- Due amount, oldest unpaid date, age in days, last activity, last
  payment or receipt date, phone where present, active or stopped state.
- Sort by oldest due first, then biggest due.
- Open profile from the party name.
- Record payment or receipt action goes to Payments with party preselected
  where the app navigation supports it; otherwise profile action remains
  the safe path.
- Empty state when no dues exist.
- No credit limit until Sebastian decides limit behavior.

### P0-2 Day closing check

Problem: end of day has no single check. Dashboard, item activity,
party dues, cancelled records, and backup state live in different places.

Impact: high. The operator can finish the day with one plain check and
copy a summary for the owner.

Effort: medium. Rust day-close query, Reports workspace, copy summary.

Risk: medium wording risk. The screen must not claim cash in hand.
It shows recorded received and recorded paid. Physical cash count is a
separate owner decision.

Accounting impact: read-only. Totals must match dashboard and reports
for the selected sale date. Cancelled sales and payments are counted
separately and excluded from money totals.

Built scope:

- Selected sale date.
- Total sales, sale count, cancelled sale count.
- Received from wholesalers, receipt count.
- Paid to farmers, payment count, cancelled payment count.
- Due to farmers and due from wholesalers after the day.
- Top items for the date, unit-safe.
- Due follow-up summary.
- Backup state and last backup time.
- Copy day summary text in Bangla or English.
- No closed-day locking.

### P0-3 Receipt and balance proof text

Problem: farmers and wholesalers ask for proof. The operator retypes
sale, payment, or balance details into chat apps and can make mistakes.

Impact: high for trust and disputes. Bangladeshi khata products teach
users to expect transaction messages with due balance.

Effort: small to medium. Pure text builders, copy buttons on sale,
payment, profile balance, and day summary.

Risk: low. The app sends nothing. Text uses Rust amounts already shown
on screen. Store name, phone, and address come from store profile.

Accounting impact: none. Receipt text is proof of recorded data, not a
new financial record.

Built scope:

- Sale receipt text: store, date and time, farmer, wholesaler, lines,
  total, status.
- Payment receipt text: store, date and time, party, direction, amount,
  method, receipt number where present, status.
- Balance text: store, party, code, due or advance label, amount, date.
- Day summary text from closing check.
- Copy button with plain copied notice. No direct sending.

### P0-4 Backup health in closing check

Problem: backup habit fails silently. Diagnostics shows last backup,
but the operator does not see age while closing the day.

Impact: high when a computer fails. Low daily effort.

Effort: small. Rust computes backup state from last backup time.

Risk: low. Warning must be plain and not nagging. Threshold is a product
choice and must be documented.

Accounting impact: none.

Built scope:

- Backup state: no backup yet, recent, or old.
- Last backup date and time where present.
- Age in days.
- Plain warning when backup is old or missing.
- Backup action remains in Backup and restore tab.

Threshold used on this branch: recent means backup within 7 days. Old
means more than 7 days. This is a branch product choice for Sebastian to
confirm, not a market rule.

## P1 roadmap

### P1-1 Commission and market charges design, then build after decision

Problem: commission, labour, weighing, transport, and market fees are
central in research but absent in Bazar Ledger.

Impact: very high if Sebastian's market charges them.

Effort: large. Settings, sale charge lines, ledger entries, reports,
receipt text, backup compatibility, migration tests.

Risk: very high without owner rule.

Accounting impact: changes farmer payable, wholesaler receivable,
operator income, or pass-through balances depending on payer.

Decision needed from Sebastian:

- Who pays commission: farmer, wholesaler, both, or nobody?
- Base: sale total, quantity, weight, bag, crate, or fixed per sale?
- Rate: percent, fixed amount, or different by item or party?
- Rounding: paisa, taka, or no rounding?
- Labour, weighing, transport, rent, market fee: deduction, operator
  expense, wholesaler charge, or pass-through?
- Receipt wording: show each deduction separately?
- Old sales: never change posted history; new rule applies from a date.

Safe design if approved:

- Commission setting default off.
- Charge rules are explicit and dated.
- Sale stores charge snapshots like item and price snapshots.
- Ledger entries separate sale, commission, and charge movements.
- Receipt shows gross sale, each deduction, net payable or receivable.
- Reports separate turnover, commission income, charges collected, and
  party dues. Turnover must not double-count commission.

### P1-2 Mistake guard and smart price range

Problem: extra zero, wrong price, duplicate sale, and swapped parties
can corrupt balances.

Impact: high.

Effort: medium.

Risk: medium. False warnings slow the counter. Never hard-block a real
sale.

Accounting impact: none before save; prevents wrong ledger entries.

Build after Sebastian confirms warning style. Use recent item and unit
history from Rust. Typed price still wins.

### P1-3 Frequent pair memory and repeat sale

Problem: same farmer, wholesaler, and item pairs repeat daily.

Impact: medium to high for speed.

Effort: medium.

Risk: low if repeat sale opens an editable form and never saves silently.

Accounting impact: none until operator saves.

### P1-4 Audit timeline

Problem: edits, cancellations, joins, imports, and backups are recorded
but hard to review during a dispute.

Impact: medium to high.

Effort: medium.

Risk: low if read-only.

Accounting impact: none.

### P1-5 Fuzzy Bangla and English search

Problem: spelling variation makes party and item search miss.

Impact: medium.

Effort: medium.

Risk: medium. Wrong party selection is worse than slow search. Exact
matches must rank first and codes must stay visible.

Accounting impact: none.

### P1-6 Credit limit warning

Problem: wholesaler credit can grow beyond a safe limit.

Impact: high if owner uses limits.

Effort: small to medium with schema change.

Risk: medium. Warning only first; hard block needs owner decision.

Accounting impact: none if warning only.

## P2 roadmap

- Party health: average days to settle, biggest due, total traded, plain
  reliability note. Needs settlement matching rule.
- Item intelligence: price trend, quantity by day, top buyers, week
  comparison. Unit-safe only.
- Excel or CSV import wizard: parties and opening balances with preview,
  duplicate separation, safety backup, no silent writes.
- Roles and PIN: owner and operator separation after recovery design.
- Print receipts: thermal and A4 after Bangla font and printer proof.
- Lot, weighing, grading, unsold quantity: physical flow model after
  Sebastian confirms market practice.
- Returns, damage, spoilage: structured adjustment after accounting
  rule is decided.
- Expense entry: labour, transport, rent, mobile, market cost after
  payer and profit treatment are decided.

## What not to build now

- Do not invent commission rate or charge rule from research examples.
- Do not claim cash in hand from received minus paid.
- Do not add interest on dues without owner and legal review.
- Do not copy Indian GST or tax billing into Bangladesh workflow.
- Do not send WhatsApp or SMS from the app. Copy text only.
- Do not add online account, hosted database, or server of ours.
- Do not hard-block credit, price, or quantity based on guessed limits.
- Do not build thermal printing before Bangla rendering and real printer
  proof.
- Do not build roles before forgotten PIN recovery is designed.
- Do not treat returns or spoilage as negative sales without rules.
- Do not add chart-heavy dashboards before due, closing, proof, and
  backup jobs are excellent.

## Decisions Sebastian must make

1. Commission: who pays, base, rate, rounding, item or party variation,
   and receipt wording.
2. Market charges: labour, weighing, transport, rent, market fee. Are
   they farmer deductions, wholesaler charges, operator expenses, or
   pass-through money?
3. Cash custody: does the operator hold wholesaler money and pay farmers,
   or do parties settle directly while the app records?
4. Day closing: read-only check, or locked closed day with reopen reason?
5. Credit limit: warning only or hard block? Limit by party, item, or
   market?
6. Receipt proof: copy text enough, or printed receipt required? Paper
   size and printer model if print is required.
7. Returns and spoilage: who bears loss, and how should quantity and
   money change?
8. Expenses: which costs belong in the app, and do they affect party
   balances or only owner profit?
9. Roles: who can edit, cancel, join, import, export, and change settings?
   How is forgotten PIN recovered locally?
10. Backup warning threshold: 7 days used on this branch. Confirm or
    change.

## Branch acceptance checklist

- Due totals reconcile with dashboard positive dues.
- Ageing uses FIFO: payments clear oldest due first; advance offsets
  later sales.
- Day-close totals match dashboard for the selected date.
- Cancelled records excluded from money totals and counted separately.
- Receipt text amounts match sale, payment, profile, and day-close data.
- Backup state covers missing, recent, and old backup.
- Bangla and English labels are plain and complete.
- Small window and Extra large text do not overflow.
- No visible scrollbars, maximum 4px radius, one control height, token
  gapping, custom controls only.
- No schema change, so backup and upgrade risk stays low.
- Full Rust and frontend tests pass.
- Screenshots checked for normal, small Extra large, Bangla, and dark or
  custom theme where relevant.
- Branch pushed and CI green. No merge, tag, or release.


## Built on this branch

- Reports opens on **Day close and dues**.
- Rust `due_follow_up` computes FIFO ageing, gross due totals, advance
  totals, counts, oldest due date, age, last activity, and last payment
  or receipt date. No schema change.
- Rust `day_close` computes selected-date totals, sale and payment
  counts, cancelled counts, top items, due follow-up, and backup health.
  Backup recent means within 7 days; old means more than 7 days.
- Record money from a due row opens Payments with that farmer or
  wholesaler preselected. Stopped parties with due can still be settled.
- Copy receipt buttons on sale and payment rows, copy balance on party
  profile, and copy day summary in Reports. Text is plain Bangla or
  English and uses store profile plus Rust amounts.
- Screenshots with fictional dummy data:
  `docs/screenshots/day-close-dues.png`,
  `docs/screenshots/day-close-small-xlarge.png`,
  `docs/screenshots/day-close-bangla-dark.png`.
- Temporary screenshot patch was reverted and verified absent. Isolated
  screenshot HOME was used; real app data was not touched.

## Not built on this branch

Commission and market charges, cash-in-hand count, credit limit,
mistake guard, smart price range, frequent pair memory, audit timeline,
fuzzy search, party health, item intelligence, Excel import, roles,
print receipts, lot and weighing flow, returns and spoilage, and expense
entry. Reasons and decisions are in the P1, P2, and what-not-to-build
sections above.

## Verification

- `cargo fmt --all --check`: passed.
- `cargo clippy --workspace --all-targets -- -D warnings`: passed.
- `cargo test --workspace`: 74 passed, 0 failed.
- `pnpm lint`: passed.
- `pnpm typecheck`: passed.
- `pnpm test`: 139 passed, 0 failed.
- `pnpm build`: passed.
- Real Tauri app under Xvfb with fictional dummy data: normal English,
  small window Extra large, Bangla dark burgundy screenshots checked.
