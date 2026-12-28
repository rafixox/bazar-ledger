# Bazar Ledger - Testing Strategy

## 1. Testing principles

- Financial correctness is release-critical.
- Test domain rules independently of UI.
- Test offline behavior as a first-class requirement.
- Test recovery, retries, and interrupted operations.
- Never mark unexecuted tests as passed.
- Keep reproducible commands and results in task records.

## 2. Unit tests

### Pricing and transactions
- General item/unit default.
- Wholesaler-specific override.
- Manual transaction price override.
- Multiple units for one item.
- Quantity x unit price.
- Multiple transaction lines.
- Decimal rounding.
- Invalid/zero/negative inputs according to approved rules.

### Accounting
- Sale increases farmer payable.
- Sale increases wholesaler receivable.
- Wholesaler receipt reduces receivable.
- Farmer payment reduces payable.
- Partial settlement.
- Full settlement.
- Opening balances.
- Transaction edit reverses old and applies new effect.
- Void reverses exactly once.
- Payment reversal.
- Reconciliation.

## 3. Database integration tests

- Local persistence after restart.
- Foreign-key behavior.
- Atomic sale + ledger posting.
- Atomic payment + ledger posting.
- Rollback on failure.
- Migration from prior schema.
- Backup and restore.
- Corruption/invalid database handling.

## 4. Backup file tests (standalone, DEC-007)

- Export produces a verifiable `.bazarledger` file (manifest + SHA-256).
- Import round-trip: parties, items, sales, payments, and balances survive.
- Corrupt or wrong-version file fails clearly; live data untouched.
- Safety backup of current data exists before import replaces it.
- Legacy plain `.db` backups preview and import through the same flow.
- Older schema backups migrate on restore; newer schema is rejected.

## 5. Offline end-to-end tests

1. Disable internet.
2. Launch application.
3. Create farmer and wholesaler.
4. Create item, units, and price.
5. Record sale.
6. Edit sale.
7. Record partial payment.
8. View ledgers and daily report.
9. Close and reopen application.
10. Confirm all data remains.
11. Re-enable internet.
12. Sync.
13. Retry the same event where possible.
14. Confirm no duplicate records or financial effects.

## 6. Desktop platform tests

On each supported OS, test:
- Fresh installation.
- Launch.
- Data directory.
- Keyboard navigation.
- Font rendering.
- Backup/restore.
- Upgrade.
- Uninstall/reinstall behavior.
- Application permissions.
- Installer integrity.

## 7. Performance tests

Measure:
- Startup time.
- Local save latency.
- Ledger refresh latency.
- Search with large local datasets.
- Report generation.
- UI responsiveness during sync.

Use the targets in `PRD.md` as goals and record actual results on documented test hardware.

## 8. Release gate

Do not release with:
- Any known critical financial calculation defect.
- Data loss or unrecoverable migration issue.
- Duplicate sync financial effects.
- Silent financial overwrite.
- Core workflow requiring internet.
- Failed backup/restore validation.
- Unverified platform installer.

## Session 3 coverage (2026-12-26)

- `crates/infrastructure/tests/upgrade_fresh_install.rs`: schema v1, v2
  (with sync tables), and v3 databases with business data migrate to the
  current schema with pre-migration backups and preserved balances and
  audit; failed migration stays recoverable; newer-schema databases are
  refused untouched; fresh install creates directories and database,
  seeds units, and round-trips backup to reinstall to import.
- `crates/infrastructure/tests/enrollment.rs`: normalization, codes,
  exact-duplicate blocking, same-name and similar-name warnings, inactive
  reactivation, merge reconciliation and audit, backup duplicate counts.
- `crates/infrastructure/tests/pdf_reports.rs`: A4 pages, embedded IBM
  Plex Sans and Noto Sans Bengali with ToUnicode, reconciled totals,
  empty states, multi-page pagination. Rendered sample pages are
  inspected visually before release (docs/PDF_LAYOUT.md).
- Frontend: first-run defaults, stored Bangla/dark, divider keyboard
  resize and persistence, maximize/restore with form preserved, drawer
  collapse/persistence/navigation, enrollment duplicate flows.
- Manual per-OS install smoke steps are in `docs/RELEASE_CHECKLIST.md`;
  CI cannot prove the installed-app experience on real machines.
