# Bazar Ledger

Offline-first native desktop ledger for a market counter: farmers sell to
wholesalers through an operator, and daily transaction entry, party
management, payments/receipts, ledgers, reports, and backup/restore must
work without internet, a browser, online registration, or technical setup.

## Stack

- Tauri 2 desktop shell (macOS, Windows, Linux)
- Rust domain and application layer (latest stable Rust)
- TypeScript + React frontend with dark, light, and system themes
- SQLite local operational database
- PostgreSQL central database and Rust Axum API later, via versioned JSON
  sync with a durable outbox and idempotency keys

## Status

First implementation session in progress. `PRD.md` was not included in the
uploaded documentation pack; that is recorded as BLK-009 in
`project-management/BLOCKERS.md`. Work proceeds from the docs in `docs/`
plus the safe interim assumptions recorded in `docs/DECISIONS.md`. No PRD
has been fabricated.

Development observability lives in `project-management/` (PROGRESS,
CURRENT_STATE, TASKS, NEXT_STEPS, BLOCKERS). Application observability
(database/sync/backup/version status) is shown in the app status area.

## Development

Prerequisites: latest stable Rust (rustup), Node.js 24, and the Tauri 2
system prerequisites for your OS.

```sh
npm install
npm run build          # frontend typecheck + build
cargo test --workspace # Rust domain and database tests
npm run tauri dev      # desktop app (requires Tauri system libraries)
```

## Documentation

- `AGENTS.md` - permanent rules for coding agents on this repository
- `docs/ARCHITECTURE.md`, `docs/ACCOUNTING_RULES.md`,
  `docs/DATABASE_SCHEMA.md`, `docs/UI_UX_GUIDELINES.md`,
  `docs/OBSERVABILITY.md`, `docs/TESTING_STRATEGY.md`,
  `docs/API_SPECIFICATION.md`, `docs/DECISIONS.md`,
  `docs/RELEASE_CHECKLIST.md`
- `project-management/` - master plan, progress, tasks, current state,
  next steps, blockers, change log, phase reports
