# Bazar Ledger

A standalone, offline desktop app for a market counter: farmers sell to
wholesalers through an operator, and daily transaction entry, party
management, payments/receipts, ledgers, and reports all work on the
computer where the app is installed.

**No server. No hosted database. No browser. No online registration.**
All data lives in a local SQLite database inside the app. When you want a
copy, click **Backup to file** and keep the `.bazarledger` file wherever
you like. Whenever you want, **Import backup file** brings that data back
into the app so you can keep editing, then back up again.

## Screenshots

Sample data shown for illustration; no real customer data. All dropdowns,
date pickers, and checkboxes are custom design-system controls — no native
browser/OS components.

### Counter — light theme

![Bazar Ledger counter in light theme](docs/screenshots/counter-light.png)

### Counter — dark theme

![Bazar Ledger counter in dark theme](docs/screenshots/counter-dark.png)

### Payments and receipts

![Bazar Ledger payments and receipts](docs/screenshots/payments-light.png)

### Reports / Backup & import

![Bazar Ledger reports, backup and import](docs/screenshots/reports-light.png)

### Counter — Bangla, dark theme

![Bazar Ledger counter in Bangla with dark theme](docs/screenshots/counter-bangla-dark.png)

## Backup file format

`bazar-ledger-backup-YYYY-MM-DD-HHMM.bazarledger` is a self-contained file
(a zip archive) containing:

- `database.sqlite` — a verified SQLite snapshot of all data
- `manifest.json` — app version, schema version, creation time, record
  counts, and the SHA-256 checksum of the database

Import validates the manifest, checksum, database integrity, and schema
version before touching current data, shows a preview (date, counts,
balances), and saves a safety backup of the current data before replacing
it. A corrupt or newer-version file fails clearly and leaves live data
untouched. Older plain `.db` backups (including the automatic daily
backups kept in the app data folder, 7 retained) can also be imported.
CSV export of sales is available from Reports.

## Features

- Master data: farmers, wholesalers, items, units, price rules with
  wholesaler-specific > general default > manual precedence
- Multi-line sale entry with searchable custom pickers and live ledger
- Farmer payments and wholesaler receipts as separate events, partial
  settlement, opening balances, party ledgers with running balance
- Audited edit (prior version preserved, ledger reversed and reposted) and
  void/reversal — posted financial records are never hard-deleted
- Decimal-safe money everywhere; historical item/unit/price snapshots
- Dashboard, item activity grouped by unit, CSV export
- Backup to file / import backup file, automatic daily local backup
- Dark, light, and system themes; Bangla and English UI
- Custom searchable dropdown, calendar date picker, time picker, and
  checkbox components — keyboard-first, accessible, no native controls

## Stack

- Tauri 2 desktop shell (macOS, Windows, Linux)
- Rust domain and application layer (latest stable Rust)
- TypeScript + React frontend
- SQLite local database (the only data store)

## Status

`PRD.md` was not included in the uploaded documentation pack; that is
recorded as BLK-009 in `project-management/BLOCKERS.md`, with safe interim
assumptions in `docs/DECISIONS.md` (DEC-006). No PRD has been fabricated.
The standalone/no-server direction is DEC-007. Development observability
lives in `project-management/`; the app shows local database health,
schema/app version, data-file location, and last backup in
Reports / Backup & import.

## Development

Prerequisites: latest stable Rust (rustup), Node.js 24, and the Tauri 2
system prerequisites for your OS.

```sh
npm install
npm run build          # frontend typecheck + build
npm test               # frontend component tests
cargo test --workspace # Rust domain and database tests
cargo clippy --workspace --all-targets -- -D warnings
npm run tauri dev      # desktop app (requires Tauri system libraries)
npm run tauri build    # installers for your OS
```

### Architecture

- `crates/domain` - pure accounting rules, decimal-safe money/quantity, no IO
- `crates/application` - use cases and the `Store` port
- `crates/infrastructure` - SQLite, migrations, backup file export/import
- `src-tauri` - Tauri 2 desktop shell, typed commands, file dialogs
- `src/` - feature-sliced React + TypeScript UI, custom controls in
  `src/shared/ui/`

## Documentation

- `AGENTS.md` - permanent rules for coding agents on this repository
- `docs/ARCHITECTURE.md`, `docs/ACCOUNTING_RULES.md`,
  `docs/DATABASE_SCHEMA.md`, `docs/UI_UX_GUIDELINES.md`,
  `docs/OBSERVABILITY.md`, `docs/TESTING_STRATEGY.md`,
  `docs/DECISIONS.md`, `docs/RELEASE_CHECKLIST.md`
- `project-management/` - master plan, progress, tasks, current state,
  next steps, blockers, change log, phase reports
