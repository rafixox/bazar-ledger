# Arot profit plan and research

Status: merged in PR #2 and released in v0.8.0. Commission calculation
choice (per product or full sale) added 2026-12-30 for v0.8.1. Every rate
defaults off or 0. Old sales keep their saved kg, commission, and khajna;
sales from before v0.8.0 keep 0 kg, 0 commission, and 0 khajna.

## What the research shows

There is no single Bangladesh government commission rate for a produce
arot that this app may safely embed. Commission varies by market,
commodity, channel, and who pays.

- A 2022 onion supply-chain study in Pabna, Rajshahi, and
  Chapainawabganj reported commission agents or aratdars earning
  BDT 0.85 per kg as a market margin, and described aratdars handling
  sales on a fixed commission basis rather than buying the produce.
  Source: https://researchoutput.csu.edu.au/en/publications/empirical-assessment-of-onion-supply-chain-constraints-in-banglad
  and https://researchoutput.csu.edu.au/ws/portalfiles/portal/259727787/259688685_Published_article.pdf
- A 2025 pangas fish marketing study in Mymensingh reported aratdars in
  Trishal and Muktagacha charging farmers Tk 3 per kg, while aratdars
  in Mymensingh town earned 3 percent of product value. Both bases
  exist, and the rate changes by place.
  Source: https://ijnss.org/wp-content/uploads/2025/07/IJNSS-V12I1-4-pp-32-43.pdf
- A Bangla practitioner article says there is no single government
  commission rate, gives percent examples around 3 to 10 percent, notes
  a Bogura Mahasthan example where commission agents took 8 percent
  from the buyer, and gives fixed examples such as ৳4 per kg in a Dhaka
  wholesale context and ৳20 per fruit carton at Badamtoli. These are
  examples for setup discussion, not defaults.
  Source: https://bebshalab.com/sourcing/jelar-paikari-bazar/arotdar-kivabe-kaj-kore/
- Fish-market studies report seller-side percent commission in several
  settings, including about 3 to 4 percent from farmers in Gaibandha
  and about 2 to 3 percent at Swarighat in Dhaka.
  Sources: https://www.academia.edu/figures/43429392/figure-4-fish-marketing-systems-and-socio-economic-status-of
  and https://www.researchgate.net/publication/350789185_A_Study_on_Fish_Marketing_System_in_Swarighat_Dhaka_Bangladesh
- A Sylhet agricultural marketing study lists aratdar costs such as
  market toll, loading and unloading, wastage, wages, rent,
  electricity, storage, and personal expenses. Gross commission is
  therefore not net profit; expenses must be recorded separately.
  Source: https://journals.bpatc.gov.bd/bjpa/article/download/21/16/39

## Khajna, hasil, hat bazar, samity, and ijaradar

Commission and khajna are different money.

- Commission is the arot operator's service income.
- Khajna or hasil is a market toll or fee connected with the market
  lease and management system. It may be owed onward to a samity,
  market committee, local authority, lessee, or ijaradar.
- The Hat and Bazar (Establishment and Management) Act, 2023 is the
  official law source. It places hat and bazar ownership with the
  Ministry of Land, gives the Deputy Commissioner and local authorities
  establishment and supervision roles, allows management committees,
  and requires approved toll, tax, rate, and fee schedules to be
  published and included in lease documents. The Act does not give this
  app one universal produce khajna rate to embed.
  Sources: https://bdlaws.minlaw.gov.bd/act-details-1427.html
  and https://bdlaws.minlaw.gov.bd/act-1427.html
- Cattle-market reporting shows hasil liability and rates vary: buyer
  pays in some schedules, buyer and seller pay different amounts in
  others, and actual collection can differ from the printed schedule.
  Cattle examples must not be copied into a produce arot.
  Sources: https://agronewstoday.com/article/pabna-cattle-markets-excess-hasil-toll-eid
  and https://agronewstoday.com/article/pabna-bhangura-cattle-market-extra-toll
- Swarighat fish market reporting describes an aratdar samity looking
  after security, hygiene, taxes, and labour welfare. A samity is
  therefore modelled as an explicit recipient name, not assumed to be
  the government or the ijaradar.
  Source: https://www.researchgate.net/publication/350789185_A_Study_on_Fish_Marketing_System_in_Swarighat_Dhaka_Bangladesh

Product decision for Sebastian's review: in Bazar Ledger, khajna is
charged to the wholesaler as gross plus khajna, because the brief said
gross plus fee and record wholesaler. That is a setup choice for his
market, not a claim that every Bangladesh market charges the buyer.

## Dhalta decision

Dhalta, dholon, or extra weight is off. The app does not deduct extra
kg and does not deduct money for dhalta.

Reporting describes extra produce taken above paid weight, for example
mango growers paid for 40 kg while more was taken, paddy sacks with
1 to 2 kg extra taken unpaid, and a Department of Agricultural
Marketing memo about 2 to 6 kg extra per 40 kg for onions, mangoes,
and other produce. Sources:
https://agronewstoday.com/article/rajshahi-mango-dhalan-practice-ended-sale-by-kg
https://bdglobaltimes.com/en/ghoraghat-farmers-say-traders-take-extra-paddy-unpaid-as-dholta/
https://agronewstoday.com/article/farmers-extra-weight-dam-action-traders

