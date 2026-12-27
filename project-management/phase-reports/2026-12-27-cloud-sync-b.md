# 2026-12-27 Phase B cloud sync providers (v0.5.0)

Dropbox (app folder, PKCE), OneDrive (Microsoft Graph app folder,
PKCE), and WebDAV (owner server/provider, HTTPS, folder created and
connection tested) on the Phase A CloudProvider contract. One active
provider; disconnect clears that provider's stored secrets. Same
manifest/checksum/preview/conflict/encryption/retention rules.
Settings provider picker EN/BN. Setup steps in docs/CLOUD_SYNC.md.
Tests: cloud_sync 7 passed (WebDAV listing parser, authorize URLs
with PKCE and app-folder scopes, Phase A mock suite). Live connect
blocked on owner provider apps/accounts.
