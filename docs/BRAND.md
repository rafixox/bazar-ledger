# Bazar Ledger brand identity

The identity comes from the product itself: a Bangladeshi market khata.
Ledger paper, bottle green ink, turmeric and marigold, brick, jute. It is
not a blue or purple software palette, and it is not copied from another
app. The same colors run through the interface, the hand drawn logo, the
app icons, the PDF reports, and the README screenshots.

## Palette

### Light theme, khata paper

| Token | Hex | Role |
| --- | --- | --- |
| `--bg` | `#efe5cf` | Khata paper page behind the panels |
| `--surface` | `#fbf5e6` | Rice paper panel |
| `--surface-raised` | `#fffaf0` | Inputs, popovers, dialogs |
| `--surface-muted` | `#e6d9bc` | Jute tint for muted areas and the footer strip |
| `--text` | `#1f2a1c` | Ledger ink, main text |
| `--muted` | `#57543c` | Secondary text, olive brown |
| `--border` | `#cbb98f` | Jute ruling lines |
| `--border-strong` | `#a68f5e` | Input and table head borders |
| `--brand` | `#0e4d31` | Bottle green, drawer and primary actions |
| `--brand-deep` | `#093a24` | Bottle green pressed and hover |
| `--brand-text` | `#fbf5e6` | Cream text on bottle green |
| `--accent` | `#0e5c3a` | Links, headings, selected marks |
| `--turmeric` | `#7c4d00` | Turmeric text, due and warning |
| `--marigold` | `#df9a26` | Marigold fill, active drawer item, logo pans |
| `--marigold-text` | `#2a1d05` | Ink text on marigold |
| `--brick` | `#9c3a1c` | Brick, wholesaler side and money out |
| `--farmer` | `#205c2e` | Paddy green, farmer payable |
| `--wholesaler` | `#9c3a1c` | Brick, wholesaler receivable |
| `--money-in` | `#0e5c3a` | Received from wholesalers |
| `--money-out` | `#9c3a1c` | Paid to farmers |
| `--due` | `#7c4d00` | Due and warning text |
| `--due-surface` | `#f7e3b0` | Due and notice background |
| `--paid` | `#1d6636` | Paid and posted stamp |
| `--voided` | `#6b6250` | Voided records, with strikethrough and label |
| `--danger` | `#a12218` | Stamp red, destructive actions and errors |
| `--focus` | `#2b4c9b` | Fountain pen ink focus ring |
| `--selected` | `#0e4d31` | Selected and primary fill |
| `--disabled` | `#8a7f63` | Disabled text and marks |
| `--chart-1` to `--chart-4` | `#0e5c3a`, `#df9a26`, `#9c3a1c`, `#2b4c9b` | Report series, in this order |

### Dark theme, ink at night

| Token | Hex | Role |
| --- | --- | --- |
| `--bg` | `#12180f` | Green black ink page |
| `--surface` | `#1b2417` | Panel |
| `--surface-raised` | `#232f1e` | Inputs, popovers, dialogs |
| `--surface-muted` | `#2a3622` | Muted areas and footer strip |
| `--text` | `#f2e9d3` | Rice paper text |
| `--muted` | `#c9bd9c` | Secondary text |
| `--border` | `#4a5a3c` | Ruling lines |
| `--border-strong` | `#6b7d55` | Input and table head borders |
| `--brand` | `#0d2f1e` | Drawer at night |
| `--brand-text` | `#f2e9d3` | Cream text on the drawer |
| `--accent` | `#9fd08a` | Links, headings, selected marks |
| `--turmeric` and `--marigold` | `#f2c14e` | Due, warning, active drawer item, focus |
| `--brick` and `--wholesaler` | `#f0a58a` | Wholesaler side and money out |
| `--farmer` | `#a9d18e` | Farmer payable |
| `--money-in` and `--paid` | `#8fd0a8` | Received and paid |
| `--due-surface` | `#3d3312` | Due and notice background |
| `--voided` | `#a99e82` | Voided records, with strikethrough and label |
| `--danger` | `#ff9d8a` | Errors and destructive actions |
| `--focus` | `#f2c14e` | Marigold focus ring |
| `--selected` | `#2e7d4f` | Selected and primary fill |
| `--disabled` | `#7d8468` | Disabled text and marks |

