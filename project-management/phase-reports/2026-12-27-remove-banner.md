# Remove add-three-things banner from New sale (2026-12-27)

Owner feedback: "remvoe the add there three things batner form new
sale" (remove the add these three things banner from New sale).

## Change

- The setup checklist banner ("First, add these three things" with
  1. Add farmer, 2. Add wholesaler, 3. Add an item in Master data)
  is removed completely from the New sale counter, in every state
  (fresh empty, partial data, dummy data, editing).
- No replacement banner and no empty gap: the sale form starts
  directly under the New sale heading, so Add line and Note are
  visible without scrolling at 1366x768.
- Helpful paths stay where they belong: Add button beside each
  picker, empty-dropdown enroll action, Master data tabs, first-run
  setup wizard.
- Dead code removed: `.setup-checklist` CSS rules and the
  `setupTitle`, `addItemFirst`, `setupHint` i18n keys (EN/BN).
- Regression test: fresh counter renders no banner and keeps the
  Add farmer / Add wholesaler paths.

## Evidence

Rendered with mocked Tauri bridge, fictional data (Rahim Traders):
counter-banner-before (fresh, banner present), counter-fresh-no-banner
(1366x768 EN light), counter-dummy-no-banner, counter-fresh-small-xlarge
(800x550 Extra large text, sticky save bar), counter-fresh-bangla-dark,
counter-dummy-burgundy-dark. No gap left, no overflow.

Tests: cargo 70, pnpm 124 (1 new), lint/typecheck/build/fmt/clippy
clean. Version 0.6.3. Owner Mac retest pending: update in-app,
fresh and existing counter start clean.
