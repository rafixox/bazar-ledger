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

## DEC-007 - Standalone local app, no server (2026-12-26)

Owner decision superseding the docs-pack sync/server assumption: Bazar Ledger
is a standalone installed desktop app. No hosted database, no sync server, no
PostgreSQL/Axum hosting, no server URL or token anywhere in the product. Local
SQLite in the app data directory is the only data store. Portability is
file-based: the operator exports a self-contained backup file, keeps it, and
imports it whenever needed, then edits and re-backs-up. The Axum/PostgreSQL
sync server, sync contracts/client, and sync outbox were removed; schema v3
drops the sync tables while preserving all business data. BLK-011 (server
sync/TLS/device credentials) is closed as out of scope, not a blocker.

## DEC-XXX - Title
- Status:
- Date:
- Context:
- Decision:
- Alternatives:
- Consequences:
- Owner approval:
- Related tasks:

## DEC-008 - Enrollment, duplicate prevention, and merge (2026-12-26)

Farmers and wholesalers enroll separately with minimal information and get
permanent codes (F-0001, W-0001, never reused). Names and phone numbers are
normalized (Bangla and English, +880/880/0 forms) for duplicate checks.
Exact duplicates are blocked in the service and by database unique indexes.
Similar names, same-name, and same-phone matches warn and need explicit
confirmation plus distinguishing information. A duplicate can be merged
into the primary party atomically with audit records; the duplicate is
deactivated, never hard-deleted. Backup import stays replace-only and
reports duplicate groups in the preview instead of silently merging.

## DEC-009 - PDF reports use a Latin font for now (2026-12-26)

Superseded 2026-12-28 by DEC-013 below. The Latin-only PDF rendered
Bangla names as "?" and read as a plain text dump; the owner rejected it
as low effort and asked for a professional layout with deep research.

## DEC-013 - Professional A4 PDFs with shaped Bangla (2026-12-28)

Daily summary and party ledger PDFs (the profile button prints the party
ledger) share one A4 layout system: store header with the hand-drawn
logo, summary band, tables with repeating headers, reconciliation
totals, signature lines on party statements, and Page X of Y footers.
Krilla writes the PDF with subset embedded IBM Plex Sans and Noto Sans
Bengali (OFL, offline); text is split into single-script runs and shaped
so Bengali conjuncts and vowel signs render correctly, with ToUnicode
maps for selectable text. Documents follow the app language and the
user date and time format preferences. Research and layout rules are in
docs/PDF_LAYOUT.md.

## DEC-010 - Hand-made identity, no AI look (2026-12-26)

The logo is the Bengali letter ব reduced to three strokes (superseded
2026-12-30 by the approved violet mark; earlier balance scale over an open ledger book,
`docs/branding/`), interface icons are one hand-drawn SVG set
(`src/shared/ui/icons.tsx`), and there are no emojis or stock/AI images in
the app. Copy is plain and concrete, without em dashes in user-facing
text. The counter and ledger panels resize and maximize, navigation and
settings live in a collapsible left drawer, and the interface stays
minimal enough for a first-day operator and fast enough for a pro.

## DEC-011 - Maximum 4px corner radius (2026-12-26)

Owner rule: no component in the interface uses a border radius above
4px. Radius tokens are `--radius-sm: 2px` and `--radius: 4px` in
`src/app/styles.css`; every surface uses a token, pills became 4px
chips, and the status mark is 2px instead of a circle. A guard test
(`src/app/styles.test.ts`) fails on any larger or percentage radius.
Sharp corners suit a paper ledger and keep the app from looking like a
soft rounded template.

## DEC-012 - pnpm is the frontend package manager (2026-12-26)

Owner rule: use pnpm, never npm, for this project. `package.json` pins
`packageManager: pnpm@10.15.0`, dependencies are locked in
`pnpm-lock.yaml`, and CI, the release workflow, Tauri before-dev and
before-build commands, README, and docs all use pnpm. Install with
`pnpm install --frozen-lockfile`.

## DEC-013: Package name is com.bazarledger.app (owner decision, 2026-12-26)

Sebastian explicitly chose `com.bazarledger.app` as the package name
for all platforms. Tauri warns that an identifier ending in `.app` is
not recommended on macOS because it can conflict with the app bundle
extension. The owner decision stands despite the warning. Nobody
changes this identifier again without Sebastian.

Consequence: the app data folder follows the identifier. Data created
by the short-lived `com.rafixox.bazarledger` test build (v0.2.0) does
not appear in builds with `com.bazarledger.app`. Move data by exporting
a `.bazarledger` backup file from the old build and importing it in
the new build, or start fresh for testing. The in-app updater
signature does not depend on the identifier, but macOS treats a
changed bundle identifier as a different app, so the first move to
this identifier needs one manual install. Updates after that work
inside the app as normal.
