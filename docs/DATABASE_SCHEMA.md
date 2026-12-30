# Bazar Ledger - Database Schema Plan

## 1. General conventions

- Use UUID primary keys for records (backup files move between computers).
- Store timestamps in UTC; display using the configured market timezone.
- Store business date separately where needed.
- Use decimal-safe types for quantity and money.
- Use foreign keys and appropriate indexes.
- Include created/updated timestamps and revision metadata.
- Avoid using mutable balance columns as the only source of truth.
- Preserve historical snapshots on transaction lines.

## 2. Proposed entities

| Table | Purpose |
|---|---|
| markets | Market/workspace profile |
| devices | Desktop installation identity |
| users | Local/future operator identities |
| farmers | Farmer profiles |
| wholesalers | Wholesaler profiles |
| items | Vegetable/product master |
| units | Unit definitions |
| item_units | Units enabled for each item |
| price_rules | Default and wholesaler-specific prices |
| transactions | Sale header |
| transaction_lines | Item/unit/quantity/rate details |
| payments | Farmer payments and wholesaler receipts |
| ledger_entries | Financial movements |
| audit_logs | Change history |
| app_settings | Local preferences |

## 3. Suggested transaction fields

### transactions
- id UUID primary key
- market_id UUID
- business_date DATE
- transaction_time TIMESTAMP
- farmer_id UUID
- wholesaler_id UUID
- status
- note nullable
- revision integer
- created_at
- updated_at
- created_by nullable
- updated_by nullable
- device_id UUID

### transaction_lines
- id UUID primary key
- transaction_id UUID
- item_id UUID
- item_name_snapshot
- unit_id UUID
- unit_name_snapshot
- quantity DECIMAL
- unit_price DECIMAL
- line_total DECIMAL
- conversion_snapshot nullable

## 4. Suggested payments fields

- id UUID primary key
- market_id UUID
- party_type: farmer or wholesaler
- party_id UUID
- direction: paid_to_farmer or received_from_wholesaler
- amount DECIMAL
- payment_method
- reference nullable
- payment_time
- note nullable
- status
- revision
- created_at
- updated_at
- created_by
- device_id

## 5. Suggested ledger entry fields

- id UUID primary key
- market_id UUID
- party_type
- party_id UUID
- source_type
- source_id UUID
- movement_type
- amount DECIMAL
- business_time
- created_at
- reversal_of nullable UUID

## 6. Audit fields

An audit record should capture:
- ID.
- Entity type and ID.
- Action.
- Before snapshot or safely stored diff.
- After snapshot or safely stored diff.
- Actor/device.
- Timestamp.
- Reason where required.
- Related command/event ID.

## 7. Standalone note (DEC-007)

There is no sync or server. Schema v3 dropped the former sync tables
(`sync_outbox`, `sync_inbox`, `sync_conflicts`, `sync_checkpoints`,
`sync_id_aliases`) while preserving all business data. Portability is the
`.bazarledger` backup file; see `docs/BACKUP_FORMAT.md`.
## 8. Indexes to evaluate

- Transactions by business date and time.
- Transactions by farmer and date.
- Transactions by wholesaler and date.
- Transaction lines by item and date.
- Payments by party and date.
- Ledger entries by party and business time.

This is a schema plan, not executable migration SQL. Final migrations must be based on approved accounting decisions and repository conventions.

## 9. Schema v4 party enrollment fields (2026-12-26)

`parties` gained `code` (F-0001/W-0001, unique per market and kind, never
reused), `normalized_name`, `normalized_phone`, and `merged_into_id`.
Indexes: unique `(market_id, kind, code)` where code is not null, and
unique `(market_id, kind, normalized_name, normalized_phone)` where the
normalized phone is non-empty. The exact-duplicate index is only created
when no existing duplicate groups would break migration; older databases
with duplicates still open, and the index is retried on later opens after
the duplicates are merged. Migration backfills codes and normalized
fields and takes the usual pre-migration backup first.

## 10. Schema v11 arot profit (2026-12-30)

Backup-before-migration applies. New: `units.kg_per_unit`,
item/party commission override columns, `item_unit_kg`,
`arot_settings` singleton (defaults off/0), transaction and line
kg/commission/khajna snapshots (old rows backfill 0, farmer net and
wholesaler total equal old gross), `operator_entries`,
`khajna_payouts`, and receipt photo kinds `operator_entry` and
`khajna_payout`. Kilogram unit seeds 1 kg; bag/crate/maund/palla
conversions are never guessed.

## 11. Schema v12 commission calculation (2026-12-30)

Guarded column additions with backup-before-migration:
`arot_settings.commission_mode` (`per_product` default or `full_sale`),
and on `transactions` the sale snapshot `commission_mode`,
`commission_basis`, `commission_rate`, and `commission_source`.
Existing settings and sales migrate as `per_product`, which is the
v0.8.0 behaviour; historical line snapshots and totals are not
rewritten. Full-sale sales snapshot one header basis/rate/source and
zero line commission; per-product sales snapshot each line.
