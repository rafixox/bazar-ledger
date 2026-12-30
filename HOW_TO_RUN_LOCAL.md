# How to run Bazar Ledger locally

This file is for Sebastian and for any AI agent asked to check, run, test,
or build this project on a Mac at home or in the office. Follow it in
order. Every command below is the real command for this repository.

## Login on a fresh local run

The app always opens on the full-window sign-in screen first, unless a
valid 7-day session token opens it straight to the counter. There is no
instant entry and no setup wizard. Sign in is the primary button and
Create account is a clear button under it. With no account, Create
account opens one short form: store name, username, password, confirm,
then a recovery code shown once. Existing data is kept untouched. With
an account already present, Create account only explains that the
account exists; it never overwrites the account or data.

Language and theme follow the saved or system setting. The sign-in
screen has one small বাংলা / English link, no theme chips, and no Stay
signed in toggle: signing in keeps the 7-day session automatically.
The current version and Check for updates are on the sign-in screen;
install and relaunch happen only after the user chooses them. Restore
backup is quiet on sign-in; exporting a backup requires sign-in first.
Backup and restore is a main item in the left drawer.

## Docker: not needed, do not use it

Docker is not necessary and is not recommended for this project.
Bazar Ledger is a native Tauri desktop app. The Mac app must be built
and run on macOS itself. A Docker container runs Linux, so it cannot
properly build or open the macOS app, and it cannot test Gatekeeper,
the .dmg installer, or the in-app updater. There is no Docker setup in
this repository on purpose. Run everything natively on the Mac.

## What you need on the Mac

- macOS 11 Big Sur or newer (Apple silicon or Intel). The release build
  is universal, so one build runs on both.
- Xcode Command Line Tools (gives git and the Mac compiler tools).
- Rust, latest stable, installed with rustup.
- Node.js 24.
- pnpm 10.15.0. This project uses pnpm only. Never use npm here, and
  never create a package-lock.json. The version is pinned in
  `package.json` under `packageManager`.
- Git (comes with the Xcode Command Line Tools).

## Step 1: check what is already installed

Run each command. The expected output is shown under it.

```sh
sw_vers
```
Expected: `ProductName: macOS` and a version of 11 or higher.

```sh
xcode-select -p
```
Expected: a path like `/Library/Developer/CommandLineTools`. If it
errors, install with `xcode-select --install` and finish the popup.

```sh
git --version
```
Expected: `git version 2.x` or similar.

```sh
rustc --version
cargo --version
```
Expected: `rustc 1.x` and `cargo 1.x`, latest stable. If missing,
install rustup from https://rustup.rs and then open a new terminal.

For the universal Mac build you also need both Rust targets:

```sh
rustup target add aarch64-apple-darwin x86_64-apple-darwin
```
Expected: `info: component ... is up to date` or a download finishing
without error. Running it again is safe.

```sh
node --version
```
Expected: `v24.x.x`. If missing or older, install Node.js 24 from
https://nodejs.org.

```sh
corepack enable
corepack prepare pnpm@10.15.0 --activate
pnpm --version
```
Expected: `10.15.0`. Corepack ships with Node.js. If `corepack` is not
found, install pnpm with `curl -fsSL https://get.pnpm.io/install.sh | sh -`
and open a new terminal, then check `pnpm --version` again.

Stop condition: if any check above fails and the install step does not
fix it, stop and report the exact command and error. Do not switch to
npm and do not use Docker as a workaround.

## Step 2: get the code and install dependencies

```sh
git clone https://github.com/rafixox/bazar-ledger.git
cd bazar-ledger
git status --short --branch
git log --oneline -3
```
Expected: branch `main`, clean tree, recent commits listed. If the
folder already exists, use `git pull` inside it instead of cloning
again. Never overwrite uncommitted changes; if `git status` shows
changes you did not make, stop and ask Sebastian.

```sh
pnpm install --frozen-lockfile
```
Expected: finishes with `Done in ... using pnpm v10.15.0` and no
changes to `pnpm-lock.yaml`. If it says the lockfile is out of date,
stop and report it. Do not run plain `pnpm install` to force it and
do not use npm.

