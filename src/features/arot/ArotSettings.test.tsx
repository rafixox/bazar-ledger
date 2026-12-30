// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";

vi.mock("../../shared/api/client", () => ({
  isDesktop: () => true,
  api: {
    arotSettings: vi.fn(async () => ({
      commission_mode: "full_sale",
      commission_enabled: true,
      commission_basis: "per_kg",
      commission_rate: "3",
      khajna_enabled: true,
      khajna_basis: "percent",
      khajna_rate: "2",
      khajna_recipient_name: "Karwan Bazar Samity",
      khajna_recipient_kind: "samity",
      revision: 2,
    })),
    updateArotSettings: vi.fn(async (settings: unknown) => settings),
    profitReport: vi.fn(async () => ({
      from: "2026-12-30",
      to: "2026-12-30",
      gross_total: "4000.00",
      total_kg: "500",
      missing_kg_sale_count: 0,
      commission_income: "1500.00",
      other_income: "50.00",
      expenses_total: "300.00",
      net_profit: "1250.00",
      average_commission_per_kg: "3.00",
      average_profit_per_kg: "2.50",
      khajna_charged: "80.00",
      khajna_collected: "80.00",
      khajna_paid_out: "0.00",
      khajna_owed: "80.00",
      khajna_collected_not_paid: "80.00",
      expense_categories: [{ category: "Labour", total: "300.00", count: 1 }],
      other_income_categories: [],
      top_items: [],
      top_farmers: [],
      top_wholesalers: [],
      operator_entries: [],
      khajna_payouts: [],
    })),
  },
}));

import { ArotSettings } from "./ArotSettings";
import { ProfitPanel } from "./ProfitPanel";

describe("arot surfaces", () => {
  it("shows fictional rates, equations, and dhalta off in Bangla", async () => {
    const t = messages("bn");
    render(<ArotSettings t={t} notify={vi.fn()} />);
    await waitFor(() => expect(screen.getByDisplayValue("Karwan Bazar Samity")).toBeTruthy());
    expect(screen.getByText(/ঢলতা বন্ধ/)).toBeTruthy();
    expect(screen.getByDisplayValue("পুরো বিক্রিতে")).toBeTruthy();
    expect(screen.getByText(/পণ্যের হার ব্যবহার হবে না/)).toBeTruthy();
    expect(screen.getByText(/কৃষকের নিট পাওনা/)).toBeTruthy();
    expect(screen.getByText(/পাইকারের মোট/)).toBeTruthy();
  });

  it("shows profit separate from khajna owed", async () => {
    const t = messages("en");
    render(
      <ProfitPanel
        t={t}
        locale="en"
        refreshKey={0}
        onChanged={vi.fn(async () => undefined)}
        notify={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByText("Net profit")).toBeTruthy());
    expect(screen.getByText("Still owed to recipient")).toBeTruthy();
    expect(screen.getByText(/Khajna is owed to the recipient/)).toBeTruthy();
  });
});
