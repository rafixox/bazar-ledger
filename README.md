<p align="center">
  <img src="docs/branding/logo.svg" alt="Bazar Ledger" width="520" />
</p>

Bazar Ledger is a desktop app for a market counter. Farmers bring produce,
wholesalers buy it, and the operator writes it all down: who sold what, at
what price, who has been paid, and who still owes money. It replaces the
paper khata with the same habits, just easier to search at the end of the
day.

There is no server and no account to create. The app keeps its data in a
local database on the computer it is installed on, and it works fully
offline. When you want a copy, press **Backup to file** and keep the
`.bazarledger` file wherever you keep important files. Later, on this
computer or another one, **Import backup file** brings the data back so
you can carry on editing and back up again.

## Screenshots

Version 0.2.9. The names and numbers below are made up for the
screenshots. No real customer data is in this repository.

### Counter

Sale entry on the left, the day's live ledger on the right. Farmer and
wholesaler codes sit beside their names, the ledger filters by item,
and the divider resizes or maximizes either side.

![Counter and live ledger in light theme](docs/screenshots/counter-light.png)

![Counter and live ledger in dark theme](docs/screenshots/counter-dark.png)

![Counter and live ledger in Bangla with dark theme](docs/screenshots/counter-bangla-dark.png)

### First run: store setup and login

First run (and once after upgrading) asks for the store name, owner,
optional phone and address, then a username and password for this
computer, then language, theme, and sale date. Setup shows a recovery
code once; keep it on paper. Every later start asks for the login.
The store name then shows in the drawer, the top bar, and report
headers. There is no online account and no email reset; details are
in `docs/AUTH_SETUP.md`.

![Store setup wizard, store step](docs/screenshots/setup-store-light.png)

![Store setup wizard, login step](docs/screenshots/setup-login-light.png)

![Login screen with store name](docs/screenshots/login-light.png)

![Login screen in Bangla with dark theme](docs/screenshots/login-bangla-dark.png)

### Master data

One list at a time: Farmers, Wholesalers, Items, Units, Price rules.
Search the list, then add or enroll with the one button. Merging a
duplicate party lives behind its own warning dialog, out of the daily
flow.

![Master data farmers tab](docs/screenshots/master-light.png)

![Master data farmers tab in dark theme](docs/screenshots/master-dark.png)

### Payments

Money paid to a farmer and money received from a wholesaler are
separate events, labeled in words with the direction. Partial
payments are normal.

![Payments and receipts with direction labels](docs/screenshots/payments-light.png)

### Farmer profile

Click a name anywhere and the profile opens: current payable first,
then overview, selling history, payments, ledger, and items. Empty
sections say so and point to the next step.

![Farmer profile with balance and selling history](docs/screenshots/farmer-profile.png)

### Reports

Day close and dues, daily report, party ledger, backup and restore,
and app health, one tab at a time. Day close checks the selected sale
date, recorded received and paid, oldest dues first, advance shown
separately, top items, cancelled records, and backup age. It does not
claim a cash-in-hand count. Backup is the primary action on its tab;
import shows a preview and saves a safety copy before replacing
anything.

![Day close and due follow-up](docs/screenshots/day-close-dues.png)

![Day close and dues in Bangla with dark burgundy theme](docs/screenshots/day-close-bangla-dark.png)

![Daily report tab](docs/screenshots/reports-light.png)

![Daily report tab in dark theme](docs/screenshots/reports-dark.png)

### Settings and app color

Language, theme, app color, density, keyboard shortcuts, and updates
live in Settings. Pick any primary color and the rest of the palette
is generated from it, or keep the default.

![Settings dialog](docs/screenshots/settings-light.png)

![App color dialog in light theme](docs/screenshots/app-color-dialog-light.png)

## What it does

- Enrolls farmers (F-0001, F-0002, ...) and wholesalers (W-0001, ...) with
  duplicate checks. Same name and phone cannot be enrolled twice by
  accident, and two different people with the same name can still both be
  enrolled once you confirm they are different.
- Records sales with one or more lines. Prices can come from a
  wholesaler's own rate, a general rate, or be typed in at the counter.
- Keeps farmer payments and wholesaler receipts separate, with opening
  balances for people who already owe or are owed money.
