# 2026-12-28 edit dialog, QR disconnect, outlines, Backup drawer

Owner feedback: edit profile in a dialog; closing a QR session must
disconnect the mobile UI and ask for a rescan; remove unnecessary
outlines; move Backup and restore to the left panel, add backup on
the sign-in screen, check the database for login ID/password, open
instantly with a create-login prompt when none exists.

Shipped in v0.7.2:

- Edit details opens a modal dialog (photo, Phone camera, name,
  phone, village/address, inline validation, Cancel beside Save
  changes, dirty discard confirmation, Escape, focus trap, sticky
  footer, internal scroll). Profile advance/payable amount has right
  padding and no longer clips.
- Wireless session close (desktop close/accept/remove/timeout or
  phone Close session) invalidates the token immediately. Phone page
  polls every 800 ms, clears preview, shows Session closed and asks
  to scan the QR again. Upload after close returns 410. Desktop shows
  connected and phone-disconnected states; Start again issues a new QR.
- Segmented controls have one container border, no option outlines or
  dividers, selected filled, hover wash, inset focus. Tabs and toggle
  chips lost their outline walls.
- Backup and restore is a main left-drawer item (export, restore
  preview/confirmation, last backup, automatic backups, cloud sync
  link to Settings). Reports backup tab removed. Sign-in screen can
  restore after preview/confirmation/safety copy, without showing
  current totals; export requires sign-in first.
- No login in the database: app opens instantly, no wizard,
  dismissible create-login prompt, Settings Security creates the
  login later, store profile optional. Existing login: sign-in and
  7-day token unchanged. Restored backup with login asks for that
  login; without login opens instantly with the prompt.

Screenshots: docs/screenshots/profile-edit-dialog.png,
profile-edit-dialog-small-bn.png, profile-segmented-balance.png,
backup-drawer.png, signin-restore.png, fresh-create-login-prompt.png,
settings-create-login.png, wireless-phone-closed.png.
