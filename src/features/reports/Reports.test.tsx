// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";
import { Reports } from "./Reports";

vi.mock("../../shared/api/client", () => ({
  isDesktop: () => false,
  api: {},
}));

const t = messages("en");

function renderReports() {
  return render(
    <Reports
      t={t}
      locale="en"
      date="2026-12-26"
      dashboard={{
        turnover: "1000.00",
        received: "400.00",
        paid: "300.00",
        farmer_payable: "700.00",
        wholesaler_outstanding: "600.00",
      } as never}
      diagnostics={null}
      parties={[]}
      refreshKey={0}
      onOpenProfile={vi.fn()}
      onChanged={vi.fn(async () => {})}
      onImported={vi.fn()}
      notify={vi.fn()}
    />,
  );
}

afterEach(cleanup);

describe("Reports tabs", () => {
  it("shows one job at a time, daily first", () => {
    renderReports();
    for (const label of [t.dailyReport, t.partyLedger, t.backupRestore, t.diagnostics]) {
      expect(screen.getByRole("tab", { name: new RegExp(label) })).toBeTruthy();
    }
    expect(screen.getByText(t.noItemActivity)).toBeTruthy();
    expect(screen.queryByText(t.backupToFile)).toBeNull();
  });

  it("party ledger tab asks for a party first", () => {
    renderReports();
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(t.partyLedger) }));
    expect(screen.getByText(t.pickPartyFirst)).toBeTruthy();
  });

  it("backup tab has one primary action and auto backup empty state", () => {
    renderReports();
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(t.backupRestore) }));
    expect(screen.getByRole("button", { name: new RegExp(t.backupToFile) })).toBeTruthy();
    expect(screen.getByText(t.noAutoBackupsYet)).toBeTruthy();
  });

  it("diagnostics tab offers retry when unavailable", () => {
    renderReports();
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(t.diagnostics) }));
    expect(screen.getByText(t.diagnosticsUnavailable)).toBeTruthy();
    expect(screen.getByRole("button", { name: t.retry })).toBeTruthy();
  });
});
