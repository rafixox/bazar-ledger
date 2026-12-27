# 2026-12-27 no visible scrollbars (v0.2.7)

Owner request, verbatim: "remove the scholar from all the system all
all component I don't want any scroll bars also code memory to follow
this." Standing design rule from 2026-12-27.

## Change

One global rule at the top of `src/app/styles.css`, covering every
element in every component and theme:

- `scrollbar-width: none` (standard/Firefox)
- `-ms-overflow-style: none` (legacy Edge/IE)
- `*::-webkit-scrollbar { display: none; width: 0; height: 0; }`
  (WebKit/Chromium webviews on macOS, Windows, Linux)

No per-component rules needed; the universal selector reaches main
window, counter and ledger panels, master lists, payments history,
reports, profile tabs, dropdown panels, date picker, dialogs,
settings, app color dialog, drawer, tables, text areas, and
diagnostics. No `scrollbar-gutter: stable`, so no space is reserved
and content uses full width with no layout shift or clipped right
edge. Scrolling still works by wheel, trackpad, keyboard arrows and
Page Up/Down, focus scrolls into view, dropdown keyboard navigation
and pagination unchanged. No scrollbar substitute added.

## Code memory

Rule recorded in `AGENTS.md` (engineering rules) and
`docs/UI_UX_GUIDELINES.md` (No visible scrollbars section) so future
agents follow it. Guard tests in `src/app/styles.test.ts` assert the
global hide for all three engines and fail if reserved gutter,
scrollbar-color, or visible thumb/track styling returns.

## Overflow audit

Every `overflow: auto/scroll` surface in styles.css is covered by the
universal rule: table wraps, picker option lists, time lists, main,
tab rows, counter panels, dialogs, drawer, profile, ledger wrap,
counter layout small window, update notes, theme/settings dialog
bodies, master list, report tabs, backup money wrap, profile tab
panels. No inline overflow styles in components. Screenshots from the
real app with fictional dummy data and overflowing content show no
scrollbar: docs/screenshots/v027-counter-ledger-wide.png,
v027-master-wide.png, v027-payments-wide.png, v027-small-900.png.

## Tests (2026-12-27, actually run)

- cargo fmt --all --check: pass
- cargo clippy --workspace --all-targets -- -D warnings: pass
- cargo test --workspace: 56 passed (combined round)
- pnpm lint, pnpm typecheck: pass
- pnpm test: 106 passed (20 files, incl. scrollbar guard tests)
- pnpm build: pass

## Blockers

BLK-009 PRD.md missing; BLK-012 OS signing certificates; manual
Mac/Windows install/upgrade/update smoke IN_REVIEW; smart backlog
TASK-422..436 untouched awaiting owner go-ahead.
