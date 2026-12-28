// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";
import { BackupPreviewCard, Reports } from "./Reports";

const dayClose = {
  business_date: "2026-12-26",
  turnover: "4000.00",
  received: "2500.00",
  paid: "3000.00",
  farmer_payable: "1000.00",
  wholesaler_outstanding: "1500.00",
  sale_count: 1,
  cancelled_sale_count: 1,
  farmer_payment_count: 1,
  wholesaler_receipt_count: 1,
  cancelled_payment_count: 0,
  top_items: [{ item_name: "Potato", unit_name: "Bag", quantity: "10", total: "4000.00", sale_count: 1 }],
  due_follow_up: {
    as_of: "2026-12-26",
    farmer_due_total: "1000.00",
    wholesaler_due_total: "1500.00",
    farmer_due_count: 1,
    wholesaler_due_count: 1,
    farmer_advance_total: "0.00",
    wholesaler_advance_total: "0.00",
    farmer_advance_count: 0,
    wholesaler_advance_count: 0,
    entries: [
      {
        party_id: "wholesaler-1", party_code: "W-0001", party_kind: "wholesaler",
        party_name: "Akter Enterprise", phone: "01700000002", active: true,
        balance: "1500.00", due_amount: "1500.00", oldest_due_date: "2026-12-10",
        age_days: 16, last_activity_date: "2026-12-26", last_payment_date: "2026-12-12",
      },
    ],
  },
  last_backup_at: null,
  backup_age_days: null,
  backup_status: "missing",
};

vi.mock("../../shared/api/client", () => ({
  isDesktop: () => true,
  api: {
    dayClose: vi.fn(async () => dayClose),
    listAutoBackups: vi.fn(async () => []),
  },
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
  it("shows day close and dues first, one job at a time", async () => {
    renderReports();
    for (const label of [t.dayClose, t.dailyReport, t.partyLedger, t.backupRestore, t.diagnostics]) {
      expect(screen.getByRole("tab", { name: new RegExp(label) })).toBeTruthy();
    }
    expect(await screen.findByText("Akter Enterprise")).toBeTruthy();
    expect(screen.getByText(t.backupMissing)).toBeTruthy();
    expect(screen.getByRole("button", { name: new RegExp(t.copyDaySummary) })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: new RegExp(t.receiveWholesaler) }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(t.dailyReport) }));
    expect(screen.getByText(t.noItemActivity)).toBeTruthy();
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


describe("Backup preview redesign", () => {
  it("labels every count and gates replace behind the checkbox", () => {
    const summary = {
      counts: { parties: 32, items: 18, sales: 237, payments: 254, ledger_entries: 765, farmers: 20, wholesalers: 12, farmer_payments: 115, wholesaler_receipts: 139, party_photos: 0 },
      turnover: "2562846.00", received: "2345610.00", paid: "2020030.00",
      farmer_payable: "581495.00", wholesaler_outstanding: "292746.00",
      first_business_date: "2026-11-21", last_business_date: "2026-12-24",
    };
    const current = { ...summary, counts: { ...summary.counts, farmers: 1, wholesalers: 1, items: 1, sales: 0, farmer_payments: 0, wholesaler_receipts: 0 }, turnover: "0.00", received: "0.00", paid: "0.00", farmer_payable: "0.00", wholesaler_outstanding: "0.00" };
    const onConfirm = vi.fn();
    render(
      <BackupPreviewCard
        t={t} locale="en" title={t.importPreview} busy={false}
        understood={false} onUnderstood={vi.fn()} onConfirm={onConfirm} onCancel={vi.fn()}
        preview={{
          path: "/tmp/bazar-ledger-dummy-1-month.bazarledger", format: "bazar-ledger-backup",
          app_version: "0.2.3", schema_version: 5, created_at: "2026-12-26T10:00:00Z",
          counts: summary.counts, farmer_payable: summary.farmer_payable,
          wholesaler_outstanding: summary.wholesaler_outstanding, sales_total: summary.turnover,
          duplicate_party_groups: 0, file_sha256: "abc", summary, current_summary: current, store_name: "Rahim Traders", has_login: true,
        }}
      />,
    );
    expect(screen.getByText("bazar-ledger-dummy-1-month.bazarledger")).toBeTruthy();
    expect(screen.getByText(t.farmers)).toBeTruthy();
    expect(screen.getByText("20")).toBeTruthy();
    expect(screen.getByText(t.wholesalerReceipts)).toBeTruthy();
    expect(screen.getByText("139")).toBeTruthy();
    expect(screen.queryByText(/1\/1\/0\/0/)).toBeNull();
    expect(screen.getByText(t.currentData)).toBeTruthy();
    expect(screen.getByText(t.afterImport)).toBeTruthy();
    expect(screen.getByText(t.replaceWarningTitle)).toBeTruthy();
    expect(screen.getByText("Rahim Traders")).toBeTruthy();
    expect(screen.getByText(t.loginChangesWarning)).toBeTruthy();
    const replace = screen.getByRole("button", { name: t.replaceData }) as HTMLButtonElement;
    // Replace stays enabled; pressing it explains the confirmation.
    expect(replace.disabled).toBe(false);
    fireEvent.click(replace);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText(t.valConfirmImport)).toBeTruthy();
  });
});
