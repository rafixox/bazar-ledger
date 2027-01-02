// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";
import { AuthGate } from "./AuthGate";

const previewImportFile = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const importBackupFile = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const authStatus = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const completeSetup = vi.fn<(...args: unknown[]) => Promise<unknown>>();

vi.mock("../../shared/api/client", () => ({
  isDesktop: () => false,
  api: {
    login: vi.fn(async () => undefined),
    resetPasswordWithRecovery: vi.fn(async () => undefined),
    previewImportFile: (...args: unknown[]) => previewImportFile(...args),
    importBackupFile: (...args: unknown[]) => importBackupFile(...args),
    authStatus: (...args: unknown[]) => authStatus(...args),
    completeSetup: (...args: unknown[]) => completeSetup(...args),
  },
}));

const t = messages("en");
const base = {
  t,
  locale: "en" as const,
  date: "2026-12-27",
  dateFormat: "d-mmm-yy" as const,
  theme: "system" as const,
  onLocaleChange: vi.fn(async () => undefined),
  onThemeChange: vi.fn(async () => undefined),
  onDateChange: vi.fn(async () => undefined),
  onUnlocked: vi.fn(async () => undefined),
  onAuthStatusChange: vi.fn(async () => undefined),
};

const loginStatus = {
  setup_complete: true,
  has_credentials: true,
  store: { store_name: "Rahim Traders", owner_name: "Rahim", phone: null, address: null },
  username: "rahim",
  auto_lock_minutes: 0,
  session_expires_at: null,
  session_expired: false,
  unlocked: false,
};

function preview(hasLogin: boolean) {
  const summary = {
    counts: { parties: 1, items: 1, sales: 1, payments: 0, ledger_entries: 1, farmers: 1, wholesalers: 0, farmer_payments: 0, wholesaler_receipts: 0, party_photos: 0 },
    turnover: "100.00", received: "0.00", paid: "0.00",
    farmer_payable: "100.00", wholesaler_outstanding: "0.00",
    first_business_date: "2026-12-26", last_business_date: "2026-12-26",
  };
  return {
    path: "/tmp/backup.bazarledger", format: "bazar-ledger-backup",
    app_version: "0.7.1", schema_version: 10, created_at: "2026-12-28T10:00:00Z",
    counts: summary.counts, farmer_payable: "100.00", wholesaler_outstanding: "0.00",
    sales_total: "100.00", duplicate_party_groups: 0, file_sha256: "abc",
    summary, current_summary: summary, store_name: "Restored Traders", has_login: hasLogin,
  };
}

beforeEach(() => {
  previewImportFile.mockReset();
  importBackupFile.mockReset();
  authStatus.mockReset();
  completeSetup.mockReset();
  base.onUnlocked.mockReset();
  base.onAuthStatusChange.mockReset();
});

afterEach(() => cleanup());