## Step 3: run the app in development

```sh
pnpm tauri dev
```
Expected: the frontend builds, Rust compiles (first time takes several
minutes), then the Bazar Ledger window opens. Leave the terminal
running. Press Ctrl+C in the terminal to stop.

Where the data lives on the Mac:

- Database and automatic backups:
  `~/Library/Application Support/com.bazarledger.app/`
- The dev run and the installed app use the same folder, so data you
  enter while testing is still there after you install a build.

To reset development data safely: quit the app first, then rename the
folder instead of deleting it, for example:

```sh
mv ~/Library/Application Support/com.bazarledger.app ~/Library/Application Support/com.bazarledger.app-backup
```
The next launch starts fresh. Rename it back to restore. Never delete
a folder that may hold real business data. Take a backup file from
inside the app first (Backup and restore in the left drawer) when in doubt.

First run after a fresh start opens on sign-in. Use Create account,
note the recovery code shown once, and add owner, phone, and address
later in Settings, Store profile. Existing sales data is untouched by
creating an account. See `docs/AUTH_SETUP.md`.

Frontend-only preview: `pnpm dev` starts Vite on
http://localhost:1420. It only shows the interface in a browser. The
database, backup files, and updater do not work there because they
need the Tauri desktop shell. Use it only for quick layout checks,
never as proof the app works.

## Step 4: run the checks and tests

Run all of these from the repository root. All must pass.

```sh
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```
Expected: no formatting diff, no clippy warnings, all Rust tests pass,
lint and typecheck silent, all frontend tests pass, and the frontend
build finishes with `built in ...`. Report the exact test counts, not
just "tests pass". If anything fails, stop, show the failing output,
and do not build a release on top of failing tests.

## Step 5: build the Mac app

Universal build (Apple silicon and Intel in one app), same as the
release workflow:

```sh
pnpm tauri build --target universal-apple-darwin
```
Expected output locations:

- App: `src-tauri/target/universal-apple-darwin/release/bundle/macos/Bazar Ledger.app`
- Installer: `src-tauri/target/universal-apple-darwin/release/bundle/dmg/Bazar Ledger_<version>_universal.dmg`
- Updater bundle and signature next to the app:
  `Bazar Ledger.app.tar.gz` and `Bazar Ledger.app.tar.gz.sig`
  (the signature file is only produced when the signing environment
  variables in Step 6 are set).

For a faster local-only build on your own Mac you can skip the target:

```sh
pnpm tauri build
```
Output then goes under `src-tauri/target/release/bundle/`. This build
only runs on Macs with the same chip family as yours.

Install: open the `.dmg`, drag Bazar Ledger into Applications, then
open it from Applications.

Gatekeeper: installers are not code-signed yet (see
`docs/CODE_SIGNING.md`), so macOS may say the app is from an
unidentified developer or cannot be opened. Right-click the app,
choose Open, then confirm Open. If macOS still blocks it, go to
System Settings, Privacy and Security, and choose Open Anyway for
Bazar Ledger. This warning is expected until Apple signing
certificates are added. It is separate from the in-app updater
signature, which is always checked.

## Step 6: release and updater notes

Full detail is in `docs/UPDATER.md`. Short version for an agent:

- The app checks `https://github.com/rafixox/bazar-ledger/releases/latest/download/latest.json`
  and only installs an update when the user clicks Update now.
