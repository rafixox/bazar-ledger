# Bazar Ledger

Offline-first native desktop ledger for a market counter: farmers sell to
wholesalers through an operator, and daily transaction entry, party
management, payments/receipts, ledgers, reports, and backup/restore must
work without internet, a browser, online registration, or technical setup.

## Screenshots

Sample data shown for illustration; no real customer data.

### Counter — light theme

![Bazar Ledger counter in light theme](docs/screenshots/counter-light.png)

### Counter — dark theme

![Bazar Ledger counter in dark theme](docs/screenshots/counter-dark.png)

### Payments and receipts

![Bazar Ledger payments and receipts](docs/screenshots/payments-light.png)

### Reports and settings

![Bazar Ledger reports and settings](docs/screenshots/reports-light.png)

### Counter — Bangla, dark theme

![Bazar Ledger counter in Bangla with dark theme](docs/screenshots/counter-bangla-dark.png)

## Stack

- Tauri 2 desktop shell (macOS, Windows, Linux)
- Rust domain and application layer (latest stable Rust)
- TypeScript + React frontend with dark, light, and system themes
- SQLite local operational database
- PostgreSQL central database and Rust Axum API later, via versioned JSON
  sync with a durable outbox and idempotency keys

## Status

First full implementation delivered 2026-12-26: master data, multi-line sale
entry with live ledger, payments/receipts with partial settlement, opening
balances, party ledgers, dashboard/reports, CSV export, verified backup and
safe restore, sync outbox + Axum/PostgreSQL sync server, dark/light/system
themes, Bangla/English UI. `PRD.md` was not included in the uploaded
documentation pack; that is recorded as BLK-009 in
`project-management/BLOCKERS.md`, with safe interim assumptions in
`docs/DECISIONS.md` (DEC-006). No PRD has been fabricated. Known gaps
(edit workflows, remote sync materialization, installer verification) are
tracked in `project-management/TASKS.md` and `BLOCKERS.md`.

Development observability lives in `project-management/` (PROGRESS,
CURRENT_STATE, TASKS, NEXT_STEPS, BLOCKERS). Application observability
(database/sync/backup/version status) is shown in the app status area.

## Development

Prerequisites: latest stable Rust (rustup), Node.js 24, and the Tauri 2
system prerequisites for your OS.

```sh
npm install
npm run build          # frontend typecheck + build
cargo test --workspace # Rust domain, database, and server tests
cargo clippy --workspace --all-targets -- -D warnings
npm run tauri dev      # desktop app (requires Tauri system libraries)
```

### Sync server

```sh
DATABASE_URL=postgres://user:pass@host:5432/bazar_ledger \
SYNC_API_TOKEN=change-me \
cargo run -p bazar-server
```

Without `DATABASE_URL` the server uses an in-memory store (development only).
Without `SYNC_API_TOKEN` the sync endpoints are unauthenticated (development
only). Put the server behind TLS in production; see BLK-011.

### Architecture

- `crates/domain` - pure accounting rules, decimal-safe money/quantity, no IO
- `crates/contracts` - versioned sync DTOs shared by desktop and server
- `crates/application` - use cases and the `Store` port
- `crates/infrastructure` - SQLite, migrations, backup/restore, sync client
- `apps/server` - Axum sync API with PostgreSQL event store
- `src-tauri` - Tauri 2 desktop shell and typed commands
- `src/` - feature-sliced React + TypeScript UI

## Documentation

- `AGENTS.md` - permanent rules for coding agents on this repository
- `docs/ARCHITECTURE.md`, `docs/ACCOUNTING_RULES.md`,
  `docs/DATABASE_SCHEMA.md`, `docs/UI_UX_GUIDELINES.md`,
  `docs/OBSERVABILITY.md`, `docs/TESTING_STRATEGY.md`,
  `docs/API_SPECIFICATION.md`, `docs/DECISIONS.md`,
  `docs/RELEASE_CHECKLIST.md`
- `project-management/` - master plan, progress, tasks, current state,
  next steps, blockers, change log, phase reports
