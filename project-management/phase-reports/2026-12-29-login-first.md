# 2026-12-29 login first, create account

Owner confirmed login first, reversing the v0.7.2 instant entry.
v0.7.5.

- Startup always opens on the clean sign-in screen (logo, store name,
  username, password, one primary Sign in, quiet Restore backup,
  language and theme only). No wizard, no instant entry, no prompt.
- No account yet: "No account yet? Create account" quiet line.
  Sign in with no account explains plainly to create one first.
- Create account is one short form: store name, username, password,
  confirm, show/hide, BN/EN validation under fields, exact primary
  label, Back. Owner/phone/address later in Settings. Recovery code
  shown once, then enters the app.
- Existing account: Create account hidden; token, Lock now,
  auto-lock, wrong-password rate limit, and recovery unchanged.
- Existing data with no login: sign-in screen, Create account keeps
  every party, sale, and balance untouched (Rust test). No reset.
- Restore backup from sign-in stays quiet with preview/confirmation/
  safety copy; export still needs sign-in. Restored backup with a
  login asks for that login; with no login it stays on sign-in to
  create an account, restored data intact.
- Removed: instant-entry prompt, Settings create-login component,
  wizard steps CSS, dead prompt styles. Rust: startup locked unless
  a valid 7-day token resumes an existing account; data commands
  refuse while locked, including fresh/no-account databases.
- Screenshots: docs/screenshots/login-first-fresh.png,
  login-first-create-account.png, login-first-bangla-dark.png,
  login-first-create-bangla-dark.png, login-first-small-extra.png
  (800x550 extra-large text, primary visible, card scrolls inside).
- Verification: cargo 86, Tauri 5, pnpm 158, lint, typecheck, build,
  fmt, clippy. Owner Mac fresh-install retest pending.
