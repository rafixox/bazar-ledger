// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
    expect(screen.getByRole("button", { name: /Counter/ })).toBeTruthy();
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

describe("resizable counter and ledger panels", () => {
  it("resizes by keyboard, presets, and double-click reset, and persists", async () => {
    const user = userEvent.setup();
    render(<App />);
    const divider = screen.getByRole("separator", { name: /Resize counter/ });
    expect(divider.getAttribute("aria-valuenow")).toBe("42");
    divider.focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(divider.getAttribute("aria-valuenow")).toBe("46");
    await user.keyboard("{Home}");
    expect(divider.getAttribute("aria-valuenow")).toBe("25");
    await user.keyboard("{End}");
    expect(divider.getAttribute("aria-valuenow")).toBe("70");
    await user.keyboard("2");
    expect(divider.getAttribute("aria-valuenow")).toBe("42");
    await user.keyboard("{ArrowLeft}");
    expect(divider.getAttribute("aria-valuenow")).toBe("40");
    fireEvent.doubleClick(divider);
    expect(divider.getAttribute("aria-valuenow")).toBe("42");
    expect(JSON.parse(localStorage.getItem("bazar-ledger-counter-layout") ?? "{}")).toEqual({
      ratio: 42,
      mode: "split",
    });
  });

  it("maximizes each panel, restores via rail and Escape, and preserves the sale form", async () => {
    const user = userEvent.setup();
    render(<App />);
    const quantity = screen.getByLabelText(/Quantity/);
    await user.type(quantity, "12");
    const note = screen.getByLabelText(/Note/);
    await user.type(note, "keep me");

    const maximizeButtons = screen.getAllByRole("button", { name: "Maximize panel" });
    expect(maximizeButtons).toHaveLength(2);
    await user.click(maximizeButtons[1] as HTMLElement);
    expect(screen.getByRole("button", { name: /Counter: Restore/ })).toBeTruthy();
    expect((screen.getByLabelText(/Quantity/) as HTMLInputElement).value).toBe("12");
    await user.click(screen.getByRole("button", { name: /Counter: Restore/ }));
    expect(screen.getByRole("separator", { name: /Resize counter/ })).toBeTruthy();
    expect((screen.getByLabelText(/Note/) as HTMLInputElement).value).toBe("keep me");

    await user.click(screen.getAllByRole("button", { name: "Maximize panel" })[0] as HTMLElement);
    expect(screen.getByRole("button", { name: /Live ledger: Restore/ })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("separator", { name: /Resize counter/ })).toBeTruthy();
    expect((screen.getByLabelText(/Quantity/) as HTMLInputElement).value).toBe("12");
  });

  it("restores persisted layout and density on launch", async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      "bazar-ledger-counter-layout",
      JSON.stringify({ ratio: 60, mode: "ledger" }),
    );
    localStorage.setItem("bazar-ledger-density", "compact");
    const { container } = render(<App />);
    expect(screen.getByRole("button", { name: /Counter: Restore/ })).toBeTruthy();
    expect(container.querySelector(".density-compact")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("button", { name: /Density: Compact/ })).toBeTruthy();
  });

  it("restores persisted text size and scales the root font token", () => {
    localStorage.setItem("bazar-ledger-text-size", "extra-large");
    const { container } = render(<App />);
    expect(container.querySelector(".text-extra-large")).toBeTruthy();
    expect(document.documentElement.style.getPropertyValue("--font-scale")).toBe("1.3");
  });
});

describe("left drawer", () => {
  it("collapses to an icon rail, persists, and expands again", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole("button", { name: "Settings" })).toBeTruthy();
    await user.click(screen.getAllByRole("button", { name: "Collapse menu" })[0]!);
    expect(localStorage.getItem("bazar-ledger-drawer")).toBe("collapsed");
    await user.click(screen.getAllByRole("button", { name: "Expand menu" })[0]!);
    expect(screen.getByRole("button", { name: "Settings" })).toBeTruthy();
    expect(localStorage.getItem("bazar-ledger-drawer")).toBe("expanded");
  });

  it("restores collapsed state and navigates from the rail", async () => {
    localStorage.setItem("bazar-ledger-drawer", "collapsed");
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Payments" }));
    expect(screen.getByRole("tab", { name: /Pay farmer/ })).toBeTruthy();
  });

  it("nav has five places including backup and settings open in a dialog", async () => {
    const user = userEvent.setup();
    render(<App />);
    for (const name of ["Counter", "Master data", "Payments", "Reports", "Backup and restore"]) {
      expect(screen.getByRole("button", { name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) })).toBeTruthy();
    }
    await user.click(screen.getByRole("button", { name: /Backup and restore/ }));
    expect(screen.getByRole("heading", { name: "Backup and restore" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Backup to file/ })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("dialog", { name: "Settings" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: /Language/ })).toBeTruthy();
    await user.keyboard("{Escape}");
  });
});
