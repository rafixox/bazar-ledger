# Bazar Ledger - Architecture

## 1. Product shape (DEC-007)

Bazar Ledger is a standalone installed desktop application for macOS,
Windows, and Linux. There is no server, no hosted database, no browser
app, and no online registration. The operator installs the app, uses it
offline at the market counter, and owns their data as a file they can
back up, keep, import, edit, and re-back-up.

## 2. Stack

| Layer | Technology |
|---|---|
| Desktop shell | Tauri 2 |
| Domain + application | Rust (latest stable), pure accounting core |
| Frontend | React + TypeScript, feature-sliced, custom controls |
| Local database | SQLite (WAL, synchronous=FULL, foreign keys) |
| Portability | `.bazarledger` backup file (see `docs/BACKUP_FORMAT.md`) |

## 3. Boundaries

- `crates/domain` - pure accounting rules, decimal-safe money/quantity,
  no IO. Sale, payment, opening-balance, edit, and void ledger effects
  are computed here exactly once.
- `crates/application` - use cases and the `Store` port; validates input
  before persistence.
- `crates/infrastructure` - SQLite schema/migrations, atomic business
  write + ledger + audit transactions, backup file export/import,
  automatic daily backup with retention.
- `src-tauri` - typed Tauri commands and OS file dialogs for backup,
  import, and CSV export. No business logic.
- `src/` - React UI. Custom searchable dropdown, calendar date picker,
  time picker, checkbox, and search components in `src/shared/ui/`;
  native browser/OS dropdowns, date/time pickers, checkboxes, and search
  components are not used anywhere.

## 4. Data integrity

- Stable UUIDs, revision metadata, historical item/unit/price snapshots.
- Decimal-safe money only; never binary floating point for money.
- Posted financial records are voided/reversed, never hard-deleted;
  edits preserve the prior version in the audit log.
- Business write, ledger entries, and audit record commit atomically.
- Schema migrations run with a backup taken first; schema v3 removed the
  former sync tables while preserving all business data.

## 5. Backup and import

See `docs/BACKUP_FORMAT.md`. Export is one click to a self-contained,
checksummed file. Import validates before touching live data, previews
the contents, saves a safety backup of current data, then replaces
atomically. Import is replace-only; there is no merge.

## 6. Observability

Development progress lives in `project-management/`. In the app, Reports /
Backup & import shows local database health, data-file location, schema
and app version, and last backup time. Diagnostics never include
sensitive business data by default.
