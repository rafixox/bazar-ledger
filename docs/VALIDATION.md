# Inline validation and date/time display

Owner Mac feedback 2026-12-26 on v0.2.5: "add proper validation, in
field, with proper message" (counter unit and price empty, Save still
active, nothing flagged) and "show with date time, with AM PM" (ledger
rows showed date only).

## Validation pattern

One pattern everywhere, documented here so it stays consistent:

- The save button stays enabled. Pressing it always explains what is
  wrong instead of doing nothing. It is disabled only while a save is
  running (double submit guard), for exact-duplicate enrollment, and
  when the duplicate check itself failed. Those states already show
  their reason on screen.
- Every required field validates in place: error border, alert icon,
  and a plain message directly under the field, in English and Bangla.
  Messages name the field and the fix: "Select a unit", "Enter unit
  price", "Quantity must be more than 0". Never "Invalid input".
- Timing: a message appears when the field is left (blur) or on a
  save attempt, and clears as soon as the value is fixed. Save focuses
  and scrolls to the first invalid field. The notice bar is only a
  backup summary ("Check the marked fields").
- Warnings are distinct from errors and never block saving: paying
  more than the due amount warns that the extra stays as advance.
  Duplicate-party warnings stay a warning panel with its own
  confirmation checkbox, separate from field errors.
- Accessibility: `aria-invalid` and `aria-describedby` point at the
  message; the error border uses the danger token in light, dark, and
  custom themes, and the focus ring stays the focus token so error
  and focus never look the same.
- No native browser validation bubbles: forms use `noValidate` and
  the shared `TextField`, `SearchableSelect`, `DatePicker`, and
  `Checkbox` error props (`src/shared/validation/`).
- Rust validation stays the authority. UI rules mirror it, and a Rust
  validation error maps back to its field (`fieldForRustError`) as
  well as the notice bar.

Rules per form: counter farmer, wholesaler, item, unit required,
quantity and unit price more than 0, note under 500 characters;
enrollment name required, phone format when typed, opening balance
0 or more, different-person confirmation; payments party, amount
more than 0, method, reference length, overpayment advance warning;
master item and unit name, unit symbol, price rule item, unit, price
more than 0; merge keep party, duplicate party, not the same party,
confirmation; profile edit name and phone, payment and opening
amount, merge duplicate and confirmation, date range; edit and void
reason required, payment edit amount more than 0; backup import and
restore confirmation; settings hex color; reports party picker and
date range.

## Date and time display

- Ledger, payments, profile selling/buying/payments/ledger tabs, and
  reports party ledger show date and time: "26 Dec 26, 9:41 AM".
- The date part is the selected business date. The time part is the
  real local time the record was entered, converted from the stored
  UTC `created_at`. A backdated sale keeps its business date and
  shows when it was typed in. Times are never invented; records
  without a timestamp show the date only.
- 12 hour with AM/PM is the default. Settings, Time format offers
  24 hour, with a live preview. The choice is stored on the device
  and applies immediately. Bangla shows Bangla numerals with AM/PM.
- Backup preview created time, diagnostics last backup, and profile
  enrolled time show full date and time. Business date, daily
  report date, and date-range pickers stay date only. Internal
  storage, backup files, and CSV stay ISO.

## Proper localized messages (owner, 2027-01-02)

Rust stays the validation authority, but raw backend text never
reaches the operator. The Tauri boundary emits one error code, and
the frontend maps audited validation/conflict/domain details to a
plain sentence in the app language: full Bangla in Bangla UI, full
English in English UI, no `validation:` prefix, no mixed-language
leak. SQL, UUID, and storage details stay hidden behind the localized
headline. Unknown details in Bangla show the Bangla headline only.
Completed actions say what happened (Sale saved, Draft saved,
Changes saved), not the button name. A stale preview error clears
the moment sale inputs change, so corrected values never sit beside
an old error.
