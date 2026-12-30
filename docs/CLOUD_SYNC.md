# Cloud backup sync

Bazar Ledger stores nothing for you and runs no server. Cloud sync
keeps a copy of your backup file in **your own** provider account,
in a folder named `Bazar Ledger`. Only backup files move. Your
provider credentials and sign-in tokens stay in OS secure storage on
this computer (protected file on Linux), never in the database,
backups, or logs.

## Phase A: Google Drive (your own Google Cloud project)

One-time setup, about five minutes:

1. Go to https://console.cloud.google.com and create a project
   (any name, for example "Bazar Ledger").
2. APIs & Services -> Library -> enable **Google Drive API**.
3. APIs & Services -> OAuth consent screen: choose External, fill
   the app name and your email, add yourself as a test user.
4. APIs & Services -> Credentials -> Create credentials ->
   OAuth client ID -> Application type **Desktop app**.
5. Copy the client ID and client secret into Bazar Ledger:
   Settings -> Cloud sync -> Connect Google Drive. Your browser
   opens Google sign-in; approve access to files this app creates
   (`drive.file` scope only, it cannot see your other Drive files).

Then: Upload backup now, or automatic upload every 15 minutes,
every hour, or when the app closes. The newest 10 backups are kept.
Each upload carries a manifest (device, time, checksum); downloads
verify the checksum, show a preview with counts and dates, and only
replace data after you confirm, with a safety backup first and a
fresh login afterwards. If another device uploaded since your last
sync, the app warns instead of silently overwriting. Optional
passphrase encryption (AES-256-GCM) is available; without the
passphrase nobody, including us, can read the backup.

Disconnect removes the stored credentials and tokens from this
computer. Backups already in your Drive stay yours.

## Later phases

Phase B adds Dropbox, OneDrive, and WebDAV on the same contract
(one active provider). Phase C adds multi-device event sync with a
conflict inbox, still with no server of ours.

## Phase B: Dropbox, OneDrive, WebDAV

One active provider at a time; switching disconnects the old one.
Same rules as Drive: app folder only, manifest + checksum, preview
before replace, conflict warning, optional encryption, newest 10.

- **Dropbox**: create an app at https://www.dropbox.com/developers
  with **App folder** access and files.content.write/read scopes;
  paste its app key and secret. Sign-in opens in your browser.
- **OneDrive**: register an app at https://portal.azure.com
  (Microsoft Entra ID -> App registrations), add a Web redirect
  URI `http://127.0.0.1` is not accepted there, so add redirect URI
  type "Mobile and desktop applications" with
  `http://localhost`, create a client secret, grant Microsoft Graph
  delegated `Files.ReadWrite.AppFolder`, `offline_access`,
  `User.Read`. Paste application (client) ID and secret.
- **WebDAV**: enter the folder address on your own server or
  provider (for example Nextcloud:
  `https://cloud.example.com/remote.php/dav/files/you/BazarLedger`),
  username, and an app password. The folder is created if missing
  and the connection is tested before saving. HTTPS required.

## Arot sync

Device snapshots include `arot_settings`, `item_unit_kg`,
`operator_entries`, and `khajna_payouts` with the same three-way
merge and conflict inbox. Photos and login credentials never sync:
device snapshots exclude photo/auth tables, and cloud backup upload
strips photos, sessions, and app users from the uploaded copy only.
