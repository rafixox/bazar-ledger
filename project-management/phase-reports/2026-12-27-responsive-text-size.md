# Responsive and text-size proof (2026-12-27)

Owner feedback: UI breaks on small screen with big font size; make
the UI optimized for all screen and font sizes, nothing out of
components.

## Method

Rendered measurement, not CSS reading: real React app with a mocked
Tauri bridge and fictional long-name data (Rahim Traders), headless
Chromium, overflow/clipping measured per element (right edge past
viewport, scroll size past client size on buttons/tabs/cells).
Matrix: 800x550, 900x600, 1024x640, 1366x768, 1920x1080; text
Small/Default/Large/Extra large; compact density; Bangla and
English; counter, ledger, payments, master, profile, enrollment,
dropdown open, reports, settings six tabs, app color, login,
expired login, setup wizard, sync connected with conflict.

## Breaks found (before)

- Stacked counter (<=1100px) crushed: inline split-ratio
  flex-basis made the entry panel 42% of the column height, form
  fields hidden under the sticky save bar, ledger rows clipped by
  sticky pagination. Same at 800x550 and 1024x640.
- Ledger columns overlapped at narrow width: party name + code
  nowrap pushed into the next column, totals clipped at the right
  edge, search squeezed to a sliver in the nowrap ledger head.
- Picker Add button overlapped the chevron in narrow item/unit
  fields; due detail ellipsized; party-link text clipped.
- Drawer at 901-1100px was neither expanded nor rail: wide drawer,
  square nav buttons, empty settings/lock boxes with hidden labels.
- Fixed control height clipped wrapped button/tab text at large
  font; no text-size setting existed at all.
- Payments side column squeezed instead of stacking at 800px.

## System (after)

- Text size setting in Settings, Appearance (Small 0.9, Default 1,
  Large 1.15, Extra large 1.3; EN/BN, persisted) sets
  `--font-scale` on the root so portal popovers scale too. Every
  font-size in the sheet and `--control-h` (38/32 compact) scale
  with it; no unscaled hardcoded font-size remains (guard test).
- Controls: min-height token, height grows with wrapped text,
  same-row buttons/tabs stretch to one height. Icon buttons stay
  square at the token height.
- Breakpoints respond to text size: counter stacks at <=1100px,
  at <=1280px with Large text, <=1400px with Extra large; drawer
  rails cleanly at <=1100px and <=1280px Extra large, with icon +
  tooltip for Settings and Lock now.
- Stacked counter scrolls as one page, panels at natural height,
  save bar sticky at the bottom, ledger below; inline split ratio
  overridden only in stacked layout.
- Ledger head wraps (search and item filter get real width),
  party links wrap name/code, picker row flexes from zero basis,
  dropdown options wrap, dialogs fit 100dvh with internal scroll,
  grids use minmax(min(...), 1fr) so no minimum exceeds the
  screen, payments stack at <=1100px.

## Evidence (after)

Every matrix cell: zero elements past the right edge, zero clipped
buttons/tabs/cells. Screenshots (fictional data) in
docs/screenshots/: responsive-counter-small-xlarge,
responsive-settings-sync-xlarge, responsive-payments-small-xlarge,
responsive-master-bangla-xlarge, responsive-reports-small-xlarge,
responsive-login-small-xlarge, responsive-setup-small-xlarge,
responsive-counter-bangla-large, responsive-counter-wide-xlarge.

Tests: cargo 70, pnpm 123 (4 new responsive guards, 1 text-size
persistence), lint/typecheck/build/clippy clean. Version 0.6.2.
Owner Mac retest pending: small window, Extra large text.
