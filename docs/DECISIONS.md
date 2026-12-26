# Bazar Ledger - Architecture and Product Decision Register

Record every material product, accounting, architecture, security, and delivery decision here.

## Decision status

- `PROPOSED`
- `APPROVED`
- `REJECTED`
- `SUPERSEDED`

## DEC-001 - Local and central database strategy

- Status: PROPOSED
- Date: Initial PRD
- Context: The product needs offline desktop use and a central PostgreSQL server.
- Proposal: SQLite as local operational database; PostgreSQL as central synchronized database.
- Alternatives: PostgreSQL service bundled/installed on each desktop.
- Consequences: Simpler installation and offline operation; requires schema parity and sync logic.
- Owner approval:
- Related tasks:

## DEC-002 - Desktop framework

- Status: PROPOSED
- Context: Native-installable desktop application with Rust.
- Proposal: Tauri 2 + Rust + TypeScript/React.
- Alternatives: Other Rust desktop frameworks.
- Consequences: Packaged desktop app using system webview; installer and platform testing required.
- Owner approval:
- Related tasks:

## DEC-003 - Accounting settlement model

- Status: PROPOSED
- Context: The operator records farmer sales to wholesalers and tracks amounts paid/owed.
- Proposal: Sale creates farmer payable and wholesaler receivable; farmer payments and wholesaler receipts are independent events.
- Owner confirmation required: Whether the operator physically holds/settles the money or only records direct settlement.
- Consequences: May affect cashbook and settlement features.
- Owner approval:
- Related tasks:

## DEC-004 - Transaction line structure

- Status: PROPOSED
- Context: Operator may record one item quickly, but a sale may potentially include multiple vegetables.
- Proposal: Transaction header with one or more transaction lines; UI can begin with a single line.
- Owner approval:
- Related tasks:

## DEC-005 - MVP device count

- Status: PROPOSED
- Context: Offline-first local workflow; future central sync.
- Proposal: Validate single-device MVP first; design IDs/revisions for future multi-device support.
- Owner approval:
- Related tasks:

## DEC-006 - Interim assumptions while PRD.md is missing (BLK-009)
- Status: APPROVED (interim, owner instructed to start work without asking permission for routine choices)
- Date: 2026-12-26
- Context: PRD.md was not in the uploaded pack; several product questions in BLOCKERS.md remain open.
- Decision: Separate farmer payment and wholesaler receipt events with no automatic settlement or operator cash-custody assumption; transaction header plus one or more lines (quick entry starts with one line); single-device MVP validated first with UUIDs/revisions/outbox designed for future sync; opening balances as explicit ledger entries; no online registration, optional local PIN later; Bangla + English localization architecture; commission/fees excluded from MVP; receipt printing deferred. Dark, light, and system UI themes are required.
- Alternatives: Wait for the PRD before writing code.
- Consequences: If the PRD overrides any assumption, record a superseding decision and adjust.
- Owner approval: Sebastian, 2026-12-26 (start working, do not ask permission)
- Related tasks: TASK-003..TASK-008, TASK-101

## New decision template

## DEC-XXX - Title
- Status:
- Date:
- Context:
- Decision:
- Alternatives:
- Consequences:
- Owner approval:
- Related tasks:
