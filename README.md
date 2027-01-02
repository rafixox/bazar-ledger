<p align="center">
  <img src="docs/branding/logo.svg" alt="Bazar Ledger" width="420" />
</p>

Bazar Ledger is a desktop app for a market counter. Farmers bring produce,
wholesalers buy it, and the operator writes it all down: who sold what, at
what price, who has been paid, and who still owes money. It replaces the
paper khata with the same habits, just easier to search at the end of the
day.

There is no server and no hosted database. The app keeps its data in a
local database on the computer it is installed on, and it works fully
offline. The account you create is a local login on that computer, not an
online account. When you want a copy, press **Backup to file** and keep the
`.bazarledger` file wherever you keep important files. Later, on this
computer or another one, **Import backup file** brings the data back so
you can carry on editing and back up again.

Current version: 0.8.2.

<p align="center">
  <a href="https://github.com/rafixox/bazar-ledger/actions/workflows/ci.yml"><img src="https://github.com/rafixox/bazar-ledger/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/rafixox/bazar-ledger/releases/latest"><img src="https://img.shields.io/github/v/release/rafixox/bazar-ledger" alt="Latest release" /></a>
  <img src="https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Linux-3e2a78" alt="Platforms: macOS, Windows, Linux" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-proprietary-3e2a78" alt="License: proprietary" /></a>
</p>

## Screenshots

The names and numbers in these screenshots are made up. No real customer
data is in this repository.

### Counter and live ledger

![Counter and live ledger, light](docs/screenshots/counter-violet-light.png)

![Counter and live ledger, dark](docs/screenshots/counter-violet-dark.png)

![Counter and live ledger in Bangla](docs/screenshots/counter-bangla-violet.png)

### Signing in

![Sign in](docs/screenshots/login-violet-light.png)

![Create account](docs/screenshots/login-create-violet.png)

![Update available before sign-in](docs/screenshots/login-update-violet.png)

### Payments, master data, and profile

![Payments](docs/screenshots/payments-violet-light.png)

![Master data](docs/screenshots/master-violet-light.png)

![Farmer profile](docs/screenshots/profile-violet-light.png)

### Reports and backup

![Day close and dues](docs/screenshots/reports-violet-light.png)

![Backup and restore](docs/screenshots/backup-violet-light.png)

## Signing in

The app opens on the sign-in screen.

- If no account exists yet, **Create account** opens one short form: store
  name, username, password, and confirm password. Owner name, phone, and
  address can be added later in Settings. Creating an account on a
  computer that already has data keeps all of that data.
- **Create account** is also shown as a clear button on the sign-in
  screen. If an account already exists, pressing it explains that the
  account is already there. It never overwrites the existing account or
  its data.
- Creating an account shows a recovery code once. Keep it on paper. There
  is no email reset, because there is no online account.
- Signing in keeps the session for 7 days automatically. There is no
  toggle to set. Within those 7 days the app opens straight to the
  counter. After that it asks for the password again. Lock now and
  auto-lock are still available for a shared computer.
- Language and theme follow the saved or system setting. They are not
  shown as chips on the sign-in screen. A small বাংলা / English link is
  there for a first-time user, and everything else is in Settings.
- The current version and **Check for updates** are on the sign-in
  screen. The app checks quietly, shows **Update now / Later** when a
  new version is available, and never blocks sign-in. Installing and
  relaunching happen only when you choose them.
- The sign-in screen has a quiet **Restore backup** option, with a
  preview, a warning if the login will change, and a safety copy before
  anything is replaced. Exporting a backup requires signing in first.

The password is hashed with Argon2id in the local database, wrong tries
are rate limited, and Lock now plus optional auto-lock (5, 15, or 30
minutes) live in the drawer and Settings. Details are in
`docs/AUTH_SETUP.md`.

## What it does

- Enrolls farmers (F-0001, F-0002, ...) and wholesalers (W-0001, ...) in
  separate flows, with duplicate checks. The same name and phone cannot
  be enrolled twice by accident, and two different people with the same
  name can still both be enrolled once you confirm they are different.
- Records sales with one or more lines. Prices can come from a
  wholesaler's own rate, a general rate, or be typed in at the counter.
  Sale entry sits beside the day's live ledger, and the divider resizes
  or maximizes either side.
- Finds farmers, wholesalers, items, and units through searchable
  dropdowns. If a search finds no exact match, an Add button appears
  beside the searched name and the add form opens with the name already
  filled in.
- Keeps farmer payments and wholesaler receipts separate, labeled in
  words with the direction, with opening balances for people who already
  owe or are owed money. Partial payments are normal. After a sale is
  saved, Pay farmer now opens with the farmer net prefilled and Add
  advance payment pays any farmer ahead of the next sale; both write
  proper ledger entries.
