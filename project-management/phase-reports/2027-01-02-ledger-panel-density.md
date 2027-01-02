# Ledger panel density (TASK-479, v0.8.7)

Owner screenshot 2027-01-02: "is this ui exped fro sll window" -
the live ledger showed huge stacked cards (date, farmer,
wholesaler, items, total each full width), about 2.5 sales
visible, pagination below.

## Root cause

1. `.ledger` is a CSS container, but the stacked-card fallback
   triggered at a 56rem (896px) panel width - a normal split or
   maximized panel - and older window-width card rules fired at
   760px.
2. Under 1100px the stacked layout forced both panels visible,
   so a maximized ledger fell below the counter instead of
   staying maximized.

## Fix

- Dense table is the default at normal desktop and split-panel
  widths: date/time, farmer, wholesaler, items with commission
  detail, total, Saved stamp, actions, vertically centered, no
  ellipsis, hover highlight.
- Panel at or below 896px: compact table columns (fixed layout,
  smaller type/padding, item column keeps the largest share).
- Panel at or below 672px: tighter columns, smaller avatars.
- Stacked cards only at panel 560px or below, with full labels.
- Window-width card rules moved from 760px to 560px.
- Maximized counter/ledger stays maximized in the stacked
  layout (1100px, Extra large 1400px, Large 1280px); only split
  mode stacks both panels. The header restore button returns.
- Audit: payments, master, and reports use dense list rows with
  no card fallback; profile and price tables compact their
  columns at 900px instead of stacking.

## Proof (real app, fictional dummy data, Xvfb)

Screenshots inspected at 1920 split English, 1600 split Bangla,
1366 split Bangla/English, 1100 maximized Bangla, 900 maximized
Bangla (owner scenario), 800 maximized English, 1366 Extra large
maximized Bangla, 900 dark Bangla, and a 70/30 split where the
narrow ledger panel shows labelled cards. Payments, master, and
reports screens inspected dense at 1366 Bangla. Saved:
docs/screenshots/ledger-dense-900-bangla.png,
ledger-dense-split-bangla.png,
ledger-dense-extra-large-bangla.png,
ledger-cards-narrow-panel-bangla.png.

Guard tests in src/app/styles.test.ts pin the container
breakpoints, card fallback only in the 35rem block, no 760px
window card rule, and the maximized-panel rule.

Owner Mac retest pending.

Release evidence: commit 4b6decc, CI 53267150614 success,
release workflow 53267328812 success, v0.8.7 published Latest,
updater latest.json 0.8.7 with 11 platforms, 11 signed.
Cargo workspace, clippy, fmt green; frontend lint, typecheck,
198 tests, build, Tauri check green. Mac DMG 22,404,278 bytes
SHA-256 0d86e304dae5f2564bf2c48ff3a2e23a60d2cea4392a3e904495ae83c345c85d;
Windows setup 7,500,050 bytes SHA-256
5677f973b9e1f12b40c3a9dbb4f1739221ae885e3c977ac277eba0591891ea85.
Both OS-unsigned (BLK-012).
