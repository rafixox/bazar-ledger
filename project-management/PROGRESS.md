# Project Progress

Last updated: 2026-12-26
Timezone: Asia/Dhaka

## Overall status

- Current phase: Phase 01-09 first full implementation; Phase 10 release readiness next
- Current task: TASK-108 (desktop build) and BLK-011 (sync materialization)
- Overall status: `IN_PROGRESS`
- Repository: public `rafixox/bazar-ledger` (made public 2026-12-26 after secret scan), branch `main`
- CI run 51912125785 passed all jobs: rust, frontend, tauri-linux, postgres-sync

## Phase summary

| Phase | Name | Status | Evidence |
|---|---|---|---|
| 00 | Discovery and product decisions | IN_PROGRESS | Interim decisions DEC-006; PRD missing BLK-009 |
| 01 | Repository and desktop foundation | IN_PROGRESS | Tauri 2 + React/TS + Rust workspace scaffolded; native Linux check needs system libs (BLK-010), CI covers it |
| 02 | Local database foundation | DONE | SQLite migrations, WAL/FULL sync, FKs, backup-before-migration, persistence tests |
| 03 | Master data | IN_PROGRESS | Parties/items/units/price rules wired; item/unit edit UI pending |
| 04 | Transaction entry and live ledger | IN_PROGRESS | Two-panel counter, multi-line sale, searchable selectors, live ledger, void; keyboard polish pending |
| 05 | Accounting and party ledgers | DONE | Domain + DB tests reconcile sale/payment/partial/opening/void |
| 06 | Editing, reversals, and audit | DONE | Edit = preserve prior version in audit, reverse active ledger effects, repost, revision++; void/reversal tested |
| 07 | Dashboard and reports | DONE | Dashboard, item activity by unit, party ledger, CSV export; PDF deferred |
| 08 | Backup, restore, and portability | IN_PROGRESS | Manual verified backup + safe restore with safety copy; automatic backup pending |
| 09 | Server and PostgreSQL synchronization | IN_PROGRESS | Axum push/pull, idempotency, conflicts, outbox, diagnostics; remote materialization + live PG verification pending (BLK-011) |
| 10 | Cross-platform release readiness | NOT_STARTED | Release workflow configured; installers unverified |
| 11 | Post-MVP enhancements | DEFERRED | Post-MVP |

## Verified this session (2026-12-26)

- `rustc 1.101.0`, `cargo 1.101.0` (latest stable via rustup).
- `cargo test --workspace`: 14 passed, 0 failed (7 domain accounting, 5 infrastructure store/backup/sync, 2 server sync/auth).
- `cargo clippy --workspace --all-targets -- -D warnings`: passed.
- `cargo fmt --all`: applied.
- `npm run build` (tsc + vite): passed. `npm test`: 2 passed. `npm run lint`: passed.
- Feature commits pushed after each feature; see CHANGE_LOG.md.

## Blockers

- BLK-009 PRD.md missing. BLK-010 Tauri Linux system libraries in sandbox. BLK-011 remote sync materialization + PostgreSQL TLS/live verification.

## Next action

1. TASK-108: verify Tauri desktop build (CI `tauri-linux` job / local libs), then `npm run tauri build` on Linux.
2. TASK-602/604: sale and payment edit workflows with reversal + repost + audit.
3. BLK-011: materialize pulled remote events into local tables with conflict UI.