- Shows each party's profile and ledger with a running balance: what is
  payable or outstanding first, then selling or buying history, payments,
  and items. Empty sections say so and point to the next step.
- Tracks arot profit separately from party money: optional farmer
  commission calculated per product (each item line, item rate first)
  or on the full sale (one commission on total kg or gross, item rates
  not used), with live kg conversion for maund, palla, bag, and other
  units, optional bazar khajna from wholesalers held for the
  samity or ijaradar and never counted as profit, expenses, other
  income, samity payouts, and a net profit report. Rates default to
  off until the operator sets their own market rates.
- Shows day-by-day item price changes in Reports, normalized per kg
  where conversion is known, with daily average, lowest, highest,
  sales, and kg sold.
- Closes the day and follows up dues. Day close checks the selected sale
  date, money received and paid, oldest dues first with due age and last
  payment or receipt, advance shown separately from due, top items,
  cancelled records, and how old the last backup is. It does not claim a
  cash-in-hand count.
- Copies plain sale, payment, balance, and day-summary receipt text in
  Bangla or English. The app sends nothing; paste it into any chat app.
- Lets you correct a sale without losing the old version. The ledger is
  reversed and reposted, and posted records are voided, never deleted.
- Merges a duplicate party into the real one, moving their sales,
  payments, and balance across and keeping an audit note.
- Asks before anything destructive. Delete, remove, cancel, and similar
  actions name the exact thing being affected and need confirmation,
  with Undo where the action can be safely restored. One click never
  deletes straight away.
- Takes party and receipt photos with a phone. Beside the select-image
  button, the Wi-Fi camera button shows a QR code. A phone on the same
  Wi-Fi network scans it, opens a page served by the app itself, takes
  the photo with the phone camera, crops it, and uploads it. The desktop
  accepts or removes it, and closing the session disconnects the phone
  page. No cloud is involved.
- Exports sales to CSV, and prints a daily summary or a party ledger as
  a compact A4 PDF in the style of a ruled ledger book: hairline rules,
  a double rule at grand totals, movement detail, and a reconciliation
  closing block. Bangla names and labels render correctly with embedded
  fonts, in the app language and date format.
- Backs up to a file you keep, imports it back after a preview and a
  safety copy of the current data, and keeps an automatic daily backup
  (the last 7) in the app data folder. Backup and restore is a main item
  in the left drawer.
- Works in Bangla and English, light or dark, following the system theme
  if you prefer. The default color is Bazar Violet, taken from the logo.
  Pick any primary app color in Settings and the rest of the palette is
  generated from it. If you already picked a custom color, it stays.
- Checks for app updates on the sign-in screen and in Settings, and
  installs a new version only when you choose. Never silent. See
  `docs/UPDATER.md`.

Money is decimal-safe everywhere. The app never uses floating point for
amounts, and every sale keeps the item, unit, and price as they were on
the day.

## Numbers in Bangla and English

In Bangla, numbers show in Bangla digits with lakh grouping, in the app
and in PDFs. In English they show in Latin digits, also with lakh
grouping. Numeric fields accept Bangla or Latin digits and reject
letters and symbols, with a plain message under the field. What is
stored, backed up, exported to CSV, or synced stays in canonical Latin
digits with a dot decimal separator, so files stay portable.

Dates display as `12 Dec 26` by default, with other formats in Settings.
Timestamped rows show the date and the local time with AM/PM by default,
with a 24-hour option in Settings. Business dates stay date-only.

## Interface

The interface is built for a busy counter and for first-time operators:
dense rows, plain English and Bangla labels, one task at a time, and
exact action labels instead of a generic Save.

All controls are custom components built for this app. There are no
system dropdowns, no native date or time pickers, and no native
checkboxes; booleans are toggles or chips. Corner radius is at most 4px
anywhere, and no scrollbar is visible on any screen, panel, dropdown,
dialog, table, or drawer. Scrolling still works by wheel, trackpad,
keyboard, and pagination. The bundled fonts are IBM Plex Sans and Noto
Sans Bengali, so the app needs no internet connection to render text.

## Backup file

`bazar-ledger-backup-YYYY-MM-DD-HHMM.bazarledger` is one file (a zip
archive) holding a verified snapshot of the database plus a manifest with
the app version, schema version, record counts, and a SHA-256 checksum.
Import checks all of that before touching current data, shows a preview
with dates, counts, and balances, warns if the backup itself contains
duplicate parties or will change the login, and saves a safety backup
before replacing anything. A corrupt file or one from a newer app
version is refused and your data is left alone. Older plain `.db`
backups import through the same screen. Details are in
`docs/BACKUP_FORMAT.md`.

## Optional cloud sync

Cloud sync is optional and off unless you set it up. It keeps a copy of
your backup file in your own Google Drive, Dropbox, OneDrive, or WebDAV
account. Bazar Ledger runs no server and stores nothing for you; your
provider credentials stay in the operating system's secure storage on
your computer.

Live sync needs a one-time setup in your own provider account first: a
Google Cloud project with a desktop OAuth client for Drive, a Dropbox
app, an Azure app registration for OneDrive, or a WebDAV folder and app
password. The step-by-step setup for each provider is in
`docs/CLOUD_SYNC.md`. Until that setup is done, use backup files, which
need no account anywhere.

## Installers and signing

Download installers from the GitHub releases page: macOS universal
(Apple silicon and Intel), Windows, and Linux (AppImage, deb, rpm).

The installers are not OS code-signed yet, so macOS and Windows will
warn on first install:

- macOS: Gatekeeper will say the app is from an unidentified developer.
  Right-click the app, choose Open, and confirm.
- Windows: SmartScreen may show a warning. Choose More info, then Run
  anyway, if you downloaded the installer from the releases page.
- Linux: packages are not code-signed; check the SHA-256 checksum
  published with the release.

Signing is wired up in the release workflow and switches on when the
owner adds the Apple and Windows certificates. See
`docs/CODE_SIGNING.md`. Note that update bundles are signed separately
with the app's own updater key, and the app refuses an update whose
signature does not match.

Updates install from inside the app with your permission, from the
sign-in screen or from Settings, Check for updates. Your data and
backup files are not touched by an update.

For a quick test build of one platform, run the Release workflow
manually from the Actions tab and tick what you need. macOS is ticked
by default. Manual builds upload artifacts only and never change a
release or the updater feed. A version tag builds all platforms.

## Known limits

- Installers are not OS code-signed yet. This waits on the owner's
  Apple Developer and Windows code-signing certificates, so the
  Gatekeeper and SmartScreen warnings above apply for now.
- Live cloud sync needs the one-time provider setup described above.
  Without it, portability is the backup file.
- There is no password reset by email and no backdoor. Without the
  password or the recovery code, the login cannot be reset from inside
  the app. Restoring an older backup file brings back that backup's
  login, with that backup's data.

## Built with

- Tauri 2 for the desktop shell (macOS, Windows, Linux)
- Rust for the accounting rules and database (latest stable)
- TypeScript and React for the interface
- SQLite on the local computer, the only data store
- pnpm as the package manager

The package identifier is `com.bazarledger.app` on all platforms.

The mark is the Bengali letter ব reduced to three strokes, the first
letter of বাজার. Deep violet `#3e2a78` on light surfaces, `#d6cdf5` on
dark, with black and white monochrome versions for print and PDF. Logo
source files, wordmark rules, and icon regeneration steps are in
`docs/branding/`.

## Status

Day-to-day progress, tasks, and blockers live in `project-management/`,
and the app itself shows database health, version, data-file location,
and last backup under Reports, App health. The standalone, no-server
direction is recorded as DEC-007 in `docs/DECISIONS.md`.

## Development

Running or building on a Mac, step by step with expected output:
see [HOW_TO_RUN_LOCAL.md](HOW_TO_RUN_LOCAL.md). Docker is not needed.

You need the latest stable Rust (rustup), Node.js 24, pnpm 10.15.0
(the pinned package manager for this project; never npm), and the Tauri 2
system libraries for your OS.

```sh
pnpm install
pnpm build          # frontend typecheck + build
pnpm test           # frontend component tests
cargo test --workspace # Rust domain and database tests
cargo clippy --workspace --all-targets -- -D warnings
pnpm tauri dev      # desktop app (needs Tauri system libraries)
pnpm tauri build    # installers for your OS
```

### Layout of the code

- `crates/domain`: accounting rules, decimal-safe money and quantity, no IO
- `crates/application`: use cases and the `Store` port
- `crates/infrastructure`: SQLite, migrations, backup files, PDF reports
- `src-tauri`: Tauri 2 shell, typed commands, file dialogs
- `src/`: React and TypeScript UI by feature, custom controls in
  `src/shared/ui/`

## Documentation

- `AGENTS.md`: rules for anyone (human or agent) working on this repo
- `docs/`: architecture, accounting rules, database schema, UI
  guidelines, observability, testing strategy, decisions, backup format,
  cloud sync, code signing, release checklist
- `project-management/`: master plan, progress, tasks, current state,
  next steps, blockers, change log, phase reports

## License

Copyright (c) 2026 Sebastian. All rights reserved.

Bazar Ledger is proprietary software, not open source. No part of it
may be used, copied, modified, merged, published, distributed,
sublicensed, or sold without prior written permission from Sebastian.
See [LICENSE](LICENSE).

Bundled fonts remain under their own SIL Open Font License 1.1 terms,
included beside the font files.
