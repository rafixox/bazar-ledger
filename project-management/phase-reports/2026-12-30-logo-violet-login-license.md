# Logo, Bazar Violet, split login, proprietary license

Owner approved logo B on 2026-12-30: abstract ব, deep violet
`#3e2a78`, dark `#d6cdf5`. Applied to app/installer icons, login,
create account, drawer, favicon, PDF header, wireless phone page,
README, light/dark/mono branding files, and wordmark notes.

Bazar Violet is now the full default palette in light and dark.
Selected, hover, focus, semantic, badge, snackbar, chart, and PDF
colors use the generated readable palette. A saved custom color is
preserved; default users receive violet. Rejected green/amber/mint
and khata branding do not return.

Login is a full-window 42/58 split with store, local-data, offline,
version, quiet update check, Update now/Later, and restart only with
permission. Language/theme chips and the Stay signed in toggle are
removed; theme follows saved/system, one small বাংলা/English link
remains, and the 7-day session is automatic. Sign in is primary.
Create account is a clear button: with no account it opens the short
form; with an account it explains that one exists and never
overwrites the account or data.

The app is proprietary: Copyright (c) 2026 Sebastian, all rights
reserved. `LICENSE`, package metadata, Cargo metadata, and bundle
metadata no longer claim MIT or another open-source license. Bundled
font OFL files remain for the fonts only.

README was rebuilt with the new logo, true CI/release/platform/
proprietary badges, fictional-data screenshots, features, install,
backup, cloud, stack, local run, limits, and license. GitHub
description/topics and rendered page are verified after push.

Audit evidence: 19 violet screenshots covering login, create, update,
Bangla dark, small Extra large, counter/ledger light/dark/Bangla,
payments, master, profile, reports, backup, and settings. PDF daily
and party samples rendered in Bangla/English and grayscale with the
violet ব header. Wireless Tauri tests cover the phone page.

Verification: cargo fmt --all --check, cargo clippy --workspace
--all-targets -- -D warnings, cargo test --workspace 86 passed,
Tauri cargo test 5 passed and clippy clean, pnpm lint, typecheck,
test 158 passed, build. Owner Mac/phone retest pending.
