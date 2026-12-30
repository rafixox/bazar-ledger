# v0.7.7 primary height, secondary fill, photo chooser (2026-12-30)

Owner feedback (three screenshots, 2026-12-30): major action buttons
a little taller, secondary unchanged; secondary/filter controls need
a background (Old due looked plain white beside History); camera
entry must offer two options, device or Wi-Fi phone.

## Primary height

- `--primary-action-h: 44px` against `--control-h: 38px`; compact
  37px against 32px; text-size scaling multiplies both.
- Shared root `button.primary` / `button.danger-solid`, plus explicit
  contexts that previously pinned Save sale and Master toolbar to
  38px. Covers Save sale, Save payment/receipt, dialog Save changes,
  Record payment/receipt, Export/Restore backup, Update now, filled
  destructive confirms.
- Secondary, tabs, chips, icon and utility buttons keep 38px/32px;
  action rows center so a taller primary and a secondary share one
  baseline. Login Sign in/Create account stay 48px.
- Compact in-card primary choices (compact-action, picker empty
  action, theme preview) stay at control height; they are not major
  actions.
- Rendered proof: Payments Bangla primary 44px, ghost 38px; counter
  Save sale 44px; profile Record payment 44px; dialog 44px; login
  48px; small Extra large primary 57px, secondary 49px, no
  horizontal overflow. Screenshots:
  payments-bangla-primary-secondary.png, counter-primary-secondary.png,
  login-primary-secondary.png, profile-primary-secondary.png,
  dialog-primary-secondary.png, payments-small-extra-primary.png.

## Secondary background

- Tokens `--secondary-bg` (accent 7% over surface-muted),
  `--secondary-hover-bg` (13%), `--selected-strong-bg` (24% over
  surface). Derived from the accent, so violet default, custom
  colors, light, and dark all follow.
- Ghost buttons, payments mode/method, master/settings/profile/
  report tabs, Show inactive checkbox-row, segmented date-preset
  container, auth Create account: muted fill unselected, stronger
  tint plus accent border and inset ring selected.
- Icon-only and text-link utilities stay transparent; hover fills.
- Height and radius unchanged (38px, max 4px). Screenshots:
  payments-bangla-primary-secondary.png (Old due/History, method),
  payments-primary-secondary-light.png / -dark.png,
  master-secondary-tabs.png, profile-primary-secondary.png
  (date presets and tabs).

## Photo chooser

- One shared chooser everywhere: party Add/Change photo (profile
  edit and enrollment), sale receipt camera in Live ledger, payment
  receipt camera in Payments history. Two options with icons:
  Select from this device, Wi-Fi phone camera. Bangla/English,
  keyboard focus trap, Escape closes only the topmost dialog.
- Existing photo preview in the chooser; replace through either
  option; remove asks confirmation naming the photo.
- Enrollment (party not saved yet): Wi-Fi option shown disabled with
  the plain reason to save first, then use the profile.
- Device path: OS file picker, Rust reads the file (15 MB limit),
  magic-byte check JPG/PNG/WebP, party center-crop square max 256px
  stored at most 30 KB, receipt whole frame max 1200px stored at
  most 250 KB, EXIF stripped by re-encode, SQLite BLOB, never
  cloud-synced. New Tauri command `set_receipt_photo_file`; the
  service validates the sale/payment exists.
- Wi-Fi path unchanged Option A: temporary LAN server only while the
  dialog is open, random port, token over 128 bits, 5 minute expiry,
  wrong token 404, upload after close 410, 12 MB limit, magic-byte
  check, phone page capture/crop/retake/send/close, desktop preview
  Accept/Retake/Remove/Close, close disconnects the phone and asks
  for a rescan. Phone file input now `image/*` so Safari can decode
  and re-encode through canvas where supported; a decode failure
  shows a plain message. Direct HEIC bytes are still rejected by
  Rust with a plain choose-JPG message.
- Screenshots: photo-chooser-en.png (existing receipt preview,
  remove), photo-chooser-bn.png, photo-chooser-qr.png,
  photo-wireless-preview.png. The QR in the screenshot is a mock
  shape; the real app generates a real QR from the session URL.

## Tests

- pnpm test 163 passed (27 files), lint, typecheck, build green.
  New: PhotoChooserDialog tests (device/Wi-Fi EN+BN, Escape,
  preview, remove confirmation, receipt device save), profile edit
  chooser flow, styles guard tokens/selectors.
- cargo test --workspace 87 passed, clippy -D warnings, fmt check.
  New: receipt photo keeps frame and shrinks under 250 KB, HEIC
  magic rejected. Tauri crate `cargo check --all-targets` green
  locally; the wireless upload test (valid JPEG stored, non-image
  400, capture/accept attributes) compiles and runs in CI/release
  builds because this sandbox lacks webkit2gtk to link Tauri tests.

## Honest limits / owner retest

- Real Android and iPhone same-Wi-Fi flow, firewall prompt, and
  guest Wi-Fi behavior still need the owner's Mac and phone.
  Simulated tests cannot prove phone camera or HEIC behavior.
- Steps: same Wi-Fi, scan QR, allow private network if prompted,
  take photo, crop, send, desktop Accept; close on phone and on
  desktop, rescan for a new code; guest Wi-Fi should fail with the
  help text in the dialog.
