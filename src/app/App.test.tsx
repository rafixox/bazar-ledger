// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      media: "(prefers-color-scheme: dark)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("first run", () => {
  it("opens on the counter with English, system theme, and empty states", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Bazar Ledger" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Counter" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Live ledger" })).toBeTruthy();
    expect(document.documentElement.dataset.themePreference).toBe("system");
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByText(/installed desktop app/)).toBeTruthy();
  });

  it("restores stored Bangla locale and dark theme", () => {
    localStorage.setItem("bazar-ledger-locale", "bn");
    localStorage.setItem("bazar-ledger-theme", "dark");
    render(<App />);
    expect(document.documentElement.lang).toBe("bn");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByRole("heading", { name: "বাজার লেজার" })).toBeTruthy();
  });
});
