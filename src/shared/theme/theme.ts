import { generatePalette, parseHex, type PaletteMode } from "./palette";

export type ThemePreference = "light" | "dark" | "system";

export const CUSTOM_COLOR_KEY = "bazar-ledger-custom-color";

export function resolvedMode(preference: ThemePreference): PaletteMode {
  if (preference === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return preference;
}

export function applyTheme(preference: ThemePreference, customColor?: string | null): void {
  const resolved = resolvedMode(preference);
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themePreference = preference;
  localStorage.setItem("bazar-ledger-theme", preference);
  const parsed = customColor ? parseHex(customColor) : null;
  if (parsed) {
    const palette = generatePalette(parsed, resolved);
    for (const [name, value] of Object.entries(palette.vars)) {
      root.style.setProperty(name, value);
    }
    root.dataset.customColor = parsed;
    localStorage.setItem(CUSTOM_COLOR_KEY, parsed);
  } else {
    for (const name of Object.keys(generatePalette("#176b3a", resolved).vars)) {
      root.style.removeProperty(name);
    }
    delete root.dataset.customColor;
    localStorage.removeItem(CUSTOM_COLOR_KEY);
  }
}

export function storedTheme(): ThemePreference {
  const value = localStorage.getItem("bazar-ledger-theme");
  return value === "light" || value === "dark" || value === "system" ? value : "system";
}

export function storedCustomColor(): string | null {
  const value = localStorage.getItem(CUSTOM_COLOR_KEY);
  return value ? parseHex(value) : null;
}
