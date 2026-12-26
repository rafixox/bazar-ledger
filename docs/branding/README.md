# Branding

The Bazar Ledger mark is a balance scale (the দাঁড়িপাল্লা on every market
counter) standing on an open ledger book. Produce sits in one pan, a
weight in the other. Bottle green, cream, marigold, paddy green produce, and a brick weight, matching the khata palette in `docs/BRAND.md`. No gradients, no stock
art, no AI-generated image. It is drawn by hand as vector paths so it
stays readable at 32px and prints cleanly on a receipt or signboard.

Files:

- `logo-mark.svg`: the mark on its own. This is the app icon source.
- `logo.svg`: mark plus wordmark, for the README and documents.
- `logo-mark.png`: 1024x1024 render of the mark, used to generate the
  platform icons.

Regenerate the PNG and every platform icon (Tauri PNG sizes, Windows
`.ico` and Square/Store logos, macOS `.icns`) after editing the SVG:

```sh
rsvg-convert -w 1024 -h 1024 docs/branding/logo-mark.svg -o docs/branding/logo-mark.png
npm run tauri icon docs/branding/logo-mark.png
rm -rf src-tauri/icons/android src-tauri/icons/ios
cp docs/branding/logo-mark.svg public/favicon.svg
```

The app is desktop-only, so the generated Android/iOS icon folders are
removed. The in-app header mark is the same drawing as an inline SVG
component (`LogoMark` in `src/shared/ui/icons.tsx`); keep it in step with
`logo-mark.svg` if the mark changes.

Interface icons live in `src/shared/ui/icons.tsx`: one stroke weight,
round caps and corners, drawn for this app. No emojis anywhere in the
interface.