## Color meaning

Color is useful here, not decoration. The farmer side is always paddy
green and the wholesaler side is always brick, in the footer totals, on
profile balances, and next to the party kind icon. Money in is bottle
green, money out is brick, due is turmeric on a pale turmeric ground,
paid and posted are green stamps, voided is muted with a strikethrough.
Every colored value keeps its text label, so meaning never depends on
color alone.

## Contrast evidence

Measured with the WCAG relative luminance formula on 2026-12-26. Text
pairs meet WCAG AA (4.5 to 1 or better) in both themes.

Light theme, on `--surface` `#fbf5e6`:

| Pair | Ratio |
| --- | --- |
| Main text `#1f2a1c` | 13.73 |
| Secondary text `#57543c` | 7.05 |
| Accent and money in `#0e5c3a` | 7.39 |
| Farmer payable `#205c2e` | 7.34 |
| Wholesaler receivable and money out `#9c3a1c` | 6.36 |
| Due and turmeric `#7c4d00` | 6.61 |
| Paid `#1d6636` | 6.42 |
| Danger `#a12218` | 7.00 |
| Focus ring `#2b4c9b` | 7.40 |
| Cream on bottle green drawer | 9.09 |

Dark theme, on `--surface` `#1b2417`:

| Pair | Ratio |
| --- | --- |
| Main text `#f2e9d3` | 13.25 |
| Secondary text `#c9bd9c` | 8.57 |
| Accent `#9fd08a` | 9.05 |
| Farmer payable `#a9d18e` | 9.30 |
| Wholesaler receivable and money out `#f0a58a` | 7.97 |
| Due, turmeric, and focus `#f2c14e` | 9.54 |
| Paid and money in `#8fd0a8` | 8.96 |
| Danger `#ff9d8a` | 7.96 |
| Cream on selected green `#2e7d4f` | 4.64 |

## Typography

Four open licensed families, bundled locally in `src/assets/fonts` with
their SIL Open Font License 1.1 files. No runtime web font loading, so
the app stays fully offline.

- **Hind Siliguri** (400, 500, 600, 700), the interface font. It was
  drawn for Bengali first and carries a matching Latin, so Bangla and
  English sit in one voice instead of Bangla falling back to whatever the
  operating system happens to have. It reads fast at small sizes in dense
  ledger tables.
- **Fraunces** (600 to 700), the Latin display font for the wordmark,
  panel headings, and profile names. Its soft, old style serif shapes
  feel like print on a khata cover and a painted market signboard, not a
  software template.
- **Noto Serif Bengali** (600 to 700), the Bangla display companion, so a
  Bangla heading has the same printed weight as a Latin one.
- **IBM Plex Mono** (500, 600), the figures font. Money, quantities,
  totals, and balances are set in tabular mono figures so columns of
  taka line up digit under digit at a busy counter. Bangla digits fall
  back to Hind Siliguri, which keeps them in the same family as the
  surrounding Bangla text.

Type scale: interface text 15px, labels 13.5px semibold, table heads
11.5px uppercase with letterspacing, panel headings 17px display, profile
balance 24px figures, counter total 22px figures, small meta text 12.5px.
Line height 1.45 for interface text and 1.4 in tables.

## Logo and icons

The mark stays the hand drawn balance scale on an open ledger book. Only
the color treatment changed: bottle green ground `#0e4d31`, cream lines
`#fbf5e6`, marigold pans `#df9a26`, paddy green produce `#8fbf5a`, brick
weight `#c65a35`. Platform icons, the favicon, and the in-app mark are
all generated from `docs/branding/logo-mark.svg`. PDF reports carry a
bottle green header band with a marigold rule.

## Do and do not

Do:

- Use the tokens. Never hardcode a color in a component.
- Keep farmer green and wholesaler brick consistent everywhere.
- Keep the label next to every colored amount.
- Set money and quantities in the figures font.
- Keep corners at 4px or less (DEC-011).

Do not:

- Do not bring back the old generic palette. A guard test in
  `src/app/styles.test.ts` fails if those colors return.
- Do not use blue or purple gradients, glass effects, or soft shadows
  for decoration.
- Do not load fonts or images from the network at runtime.
- Do not use color as the only signal for due, paid, or voided state.
- Do not set Bangla text in a Latin only font stack.
