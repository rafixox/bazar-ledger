# Multi-device sync design (Phase C)

No server of ours. Each device uploads one snapshot file
(`device-<device-id>.json`) to the owner's own cloud folder (Phase
A/B provider) and polls the other devices' files when the owner
taps **Sync devices now** (auto backup upload modes also apply to
backup files). Credentials and tokens never leave OS secure
storage; auth, sessions, store profile, and party photos never
sync.

## Model

Synced tables: units, items, item_units, parties, price_rules,
transactions, transaction_lines, payments, opening_balances,
ledger_entries. Every row keeps its stable UUID; sale, payment,
receipt, edit, and void travel as row state (voided rows stay,
marked). Each device keeps a baseline hash per row from the last
clean merge, plus per-device revision and last-poll state
(schema v9).

## Merge rules (invariants)

- Row changed on one side since baseline: that side wins.
- Row changed on both sides: conflict inbox entry, local row kept
  until the owner chooses Keep mine / Keep theirs. Never silent
  overwrite.
- Same unit/item/party created independently on two devices is
  aliased by symbol/name/kind+name+phone, not duplicated;
  references are rewritten to the local id.
- Remote deletions apply only to master data (units, items,
  item_units, price rules) and only when local is unchanged.
  Financial rows are never hard-deleted by sync.
- Market and device ids are remapped to this device; volatile
  timestamps never count as changes.
- Re-merging the same snapshot is a no-op (idempotent): totals do
  not double.

## Evidence

Heavy test `two_devices_offline_week_merge_totals_and_conflict`:
seed on A, merge to B, both sell offline, B pays, both rename the
same farmer, merge to A: both sales and payment applied, dashboard
totals reconcile (1100 turnover, 200 paid), one conflict, local
kept, resolve keep-theirs, re-merge no duplicates.
