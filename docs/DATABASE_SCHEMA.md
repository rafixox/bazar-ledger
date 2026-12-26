# Bazar Ledger - Database Schema Plan

## 1. General conventions

- Use UUID primary keys for records shared between desktop and server.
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
| sync_outbox | Pending local events |
| sync_checkpoints | Pull/push progress |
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

## 7. Sync fields

Each sync event should contain:
- Event ID.
- Entity ID.
- Entity type.
- Event type.
- Device ID.
- Market ID.
- Entity revision.
- Payload version.
- Created timestamp.
- Retry count.
- Last error code.
- Acknowledgement timestamp.

## 8. Indexes to evaluate

- Transactions by business date and time.
- Transactions by farmer and date.
- Transactions by wholesaler and date.
- Transaction lines by item and date.
- Payments by party and date.
- Ledger entries by party and business time.
- Outbox by status and creation time.
- Unique event/idempotency key.

This is a schema plan, not executable migration SQL. Final migrations must be based on approved accounting decisions and repository conventions.
