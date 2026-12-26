# Project Progress

Last updated: 2026-12-26 (full QA session)
Timezone: Asia/Dhaka

## Overall status

- Current phase: standalone local app complete for MVP scope; Phase 10 release readiness
- Current task: BLK-009 PRD reconciliation (waiting on owner); full QA session done (TASK-1201), report in phase-reports/2026-12-26-qa-session.md; cargo 49 tests, npm 36 tests
- Overall status: `IN_PROGRESS`
- Repository: public `rafixox/bazar-ledger`, branch `main`
- Product shape: **standalone, no server** (DEC-007). Backup-file portability.

## Phase summary

| Phase | Name | Status | Evidence |
|---|---|---|---|
| 00 | Discovery and product decisions | IN_PROGRESS | Interim decisions DEC-006; PRD missing BLK-009 |
| 01 | Repository and desktop foundation | DONE | Tauri 2 + React/TS + Rust workspace; installer workflow verified per platform (TASK-108) |
| 02 | Local database foundation | DONE | SQLite schema v3, WAL/FULL, FKs, backup-before-migration, migration tests |
| 03 | Master data | DONE | Parties/items/units/price rules + item/unit edit UI (`dbc7daf`) |
| 04 | Transaction entry and live ledger | DONE | Two-panel counter, multi-line sale, custom searchable pickers, Alt+1..4, duplicate-submit guard |
| 05 | Accounting and party ledgers | DONE | Domain + DB tests reconcile sale/payment/partial/opening/void |
| 06 | Editing, reversals, and audit | DONE | Edit = preserve prior version, reverse ledger effects, repost, revision++ |
| 07 | Dashboard and reports | DONE | Dashboard, item activity by unit, party ledger, CSV export; PDF deferred TASK-707 |
| 08 | Backup, restore, and portability | DONE | `.bazarledger` export/import with manifest+SHA-256, preview, safety backup; auto daily backup (7) |
| 09 | Server synchronization | DEFERRED (out of scope) | DEC-007: owner removed server; sync code deleted `6857904`, BLK-011 closed |
| 10 | Cross-platform release readiness | IN_PROGRESS | Release workflow builds Linux/macOS/Windows installers; unsigned; upgrade/install tests pending |
| 11 | Post-MVP enhancements | DEFERRED | Post-MVP |

## Verified session 2 (2026-12-26)

- Commits: `25d68d7` sync materialization (history, superseded by DEC-007),
  `6857904` standalone pivot (server/contracts/sync removed, schema v3),
  `80ecc95` clippy fix, `4925a48` backup-file export/import,
  `dbc7daf` custom design-system controls + item/unit edit,
  `024f3ee` installer verification workflow, `9b39d4c` Windows/macOS icons,
  `11f1fbe` diagnostics wrap fix. Docs/PM/screenshots commit follows.
- Server hardening (per-device credentials/TLS) was implemented locally then
  discarded uncommitted per DEC-007; it is not product scope.
- `cargo fmt --all --check`, clippy `-D warnings`: passed.
- `cargo test --workspace`: 16 passed (7 domain, 9 infrastructure).
- `npm run lint`, `npm test` (11 passed), `npm run build`: passed.
- Grep: no native controls in `src/`; no server URL/token/pending-sync UI.
- CI green: runs 51914336544, 51914683071, 51914953822, 51914969455, 51915923224.
- Release dispatch 51914971464: Linux + macOS built, Windows failed
  (missing icon.ico) → fixed `9b39d4c`; re-dispatch 51915926982:
  **all three installer jobs success** with artifacts. TASK-108 DONE.
- Screenshots refreshed from real Tauri app (Xvfb, fictional data, demo patch reverted).

## Blockers

- BLK-009 PRD.md missing (owner action). BLK-001..008 open interim decisions.
- BLK-010 resolved. BLK-011 resolved out-of-scope (DEC-007).

## Session 3 (2026-12-26)

- Upgrade/fresh-install automated tests, enrollment with duplicate
  prevention and merge (schema v4), PDF reports, signing-ready release
  workflow, resizable panels, hand-drawn logo/icons/plain copy, left
  drawer. Commits `eb79b63`..`3ab586e`, all pushed.
- Cargo 31 tests, npm 24 tests, clippy/lint/typecheck/build passed.
  Release dispatch 51917961196 success on all three platforms unsigned.
- Details: `phase-reports/2026-12-26-session-3.md`.

## 2026-12-26 radius rule and party profiles

- DEC-011/TASK-411 DONE: max 4px corner radius everywhere, tokens
  `--radius-sm: 2px` / `--radius: 4px`, guard test. Commit `4abe466`.
- TASK-412 DONE: farmer and wholesaler profile pages, all sections with
  empty states, Rust `party_profile` totals (voided excluded), date
  range, search, load more, in-place actions, name-click entry points.
- Cargo 32 tests, npm 28 tests, fmt/clippy/lint/typecheck/build passed.
  Screenshots: counter-light, farmer-profile, wholesaler-profile,
  farmer-profile-empty (fictional data, real Tauri app under Xvfb).

## Next action

1. BLK-009: reconcile when owner shares PRD.md.
2. BLK-012: owner adds signing secrets, then verify signed installers.
3. TASK-1005/1006 manual smoke on real macOS/Windows machines.

## 2026-12-26 khata brand identity

- TASK-413 / DEC-012 DONE: professional color system and typography as
  a brand trait. Khata paper light theme, ink at night dark theme,
  bottle green drawer with marigold active item, farmer payable paddy
  green, wholesaler receivable brick, money in bottle green, money out
  brick, due turmeric, paid stamp green, voided muted with label,
  fountain pen ink focus in light and marigold focus in dark.
- Fonts bundled locally under SIL OFL 1.1 with license files: Hind
  Siliguri interface (Bangla and English), Fraunces and Noto Serif
  Bengali display, IBM Plex Mono tabular figures. No web fonts.
- Logo mark kept, recolored; all platform icons, favicon, in-app mark
  regenerated. PDF reports get a bottle green header band and marigold
  rule. docs/BRAND.md records palette, roles, typography, measured
  WCAG AA contrast, and do and do not rules. Guard test bans the old
  generic palette.
- All screenshots refreshed (counter light, dark, Bangla dark,
  collapsed, ledger maximized, enrollment, payments, reports, farmer
  and wholesaler profiles, empty profile) from the real Tauri app
  under Xvfb with fictional data. Temporary screenshot view patch
  reverted and grep verified absent; seed data stayed in a temp home.
- Verification: cargo fmt and clippy clean, cargo test 49 passed,
  src-tauri cargo check passed, npm lint, typecheck, test 39 passed,
  build passed. Grep: no native controls, no em dashes in UI copy,
  radius at most 4px.