- Shows each party's ledger with a running balance.
- Shows oldest farmer and wholesaler dues first, with due age, last
  payment or receipt, phone, and a direct record-money action. Advance
  is shown separately from due.
- Copies plain sale, payment, balance, and day-summary receipt text in
  Bangla or English. The app sends nothing; paste it into any chat app.
- Lets you correct a sale without losing the old version. The ledger is
  reversed and reposted, and posted records are voided, never deleted.
- Merges a duplicate party into the real one, moving their sales,
  payments, and balance across and keeping an audit note.
- Exports sales to CSV, and prints a daily summary or a party ledger as
  a proper A4 PDF with the store header, summary totals, tables, and
  page numbers. Bangla names and labels render correctly in the PDF
  with embedded fonts, in the app language and date format.
- Backs up to a file you keep, imports it back after a preview and a
  safety copy of the current data, and keeps an automatic daily backup
  (the last 7) in the app data folder.
- Works in Bangla and English, light or dark, following the system theme
  if you prefer.
- Locks behind a local login. The password is hashed with Argon2id in
  the local database, wrong tries are rate limited, and Lock now plus
  optional auto-lock (5, 15, or 30 minutes) live in the drawer and
  Settings.
- Uses its own dropdowns, calendar, and checkboxes throughout, built for
  keyboard use at a busy counter. No system pickers.
- Pick your own app color in Settings, or keep the default.
  The rest of the palette is generated from your color.
- Checks for app updates if you allow it, and installs a new version
  from inside the app only when you choose. Never silent. See
  `docs/UPDATER.md`.

Money is decimal-safe everywhere. The app never uses floating point for
amounts, and every sale keeps the item, unit, and price as they were on
the day.

## Backup file

`bazar-ledger-backup-YYYY-MM-DD-HHMM.bazarledger` is one file (a zip
archive) holding a verified snapshot of the database plus a manifest with
the app version, schema version, record counts, and a SHA-256 checksum.
Import checks all of that before touching current data, shows a preview
with dates, counts, and balances, warns if the backup itself contains
duplicate parties, and saves a safety backup before replacing anything. A
corrupt file or one from a newer app version is refused and your data is
left alone. Older plain `.db` backups import through the same screen.
Details are in `docs/BACKUP_FORMAT.md`.

## Installers and signing

Download installers from the GitHub releases page: macOS universal
(Apple silicon and Intel), Windows, and Linux. They are not
code-signed yet, so macOS and Windows will warn on first install. On a
Mac, right-click the app, choose Open, and confirm. Signing is wired
up and switches on when the owner adds the certificates as GitHub
secrets. See `docs/CODE_SIGNING.md`.

From version 0.2.1 onward, updates install from inside the app with
your permission: Settings, Check for updates. Your data and backup
files are not touched by an update.

For a quick test build of one platform, run the Release workflow
manually from the Actions tab and tick what you need. macOS is ticked
by default. Manual builds upload artifacts only and never change a
release or the updater feed. A version tag builds all platforms.

## Built with

- Tauri 2 for the desktop shell (macOS, Windows, Linux)
- Rust for the accounting rules and database (latest stable)
- TypeScript and React for the interface
- SQLite on the local computer, the only data store

The logo is a hand-drawn vector: a balance scale over an open ledger
book, the two things on a bazar counter. Source files and icon
regeneration steps are in `docs/branding/`.

## Status

The original documentation pack did not include `PRD.md`. That is
recorded as BLK-009 in `project-management/BLOCKERS.md`, with the interim
assumptions written down in `docs/DECISIONS.md` (DEC-006). Nothing has
been invented to fill the gap. The standalone, no-server direction is
DEC-007. Day-to-day progress, tasks, and blockers live in
`project-management/`, and the app itself shows database health, version,
data-file location, and last backup under Reports, Diagnostics.

## Development

Running or building on a Mac, step by step with expected output:
see [HOW_TO_RUN_LOCAL.md](HOW_TO_RUN_LOCAL.md). Docker is not needed.

You need the latest stable Rust (rustup), Node.js 24, pnpm 10.15.0
(the pinned package manager for this project), and the Tauri 2 system
libraries for your OS.

```sh
pnpm install
pnpm build          # frontend typecheck + build
pnpm test               # frontend component tests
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
  code signing, release checklist
- `project-management/`: master plan, progress, tasks, current state,
  next steps, blockers, change log, phase reports
