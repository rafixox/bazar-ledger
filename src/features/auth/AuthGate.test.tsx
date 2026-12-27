// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";
import { AuthGate } from "./AuthGate";

const t = messages("en");
const base = {
  t,
  locale: "en" as const,
  date: "2026-12-27",
  dateFormat: "d-mmm-yy" as const,
  theme: "system" as const,
  onLocaleChange: vi.fn(),
  onThemeChange: vi.fn(),
  onDateChange: vi.fn(),
  onUnlocked: vi.fn(),
};

afterEach(() => cleanup());

describe("setup wizard", () => {
  it("validates store name, then password, step by step", async () => {
    const user = userEvent.setup();
    render(
      <AuthGate
        {...base}
        status={{ setup_complete: false, store: null, username: null, auto_lock_minutes: 0, session_expires_at: null, session_expired: false, unlocked: false }}
      />,
    );
    expect(screen.getByRole("heading", { name: t.setupWelcome })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: t.continueLabel }));
    expect(screen.getByText(t.valStoreName)).toBeTruthy();
    await user.type(screen.getByLabelText(new RegExp(t.storeName)), "Rahim Traders");
    await user.click(screen.getByRole("button", { name: t.continueLabel }));
    await user.type(screen.getByLabelText(new RegExp(t.username)), "rahim");
    await user.type(screen.getByLabelText(new RegExp(`^${t.password}`)), "short");
    await user.click(screen.getByRole("button", { name: t.continueLabel }));
    expect(screen.getByText(t.valPasswordShort)).toBeTruthy();
  });
});

describe("login", () => {
  it("shows store name, exact login label, and recovery entry", () => {
    render(
      <AuthGate
        {...base}
        status={{
          setup_complete: true,
          store: { store_name: "Rahim Traders", owner_name: "Rahim", phone: null, address: null },
          username: "rahim",
          auto_lock_minutes: 0, session_expires_at: null, session_expired: false, unlocked: false,
        }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Rahim Traders" })).toBeTruthy();
    expect(screen.getByRole("button", { name: t.loginButton })).toBeTruthy();
    expect(screen.getByRole("button", { name: t.forgotPassword })).toBeTruthy();
    expect((screen.getByLabelText(new RegExp(t.username)) as HTMLInputElement).value).toBe("rahim");
    // Stay signed in for 7 days is on by default.
    expect(
      screen.getByRole("checkbox", { name: t.staySignedIn }).getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("explains an expired 7-day session in plain words", () => {
    render(
      <AuthGate
        {...base}
        status={{
          setup_complete: true,
          store: { store_name: "Rahim Traders", owner_name: "Rahim", phone: null, address: null },
          username: "rahim",
          auto_lock_minutes: 0,
          session_expires_at: null,
          session_expired: true,
          unlocked: false,
        }}
      />,
    );
    expect(screen.getByText(t.sessionExpired)).toBeTruthy();
  });
});
