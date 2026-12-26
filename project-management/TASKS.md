# Bazar Ledger - Task Registry

## How to use this file

- Keep task IDs stable once created.
- Use only the approved status vocabulary.
- A checked box means verified completion, not merely attempted work.
- Add dependencies, acceptance criteria, verification, and evidence for each task.
- Keep this file aligned with `PROGRESS.md` and `CURRENT_STATE.md`.

Status vocabulary: `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `IN_REVIEW`, `DONE`, `DEFERRED`.

## Phase 00 - Discovery and product decisions

- [x] TASK-001 `DONE` - Inspect repository, branch, and working tree.
- [ ] TASK-002 `BLOCKED` - Review PRD and produce product glossary.
- [x] TASK-003 `DONE` - Confirm payment and settlement model.
- [x] TASK-004 `DONE` - Confirm multi-item transaction behavior.
- [x] TASK-005 `DONE` - Confirm single-device MVP assumption.
- [x] TASK-006 `DONE` - Confirm opening balances and migration needs.
- [x] TASK-007 `DONE` - Confirm languages, currency, timezone, and local protection.
- [x] TASK-008 `DONE` - Approve desktop architecture.
- [x] TASK-009 `DONE` - Approve main-screen wireframe.
- [x] TASK-010 `DONE` - Record decisions and phase report.

## Phase 01 - Repository and desktop foundation

- [x] TASK-101 `DONE` - Initialize or inspect repository structure.
- [x] TASK-102 `DONE` - Configure Tauri desktop shell.
- [x] TASK-103 `DONE` - Configure Rust application/domain layer.
- [x] TASK-104 `DONE` - Configure TypeScript frontend.
- [x] TASK-105 `DONE` - Add application logging and error handling.
- [x] TASK-106 `DONE` - Configure formatting, linting, and tests.
- [x] TASK-107 `DONE` - Add developer setup documentation.
- [ ] TASK-108 `IN_PROGRESS` - Verify development build and platform build strategy.

## Phase 02 - Local database foundation

- [x] TASK-201 `DONE` - Select and document SQLite access strategy.
- [x] TASK-202 `DONE` - Implement local database initialization.
- [x] TASK-203 `DONE` - Implement schema migration framework.
- [x] TASK-204 `DONE` - Define UUID and timestamp conventions.
- [x] TASK-205 `DONE` - Implement database transaction helpers.
- [x] TASK-206 `DONE` - Add backup-before-migration behavior.
- [x] TASK-207 `DONE` - Add database persistence and migration tests.

## Phase 03 - Master data

- [x] TASK-301 `DONE` - Farmer model and repository.
- [x] TASK-302 `DONE` - Farmer management UI.
- [x] TASK-303 `DONE` - Wholesaler model and repository.
- [x] TASK-304 `DONE` - Wholesaler management UI.
- [x] TASK-305 `DONE` - Item model and repository.
- [ ] TASK-306 `IN_PROGRESS` - Item management UI and quick-create flow.
- [ ] TASK-307 `IN_PROGRESS` - Unit and item-unit configuration.
- [x] TASK-308 `DONE` - Default item/unit pricing.
- [x] TASK-309 `DONE` - Wholesaler-specific price rules.
- [x] TASK-310 `DONE` - Master data validation and tests.

## Phase 04 - Transaction entry and live ledger

- [x] TASK-401 `DONE` - Transaction and transaction-line domain model.
- [x] TASK-402 `DONE` - Decimal-safe calculation service.
- [x] TASK-403 `DONE` - Two-panel main screen layout.
- [x] TASK-404 `DONE` - Farmer and wholesaler searchable selectors.
- [x] TASK-405 `DONE` - Item and unit selection.
- [x] TASK-406 `DONE` - Quantity, suggested price, and override inputs.
- [x] TASK-407 `DONE` - Local transaction save.
- [x] TASK-408 `DONE` - Live recent-transaction ledger.
- [ ] TASK-409 `IN_PROGRESS` - Keyboard workflow and duplicate-submit prevention.
- [x] TASK-410 `DONE` - Transaction workflow tests.

## Phase 05 - Accounting and party ledgers

- [x] TASK-501 `DONE` - Document and implement accounting domain rules.
- [x] TASK-502 `DONE` - Ledger entry model and posting service.
- [x] TASK-503 `DONE` - Farmer payable ledger.
- [x] TASK-504 `DONE` - Wholesaler receivable ledger.
- [x] TASK-505 `DONE` - Opening balance entries.
- [x] TASK-506 `DONE` - Payment to farmer.
- [x] TASK-507 `DONE` - Receipt from wholesaler.
- [x] TASK-508 `DONE` - Partial/full settlement behavior.
- [x] TASK-509 `DONE` - Balance reconciliation tests.

## Phase 06 - Editing, reversals, and audit

- [x] TASK-601 `DONE` - Audit log model and service.
- [ ] TASK-602 `NOT_STARTED` - Transaction edit workflow.
- [x] TASK-603 `DONE` - Transaction void/reversal workflow.
- [ ] TASK-604 `NOT_STARTED` - Payment edit workflow.
- [x] TASK-605 `DONE` - Payment void/reversal workflow.
- [ ] TASK-606 `IN_PROGRESS` - Atomic recalculation and rollback tests.
- [x] TASK-607 `DONE` - Revision metadata and conflict groundwork.

## Phase 07 - Dashboard and reports

- [x] TASK-701 `DONE` - Daily dashboard metrics.
- [x] TASK-702 `DONE` - Daily item activity grouped by unit.
- [x] TASK-703 `DONE` - Date-range transaction search.
- [x] TASK-704 `DONE` - Farmer and wholesaler reports.
- [x] TASK-705 `DONE` - Outstanding and payment reports.
- [x] TASK-706 `DONE` - CSV export.
- [ ] TASK-707 `DEFERRED` - PDF/print report if approved.
- [x] TASK-708 `DONE` - Report reconciliation tests.

## Phase 08 - Backup, restore, and portability

- [x] TASK-801 `DONE` - Manual backup.
- [ ] TASK-802 `IN_PROGRESS` - Automatic backup and retention.
- [x] TASK-803 `DONE` - Backup verification.
- [x] TASK-804 `DONE` - Safe restore workflow.
- [x] TASK-805 `DONE` - Full data export.
- [x] TASK-806 `DONE` - Backup/restore integration tests.

## Phase 09 - Server and PostgreSQL synchronization

- [x] TASK-901 `DONE` - Rust API service foundation.
- [x] TASK-902 `DONE` - PostgreSQL schema and migrations.
- [ ] TASK-903 `IN_PROGRESS` - Device identity and registration strategy.
- [x] TASK-904 `DONE` - Local sync outbox.
- [x] TASK-905 `DONE` - Idempotent push endpoint.
- [x] TASK-906 `DONE` - Pull/checkpoint endpoint.
- [x] TASK-907 `DONE` - Retry and backoff.
- [x] TASK-908 `DONE` - Conflict detection and resolution.
- [x] TASK-909 `DONE` - Sync status and diagnostics UI.
- [ ] TASK-910 `IN_PROGRESS` - Offline/reconnect/duplicate-sync tests.

## Phase 10 - Cross-platform release readiness

- [ ] TASK-1001 `NOT_STARTED` - macOS build and installer.
- [ ] TASK-1002 `NOT_STARTED` - Windows build and installer.
- [ ] TASK-1003 `NOT_STARTED` - Linux build and package.
- [ ] TASK-1004 `IN_PROGRESS` - Versioning and release notes.
- [ ] TASK-1005 `NOT_STARTED` - Upgrade and migration tests.
- [ ] TASK-1006 `NOT_STARTED` - Fresh install and uninstall/reinstall tests.
- [ ] TASK-1007 `NOT_STARTED` - Release acceptance report.

## Task detail template

For each substantial task, add or link a detail section:

```markdown
### TASK-XXX - Task title
- Status:
- Owner/agent:
- Dependencies:
- Objective:
- Files/modules:
- Acceptance criteria:
  - [ ] ...
