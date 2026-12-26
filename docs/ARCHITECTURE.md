# Bazar Ledger - Architecture

## 1. Architecture goals

- Native desktop experience on macOS, Windows, and Linux.
- Full local operation without internet.
- Reliable local persistence.
- Central PostgreSQL copy through synchronization.
- Shared and testable accounting rules.
- Simple installation and upgrades.
- Safe recovery and data portability.

## 2. Proposed technology stack

| Layer | Proposed technology |
|---|---|
| Desktop shell | Tauri 2 |
| Core/domain/backend | Rust |
| Frontend | TypeScript + React |
| Local operational database | SQLite |
| Central database | PostgreSQL |
| Server API | Rust, e.g. Axum |
| Wire format | Versioned JSON API |
| Local migrations | Versioned SQLite migrations |
| Server migrations | Versioned PostgreSQL migrations |

This is the proposed baseline, not permission to replace an existing working stack without inspection and a decision record.

## 3. Why SQLite locally and PostgreSQL centrally

The product owner requested PostgreSQL. PostgreSQL is the central server database.

For an install-and-use desktop app, bundling and operating a PostgreSQL server on every user's computer adds service lifecycle, permissions, upgrades, storage, and support complexity. SQLite is a practical local operational database and supports durable offline transactions. The central server uses PostgreSQL.

If PostgreSQL is required locally as well, record an explicit architecture decision after evaluating packaging, maintenance, and recovery implications.

## 4. Component boundaries

```text
Desktop UI
  |
  | typed commands / events
  v
Rust application layer
  ├── Domain rules
  ├── Transaction service
  ├── Payment service
  ├── Ledger service
  ├── Pricing service
  ├── Reporting service
  ├── Backup/restore service
  └── Sync service
        |
        v
Local SQLite
        |
        | durable outbox, retry, idempotency
        v
Rust API service
        |
        v
PostgreSQL
```

## 5. Architectural rules

- UI is not the authority for financial calculations.
- Rust/domain services validate and calculate financial operations.
- Local writes must be durable before a success response is shown.
- Network operations run in the background.
- Sync state must be visible.
- The server validates every request independently.
- Stable UUIDs identify records across local and remote databases.
- Each record has revision/version metadata.
- All posted financial effects are traceable to source records.
- Do not hard-delete financial history.

## 6. Offline write flow

1. UI submits a command to the Rust application layer.
2. Domain layer validates the command.
3. A local database transaction writes the business record.
4. The same database transaction writes an outbox event.
5. Local transaction commits.
6. UI receives success and refreshes the ledger.
7. Sync worker sends queued events when connectivity is available.
8. Server processes each event idempotently.
9. Server acknowledgement updates local sync state.

If local persistence fails, show an error and do not claim the transaction was saved.

## 7. Synchronization

Use an outbox/inbox or equivalent idempotent event processing model.

Every event should include:
- Event UUID.
- Entity UUID.
- Market/workspace UUID.
- Device UUID.
- Event type.
- Entity revision.
- Payload schema version.
- Created timestamp.
- Idempotency key.

The server must record processed event IDs or idempotency keys. Replaying an event must not apply its financial effects twice.

## 8. Conflict handling

- Detect stale revisions.
- Preserve local and server versions.
- Do not apply silent last-write-wins to financial records.
- Present a resolution workflow.
- Record the resolution in the audit trail.
- Until multi-device behavior is fully tested, document single-device operation as the MVP supported mode.

## 9. Data storage

- Use operating-system application data directories.
- Never put the live database in a temporary folder.
- Provide database health checks.
- Use safe SQLite durability settings.
- Keep migrations versioned.
- Back up before risky migrations.
- Keep backups separate from the active database file.

## 10. Security boundaries

- No server secrets in desktop binaries.
- TLS for API communication.
- Secure token storage if authentication is introduced.
- Server-side authorization.
- Input validation at domain and API layers.
- Redacted logs.
- Least-privilege database accounts.
- Backup protection appropriate to the sensitivity of business records.

## 11. Architecture decisions

All material changes must be recorded in `docs/DECISIONS.md`. Update this document when an approved decision changes the architecture.
