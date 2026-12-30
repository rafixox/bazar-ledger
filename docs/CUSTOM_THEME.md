# Custom theme

The default color is Bazar Violet from the approved logo: deep violet
`#3e2a78` on light surfaces and `#d6cdf5` on dark. Users who already
picked a custom color keep it. Custom color remains a user option in
Settings, Appearance, so a market can match the app to its own
branding. Reset returns to Bazar Violet.

## How the palette is generated

The user picks one primary color, from preset swatches or a custom
hue, saturation, and lightness picker with a hex field. The app then
generates the whole palette in `src/shared/theme/palette.ts`:

- Secondary color: primary hue rotated +42 degrees (analogous).
- Tertiary color: primary hue rotated +180 degrees (complementary).
- Surfaces, background, and borders: primary hue at low saturation,
  light tints in light mode and dark shades in dark mode.
- Accent, hover, active, and selected states come from the primary.
  Focus and links come from the secondary color.
- Saturation is clamped to a professional range so neon picks stay
  usable. Gray, black, and white picks stay monochrome.

## Contrast guard

Every generated palette is checked with WCAG contrast ratios:

- Main text at least 7:1 on surfaces.
- Secondary text, focus, and semantic colors at least 4.5:1.
- Button text at least 4.5:1 on the accent color.
- Accent at least 3:1 on surfaces so controls stay visible.

If a primary is too light or too dark to read, its lightness is
adjusted automatically and the picker shows a plain note. Text is
never left unreadable.

## Semantic colors stay distinct

Success, warning, danger, farmer payable, and wholesaler receivable
keep their own hue families no matter the primary. If the primary hue
is close to a semantic hue, the semantic hue shifts inside its family
to stay recognizable. Labels always stay next to colored amounts, so
meaning never depends on color alone.

## Storage and backup

The custom color is stored on this device only, in local storage,
next to the theme mode, language, and density settings. It does not
travel inside `.bazarledger` backup files. A backup carries business
data; importing a backup from another market should not silently
recolor your app. Reset in Settings returns exactly to the default
colors.
