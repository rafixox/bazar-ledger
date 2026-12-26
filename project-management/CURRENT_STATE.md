# Current Project State

Last updated: 2026-12-26

## Repository

- Repository: public GitHub `rafixox/bazar-ledger` (https://github.com/rafixox/bazar-ledger; created private, made public 2026-12-26 at owner's request after secret scan)
- Local path: `~/workspace/bazar-ledger`
- Branch: `main`
- Application version: 0.1.0
- PRD: **missing** (BLK-009); interim decisions in `docs/DECISIONS.md` DEC-006

## Architecture

- Rust workspace: `crates/domain` (pure accounting, decimal-safe money/quantity),
  `crates/contracts` (versioned sync DTOs), `crates/application` (use cases + Store port),
  `crates/infrastructure` (SQLite, backup/restore, sync client/outbox),
  `apps/server` (Axum sync API, PostgreSQL event store, in-memory dev store),
  `src-tauri` (Tauri 2 desktop shell + typed commands, excluded from workspace so
  headless CI can test the core without GUI libraries).
- Frontend: feature-sliced React + TypeScript (`src/features/*`, `src/shared/*`),
  dark/light/system themes, Bangla/English i18n, two-panel counter layout.
- No accounting logic in UI or server; both go through the domain/application layer
  (server stores sync events only).

## Verified implementation

- Master data: farmers, wholesalers, items, units (seeded kg/bag/crate/piece/maund/palla),
  general + wholesaler-specific price rules with documented precedence.
- Sales: header + multi-line, snapshots, atomic sale + 2 ledger entries + audit + outbox.
- Payments/receipts: separate explicit events, partial settlement, void with reversal.
- Opening balances, party ledgers with running balance, dashboard, item activity
  grouped by unit (incompatible units never combined), CSV export.
- Backup: VACUUM INTO + integrity verification; restore verifies, takes safety copy first.
- Sync: durable outbox, idempotent push (event id + idempotency key), checkpoint pull,
  stale-revision conflicts recorded, bearer-token auth on server when configured,
  compact DB/sync/backup/version status in UI header/footer + diagnostics screen.
- CI: Rust fmt/clippy/test, frontend lint/test/build, Tauri Linux check, PostgreSQL smoke.

## Database

- Local: SQLite, schema version 1 (`PRAGMA user_version`), WAL, synchronous=FULL, FKs on.
- Central: PostgreSQL `sync_events`/`sync_conflicts` (apps/server/migrations/0001_sync.sql).

## Tests (2026-12-26, actually run)

- `cargo test --workspace`: 14 passed, 0 failed.
- `cargo clippy --workspace --all-targets -- -D warnings`: passed.
- `npm run build`, `npm test` (2 passed), `npm run lint`: passed.
- CI run 51912125785: all 4 jobs passed (rust, frontend, tauri-linux, postgres-sync
  with live PostgreSQL service container). macOS/Windows installers: not verified here.

## Known gaps

- Sale/payment edit workflows (TASK-602/604) not implemented; void/reversal is.
- Pulled remote events are inbox-recorded and conflict-checked but not yet
  materialized into local business tables (BLK-011). Single-device MVP is the
  supported mode until then. Repository is public: never commit secrets or real data.
- Automatic backup (TASK-802), item/unit edit UI, PDF reports (deferred).

## Handoff

Read `NEXT_STEPS.md` and `BLOCKERS.md`. Next task: TASK-108, then TASK-602.