If Sebastian later wants received kg versus paid kg recording, that
needs a separate explicit decision with transparent labels. It is not
hidden inside commission or khajna.

## Equations used in the app

For one saved sale:

- Gross `G` is the sum of line totals.
- Commission `C` is deducted from the farmer.
- Farmer net payable from the sale is `G - C`.
- Khajna `K` is added to the wholesaler.
- Wholesaler receivable from the sale is `G + K`.
- Farmer ledger: `+G` sale, then `-C` commission when `C` is above 0.
- Wholesaler ledger: `+G` sale, then `+K` khajna when `K` is above 0.
- Commission is operator income.
- Khajna charged or collected is money owed onward to the named
  recipient. It is not operator profit.
- Operator profit for a date range is
  `commission income + other operator income - operator expenses`.
- Khajna charged, collected, paid out, still owed, and collected but
  not yet paid are reported separately.
- Money wording stays recorded money. The app does not claim the
  operator holds cash unless Sebastian separately decides cash custody.

## Commission calculation: per product or full sale

Settings, Arot has a Commission calculation choice. Switching it affects
new sales only. Every saved sale snapshots its mode, basis, rate, source,
kg, and commission, so history never changes when settings change.
Editing a sale keeps its original mode and rates unless the operator
changes the mode in the edit dialog; saving then needs a reason and the
audit record keeps the before and after values.

Per product (প্রতি পণ্যে), the default and the v0.8.0 behaviour:

1. Manual per-sale commission amount, with a required reason.
2. Item commission override for that line.
3. Farmer commission override.
4. Global commission setting, when enabled.
5. Otherwise 0.

Each line shows its kg, rate, source, and commission in the sale preview,
live ledger, farmer profile, receipt text, and PDFs.

Full sale (পুরো বিক্রিতে):

1. Manual per-sale commission amount, with a required reason.
2. Farmer commission override.
3. Global commission setting, when enabled.
4. Otherwise 0.

One commission is calculated on the whole sale: percent of total gross,
or taka per kg on total sale kg. Item commission rates are not used in
full sale mode, and the settings, sale preview, receipt, and profile say
so plainly. The sale header snapshots the one basis, rate, and source;
lines carry no commission amount of their own. Profit and profile item
summaries allocate that one amount across items by kg (per-kg basis) or
gross (percent/manual) for reporting only, rounding to the last line, so
mixed per-product and full-sale history reconciles to the taka.

An override rate of 0 is meaningful: it exempts that farmer or item.
Commission basis is percent of gross or taka per kg. Commission never
exceeds gross, so farmer net never goes negative from commission alone.

## Kg conversion precedence

1. Item plus unit pack override, for example one crate of a named item.
2. Unit default kg per unit.
3. Missing conversion.

Sale lines store kg-per-unit and total-kg snapshots. Later conversion
changes do not rewrite old sales. If a per-kg commission or per-kg
khajna is active and a line has no kg conversion, saving is blocked
with a plain warning. If charges are percent, fixed, or off, missing
kg is a warning and profit-per-kg reporting discloses missing-kg sales.

## Khajna collected and owed

- Charged is the sum of khajna snapshots on saved sales.
- Collected allocates saved wholesaler receipts first in, first out to
  saved sale obligations. Inside one sale, khajna is allocated before
  gross so recipient money is secured first.
- Paid out is the sum of saved khajna payout records.
- Still owed to recipient is cumulative charged minus cumulative paid.
- Collected but not yet paid is collected minus paid. It can be
  negative when the operator pays the recipient before collecting from
  wholesalers; the report shows that plainly.
- A payout records recipient snapshot, amount, date, method, receipt
  number, note, optional photo, status, revision, and audit history.
- Editing or cancelling a sale reverses and reposts its khajna ledger
  movement atomically. Payout records stay separate and balances are
  recalculated from current saved records.

## Setup Sebastian must decide

Nothing is charged until Sebastian enters his own market setup:

1. Settings, Arot: turn commission on only if his arot charges it.
   Choose Commission calculation: Per product (each item line uses the
   item rate first, then farmer, then default) or Full sale (one
   commission on the whole sale; farmer rate first, then default; item
   rates are not used). Choose percent or taka per kg and enter the
   rate. Changing the choice affects new sales only.
2. Settings, Arot: turn khajna on only if his market charges it.
   Choose percent, taka per kg, or fixed amount, enter the rate, and
   name the recipient, for example the samity or ijaradar.
3. Master data, Units: enter kg per unit where a bag, crate, maund,
   palla, or piece has a known kg weight.
4. Master data, Kg weights: enter item plus unit pack overrides where
   one pack differs from the unit default.
5. Item edit: enter an item commission override only for items with a
   different rate, including 0 for no commission.
6. Farmer profile, Edit details: enter a farmer commission override
   only for farmers with a different rate, including 0 for no
   commission.
7. New sale: check gross, total kg, commission (line by line for per
   product, one line for full sale), farmer net, khajna, and wholesaler
   total before saving. Use manual commission only with a reason.
8. Reports, Profit: record expenses and other operator income, record
   khajna payouts to the recipient, and check charged, collected,
   paid, and still owed separately from profit.

Open decisions for review: exact commission payer and rate, khajna
recipient and liability, whether any khajna share is retained by the
operator (default retained share 0), dhalta recording, cash custody,
day-close locking, credit limits, printed receipts, returns or
spoilage, expense categories, roles, and backup-health threshold.
