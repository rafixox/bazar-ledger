# 2026-12-27 token, font, Settings tabs, shortcut removal (v0.3.0)

Owner requests: 7-day access token so login is not needed every open;
professional system font; Settings organized in tabs; remove the
Alt+1..4 drawer shortcuts that do not work for him.

## 7-day stay signed in (TASK-452)

- Login checkbox "Stay signed in for 7 days", default on; setup also
  issues a token. Fixed (not sliding) 7-day expiry from login.
- Random 32-byte token; only its SHA-256 hash, created and expiry
  times in SQLite schema v8 `auth_sessions`. Rust validates token and
  absolute expiry at startup and guards data commands; tampered or
  expired tokens are deleted and refused; clock set before issue is
  not trusted.
- Raw token: macOS Keychain / Windows Credential Manager; Linux and
  fallback use a 0600 `session.token` file in the app data folder
  (Linux kernel keyring is session-only, proved in the Xvfb journey).
  Never in UI, logs, diagnostics, CSV, or backups; sessions are
  stripped from backup snapshots and import revokes them.
- Revoked by Lock now, password change, recovery reset, and backup
  import/restore. Auto-lock only locks the screen. Settings Security
  shows "Signed in until" date and time with AM/PM. Expired login
  shows "Your 7 days are over. Log in again to continue." EN/BN.

## Professional bundled font (TASK-453)

IBM Plex Sans (English/numbers, tabular figures) plus Noto Sans
Bengali, variable woff2 subsets bundled offline in
`src/assets/fonts/` (about 184 KB) with SIL OFL 1.1 licenses. IBM
Plex has no Bengali family, so Noto Sans Bengali is the matched
pair. Type tokens at the top of `src/app/styles.css`; serif brand
font removed; no online font loading. PDF keeps its Latin font and
the known Bangla limitation (DEC-009).

## Settings tabs (TASK-454)

Wide dialog, five tabs with icons, equal control height, selected
state, arrow/Home/End keyboard: Appearance (language, theme, date
and time format with previews, app color, density, two columns),
Store profile (identity preview, name/owner/phone/address, Save
store profile), Security (auto-lock, signed-in-until, Lock now,
change password with Show/Hide, recovery note), App updates,
Keyboard shortcuts. No long scroll, no visible scrollbar.

## Shortcut removal (TASK-455)

Alt+1..4 labels, tooltips, and bindings removed from drawer, rail,
Settings, and docs. Kept and listed accurately: Ctrl+B drawer,
Esc close/restore split, Tab/Shift+Tab, Enter, arrow keys in lists
and tabs.

## Evidence

- cargo test --workspace: 62 passed. cargo clippy workspace and
  src-tauri: clean. cargo fmt applied.
- pnpm test: 21 files, 112 passed. pnpm lint, typecheck, build pass.
- Real Tauri app under Xvfb, isolated HOME, fictional store: setup,
  recovery, counter, Lock now to login with checkbox, login, close
  and reopen straight to counter (resume), Settings Appearance /
  Store / Security tabs, expired token login message. Screenshots:
  counter-light, login-light, login-expired-light, settings-light,
  settings-store-light, settings-security-light.
- Screenshot HOME deleted after capture; no personal data.

## Leftovers

- Owner Mac retest: update to v0.3.0, login once, close/reopen with
  no password, Lock now asks password, Settings tabs, new font.
- Cloud sync phases A/B/C start after this release, separate
  releases, owner provider accounts and OAuth setup required.
