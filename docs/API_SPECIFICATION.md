# Bazar Ledger - API Specification Plan

## 1. Purpose

The API provides central synchronization and optional server-side services. The desktop must remain fully usable when the API is unavailable.

## 2. API principles

- Versioned endpoints under `/api/v1`.
- TLS required in production.
- Stable UUID identifiers.
- Idempotency for all sync writes.
- Structured error responses.
- Pagination for history.
- Server-side validation and authorization.
- Payload schema versioning.
- Never expose database credentials to desktop clients.

## 3. Proposed endpoint groups

```text
/api/v1/markets
/api/v1/devices
/api/v1/farmers
/api/v1/wholesalers
/api/v1/items
/api/v1/units
/api/v1/prices
/api/v1/transactions
/api/v1/payments
/api/v1/ledgers
/api/v1/reports
/api/v1/sync/push
/api/v1/sync/pull
/api/v1/backups
```

## 4. Sync push

The client sends a batch of outbox events.

Each event includes:
- event_id
- idempotency_key
- market_id
- device_id
- entity_type
- entity_id
- event_type
- entity_revision
- schema_version
- payload
- created_at

Server behavior:
- Validate the event.
- Check idempotency key/event ID.
- Apply once.
- Persist processed event identity.
- Return accepted, already_processed, conflict, or rejected result.

## 5. Sync pull

The client requests changes after a server checkpoint.

Response should include:
- Changes.
- New checkpoint.
- Pagination/continuation information.
- Server timestamp.
- Conflict metadata where applicable.

The client must persist the checkpoint only after the corresponding changes are safely applied locally.

## 6. Error format

Use stable machine-readable error codes and safe human-readable messages. Do not expose stack traces, SQL, credentials, or internal secrets to clients.

## 7. Authentication

Authentication/device enrollment is an owner decision. Do not embed shared secrets in the desktop application. If cloud access requires enrollment, design a low-friction device authorization process that does not prevent local offline use.

## 8. API contract testing

Test:
- Valid and invalid payloads.
- Duplicate idempotency keys.
- Replayed events.
- Stale revisions.
- Partial batch failures.
- Pagination.
- Interrupted requests.
- Authorization failures.
- Backward-compatible payload versions.
