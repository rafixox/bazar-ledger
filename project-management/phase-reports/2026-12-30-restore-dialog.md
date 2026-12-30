# Restore preview dialog (v0.8.3, TASK-474)

Owner Mac screenshot 2026-12-30: backup file details expanded inline
below Sign in and Create account, long counts pushing the import
action below the fold. "show on proper dialog".

## Change
- Shared BackupRestoreDialog replaces the inline BackupPreviewCard
  rendering: modal backdrop, role dialog, aria-modal, title Restore
  backup, filename, created, app version, data version, sale dates,
  store, login warning, compact record-count grid, money summary
  (current vs after in drawer, after only on login), replace warning,
  understood checkbox with validation, exact primary Restore this
  backup (এই ব্যাকআপ রিস্টোর করুন) beside Cancel.
- Used by login Restore backup, Backup drawer import, automatic
  backup restore. Cloud download preview in SyncSettings converted
  to the same dialog pattern with replace warning.
- Escape and backdrop cancel (not while busy), Tab trapped, focus
  returns to opener, head/actions fixed, body scrolls inside only,
  no visible scrollbar, max 4px radius, 800x550 Extra large fits.
- Login Restore button stays in place; page behind never moves or
  grows; Cancel returns to clean login.
- Audit: remaining preview/confirmation surfaces already live in
  dialogs (duplicate warning in enrollment dialog, merge confirm in
  master dialog, ConfirmDialog/InputDialog/ReasonDialog elsewhere).
  Search/filter inputs and New sale counter stay inline by rule.
- AGENTS.md records the dialog rule.

## Evidence
- Screenshots (fictional dummy data, real components):
  docs/screenshots/restore-dialog-login-english.png,
  restore-dialog-login-bangla-dark.png,
  restore-dialog-small-extra.png,
  restore-dialog-backup-drawer.png. Harness deleted after capture.
- Tests: AuthGate dialog open/login unchanged/Cancel/Escape/restore
  confirm; BackupRestore dialog Escape cancel + confirm restores;
  Reports preview dialog labels/checkbox gate. pnpm 183 passed,
  lint/typecheck/build green. Cargo fmt/clippy/test 102 passed.

## Same-release row centering

Same release row-wise centering: ledger date, farmer, wholesaler,
item/commission, total, Saved, and actions center vertically as one
row even when multi-line items make it tall; actions stay one
horizontal group in a fixed-width column, never a tall vertical
stack. Item commission facts (kg, commission, farmer net, khajna,
wholesaler total) group as wrapped facts. Shared root also centers
payments, master, profile, reports due, expense, and samity rows.
Narrow ledger panels stack with labels via container query.
Screenshots: docs/screenshots/ledger-rows-centered*.png,
payments-profile-rows-centered.png, ledger-rows-small-extra.png.


## Commission judgment

Commission judgment (same release): Bangladesh arot practice uses
both. Per product is the recommended default because rates often
differ by item and farmer and every line stays transparent
(quantity, kg, price, total, rate, source, commission, farmer net).
Full sale stays in Settings for markets that negotiate one simple
rate for the whole sale: faster at the counter, but item rates are
ignored and line detail is less transparent, so it is never the
default. The counter itself carries no mode selector and no manual
commission fields; mode is a Settings decision, manual amount lives
in a quiet Adjust commission dialog with required reason and audit.
Summary shows Gross, Commission (mode once), Farmer net, Khajna,
Wholesaler total, Total kg once. Historical sales keep their
snapshot mode; editing a sale cannot move it to another mode.
Screenshots: docs/screenshots/commission-sale-clean.png,
commission-adjust-dialog.png, commission-settings-per-default.png,
commission-sale-bangla-small-extra.png.

