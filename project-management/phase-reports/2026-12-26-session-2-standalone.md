# Session 2 report — standalone pivot, backup file, custom controls (2026-12-26)

## Owner decisions applied

1. **Standalone app (DEC-007):** no server, no hosted database, no sync.
   Local SQLite in the installed Tauri app is the only store; portability is
   the `.bazarledger` backup file (export → keep file → import → edit →
   re-backup). BLK-011 closed out-of-scope.
2. **Custom controls:** no native/browser/OS dropdowns, date/time pickers,
   checkboxes, or search components anywhere; hand-built design-system
   components in `src/shared/ui/`.

## Commits pushed (main, public `rafixox/bazar-ledger`)

- `25d68d7` feat: materialize pulled sync events into local ledger —
  transactional materialization, idempotent re-apply, checkpoint after
  apply, conflict recording, two-device/duplicate/conflict/checkpoint tests.
  **Superseded by DEC-007; history only.** Server hardening (per-device
  hashed tokens, TLS Postgres) was implemented and tested locally, then
  discarded uncommitted per DEC-007.
- `6857904` refactor: standalone local app without server sync — deleted
  `apps/server`, `crates/contracts`, sync client; schema v3 drops sync
  tables preserving business data (migration test); PostgreSQL CI job removed.
- `80ecc95` fix: clippy warnings after sync removal. CI 51914336544 success.
- `4925a48` feat: self-contained backup file export/import — manifest +
  SHA-256, atomic write, validated preview, safety backup before replace,
  legacy `.db` support, OS file dialogs, diagnostics without sync.
  CI 51914683071 success.
- `dbc7daf` feat: custom design-system pickers — SearchableSelect,
  DatePicker, TimePicker, Checkbox, SearchInput; all 14 native selects and
  3 date inputs replaced; item/unit edit UI; Alt+1..4 shortcuts.
  CI 51914953822 success.
- `024f3ee` ci: verify desktop installers on manual release runs.
  CI 51914969455 success.
- `9b39d4c` fix: Windows/macOS app icons (full icon set incl. `icon.ico`,
  `icon.icns`); also carried staged `docs/API_SPECIFICATION.md` deletion.
  CI 51915923224 success.
- `11f1fbe` fix: wrap long diagnostics values inside the panel.
- Docs/PM/screenshots commit: standalone README/docs, refreshed screenshots,
  PM evidence (this report).

## Verification actually run

- `cargo fmt --all --check` — passed.
- `cargo clippy --workspace --all-targets -- -D warnings` — passed.
- `cargo test --workspace` — **16 passed** (7 domain, 9 infrastructure:
  backup round-trip export→import, re-export after import, corrupt-file
  preview/import failure with live data untouched, non-backup rejection,
  safety backup existence, legacy `.db` import, schema-v3 migration
  preserving data, accounting/edit/void reconciliation).
- `npm run lint` — passed. `npm test` — **11 passed** (2 i18n, 9 controls:
  filtering, keyboard search-select, arrows/Escape, date math/Bangla
  format, date keyboard select, PageDown month nav, time parse/format,
  time segment change, checkbox click/Space). `npm run build` — passed.
- Grep proof: no `<select`, `type="date"|"time"|"checkbox"|"search"` in
  `src/`; no server URL/token/pending-sync text in UI/README/docs
  (DECISIONS/CHANGE_LOG history excepted).
- Screenshots: 5 refreshed from the real Tauri app under Xvfb at 1366×768
  with fictional sample data (temporary demo patch reverted before commit;
  verified absent by grep). Counter + Reports + Bangla-dark visually checked:
  custom pickers, Backup & import panel, no sync UI. A diagnostics overflow
  found in the Reports shot was fixed (`11f1fbe`) and re-shot.

## Installer verification (TASK-108)

- Release workflow `workflow_dispatch` builds `npm run tauri build` on
  ubuntu/macos(universal)/windows and uploads installer artifacts
  (`if-no-files-found: error`); tag pushes still draft a GitHub release.
- Run 51914971464: Linux success, macOS success (artifacts
  `bazar-ledger-ubuntu-latest` 134,265,010 bytes,
  `bazar-ledger-macos-latest` 9,598,215 bytes), Windows failure —
  `icons/icon.ico not found` in tauri-build. Fixed in `9b39d4c`.
- Run 51915926982 (after icon fix): **all three jobs success** — artifacts
  `bazar-ledger-ubuntu-latest` 134,307,433 bytes,
  `bazar-ledger-macos-latest` 9,674,674 bytes,
  `bazar-ledger-windows-latest` 8,028,094 bytes. TASK-108/1001/1002/1003
  verified at build level.
- Installers are unsigned; Gatekeeper/SmartScreen warnings expected.
  Fresh-install/upgrade smoke tests on real machines remain TASK-1005/1006.

## Blockers / next

- BLK-009 PRD.md still missing — owner to share; do not fabricate.
- BLK-001..008 open with interim approaches. PDF deferred (TASK-707).
- Exact next task: BLK-009 reconciliation when PRD arrives; otherwise
  TASK-1005 upgrade/migration tests.
