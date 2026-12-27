# Store setup and login

Bazar Ledger is a standalone local app. There is no server, no online
account, and no email password reset.

## First run and upgrade

On first run, and once after upgrading from a version without a store
profile, a short setup wizard asks for:

1. Store name (required), owner/operator name, phone and address
   (optional).
2. A username and password for this computer.
3. Language, theme, and the sale date.

Existing sales data is not touched by setup. After setup, the store
name shows in the drawer and top bar, and on daily and party ledger
PDF reports with phone and address when set. Store details can be
edited later in Settings.

## How the password is stored

- The password is hashed with Argon2id and a random salt in the local
  SQLite database (schema v7, `app_users`). Plain text is never stored
  or logged.
- Rust verifies every login; the UI is never trusted. Data commands
  refuse to run while the app is locked.
- Five wrong tries lock login for 30 seconds, then longer (up to
  5 minutes). Wrong username and wrong password show the same message.
- Lock now is in the drawer. Settings can lock automatically after
  5, 15, or 30 minutes without use, or stay off.
- Change password in Settings requires the current password.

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
