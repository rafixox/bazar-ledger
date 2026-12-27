# Login screen, store setup wizard, store identity (2026-12-27)

Owner request: login screen with proper authentication, setup wizard
for store name with minimal info shown in the app bar. Standalone
local app, no server or online account.

## Auth design and recovery decision

- Schema v7 adds `store_profile` (one row) and `app_users`.
- Password and recovery code are hashed with Argon2id and a random
  salt (`argon2` crate). Plain text is never stored or logged.
- Rust verifies login; Tauri data commands refuse to run while locked
  (`require_unlocked`). Session starts locked on every launch.
- Five wrong tries lock login for 30 seconds, doubling to a 5 minute
  cap. Wrong username and wrong password show the same plain message.
- Recovery: setup shows a one-time recovery code once
  (`XXXX-XXXX-XXXX-XXXX`); only its hash is stored. Forgot password
  takes username + recovery code + new password and rotates the code.
  No email reset, no backdoor. Restoring an older backup brings back
  that backup's store and login; the import preview warns and the app
  locks after import/restore. Documented in `docs/AUTH_SETUP.md`.
- Lock now in the drawer. Auto-lock Off/5/15/30 minutes in Settings,
  reset by pointer/key activity. Change password requires the current
  password.

## Wizard and store identity

- Three steps, one task at a time, EN/BN: Store (name required,
  owner, optional phone/address), Login (username, password with
  show/hide and strength hint, confirm), Language and look (custom
  language/theme dropdowns, custom date picker). Progress chips,
  Back/Continue at one control height, inline validation, max 4px
  radius, no visible scrollbar, old UI default.
- Existing installs: wizard appears once, sales data untouched.
- Store name in drawer header with operator name, compact in the top
  bar, logo-only rail with store-name tooltip, Reports header area,
  and daily/party PDF headers with phone/address when set. Settings
  edits the store profile with the same Rust validation.
- Backup preview shows the store in the backup and warns when login
  will change. Diagnostics/logs/CSV never contain password or hash.

## Also fixed while screenshotting

- Auth card centers in the window (fixed inset shell).
- Portal dropdown popover stretched to viewport width in dialogs
  (`min-width: 100%` on a fixed element); now `min-width: 0`, width
  comes from the trigger. Guard assertion in styles.test.ts.

## Evidence

- `cargo clippy --workspace --all-targets -- -D warnings`: clean.
- `cargo test --workspace`: 60 passed (56 before + 4 new auth tests:
  setup/login/change/recovery, rate limit, hash not in diagnostics,
  backup keeps login, validation).
- Tauri crate `cargo check` and debug build: pass.
- `pnpm lint`, `pnpm typecheck`, `pnpm build`: pass.
- `pnpm test`: 109 passed (106 before + AuthGate wizard/login tests).
- Real Tauri app under Xvfb, isolated HOME, fictional store
  "Rahim Traders": setup steps, recovery code, counter with store
  name, Reports, Settings store/password/auto-lock, lock, login,
  wrong password, Bangla dark login, burgundy dark login, 900x600
  login. Screenshots in `docs/screenshots/` (setup-*, login-*,
  recovery-code-light, counter-store-light, reports-store-light,
  settings-store-light). Temporary screenshot harness removed and
  verified absent; screenshot HOME deleted.

## Leftovers

- Owner Mac retest: update in-app to v0.2.9, setup wizard once, save
  recovery code, lock/login, store name in drawer/top bar.
- BLK-009 PRD missing, BLK-012 OS signing certificates, manual
  Mac/Windows smoke IN_REVIEW. PDF Bangla names still render as "?"
  with in-document note (DEC-009).
