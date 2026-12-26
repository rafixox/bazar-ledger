# Bazar Ledger - Task Registry

## How to use this file

- Keep task IDs stable once created.
- Use only the approved status vocabulary.
- A checked box means verified completion, not merely attempted work.
- Add dependencies, acceptance criteria, verification, and evidence for each task.
- Keep this file aligned with `PROGRESS.md` and `CURRENT_STATE.md`.

Status vocabulary: `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `IN_REVIEW`, `DONE`, `DEFERRED`.

## Phase 00 - Discovery and product decisions

- [ ] TASK-001 `NOT_STARTED` - Inspect repository, branch, and working tree.
- [ ] TASK-002 `NOT_STARTED` - Review PRD and produce product glossary.
- [ ] TASK-003 `NOT_STARTED` - Confirm payment and settlement model.
- [ ] TASK-004 `NOT_STARTED` - Confirm multi-item transaction behavior.
- [ ] TASK-005 `NOT_STARTED` - Confirm single-device MVP assumption.
- [ ] TASK-006 `NOT_STARTED` - Confirm opening balances and migration needs.
- [ ] TASK-007 `NOT_STARTED` - Confirm languages, currency, timezone, and local protection.
- [ ] TASK-008 `NOT_STARTED` - Approve desktop architecture.
- [ ] TASK-009 `NOT_STARTED` - Approve main-screen wireframe.
- [ ] TASK-010 `NOT_STARTED` - Record decisions and phase report.

## Phase 01 - Repository and desktop foundation

- [ ] TASK-101 `NOT_STARTED` - Initialize or inspect repository structure.
- [ ] TASK-102 `NOT_STARTED` - Configure Tauri desktop shell.
- [ ] TASK-103 `NOT_STARTED` - Configure Rust application/domain layer.
- [ ] TASK-104 `NOT_STARTED` - Configure TypeScript frontend.
- [ ] TASK-105 `NOT_STARTED` - Add application logging and error handling.
- [ ] TASK-106 `NOT_STARTED` - Configure formatting, linting, and tests.
- [ ] TASK-107 `NOT_STARTED` - Add developer setup documentation.
- [ ] TASK-108 `NOT_STARTED` - Verify development build and platform build strategy.

## Phase 02 - Local database foundation

- [ ] TASK-201 `NOT_STARTED` - Select and document SQLite access strategy.
- [ ] TASK-202 `NOT_STARTED` - Implement local database initialization.
- [ ] TASK-203 `NOT_STARTED` - Implement schema migration framework.
- [ ] TASK-204 `NOT_STARTED` - Define UUID and timestamp conventions.
- [ ] TASK-205 `NOT_STARTED` - Implement database transaction helpers.
- [ ] TASK-206 `NOT_STARTED` - Add backup-before-migration behavior.
- [ ] TASK-207 `NOT_STARTED` - Add database persistence and migration tests.

## Phase 03 - Master data

- [ ] TASK-301 `NOT_STARTED` - Farmer model and repository.
- [ ] TASK-302 `NOT_STARTED` - Farmer management UI.
- [ ] TASK-303 `NOT_STARTED` - Wholesaler model and repository.
- [ ] TASK-304 `NOT_STARTED` - Wholesaler management UI.
- [ ] TASK-305 `NOT_STARTED` - Item model and repository.
- [ ] TASK-306 `NOT_STARTED` - Item management UI and quick-create flow.
- [ ] TASK-307 `NOT_STARTED` - Unit and item-unit configuration.
- [ ] TASK-308 `NOT_STARTED` - Default item/unit pricing.
- [ ] TASK-309 `NOT_STARTED` - Wholesaler-specific price rules.
- [ ] TASK-310 `NOT_STARTED` - Master data validation and tests.

## Phase 04 - Transaction entry and live ledger

- [ ] TASK-401 `NOT_STARTED` - Transaction and transaction-line domain model.
- [ ] TASK-402 `NOT_STARTED` - Decimal-safe calculation service.
- [ ] TASK-403 `NOT_STARTED` - Two-panel main screen layout.
- [ ] TASK-404 `NOT_STARTED` - Farmer and wholesaler searchable selectors.
- [ ] TASK-405 `NOT_STARTED` - Item and unit selection.
- [ ] TASK-406 `NOT_STARTED` - Quantity, suggested price, and override inputs.
- [ ] TASK-407 `NOT_STARTED` - Local transaction save.
- [ ] TASK-408 `NOT_STARTED` - Live recent-transaction ledger.
- [ ] TASK-409 `NOT_STARTED` - Keyboard workflow and duplicate-submit prevention.
- [ ] TASK-410 `NOT_STARTED` - Transaction workflow tests.

## Phase 05 - Accounting and party ledgers

- [ ] TASK-501 `NOT_STARTED` - Document and implement accounting domain rules.
- [ ] TASK-502 `NOT_STARTED` - Ledger entry model and posting service.
- [ ] TASK-503 `NOT_STARTED` - Farmer payable ledger.
- [ ] TASK-504 `NOT_STARTED` - Wholesaler receivable ledger.
- [ ] TASK-505 `NOT_STARTED` - Opening balance entries.
- [ ] TASK-506 `NOT_STARTED` - Payment to farmer.
- [ ] TASK-507 `NOT_STARTED` - Receipt from wholesaler.
- [ ] TASK-508 `NOT_STARTED` - Partial/full settlement behavior.
- [ ] TASK-509 `NOT_STARTED` - Balance reconciliation tests.

## Phase 06 - Editing, reversals, and audit

- [ ] TASK-601 `NOT_STARTED` - Audit log model and service.
- [ ] TASK-602 `NOT_STARTED` - Transaction edit workflow.
- [ ] TASK-603 `NOT_STARTED` - Transaction void/reversal workflow.
- [ ] TASK-604 `NOT_STARTED` - Payment edit workflow.
- [ ] TASK-605 `NOT_STARTED` - Payment void/reversal workflow.
- [ ] TASK-606 `NOT_STARTED` - Atomic recalculation and rollback tests.
- [ ] TASK-607 `NOT_STARTED` - Revision metadata and conflict groundwork.

## Phase 07 - Dashboard and reports

- [ ] TASK-701 `NOT_STARTED` - Daily dashboard metrics.
- [ ] TASK-702 `NOT_STARTED` - Daily item activity grouped by unit.
- [ ] TASK-703 `NOT_STARTED` - Date-range transaction search.
- [ ] TASK-704 `NOT_STARTED` - Farmer and wholesaler reports.
- [ ] TASK-705 `NOT_STARTED` - Outstanding and payment reports.
- [ ] TASK-706 `NOT_STARTED` - CSV export.
- [ ] TASK-707 `NOT_STARTED` - PDF/print report if approved.
- [ ] TASK-708 `NOT_STARTED` - Report reconciliation tests.

## Phase 08 - Backup, restore, and portability

- [ ] TASK-801 `NOT_STARTED` - Manual backup.
- [ ] TASK-802 `NOT_STARTED` - Automatic backup and retention.
- [ ] TASK-803 `NOT_STARTED` - Backup verification.
- [ ] TASK-804 `NOT_STARTED` - Safe restore workflow.
- [ ] TASK-805 `NOT_STARTED` - Full data export.
- [ ] TASK-806 `NOT_STARTED` - Backup/restore integration tests.

## Phase 09 - Server and PostgreSQL synchronization

- [ ] TASK-901 `NOT_STARTED` - Rust API service foundation.
- [ ] TASK-902 `NOT_STARTED` - PostgreSQL schema and migrations.
- [ ] TASK-903 `NOT_STARTED` - Device identity and registration strategy.
- [ ] TASK-904 `NOT_STARTED` - Local sync outbox.
- [ ] TASK-905 `NOT_STARTED` - Idempotent push endpoint.
- [ ] TASK-906 `NOT_STARTED` - Pull/checkpoint endpoint.
- [ ] TASK-907 `NOT_STARTED` - Retry and backoff.
- [ ] TASK-908 `NOT_STARTED` - Conflict detection and resolution.
- [ ] TASK-909 `NOT_STARTED` - Sync status and diagnostics UI.
- [ ] TASK-910 `NOT_STARTED` - Offline/reconnect/duplicate-sync tests.

## Phase 10 - Cross-platform release readiness

- [ ] TASK-1001 `NOT_STARTED` - macOS build and installer.
- [ ] TASK-1002 `NOT_STARTED` - Windows build and installer.
- [ ] TASK-1003 `NOT_STARTED` - Linux build and package.
- [ ] TASK-1004 `NOT_STARTED` - Versioning and release notes.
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
