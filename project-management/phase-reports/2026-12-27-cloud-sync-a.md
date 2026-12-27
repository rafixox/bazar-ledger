# 2026-12-27 Phase A cloud backup sync: Google Drive (v0.4.0)

Owner: build all A, B, C; we store nothing, own provider, phases
released and tested separately. This is Phase A only.

- Rust `CloudProvider` trait in infrastructure `cloud.rs`; Google
  Drive implementation (drive.file scope, app folder "Bazar Ledger",
  multipart upload, list/download/delete, token refresh).
- Owner's own Google Cloud OAuth client (Desktop app), PKCE loopback
  sign-in in system browser. Setup steps: docs/CLOUD_SYNC.md.
  Credentials/tokens in OS secure storage, 0600 file fallback on
  Linux; never in DB, backups, logs, or UI after entry.
- Upload backup + manifest sidecar (device, time, SHA-256, app
  version), keep newest 10, optional AES-256-GCM passphrase
  encryption, auto upload Off/15m/1h/on-close, last sync shown,
  disconnect clears stored secrets.
- Download verifies checksum, previews counts/dates, replaces only
  after confirmation with safety backup and fresh login. Conflict
  marker when another device uploaded since last sync; never silent
  overwrite. Retry with backoff for offline moments.
- Settings Cloud sync tab EN/BN. Mock provider tests: upload/
  download/manifest/checksum, retention, conflict rules, encryption
  round trip and wrong passphrase, offline retry.
- Evidence: cargo 67 passed, pnpm 112 passed, clippy/lint/typecheck
  clean, Xvfb screenshot settings-sync-light.png.
- Blocked on owner for live test: create Google Cloud OAuth client
  per docs/CLOUD_SYNC.md and connect on Mac/Windows.
