# Branding

The Bazar Ledger mark is the Bengali letter ব reduced to three strokes:
matra bar, right stem, and bowl ring. It is the first letter of বাজার,
drawn on a 96-unit grid with one 10-unit stroke and generous negative
space. Flat colour only. No gradients, stock art, or AI-generated image.

- Primary: deep violet `#3e2a78`
- Dark surfaces: `#d6cdf5`
- Monochrome: black on light, white on dark, for print, stamp, and PDF
- Wordmark: "Bazar Ledger" in IBM Plex Sans SemiBold, sentence case,
  tracking -1%
- Clear space: 12 grid units (one eighth of mark width) on all sides
- Minimum sizes: mark alone 16px; mark with wordmark 24px height
- App tile: violet field, white mark at about 65% of tile width

Files:

- `logo-mark.svg`: violet app tile and icon source
- `logo.svg`: mark plus wordmark for README and documents
- `logo-light.svg` / `logo-dark.svg`: plain mark for light/dark surfaces
- `logo-mono-black.svg` / `logo-mono-white.svg`: one-colour versions
- `logo-mark.png`: 1024x1024 render used to generate platform icons

Regenerate after editing the mark:

```sh
rsvg-convert -w 1024 -h 1024 docs/branding/logo-mark.svg -o docs/branding/logo-mark.png
pnpm tauri icon docs/branding/logo-mark.png
rm -rf src-tauri/icons/android src-tauri/icons/ios
cp docs/branding/logo-mark.svg public/favicon.svg
```

The in-app mark is the same geometry in `LogoMark`
(`src/shared/ui/icons.tsx`). Interface icons are one hand-drawn set in
that file. No emojis in the interface.
