# Bazar Ledger - Master Implementation Plan

## Purpose

This is the top-level implementation roadmap. `PRD.md` defines what to build; this file defines the order and major dependencies. Detailed task state belongs in `TASKS.md`.

## Delivery principles

- Deliver a usable local desktop workflow before cloud synchronization.
- Prove accounting correctness before adding advanced reports.
- Keep every phase buildable and testable.
- Complete phase acceptance criteria before moving to dependent phases.
- Do not interpret roadmap order as permission to skip product decisions.

## Phase 00 - Discovery and product decisions

**Goal:** Remove ambiguity before architecture and accounting implementation.

Deliverables:
- Review PRD and create a glossary.
- Confirm payment/settlement model.
- Confirm whether one sale can contain multiple items.
- Confirm single-device MVP assumption.
- Confirm opening balance requirements.
- Confirm language and local protection expectations.
- Approve architecture and main-screen wireframes.
- Record decisions in `docs/DECISIONS.md`.

Exit criteria:
- All decisions blocking the data model or accounting model are resolved or explicitly deferred with safe assumptions.

## Phase 01 - Repository and desktop foundation

**Goal:** Establish the native desktop application and repeatable developer workflow.

Deliverables:
- Repository structure.
- Tauri desktop shell.
- Rust application/domain layer.
- TypeScript frontend.
- Build scripts and development instructions.
- Logging and error handling.
- Automated test setup.
- CI checks where appropriate.

Exit criteria:
- App launches locally as a desktop application.
- A basic cross-platform build path is documented.
- Tests and formatting checks run reproducibly.

## Phase 02 - Local database foundation

**Goal:** Make local data durable and migratable.

Deliverables:
- SQLite connection and configuration.
- Schema migrations.
- UUID strategy.
- Database transaction helpers.
- Repository/data-access layer.
- Backup-before-migration strategy.
- Database health diagnostics.

Exit criteria:
- Data survives app restart.
- Migration tests pass.
- A backup can be restored in a test environment.

## Phase 03 - Master data

**Goal:** Manage the people and products used in transactions.

Deliverables:
- Farmer create/search/edit/deactivate.
- Wholesaler create/search/edit/deactivate.
- Item create/search/edit/deactivate.
- Unit management.
- Item-unit configuration.
- Default price rules.
- Optional wholesaler-specific price rules.

Exit criteria:
- Master data CRUD works offline.
- Historical references are protected.
- Validation and duplicate warnings work.

## Phase 04 - Transaction entry and live ledger

**Goal:** Deliver the main market-counter workflow.

Deliverables:
- Two-panel main screen.
- Farmer and wholesaler selectors.
- Item and unit selectors.
- Quantity and price entry.
- Default price selection and per-transaction override.
- Decimal-safe total calculation.
- Local transaction save.
- Recent transaction ledger.
- Keyboard navigation and duplicate-submit protection.

Exit criteria:
- A sale can be entered offline with minimal actions.
- It appears immediately in the ledger.
- Closing/reopening the app preserves it.

## Phase 05 - Accounting and party ledgers

**Goal:** Make balances explainable and correct.

Deliverables:
- Accounting domain rules.
- Farmer payable ledger.
- Wholesaler receivable ledger.
- Running balances.
- Opening balance entries.
- Reconciliation checks.
- Payment records and partial settlements.

Exit criteria:
- Golden accounting test cases pass.
- Every balance can be traced to source ledger movements.
- Payment direction is explicit and validated.

## Phase 06 - Editing, reversals, and audit

**Goal:** Support safe corrections after saving.

Deliverables:
- Transaction edit workflow.
- Transaction void/reversal.
- Payment edit and reversal.
- Audit history.
- Edit reasons where required.
- Atomic financial recalculation.
- Conflict-safe revision metadata.

Exit criteria:
- Corrections preserve original history.
- Financial effects are reversed/applied exactly once.
- Failed edits roll back completely.

## Phase 07 - Dashboard and reports

**Goal:** Give the operator a useful view of daily business.

Deliverables:
- Daily turnover.
- Cash received and paid separately.
- Outstanding balances.
- Item activity grouped by unit.
- Date filters.
- Basic farmer/wholesaler/item reports.
- CSV/PDF exports as approved.

Exit criteria:
- Report totals reconcile with transaction and payment ledgers.
- Incompatible units are never combined.

## Phase 08 - Backup, restore, and data portability

**Goal:** Protect business data and enable migration.

Deliverables:
- Manual backup.
- Automatic local backup policy.
- Backup verification.
- Restore flow.
- CSV export.
- Full portable backup.
- Recovery documentation.

Exit criteria:
- Restore is tested from a real generated backup.
- Restore creates a safety copy first.
- Data integrity checks pass after restore.

## Phase 09 - Server and PostgreSQL synchronization

**Goal:** Add an online central copy without making the desktop dependent on it.

Deliverables:
- Rust API service.
- PostgreSQL schema/migrations.
- Device identity.
- Sync outbox and checkpoints.
- Push/pull APIs.
- Idempotency and retry logic.
- Conflict detection.
- Sync diagnostics.

Exit criteria:
- Offline changes sync after reconnection.
- Repeated events do not duplicate records.
- Failed sync does not block local operations.
- Conflict behavior is tested and documented.

## Phase 10 - Cross-platform release readiness

**Goal:** Package and validate the desktop application.

Deliverables:
- macOS installer.
- Windows installer.
- Linux package(s).
- Versioning and release notes.
- Upgrade/migration tests.
- Signing/notarization plan where applicable.
- Fresh install, upgrade, uninstall/reinstall tests.

Exit criteria:
- Supported platform acceptance tests pass.
- User data survives upgrades.
- Installation does not require developer tooling.

## Phase 11 - Post-MVP enhancements

Potential deliverables:
- Price fluctuation charts.
- Advanced reports.
- Role-based access.
- Multi-device simultaneous workflows.
- Receipt printing.
- Commission/market fee support if approved.
- Optional mobile app.

These are not MVP blockers unless the owner changes the product scope.

## Dependency overview

```text
Product decisions
       |
Desktop + local database
       |
Master data
       |
Transaction entry
       |
Accounting + payments
       |
Editing + audit
       |
Dashboard + reports
       |
Backup + restore
       |
API + PostgreSQL sync
       |
Cross-platform release
       |
Post-MVP enhancements
```

## Phase completion rule

A phase is complete only when:
- Deliverables are implemented.
- Acceptance criteria are verified.
- Relevant tests pass.
- Documentation is updated.
- Known issues are recorded.
- `PROGRESS.md`, `CURRENT_STATE.md`, `TASKS.md`, and `NEXT_STEPS.md` are current.
- A phase report exists under `phase-reports/`.