- To publish: bump the same version in `package.json`,
  `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, and the root
  `Cargo.toml` `[workspace.package]` version (workspace crates inherit
  it), then run `pnpm test src/app/version.test.ts`,
  commit, push a tag like `v0.2.0`, wait for the Release workflow to
  create the draft release, check the assets and `latest.json`, then
  publish the draft.
- Quick test build for one platform: GitHub, Actions, Release, Run
  workflow. Tick only what you need. macOS is ticked by default,
  Windows and Linux are off. A manual run uploads installer artifacts
  named `bazar-ledger-manual-<platform>-not-a-release`. It never
  creates or changes a GitHub release and never touches
  `latest.json`, so in-app updates cannot be broken by a partial
  build. Ticking nothing fails fast with a clear message.
- A version tag is the only full release path: it always builds
  macOS, Windows, and Linux, creates the draft release with signed
  updater bundles and `latest.json`, and is published by hand after
  checking the assets.
- Build time expectations: Linux and Windows usually finish in about
  5 to 7 minutes. macOS builds both Apple silicon and Intel in one
  universal installer and is the slowest job. It can also wait in
  GitHub's macOS runner queue; that queue wait is not a failure and
  not something the workflow controls. The v0.2.2 run waited about
  30 minutes for a macOS runner while Linux and Windows finished.
  For a quick Mac check, run the manual macOS-only build instead of
  tagging a release.
- Updater bundles are signed with secrets named
  `TAURI_SIGNING_PRIVATE_KEY` and
  `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` in GitHub Actions. The public
  key is in `src-tauri/tauri.conf.json`.
- Never commit, print, or paste the private key or its password
  anywhere: not in code, docs, logs, chat, or commit messages. If a
  local signed build is needed, set them as environment variables in
  your own terminal from your password manager:

```sh
export TAURI_SIGNING_PRIVATE_KEY="paste from password manager"
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD="paste from password manager"
pnpm tauri build --target universal-apple-darwin
```

## Office Mac and home Mac

Both Macs follow this same file. There is no server and no sync, by
design. Each Mac has its own local database. To move data between
them: in the app, use Backup and restore in the left drawer to save a `.bazarledger`
backup file, carry the file to the other Mac, and import it there
(the app shows a preview and keeps a safety copy first). Custom app
color, language, and theme are stored on each Mac separately and do
not travel in the backup file.

## Agent checklist (copy and follow)

```text
[ ] sw_vers, xcode-select -p, git --version checked
[ ] rustc --version, cargo --version checked, both darwin targets added
[ ] node --version is v24, pnpm --version is 10.15.0 (never npm)
[ ] git status clean on main, git log shows the expected commit
[ ] pnpm install --frozen-lockfile passed, lockfile unchanged
[ ] cargo fmt --all --check passed
[ ] cargo clippy --workspace --all-targets -- -D warnings passed
[ ] cargo test --workspace passed, count recorded
[ ] pnpm lint, pnpm typecheck, pnpm test, pnpm build passed, count recorded
[ ] pnpm tauri dev opened the app window (or build installed and opened)
[ ] Fresh run: sign-in first, Create account button, update check, violet logo/icon checked
[ ] For a build: pnpm tauri build --target universal-apple-darwin passed
[ ] .app and .dmg paths confirmed to exist
[ ] Report: versions, test counts, build paths, any warnings
```

Stop and ask Sebastian when: the working tree has changes you did not
make, a test fails, the lockfile is out of date, a signing secret is
needed, real business data might be deleted, or a version bump or tag
is about to be pushed.

## Troubleshooting

- "pnpm: command not found": run the Corepack steps in Step 1, open a
  new terminal, check `pnpm --version`. Do not fall back to npm.
- Port 1420 already in use: another dev run is still open. Stop it
  with Ctrl+C in its terminal, or find it with
  `lsof -i :1420` and close that process.
- "could not find target" or missing darwin target: run
  `rustup target add aarch64-apple-darwin x86_64-apple-darwin`.
  Note the build command is `pnpm tauri build --target universal-apple-darwin`
  with no extra `--` before `--target`.
- Build errors after updating Rust or dependencies: run
  `cargo clean` in the repository and build again. This only removes
  build output, never app data.
- Frontend looks stale: stop the dev run, delete `node_modules` and
  `dist`, run `pnpm install --frozen-lockfile` again.
- App will not open after install: Gatekeeper steps in Step 5.
- Data looks wrong or empty: check you are looking at
  `~/Library/Application Support/com.bazarledger.app/`. Restore
  from a `.bazarledger` backup file through Backup and restore in the left drawer.
  Automatic daily backups (last 7) are in the same app data folder.
- Update check fails: the Mac needs internet for the check. The app
  itself works fully offline. See `docs/UPDATER.md`.
- Logs: the dev terminal shows Rust and frontend logs while
  `pnpm tauri dev` runs. For the installed app, check the database
  health line in the left drawer and the diagnostics under Reports.
