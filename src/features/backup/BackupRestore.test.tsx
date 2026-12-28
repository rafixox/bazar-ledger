// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";
import { BackupRestore } from "./BackupRestore";

vi.mock("../../shared/api/client", () => ({
  isDesktop: () => true,
  api: {
    listAutoBackups: vi.fn(async () => []),
    backupToFile: vi.fn(async () => null),
    previewImportFile: vi.fn(async () => null),
    openFile: vi.fn(),
  },
}));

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
});
