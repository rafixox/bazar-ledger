# Blockers and Owner Decisions

Use this file for decisions or issues that prevent safe progress. Keep each item open until it is answered, resolved, or explicitly deferred.

Status: `OPEN`, `IN_PROGRESS`, `RESOLVED`, `DEFERRED`.

## Product decisions

### BLK-001 - Payment and settlement model
- Status: OPEN
- Question: Does the operator receive money from wholesalers and pay farmers, or do the parties settle directly while the operator only records it?
- Why it matters: Determines cash movement, payment screens, and whether the system tracks operator cash-in-hand.
- Safe interim approach: Keep farmer payments and wholesaler receipts as separate explicit events. Do not assume automatic settlement.
- Branch note 2026-12-30: feature/arot-profit implements configurable commission/khajna defaults off/0 with cited research (docs/AROT_PROFIT_PLAN.md); exact rate/payer/recipient remain owner decisions, PR IN_REVIEW, not merged.
- Branch note 2026-12-28: Day close shows recorded received and paid only. It does not claim cash in hand.
- Owner answer:
- Decision reference:

### BLK-002 - Multiple items per transaction
- Status: OPEN
- Question: Can a single sale entry include several vegetables, or should each item be saved as a separate transaction?
- Why it matters: Affects transaction UI and data model.
- Safe interim approach: Use transaction + transaction-line model; quick entry may initially add one line.
- Owner answer:
- Decision reference:

### BLK-003 - Multiple desktop devices
- Status: OPEN
- Question: Will more than one computer record transactions for the same shop/market at the same time?
- Why it matters: Determines device setup, synchronization conflicts, and concurrent editing scope.
- Safe interim approach: Standalone single-device app (DEC-007); stable UUIDs keep backup files portable between computers. No sync.
- Owner answer:
- Decision reference:

### BLK-004 - Opening balances
- Status: OPEN
- Question: Must existing farmer and wholesaler balances be entered when the software is first installed?
- Why it matters: Needed for accurate account balances from launch day.
- Safe interim approach: Support explicit opening balance ledger entries.
- Owner answer:
- Decision reference:

### BLK-005 - Local application protection
- Status: OPEN
- Question: Should the app open immediately, or require a local PIN/password?
- Why it matters: Affects onboarding and local access control.
- Safe interim approach: No online registration; local protection can be optional.
- Owner answer:
- Decision reference:

### BLK-006 - Language
- Status: OPEN
- Question: Should launch support Bangla only or Bangla and English?
- Why it matters: Affects UI strings, fonts, reports, and testing.
- Safe interim approach: Keep localization architecture; confirm launch languages.
- Owner answer:
- Decision reference:

### BLK-007 - Market commission or fees
- Status: OPEN
- Question: Does the operator deduct commission, rent, weighing charges, or another fee from each sale?
- Why it matters: Changes accounting and settlement calculations.
- Safe interim approach: Exclude fees from MVP until the business rule is defined.
- Branch note 2026-12-28: Research confirms commission and charges matter, but rate, payer, base, and rounding vary. Decision-ready design is in phase-reports/2026-12-28-senior-pm-improvements.md. No commission is posted on the branch.
- Owner answer:
- Decision reference:

### BLK-008 - Receipt printing
- Status: OPEN
- Question: Is a printed or shareable transaction receipt required in the first release?
- Why it matters: Affects printer support and layout.
- Safe interim approach: Defer to P1 unless required for daily operation.
- Branch note 2026-12-28: Copyable sale, payment, balance, and day-summary text is built on the branch. Printed receipt still needs paper, printer, and Bangla rendering decision.
- Owner answer:
- Decision reference:

### BLK-009 - PRD.md missing from uploaded documentation pack
- Status: OPEN
- Description: The uploaded zip contained 19 Markdown docs (AGENTS.md, docs/, project-management/) but no PRD.md. The pack README says the pack complements PRD.md and it should be copied to the repository root.
- Impact: Product scope/acceptance criteria cannot be verified against the PRD; interim assumptions from docs/DECISIONS.md are used and may be overridden when the PRD arrives.
- Evidence: File listing of Bazar_Ledger_Project_Docs on 2026-12-26; no PRD.md present.
- Required owner action: Share PRD.md so it can be added to the repository root.
- Resolution and date:

## Technical blockers

Add technical blockers with:
- ID
- Status
- Description
- Impact
- Evidence/logs
- Attempted solutions
- Required owner action, if any
- Resolution and date

## Rule

Do not use this file as a general idea backlog. Feature ideas belong in the PRD or roadmap. Only genuine unresolved decisions and blockers belong here.


### BLK-010 - Tauri native build libraries missing in sandbox
- Status: RESOLVED
- Description: `cargo check` in `src-tauri` fails in this sandbox: `gdk-3.0` and `webkit2gtk-4.1` pkg-config packages not found.
- Impact: Desktop binary cannot be compiled/run here until libraries are installed; frontend build, Rust workspace tests, and CI `tauri-linux` job cover verification.
- Evidence: cargo check output 2026-12-26 (gdk-sys build failure).
- Attempted solutions: apt install of libwebkit2gtk-4.1-dev etc. started; CI installs the same packages.
- Required owner action: None; verify on a machine with Tauri prerequisites for macOS/Windows installers.
- Resolution and date: Resolved 2026-12-26 - apt installed libwebkit2gtk-4.1-dev/libgtk-3-dev (gtk 3.24.41, webkit2gtk 2.52.6) and CI tauri-linux job passed (run 51912125785). macOS/Windows installers remain Phase 10 work.

### BLK-011 - Remote sync materialization and PostgreSQL live/TLS verification
- Status: RESOLVED (out of scope, DEC-007: standalone local app, no server)
- Description: Pulled remote events are recorded in `sync_inbox` and stale revisions become conflicts, but events are not yet applied into local business tables. The Axum server's PostgreSQL store passed the CI postgres-sync job against a live PostgreSQL 17 service container (run 51912125785), but has not run against a production PostgreSQL; the Postgres connection currently uses NoTls, so TLS must be configured before production use. Bearer token auth exists; per-device credentials are not yet issued.
- Impact: Single-device MVP is the supported mode; multi-device sync is not yet safe to enable for financial records.
- Evidence: `crates/infrastructure/src/sync.rs` apply_remote_event; `apps/server/src/lib.rs` PgSyncStore.
- Required owner action: None.
- Resolution and date: Resolved 2026-12-26 out-of-scope by DEC-007 (owner: standalone app, no server). Sync code removed in `6857904`; schema v3 dropped sync tables preserving data.

### BLK-012 - Code signing certificates not yet provided

- Status: open, owner action.
- The release workflow is signing-ready and env-gated
  (`docs/CODE_SIGNING.md`): macOS signing and notarization activate when
  `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`,
  `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, and
  `APPLE_TEAM_ID` secrets exist; Windows signing activates with
  `WINDOWS_CERTIFICATE` and `WINDOWS_CERTIFICATE_PASSWORD`.
- Signing itself needs the owner's paid Apple Developer account with a
  Developer ID Application certificate and a Windows code-signing
  certificate. Until then installers build unsigned (proved by release
  dispatch run 51917961196, all three platforms success) and macOS
  Gatekeeper / Windows SmartScreen warnings are expected.
