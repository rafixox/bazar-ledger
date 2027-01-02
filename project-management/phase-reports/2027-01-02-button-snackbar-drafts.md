# Button feedback, snackbar, proper messages, sale drafts (2027-01-02)

TASK-477 and TASK-478. Owner feedback with Mac screenshots:
button success/failure animation, snackbar top right taller/wider,
proper messages, and a commission error that looked wrong
(gross ৳1,517.82, manual commission ৳400, Full sale 5%, missing kg
weight, raw `validation: commission cannot be more than the sale
total` in a red bottom bar). Follow-up same morning: sale drafts.

## Commission investigation

Rust math was correct for the exact visible case. New test
`manual_commission_owner_case_and_bounds_all_modes_bases` proves
Per product and Full sale, percent and per-kg, quantity 12.34,
price 123, gross 1517.82, missing pack kg, khajna 1% = 15.18:
manual 400 and manual equal to gross pass preview and save;
1517.83 fails both. The false-looking error was frontend state
and presentation, three root causes:

1. `SaleEntry` kept an old preview error visible during the 250ms
   debounce and while the corrected preview was in flight. Now the
   error clears the moment inputs change.
2. Inline `.notice` errors were fixed-position by authoritative
   CSS, so form errors became floating bottom snackbars. Inline
   notices are in-place again; completed actions use `.snackbar`.
3. Tauri double-prefixed errors (`validation: validation:...`) and
   the frontend appended raw English after a Bangla headline. The
   boundary emits one code; `errorText` strips repeated prefixes
   and maps audited Rust details to plain Bangla/English sentences.
   Unknown Bangla detail shows the Bangla headline only.

Adjust commission validates against current gross and shows the
proper message under the field before applying. Settings Arot
save now refreshes the counter preview.

## Button feedback and snackbar

Shared `ActionButton` root for major actions: success shows check
+ Done with success tint, failure shows Try again with danger tint
and shake, exact label returns after 1.5s. Keyboard form submit
counts, reduced motion removes shake/pop, save is never delayed,
snackbar status/alert announces the result. Open-only buttons opt
out. `SnackbarStack` sits top right, taller and wider, icon, close,
action (Undo/Open), max three stacked, hover/focus pauses dismiss,
small window full width at top with margin. Success/error/info are
tinted surfaces, never a giant red block. Completed actions say
what happened (Sale saved, Draft saved, Changes saved).

## Sale drafts (schema v13)

New sale: Save sale primary, Save draft secondary, Cancel quiet,
Drafts (count). Empty or already-saved forms cancel silently;
unsaved typing asks exact discard confirmation, safe Cancel
focused. Drafts persist in local DB tables separate from
transactions/ledger, across restart and lock, with saved-time
indicator. Multiple drafts in a list dialog: farmer, wholesaler,
items, total, sale date, saved time. Resume restores parties,
lines, quantity, unit, price, note, manual commission, sale date;
stale inactive/merged party, item, or unit warns plainly. Saving
the sale deletes its draft; a failed sale keeps it. Edit sale has
no draft actions. Drafts never change balances, ledger, reports,
or profit. Local backups include and count drafts; cloud copies
strip them as device-local unfinished work. Old backups preview
with 0 drafts and migrate.

## Evidence

- `cargo fmt --check`, `cargo clippy --workspace --all-targets
  -- -D warnings`: clean.
- `cargo test --workspace`: 107 passed, 0 failed.
- `pnpm lint`, `pnpm typecheck`, `pnpm test`: 195 passed.
- `pnpm build`: built. `cargo check` src-tauri: passes
  (pre-existing keyring unused warning on Linux).
- Screenshots in `docs/screenshots/`: draft-actions-snackbar-
  success, draft-list-dialog, draft-list-bangla,
  draft-bangla-small-extra, snackbar-error-bangla-adjust,
  commission-adjust-success, button-failure-snackbar.
  Fictional data only; temporary harness deleted and verified
  absent before commit.
