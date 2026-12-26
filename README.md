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

The names and numbers below are made up for the screenshots. No real
customer data is in this repository.

### Counter, light theme

Sale entry on the left, the day's ledger on the right. Drag the divider to
resize them, or maximize either side.

![Bazar Ledger counter in light theme](docs/screenshots/counter-light.png)

The menu on the left collapses to a slim icon rail when you want the
counter and ledger as wide as possible.

![Bazar Ledger counter with collapsed menu](docs/screenshots/counter-collapsed.png)

### Counter, dark theme

![Bazar Ledger counter in dark theme](docs/screenshots/counter-dark.png)

### Live ledger maximized

![Bazar Ledger live ledger maximized](docs/screenshots/ledger-maximized.png)

### Enrolling a farmer

Farmers and wholesalers enroll separately, with just a name and, if you
have it, a phone number and village. If the same person is already in the
book, the app says so before you create a second entry.

![Bazar Ledger farmer enrollment](docs/screenshots/enrollment-light.png)

### Farmer and wholesaler profiles

Click a name anywhere, in the live ledger, master data, payments, or
reports, and the profile opens. A farmer profile shows selling history,
payments paid to the farmer, the full ledger, items sold, and what is
still payable. A wholesaler profile shows buying history, receipts,
items bought, price rules, and the outstanding balance. Empty sections
say so plainly and point to the next step.

![Bazar Ledger farmer profile](docs/screenshots/farmer-profile.png)

![Bazar Ledger wholesaler profile](docs/screenshots/wholesaler-profile.png)

### Payments and receipts

Money paid to a farmer and money received from a wholesaler are recorded
as separate events, so partial payments are normal.

![Bazar Ledger payments and receipts](docs/screenshots/payments-light.png)

### Reports, backup and import

![Bazar Ledger reports, backup and import](docs/screenshots/reports-light.png)

### Counter in Bangla, dark theme

![Bazar Ledger counter in Bangla with dark theme](docs/screenshots/counter-bangla-dark.png)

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
- Lets you correct a sale without losing the old version. The ledger is
  reversed and reposted, and posted records are voided, never deleted.
- Merges a duplicate party into the real one, moving their sales,
  payments, and balance across and keeping an audit note.
- Exports sales to CSV, and prints a daily summary or a party ledger as
  PDF. The PDF uses a Latin font, so Bangla names show as "?" there. Full
  names stay in the app and in the CSV.
- Backs up to a file you keep, imports it back after a preview and a
  safety copy of the current data, and keeps an automatic daily backup
  (the last 7) in the app data folder.
- Works in Bangla and English, light or dark, following the system theme
  if you prefer.
- Uses its own dropdowns, calendar, and checkboxes throughout, built for
  keyboard use at a busy counter. No system pickers.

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

The release workflow builds installers for Linux, macOS (universal), and
Windows. They are not code-signed yet, so macOS and Windows will warn on
first install. Signing is wired up and switches on when the owner adds
the certificates as GitHub secrets. See `docs/CODE_SIGNING.md`.

## Built with

- Tauri 2 for the desktop shell (macOS, Windows, Linux)
- Rust for the accounting rules and database (latest stable)
- TypeScript and React for the interface
- SQLite on the local computer, the only data store

The logo is a hand-drawn vector: a balance scale over an open ledger
book, the two things on a bazar counter. Source files and icon
regeneration steps are in `docs/branding/`.

The look comes from a market khata: khata paper surfaces, a bottle
green drawer, turmeric and marigold, brick, and jute ruling lines.
Farmer payable is paddy green and wholesaler receivable is brick
everywhere, so the two sides read at a glance. Type is Hind Siliguri
for the interface in Bangla and English, Fraunces and Noto Serif
Bengali for headings, and IBM Plex Mono figures for money. Fonts are
bundled in the app under the SIL Open Font License, nothing loads from
the network. Palette, roles, and contrast evidence are in
`docs/BRAND.md`.

## Status

The original documentation pack did not include `PRD.md`. That is
recorded as BLK-009 in `project-management/BLOCKERS.md`, with the interim
assumptions written down in `docs/DECISIONS.md` (DEC-006). Nothing has
been invented to fill the gap. The standalone, no-server direction is
DEC-007. Day-to-day progress, tasks, and blockers live in
`project-management/`, and the app itself shows database health, version,
data-file location, and last backup under Reports.

## Development

You need the latest stable Rust (rustup), Node.js 24, and the Tauri 2
system libraries for your OS.

```sh
npm install
npm run build          # frontend typecheck + build
npm test               # frontend component tests
cargo test --workspace # Rust domain and database tests
cargo clippy --workspace --all-targets -- -D warnings
npm run tauri dev      # desktop app (needs Tauri system libraries)
npm run tauri build    # installers for your OS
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
