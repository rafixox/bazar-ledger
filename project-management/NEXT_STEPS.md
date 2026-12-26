# Next Steps - Agent Handoff

## Mandatory reading

1. `PRD.md` (still missing - BLK-009; ask owner, do not fabricate)
2. `AGENTS.md`
3. `project-management/CURRENT_STATE.md`
4. `project-management/PROGRESS.md`
5. `project-management/TASKS.md`
6. `project-management/BLOCKERS.md`
7. `docs/ARCHITECTURE.md`, `docs/ACCOUNTING_RULES.md`, `docs/DECISIONS.md`

## Startup checklist

- [ ] `git status --short --branch` and `git log --oneline -5`
- [ ] `cargo test --workspace` and `npm run build`
- [ ] Check CI status on `rafixox/bazar-ledger`

## Next task

**TASK-108 - Verify development build and platform build strategy.**

- Confirm CI `tauri-linux` and `postgres-sync` jobs pass on the latest push.
- With Tauri system libraries installed, run `cargo check --manifest-path src-tauri/Cargo.toml`,
  then `npm run tauri build` on Linux and record the artifact.
- Record macOS/Windows installer status honestly (release workflow exists, unverified).

## Then

1. TASK-602/604: sale/payment edit = preserve prior version, reverse ledger effects,
   repost corrected record, audit with reason, enqueue sync events, all atomic + tests.
2. BLK-011: materialize pulled remote events into local tables; conflict resolution UI;
   PostgreSQL TLS configuration for the server.
3. TASK-802 automatic backup with retention; item/unit edit + deactivate UI.
4. Phase 10: tagged release via `.github/workflows/release.yml`, installer smoke tests.

## Handoff requirements

Before stopping, update PROGRESS, CURRENT_STATE, TASKS, NEXT_STEPS, BLOCKERS,
CHANGE_LOG, and the relevant phase report. Never claim completion without evidence.