describe("login", () => {
  it("shows store name, exact login label, recovery, and restore without export", () => {
    render(<AuthGate {...base} status={loginStatus} />);
    expect(screen.getByRole("heading", { name: "Rahim Traders" })).toBeTruthy();
    expect(screen.getByRole("button", { name: t.loginButton })).toBeTruthy();
    expect(screen.getByRole("button", { name: t.forgotPassword })).toBeTruthy();
    expect(screen.getByRole("button", { name: new RegExp(t.restoreBackup) })).toBeTruthy();
    expect(screen.getByText(t.exportNeedsSignIn)).toBeTruthy();
    expect(screen.queryByRole("button", { name: new RegExp(t.backupToFile) })).toBeNull();
    expect((screen.getByLabelText(new RegExp(t.username)) as HTMLInputElement).value).toBe("rahim");
    expect(screen.queryByRole("checkbox", { name: t.staySignedIn })).toBeNull();
    expect(screen.getByRole("button", { name: "বাংলা" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.dark })).toBeNull();
  });

  it("explains an expired 7-day session in plain words", () => {
    render(<AuthGate {...base} status={{ ...loginStatus, session_expired: true }} />);
    expect(screen.getByText(t.sessionExpired)).toBeTruthy();
  });

  it("restores from sign-in after preview and confirmation, then asks for the backup login", async () => {
    const user = userEvent.setup();
    previewImportFile.mockResolvedValue(preview(true));
    importBackupFile.mockResolvedValue({ safety_backup_path: "/tmp/safety.db", preview: preview(true) });
    authStatus.mockResolvedValue({ ...loginStatus, username: "restored" });
    render(<AuthGate {...base} status={loginStatus} />);
    await user.click(screen.getByRole("button", { name: new RegExp(t.restoreBackup) }));
    expect(await screen.findByText("backup.bazarledger")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: t.restoreBackup })).toBeTruthy();
    // Login page behind does not move: Sign in and Create account stay.
    expect(screen.getByRole("button", { name: t.loginButton })).toBeTruthy();
    expect(screen.getByRole("button", { name: t.createLogin })).toBeTruthy();
    expect(screen.queryByText(t.currentData)).toBeNull();
    await user.click(screen.getByRole("button", { name: t.restoreThisBackup }));
    expect(importBackupFile).not.toHaveBeenCalled();
    await user.click(screen.getByRole("checkbox", { name: new RegExp(t.importUnderstand) }));
    await user.click(screen.getByRole("button", { name: t.restoreThisBackup }));
    expect(await screen.findByText(new RegExp(t.signInAfterRestore))).toBeTruthy();
    expect(importBackupFile).toHaveBeenCalledWith("/tmp/backup.bazarledger", "abc");
    expect(base.onAuthStatusChange).toHaveBeenCalled();
    expect(base.onUnlocked).not.toHaveBeenCalled();
  });

  it("restore dialog Cancel and Escape return to clean login", async () => {
    const user = userEvent.setup();
    previewImportFile.mockResolvedValue(preview(true));
    render(<AuthGate {...base} status={loginStatus} />);
    await user.click(screen.getByRole("button", { name: new RegExp(t.restoreBackup) }));
    expect(await screen.findByRole("dialog", { name: t.restoreBackup })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: t.cancel }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText("backup.bazarledger")).toBeNull();
    expect(screen.getByRole("button", { name: t.loginButton })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: new RegExp(t.restoreBackup) }));
    expect(await screen.findByRole("dialog", { name: t.restoreBackup })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(importBackupFile).not.toHaveBeenCalled();
  });

  it("fresh computer: sign in first, create account is quiet, no forgot", async () => {
    const user = userEvent.setup();
    const fresh = { ...loginStatus, setup_complete: false, has_credentials: false, store: null, username: null };
    render(<AuthGate {...base} status={fresh} />);
    expect(screen.getByRole("heading", { name: t.appName })).toBeTruthy();
    expect(screen.getByRole("button", { name: t.loginButton })).toBeTruthy();
    expect(screen.getByRole("button", { name: t.createLogin })).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.forgotPassword })).toBeNull();
    await user.click(screen.getByRole("button", { name: t.loginButton }));
    expect(await screen.findByText(t.noAccountSignIn)).toBeTruthy();
    expect(base.onUnlocked).not.toHaveBeenCalled();
  });

  it("create account: short form, validation, recovery once, then enters", async () => {
    const user = userEvent.setup();
    const fresh = { ...loginStatus, setup_complete: false, has_credentials: false, store: null, username: null };
    const created = { ...loginStatus, username: "owner1", unlocked: true };
    completeSetup.mockResolvedValue({ status: created, recovery_code: "ABCD1234EFGH5678" });
    const { container } = render(<AuthGate {...base} status={fresh} />);
    await user.click(screen.getByRole("button", { name: t.createLogin }));
    expect(screen.getAllByText(t.createLoginHint).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: t.createLogin }));
    expect(await screen.findByText(t.valStoreName)).toBeTruthy();
    expect(completeSetup).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText(new RegExp(t.storeName)), "Rahim Traders");
    await user.type(screen.getByLabelText(new RegExp(t.username)), "owner1");
    await user.type(container.querySelector('[data-field="password"] input') as HTMLInputElement, "secret123");
    await user.type(container.querySelector('[data-field="confirm"] input') as HTMLInputElement, "secret123");
    await user.click(await screen.findByRole("button", { name: t.createLogin }, { timeout: 3000 }));
    expect(await screen.findByText("ABCD1234EFGH5678")).toBeTruthy();
    expect(completeSetup).toHaveBeenCalledWith(expect.objectContaining({ store_name: "Rahim Traders", username: "owner1" }));
    await user.click(screen.getByRole("button", { name: t.recoverySavedButton }));
    expect(base.onUnlocked).toHaveBeenCalledWith(created);
  });

  it("existing account shows create button but never opens creation over it", async () => {
    const user = userEvent.setup();
    render(<AuthGate {...base} status={loginStatus} />);
    await user.click(screen.getByRole("button", { name: t.createLogin }));
    expect(await screen.findByText(t.accountAlreadyExists)).toBeTruthy();
    expect(screen.queryByLabelText(new RegExp(t.storeName))).toBeNull();
    expect(completeSetup).not.toHaveBeenCalled();
  });

  it("restoring a backup with no login stays on sign-in to create account", async () => {
    const user = userEvent.setup();
    previewImportFile.mockResolvedValue(preview(false));
    importBackupFile.mockResolvedValue({ safety_backup_path: "/tmp/safety.db", preview: preview(false) });
    const noLogin = { ...loginStatus, setup_complete: false, has_credentials: false, username: null, unlocked: true };
    authStatus.mockResolvedValue(noLogin);
    render(<AuthGate {...base} status={loginStatus} />);
    await user.click(screen.getByRole("button", { name: new RegExp(t.restoreBackup) }));
    await user.click(await screen.findByRole("checkbox", { name: new RegExp(t.importUnderstand) }));
    await user.click(screen.getByRole("button", { name: t.restoreThisBackup }));
    expect(await screen.findByText(t.noAccountSignIn)).toBeTruthy();
    expect(screen.getByRole("button", { name: t.createLogin })).toBeTruthy();
    expect(base.onUnlocked).not.toHaveBeenCalled();
    expect(base.onAuthStatusChange).toHaveBeenCalledWith(noLogin);
  });
});
