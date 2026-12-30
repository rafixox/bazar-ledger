# In-app updates

Bazar Ledger can check for a newer version and install it from inside
the app. It never updates silently. The user always chooses.

## How it works for the user

- On start, the app quietly checks once if "Check automatically on
  start" is on in the left drawer settings. It can be turned off.
- "Check for updates" in the drawer settings checks any time.
- If a newer version exists, the drawer shows the new version, the
  current version, and the release notes. Nothing pops up over a sale.
- "Update now" downloads with progress, verifies the signature, and
  installs. "Later" dismisses it. "Skip this version" stops offering
  that version on automatic checks; a manual check still shows it.
- After install, the app asks before restarting. "Later" keeps using
  the old version until the user restarts the app themselves.
- If the check fails, for example with no internet, the app says so
  plainly and offers "Try again". Automatic checks fail quietly.
- Updates never touch the database or backup files. They only replace
  the app program.

## Where updates come from

The app reads one file:

`https://github.com/rafixox/bazar-ledger/releases/latest/download/latest.json`

That file is published with each GitHub release. It lists the version,
notes, and for each platform (Linux, macOS, Windows) the download URL
and the signature of the update bundle. The official Tauri updater
plugin does the check, download, signature verification, and install.
The process plugin restarts the app after the user agrees.

Version comparison is built into the plugin: only a version newer than
the installed one is offered. Downgrades are not offered.

## Signing

Every update bundle is signed with the Tauri updater keypair. The
public key is in `src-tauri/tauri.conf.json` under `plugins.updater`.
The app refuses any bundle whose signature does not match that key.
This check cannot be turned off.

The private key and its password live only in GitHub Actions secrets
named `TAURI_SIGNING_PRIVATE_KEY` and
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. They are never committed to this
repository, never printed in logs, and never shared in chat or docs.

Key custody rules:

- Keep an offline backup of the private key and password outside
  GitHub, for example in a password manager.
- If the private key is lost, installed copies can never accept
  another in-app update. Users would have to install a new version by
  hand, and that new version would need a new keypair.
- If the private key leaks, anyone could sign a fake update. Rotate
  by shipping a version with a new public key installed by hand first.

This updater signature is separate from operating system code signing
(Apple Developer ID and Windows certificate, BLK-012 in
`docs/CODE_SIGNING.md`). Until those certificates exist, the first
manual install may show a Gatekeeper or SmartScreen warning. In-app
updates are still signature-checked by the updater key.

## Publishing a release

1. Bump the same version in `package.json`,
   `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, and the root
   `Cargo.toml` `[workspace.package]` version. The domain, application,
   and infrastructure crates inherit that workspace version. Run
   `pnpm test src/app/version.test.ts`; it fails if any version differs.
2. Commit, then push a tag like `v0.2.0`.
3. The Release workflow builds Linux, macOS, and Windows installers,
   signs the updater bundles, and creates a draft GitHub release with
   `latest.json`.
4. Check the draft assets and `latest.json`, then publish the release.
   The endpoint above always serves the newest published release.

## Manual smoke test (real machines)

The sandbox cannot prove a real operating system update. Before
calling updates fully verified, test on real Linux, macOS, and
Windows machines:

1. Install the older version and enter some data. Take a backup.
2. Publish a newer release.
3. Open the old version. Confirm the update is offered, not forced.
4. Choose "Update now", watch progress, then "Restart now".
5. Confirm the new version runs and the data and backup are intact.
6. Repeat once with no internet and confirm the plain error message.
