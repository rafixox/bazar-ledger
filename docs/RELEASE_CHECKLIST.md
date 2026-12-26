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
