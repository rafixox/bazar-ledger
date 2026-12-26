export type ThemePreference = "light" | "dark" | "system";

export function applyTheme(preference: ThemePreference): void {
  const resolved =
    preference === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : preference;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themePreference = preference;
  localStorage.setItem("bazar-ledger-theme", preference);
}

export function storedTheme(): ThemePreference {
  const value = localStorage.getItem("bazar-ledger-theme");
  return value === "light" || value === "dark" || value === "system" ? value : "system";
}
