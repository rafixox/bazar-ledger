# Bazar Ledger - Backup File Format

## File

Default name: `bazar-ledger-backup-YYYY-MM-DD-HHMM.bazarledger`

The file is a zip archive containing exactly two entries:

- `database.sqlite` - a verified SQLite snapshot (VACUUM INTO) of the
  complete local database.
- `manifest.json` - format metadata:
  - `format`: `"bazar-ledger-backup"`
  - `format_version`: `1`
  - `app_version`: version that created the backup
  - `schema_version`: SQLite schema version of the snapshot
  - `created_at`: RFC 3339 timestamp
  - `counts`: parties, items, sales, payments, ledger entries
  - `database_sha256`: hex SHA-256 of `database.sqlite`

## Where backup lives

Backup and restore is a main item in the left drawer. It holds backup
to file, bring in backup file with preview and confirmation, last
backup time, and automatic daily backups. Cloud sync stays in
Settings, because it is provider-account setup with the user's own
account; the Backup page links there. Reports no longer has a backup
tab. The sign-in screen can restore a backup after preview,
confirmation, and a safety copy, but cannot export one: exporting
requires sign-in first when a login exists.

## Export

One click ("Backup to file") with an OS save dialog. The snapshot is
verified (integrity check, required tables), checksummed, written to a
temporary file in the destination folder, fsynced, and renamed into
place, so a failed export never leaves a half-written backup and never
touches the live database.

## Import

"Import backup file" with an OS open dialog, then:

1. Validate: manifest format/version, SHA-256 checksum, SQLite integrity,
   required tables, schema version not newer than the app supports, and
   manifest counts matching the database inside.
2. Preview: creation date, schema, record counts, sales total, farmer
   payable, and wholesaler outstanding, before anything changes.
3. Confirm: the operator explicitly confirms replacement.
4. Safety: a backup of the current data is saved next to the database
   before import.
5. Replace: the imported database replaces the live one, older schemas
   are migrated, and the data is immediately editable and re-backup-able.

A corrupt, modified, or newer-version file fails with a clear error and
leaves live data untouched. Import replaces; it does not merge.

## Legacy files

Plain SQLite `.db` backups from earlier versions, including the
automatic daily backups (`auto-YYYY-MM-DD.db`, 7 retained, in the app
data `backups/` folder) can be previewed and imported through the same
flow. They carry no manifest/checksum, so integrity and schema checks
still apply.

## Arot data in backups

Local backups include arot settings, kg weights, snapshots, operator
entries, khajna payouts, and their photos; preview counts include
receipt/operator/payout photos, operator entries, and khajna payouts.
Old backups migrate to schema v12: pre-arot backups get rates off/0 and
old sales at 0 kg/0 charge; v0.8.0 backups keep their rates and sales,
with commission calculation `per_product` as before. Full-sale sales
keep their one header commission snapshot in the backup. Cloud copies strip party photos, receipt/operator/
payout photos, sessions, and app users (password/recovery hashes)
before upload; local backup files keep photos and login.

## Sale drafts in backups (schema v13)

Sale drafts live in their own `sale_drafts` / `sale_draft_lines`
tables, separate from transactions and ledger entries, so a draft
never changes balances, reports, or profit until the sale is saved.
Local backup files include drafts and the preview counts them;
restoring brings them back. Cloud copies strip drafts with photos,
sessions, and login hashes: a draft is unfinished work on one
computer, not shared ledger data. Backups from before schema v13
preview with 0 drafts and migrate on import.
