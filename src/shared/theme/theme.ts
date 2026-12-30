import { DEFAULT_COLOR, DEFAULT_DARK_COLOR, generatePalette, parseHex, type PaletteMode } from "./palette";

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
  const palette = generatePalette(parsed ?? DEFAULT_COLOR, resolved);
  const vars = { ...palette.vars };
  if (!parsed) {
    // The approved logo colours are the exact default accents. Generated
    // surfaces and semantics keep both modes readable.
    if (resolved === "light") {
      vars["--accent"] = DEFAULT_COLOR;
      vars["--selected"] = DEFAULT_COLOR;
      vars["--accent-text"] = "#ffffff";
    } else {
      vars["--accent"] = DEFAULT_DARK_COLOR;
      vars["--selected"] = DEFAULT_DARK_COLOR;
      vars["--accent-text"] = "#24164d";
      vars["--accent-hover"] = "#e6def9";
      vars["--accent-active"] = "#f2eefc";
    }
  }
  for (const [name, value] of Object.entries(vars)) {
    root.style.setProperty(name, value);
  }
  if (parsed) {
    root.dataset.customColor = parsed;
    localStorage.setItem(CUSTOM_COLOR_KEY, parsed);
  } else {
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
