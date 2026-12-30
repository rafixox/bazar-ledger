# Store setup and login

Bazar Ledger is a standalone local app. There is no server, no online
account, and no email password reset.

## First run and upgrade

Login first (owner, 2026-12-29; split screen approved 2026-12-30):
startup always opens on the full-window sign-in screen, brand panel
42% and form 58%, subject only to the 7-day session token below. Sign
in is the one primary button. Create account is a clear button under
it. With no account, it opens one short form: store name, username,
password, confirm. Owner, phone, and address are added later in
Settings, Store profile. Existing data with no login is never reset
or touched: creating the account keeps every sale, party, and balance
as it is. With an account already present, Create account only
explains that the account exists. It never overwrites the account or
data.

Language and theme follow the saved or system setting; there are no
language or theme chips on sign-in, only one small বাংলা / English
link. The current version and Check for updates are on the sign-in
screen. The check is quiet and automatic when enabled, an available
update shows Update now / Later, and install and relaunch happen only
after the user chooses them. Updating never blocks sign-in.

The sign-in screen also has Restore backup: preview, understood
confirmation, and a safety copy before replacement. Current data
totals are not shown before sign-in. Exporting a backup is not
available on the sign-in screen; sign in first, then use Backup and
restore in the left drawer. If the restored backup has a login, the
app asks for that login; if it has none, the app stays on sign-in
and asks to create an account first, with the restored data intact.

## How the password is stored

- The password is hashed with Argon2id and a random salt in the local
  SQLite database (schema v7, `app_users`; sessions schema v8). Plain text is never stored
  or logged.
- Rust verifies every login; the UI is never trusted. Data commands
  refuse to run while the app is locked.
- Five wrong tries lock login for 30 seconds, then longer (up to
  5 minutes). Wrong username and wrong password show the same message.
- Lock now is in the drawer. Settings can lock automatically after
  5, 15, or 30 minutes without use, or stay off.
- Change password in Settings requires the current password.

## Stay signed in for 7 days

Signing in, and creating the first login, issues a random access token
valid for a fixed 7 days automatically. There is no toggle on the
sign-in screen. It is not sliding: using the app does not extend it.
Opening the app within those 7 days goes straight to the counter;
after expiry the login screen says the 7 days are over and asks for
the password again. On a shared computer, use Lock now or auto-lock.

- Only the token's SHA-256 hash, creation time, and expiry are stored
  in SQLite (schema v8, `auth_sessions`). Rust validates the token and
  its absolute expiry on every start; a tampered or expired token is
  deleted and refused. A system clock set far before the token was
  issued is not trusted.
- The raw token lives in OS secure storage (macOS Keychain, Windows
  Credential Manager). On Linux it is kept in a `session.token` file
  in the app data folder readable only by the owner (0600), because
  the Linux kernel keyring is session-only. The same protected file is
  the fallback if OS secure storage is unavailable. It never appears in the UI, logs,
  diagnostics, CSV, or backup files: sessions are stripped from every
  backup snapshot, and importing a backup revokes sessions and asks
  for that backup's login.
- Revoked immediately by: Lock now (drawer or Settings), changing the
  password, and resetting the password with the recovery code.
  Settings shows "Signed in until" with the date and time.
- Auto-lock only locks the screen while the app is open; it does not
  revoke the token, so reopening the app within the 7 days resumes
  the session. Use Lock now when the password must be required again.

## Recovery code

Setup shows a one-time recovery code once. Only its Argon2id hash is
stored. Keep the code on paper or in a safe place.

Forgot password on the login screen accepts the username, the
recovery code, and a new password. A new recovery code is shown after
a successful reset and the old code stops working.

There is no backdoor. Without the password or the recovery code, the
login cannot be reset from inside the app. Restoring a backup file
made before the password was forgotten brings back that backup's
store and login (the import preview warns about this), with that
backup's data.

## Backup and diagnostics

Store profile and the password/recovery hashes travel inside the
`.bazarledger` backup file so login still works after import on
another computer. The import preview shows the store name and warns
that login will change; after import the app locks and asks for that
backup's login. Diagnostics and logs never contain the password or
its hash. CSV export contains sales only.
