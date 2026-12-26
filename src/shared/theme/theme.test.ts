// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyTheme, storedTheme } from "./theme";

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("first-run theme defaults", () => {
  it("defaults to system when nothing is stored", () => {
    expect(storedTheme()).toBe("system");
  });

  it("ignores an invalid stored value", () => {
    localStorage.setItem("bazar-ledger-theme", "neon");
    expect(storedTheme()).toBe("system");
  });

  it("keeps a stored preference and resolves system from the OS", () => {
    localStorage.setItem("bazar-ledger-theme", "dark");
    expect(storedTheme()).toBe("dark");
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    applyTheme("system");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.dataset.themePreference).toBe("system");
  });
});
