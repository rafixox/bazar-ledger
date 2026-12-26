# Next Steps - Agent Handoff

## Mandatory reading

1. `PRD.md` (still missing - BLK-009; ask owner, do not fabricate)
2. `AGENTS.md`
3. `project-management/CURRENT_STATE.md`
4. `project-management/PROGRESS.md`
5. `project-management/TASKS.md`
6. `project-management/BLOCKERS.md`
7. `docs/ARCHITECTURE.md`, `docs/ACCOUNTING_RULES.md`, `docs/DECISIONS.md`,
   `docs/BACKUP_FORMAT.md`

## Product shape (do not regress)

Standalone local desktop app (DEC-007): no server, no hosted DB, no sync, no
server URL/token anywhere. Local SQLite is the only store; portability is the
`.bazarledger` backup file. Custom design-system controls only — no native
dropdown/date/time/checkbox/search components (OS file dialogs are fine).

## Startup checklist

- [ ] `git status --short --branch` and `git log --oneline -5`
- [ ] `cargo test --workspace` and `npm run build`
- [ ] Check CI status on `rafixox/bazar-ledger`

## Next task

**BLK-009 reconciliation when the owner shares PRD.md** — compare interim
assumptions (DEC-006, BLK-001..008) against the PRD and record changes.
Until then, in order:

1. TASK-1005: upgrade/migration tests (install older schema DB, open with
   current build, data preserved; backup-before-migration verified).
2. TASK-1006: fresh install + uninstall/reinstall smoke test per platform
   (needs real macOS/Windows machines or CI artifacts run manually).
3. TASK-707: PDF/print reports — only if owner approves scope.
4. Code signing for installers (macOS notarization, Windows certificate)
   before public distribution; currently unsigned.

## Handoff requirements

Before stopping, update PROGRESS, CURRENT_STATE, TASKS, NEXT_STEPS, BLOCKERS,
CHANGE_LOG, and the relevant phase report. Never claim completion without evidence.
