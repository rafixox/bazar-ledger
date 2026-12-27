# 2026-12-27 combined round (v0.2.7)

Owner feedback combined into one release: no scrollbars, Payments
space, party photos, dropdown above dialogs + one button height,
ledger full info, plain user-friendly labels, edit Cancel position.

## 1. No visible scrollbars

Global rule in `src/app/styles.css`: `scrollbar-width: none`,
`-ms-overflow-style: none`, `*::-webkit-scrollbar { display: none }`.
Every surface covered (main, counter, ledger, master, payments,
reports, profiles, dropdowns, date/time pickers, dialogs, settings,
app color, drawer, tables, text areas, diagnostics) on macOS,
Windows, Linux, all themes. No reserved gutter, full width, no
shift. Wheel/trackpad/keyboard/focus/pagination scrolling unchanged.
Rule in AGENTS.md + docs/UI_UX_GUIDELINES.md, guard tests in
styles.test.ts fail if gutter/thumb/track styling returns.

## 2. Payments space + drawer rail

Root causes: `.payments-simple` capped at 820px centered,
`.master-panel` capped at 980px centered, and at narrow widths the
drawer was forced to a 58px rail while markup stayed expanded
(brand, date, settings text clipped, nav icons pushed out, Alt text
showing). Fix: full-width payments grid, form left and Due summary +
Recent payments right, stacks on narrow; master full width; clean
forced rail at small widths with square centered icons, tooltips,
labels/shortcuts hidden, date reachable by expanding and in topbar.

## 3. Party photos

SQLite BLOB storage, not base64 (base64 only in the single-photo
display response). Rust validates magic bytes (JPG/PNG/WebP), fully
decodes, center-crops square, resizes to at most 256px, JPEG
quality ladder until stored size is at most 30 KB. Original never
stored, EXIF stripped by re-encode. Schema v6 adds `party_photos`
with size/dimension checks; migration backs up first; old backups
still preview/import. Lists carry only `has_photo`, avatar bytes
load lazily per party with a session cache; initials fallback on a
deterministic color. Photos travel inside backup files; preview
counts them; CSV, diagnostics, and logs exclude photo bytes.
Proof tests: 1600x1200 noisy image stored under 30 KB, 100 photos
under 3 MB total, backup round trip byte-identical, corrupt and
wrong-format uploads rejected with the old photo untouched.
UI: add/change/remove in enroll and profile edit, avatars in master
rows, pickers, profile header, ledger, payments. Optional always.

## 4. Dropdown portal + one button height

All popovers (searchable select, date, time) render in a portal at
the top layer, fixed to the trigger, above dialogs, flipping above
when space below is tight, capped height with internal scrolling
(no visible scrollbar), following resize/scroll. Never clipped by
dialog or panel overflow. Escape, outside click, keyboard selection
unchanged; a focus-timing bug from the portal mount was fixed so
calendar keyboard navigation keeps working.
One height token: every button, input, picker trigger, Add button,
tab, method button, and dialog action is `--control-h` (38px, 32px
compact density). Primary may be wider, never taller. Guard tests
assert the token and that 48px/52px heights never return.

## 5. Ledger full info

No truncation anywhere: names, codes, items, quantities, prices,
totals wrap fully. Multi-line sales stack each line as item name
plus `quantity unit x price = line total`. Wide screens use a full
table; small screens become labeled stacked cards (date/time,
farmer, wholesaler, lines, total, actions). No ellipsis, no
scrollbar. Pagination, search, item filter, edit/cancel, strike,
date+time AM/PM, avatars kept.

## 6. Plain labels (copy audit)

| Old | English now | Bangla now |
| --- | --- | --- |
| Posted | Saved | সংরক্ষিত |
| Voided | Cancelled | বাতিল |
| Void | Cancel | বাতিল করুন |
| Turnover | Total sales | মোট বিক্রি |
| Farmer payable | Due to farmers | কৃষকদের পাওনা |
| Wholesaler outstanding | Due from wholesalers | পাইকারদের বাকি |
| Opening balance | Old due (before app) | পুরনো বাকি (অ্যাপের আগের) |
| Price rules | Set prices | বাঁধা দাম |
| Enroll farmer/wholesaler | Add farmer/wholesaler | কৃষক/পাইকার যোগ করুন |
| Merge | Join | মেলান |
| Deactivate | Stop using | ব্যবহার বন্ধ করুন |
| Diagnostics | App health | অ্যাপের অবস্থা |
| Schema version | Data version | ডেটার সংস্করণ |
| Business date | Sale date | বিক্রির তারিখ |
| Method | How paid | কীভাবে দিলেন |
| Reference | Receipt no. (optional) | রসিদ নং (ইচ্ছামতো) |
| Import backup file | Bring in backup file | ব্যাকআপ ফাইল আনুন |

Due/advance proper names kept (Payable due, Advance paid,
Outstanding due, Advance received, Settled and Bangla equivalents).
Saved badge green, Cancelled muted with strike, Edited shown with
tooltip. Internal status values, audit actions, and technical docs
unchanged; only operator-facing words changed.

## 7. Edit Cancel position

Edit sale: lone top Cancel removed; bottom action pair, Cancel
secondary left of primary Save changes, same height and gap.
Cancelling with unsaved changes asks plainly (Discard your
changes? Keep editing / Discard); clean cancel is immediate.
Dialog actions elsewhere already pair Cancel with the primary at
the bottom at one height.

## Tests (2026-12-27, actually run)

- cargo fmt --all, clippy --workspace --all-targets -D warnings: pass
- cargo test --workspace: 56 passed (incl. 3 photo unit + 2 photo
  integration tests)
- pnpm lint, pnpm typecheck: pass
- pnpm test: 106 passed (20 files)
- pnpm build: pass

## Screenshots (real app, fictional dummy data)

docs/screenshots/v027-counter-ledger-wide.png, v027-ledger-split.png,
v027-counter-ledger-1366.png, v027-payments-wide.png,
v027-payments-1366.png, v027-payments-900.png, v027-master-wide.png,
v027-reports-wide.png, v027-small-900.png. No visible scrollbar in
any; ledger names/items wrap fully; Saved/Cancelled badges; photo
avatar and initials in master; payments full width with due summary
and recent payments; small window rail icons centered.

## Blockers

BLK-009 PRD.md missing; BLK-012 OS signing certificates; manual
Mac/Windows install/upgrade/update smoke IN_REVIEW; PDF Bangla
names render as ? with in-document note; smart backlog
TASK-422..436 untouched awaiting owner go-ahead.
