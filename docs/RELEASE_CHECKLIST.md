# Bazar Ledger - Release Checklist

## Product readiness

- [ ] P0 PRD acceptance criteria completed.
- [ ] Owner-approved product decisions recorded.
- [ ] No unresolved critical/high defects.
- [ ] Bangla/English text verified as applicable.
- [ ] Main transaction workflow usability-tested.

## Financial correctness

- [ ] Sale calculations verified.
- [ ] Farmer payable verified.
- [ ] Wholesaler receivable verified.
- [ ] Partial/full payments verified.
- [ ] Transaction edit/reversal verified.
- [ ] Payment edit/reversal verified.
- [ ] Reports reconcile with ledger movements.
- [ ] Unit quantities are not incorrectly combined.

## Offline and data safety

- [ ] Core workflows tested without internet.
- [ ] Local data persists after restart.
- [ ] Backup file export/import round-trip verified.
- [ ] Corrupt backup import leaves live data untouched.
- [ ] Safety backup exists before import replaces data.
- [ ] Backup succeeds.
- [ ] Restore succeeds from generated backup.
- [ ] Migration recovery tested.

## Platform packaging

- [ ] macOS installer tested.
- [ ] Windows installer tested.
- [ ] Linux package tested.
- [ ] Fresh install tested.
- [ ] Upgrade tested.
- [ ] User data preserved during upgrade.
- [ ] Uninstall/reinstall behavior documented.
- [ ] Signing/notarization status documented where applicable.

## Documentation and handoff

- [ ] README setup instructions current.
- [ ] PRD current.
- [ ] Architecture docs current.
- [ ] Database docs current.
- [ ] Known issues documented.
- [ ] CHANGELOG updated.
- [ ] Progress tracker current.
- [ ] Release notes prepared.
- [ ] Build artifacts and checksums recorded.

## Fresh-install / upgrade smoke test (TASK-1005/1006)

Automated coverage (CI): schema v1/v2/v3 databases with business data migrate
to the current schema with a pre-migration backup and preserved balances/audit
(`crates/infrastructure/tests/upgrade_fresh_install.rs`); a failed migration
leaves the original schema/data recoverable; a newer-schema database is
refused untouched; a fresh app-data directory creates the database, seeded
units, and a backup → reinstall → import round-trip preserves totals.
Frontend first-run defaults (system theme, English, counter view, empty
states) and stored Bangla/dark preferences are covered in
`src/app/App.test.tsx` and `src/shared/theme/theme.test.ts`.

CI cannot prove the installed-app experience. Before a public release, run
this manually on a real machine per OS and record OS version + installer
artifact + result:

### macOS
- [ ] Install the universal `.dmg` on a clean user account; first launch
      creates `~/Library/Application Support/com.rafixox.bazarledger/`.
- [ ] Enroll a farmer and wholesaler, record a sale and payment, quit,
      relaunch, balances unchanged.
- [ ] Backup to file, delete the app-data folder, relaunch (fresh state),
      import the backup, balances restored.
- [ ] Install the next version over the old one; data preserved.
- [ ] Uninstall (remove app); note whether app data remains and that the
      backup file still imports after reinstall.

### Windows
- [ ] Install the `.msi`/NSIS setup on a clean user account; first launch
      creates `%APPDATA%\com.rafixox.bazarledger\`.
- [ ] Same enroll → sale → payment → relaunch checks as macOS.
- [ ] Backup → remove app data → import round-trip.
- [ ] Upgrade install over the previous version; data preserved.
- [ ] Uninstall via Settings; document remaining data and reinstall import.

### Linux
- [ ] Install the `.deb` (or run the AppImage) on a clean user account;
      first launch creates `~/.local/share/com.rafixox.bazarledger/`.
- [ ] Same enroll → sale → payment → relaunch checks as macOS.
- [ ] Backup → remove app data → import round-trip.
- [ ] Upgrade the package; data preserved.
- [ ] Remove the package; document remaining data and reinstall import.

Signing status and setup: see `docs/CODE_SIGNING.md` (BLK-012).
