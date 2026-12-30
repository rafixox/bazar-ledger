# Stale displayed version fix (v0.8.2)

Date: 2026-12-30
Task: TASK-473

## Owner report

Mac screenshot `image-aac2af5a.png`: Settings -> App updates said
"You have the latest version (v0.6.0)" while the installed app had
the Arot tab and commission calculation from v0.8.1, and v0.8.1 was
Latest on GitHub. Owner asked: "why showing this latest".

Plain answer: the installed app was new. Only the displayed version
label was stale. The update check itself compared against the real
Tauri app version.

## Root cause

Version sources disagreed at v0.8.1:

- `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`:
  0.8.1.
- `crates/domain`, `crates/application`, `crates/infrastructure`:
  0.6.0, left behind since the multi-device release.
- Frontend diagnostics fallbacks were hardcoded 0.2.3 (drawer) and
  0.3.0 (Settings).

Audit of every `env!("CARGO_PKG_VERSION")`:

| Place | Crate | Before |
| --- | --- | --- |
| Diagnostics `app_version` (drawer, App health, Settings label) | infrastructure | stale 0.6.0 |
| Backup manifest `app_version` | infrastructure | stale 0.6.0 |
| PDF default `app_version` | infrastructure | stale 0.6.0 |
| Daily and party PDF options | desktop | real version |
| Cloud sync manifest | desktop | real version |

Login version uses Tauri `getVersion()`, and Settings update
availability uses the updater plugin `currentVersion`; both already
showed/compared the real installed version.

## Fix

- Root `Cargo.toml` `[workspace.package]` now carries the version;
  domain, application, and infrastructure use
  `version.workspace = true`, so their `CARGO_PKG_VERSION` is the
  app version by construction.
- `package.json`, `src-tauri/tauri.conf.json`, and
  `src-tauri/Cargo.toml` bumped to the same 0.8.2; lockfiles updated
  for own packages only.
- Vite defines `__APP_VERSION__` from `package.json`;
  `src/shared/appVersion.ts` exports it; drawer and Settings
  fallbacks use it instead of hardcoded stale strings.
- Guard test `src/app/version.test.ts` (3 tests) fails if package,
  Tauri config, desktop crate, workspace, or frontend versions
  differ, if a workspace crate regains a literal version, or if a
  hardcoded diagnostics fallback returns.
- `docs/UPDATER.md` and `HOW_TO_RUN_LOCAL.md` name every version
  source and the guard test in the release steps.
- README current version 0.8.2.

Old backup manifests already written with `app_version: 0.6.0` are
historical metadata and are not rewritten; new backups carry the
real version.

## Verification

- `cargo metadata`: bazar-domain, bazar-application, and
  bazar-infrastructure all 0.8.2; desktop bazar-ledger 0.8.2.
- `cargo fmt --all --check` pass.
- `cargo clippy --workspace --all-targets -- -D warnings` pass.
- `cargo test --workspace`: 102 passed.
- `pnpm lint` pass.
- `pnpm test`: 180 passed, including the 3 version guard tests.
- `pnpm build` pass.
- `cargo check --manifest-path src-tauri/Cargo.toml` pass
  (pre-existing unused `keyring` dependency warning only).
- Screenshot `docs/screenshots/settings-app-updates-v082.png` from
  the real Settings dialog and UpdateSettings component under Xvfb:
  App updates selected, "You have the latest version (v0.8.2)".
  Temporary screenshot harness removed and verified absent;
  `src/main.tsx` restored.

## Owner retest

Update in-app to v0.8.2, open Settings -> App updates, confirm it
shows v0.8.2; check drawer status and Reports/App health version.
Existing login and data stay.