- Verification commands:
- Actual results:
- Evidence/commit:
- Notes:
```


## Session evidence (2026-12-26)

- Commits pushed to `rafixox/bazar-ledger` (created private, made public 2026-12-26 after secret scan): `c9d9d5f` docs, `aa2882e` scaffold, `5e324e3` domain, `acda020` application/contracts, `a698e28` SQLite/backup/outbox, `eaf785d` Axum/PostgreSQL sync server, `c060995` Tauri commands + dark/light UI, `bdf462f` CI.
- Rust: `rustc 1.101.0 (4fe83d837 2026-12-22)`, `cargo 1.101.0`.
- `cargo test --workspace`: 14 tests passed (7 domain, 5 infrastructure, 2 server), 0 failed.
- `cargo clippy --workspace --all-targets -- -D warnings`: passed.
- `npm run build`, `npm test` (2 passed), `npm run lint`: passed.
- CI run 51912125785: rust, frontend, tauri-linux, and postgres-sync (live PostgreSQL) jobs all passed.
- Remaining known gaps: PRD.md missing (BLK-009), sale/payment edit workflows (TASK-602/604), automatic backup (TASK-802), remote sync events are recorded/conflict-checked locally but not yet materialized into local business tables (BLK-011), PostgreSQL live check only in CI, macOS/Windows installers unverified.
