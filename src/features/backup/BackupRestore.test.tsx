// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";
import { BackupRestore } from "./BackupRestore";

const previewImportFile = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const importBackupFile = vi.fn<(...args: unknown[]) => Promise<unknown>>();
vi.mock("../../shared/api/client", () => ({
  isDesktop: () => true,
  api: {
    listAutoBackups: vi.fn(async () => []),
    backupToFile: vi.fn(async () => null),
    previewImportFile: (...args: unknown[]) => previewImportFile(...args),
    importBackupFile: (...args: unknown[]) => importBackupFile(...args),
    openFile: vi.fn(),
  },
}));

function preview() {
  const summary = {
    counts: { parties: 2, items: 3, sales: 4, payments: 2, ledger_entries: 6, farmers: 1, wholesalers: 1, farmer_payments: 1, wholesaler_receipts: 1, party_photos: 0 },
    turnover: "100.00", received: "50.00", paid: "40.00",
    farmer_payable: "60.00", wholesaler_outstanding: "50.00",
    first_business_date: "2026-12-01", last_business_date: "2026-12-30",
  };
  return {
    path: "/tmp/dummy.bazarledger", format: "bazar-ledger-backup", app_version: "0.8.2",
    schema_version: 12, created_at: "2026-12-30T10:00:00Z", counts: summary.counts,
    farmer_payable: "60.00", wholesaler_outstanding: "50.00", sales_total: "100.00",
    duplicate_party_groups: 0, file_sha256: "abc", summary, current_summary: summary,
    store_name: "Dummy Traders", has_login: true,
  };
}

const t = messages("en");

afterEach(() => cleanup());

describe("BackupRestore", () => {
  it("is a main page with export, restore, auto backups, last backup, and cloud pointer", async () => {
    const user = userEvent.setup();
    const onOpenCloudSync = vi.fn();
    render(
      <BackupRestore
        t={t}
        locale="en"
        diagnostics={null}
        refreshKey={0}
        onChanged={vi.fn(async () => undefined)}
        onImported={vi.fn()}
        onOpenCloudSync={onOpenCloudSync}
        notify={vi.fn()}
      />,
    );
    expect(screen.getByRole("heading", { name: t.backupRestore })).toBeTruthy();
    expect(screen.getByRole("button", { name: new RegExp(t.backupToFile) })).toBeTruthy();
    expect(screen.getByRole("button", { name: new RegExp(t.importBackup) })).toBeTruthy();
    expect(await screen.findByText(t.noAutoBackupsYet)).toBeTruthy();
    expect(screen.getByText(new RegExp(t.lastBackup))).toBeTruthy();
    await user.click(screen.getByRole("button", { name: new RegExp(t.openCloudSync) }));
    expect(onOpenCloudSync).toHaveBeenCalled();
  });

  it("import preview opens a dialog, Escape cancels, confirm restores", async () => {
    const user = userEvent.setup();
    previewImportFile.mockResolvedValue(preview());
    importBackupFile.mockResolvedValue({ safety_backup_path: "/tmp/safety.db", preview: preview() });
    const onImported = vi.fn();
    render(
      <BackupRestore t={t} locale="en" diagnostics={null} refreshKey={0}
        onChanged={vi.fn(async () => undefined)} onImported={onImported}
        onOpenCloudSync={vi.fn()} notify={vi.fn()} />,
    );
    await user.click(screen.getByRole("button", { name: new RegExp(t.importBackup) }));
    expect(await screen.findByRole("dialog", { name: t.restoreBackup })).toBeTruthy();
    expect(screen.getByText("dummy.bazarledger")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(importBackupFile).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: new RegExp(t.importBackup) }));
    await user.click(await screen.findByRole("checkbox", { name: new RegExp(t.importUnderstand) }));
    await user.click(screen.getByRole("button", { name: t.restoreThisBackup }));
    expect(importBackupFile).toHaveBeenCalledWith("/tmp/dummy.bazarledger", "abc");
    expect(onImported).toHaveBeenCalled();
  });
});
