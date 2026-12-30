// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages, setMoneyLocale } from "../../shared/i18n/messages";
import { chartTicks, PriceHistoryPanel, priceChange, toPaisa } from "./PriceHistoryPanel";

const history = {
  item_id: "item-1",
  item_name: "Potato",
  from: "2026-12-01",
  to: "2026-12-30",
  basis: "per_kg" as const,
  unit_id: null,
  unit_name: null,
  excluded_line_count: 1,
  current_conversion_line_count: 0,
  points: [
    {
      date: "2026-12-28", average_price: "42.00", lowest_price: "40.00",
      highest_price: "44.00", sale_count: 2, total_kg: "200",
      quantity: "200", total: "8400.00",
    },
    {
      date: "2026-12-29", average_price: "46.00", lowest_price: "45.00",
      highest_price: "47.00", sale_count: 3, total_kg: "150",
      quantity: "150", total: "6900.00",
    },
    {
      date: "2026-12-30", average_price: "44.00", lowest_price: "43.00",
      highest_price: "45.00", sale_count: 1, total_kg: "80",
      quantity: "80", total: "3520.00",
    },
  ],
};

const priceHistory = vi.fn(async (): Promise<unknown> => history);

vi.mock("../../shared/api/client", () => ({
  isDesktop: () => true,
  api: { priceHistory: (...args: unknown[]) => priceHistory(...(args as [])) },
}));

const t = messages("en");
const items = [{ id: "item-1", name: "Potato", active: true, revision: 1 }];

afterEach(() => {
  cleanup();
  setMoneyLocale("en");
  priceHistory.mockClear();
  priceHistory.mockImplementation(async () => history);
});

describe("price helpers", () => {
  it("change math is exact paisa with percent and direction", () => {
    expect(toPaisa("1234.56")).toBe(123456);
    expect(toPaisa("-0.05")).toBe(-5);
    const up = priceChange("46.00", "42.00");
    expect(up.diffPaisa).toBe(400);
    expect(up.direction).toBe("up");
    expect(up.percent).toBeCloseTo(9.5238, 3);
    expect(priceChange("42.00", "42.00").direction).toBe("same");
    expect(priceChange("40.00", "42.00").direction).toBe("down");
  });

  it("ticks are nice and cover the range", () => {
    const ticks = chartTicks(40, 47);
    expect(ticks[0]).toBeLessThanOrEqual(40);
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(47);
    expect(chartTicks(2200, 2400)[0]).toBeLessThanOrEqual(2200);
    expect(chartTicks(42, 42).length).toBeGreaterThan(1);
  });
});

describe("PriceHistoryPanel", () => {
  it("renders graph, summary, table and basis notes", async () => {
    render(
      <PriceHistoryPanel t={t} locale="en" items={items} refreshKey={0} notify={vi.fn()} />,
    );
    expect(await screen.findByText(/Prices are per kg/)).toBeTruthy();
    expect(screen.getByText(/1 sale lines could not be converted/)).toBeTruthy();
    expect(screen.getByText(t.latestPrice + " (" + t.perKg + ")")).toBeTruthy();
    // Latest 44 vs previous 46: down 2.00 (4.3%).
    expect(screen.getByText(/−৳2\.00 \(4\.3%\) down/)).toBeTruthy();
    // Vs range start 42: up 2.00 (4.8%).
    expect(screen.getByText(/\+৳2\.00 \(4\.8%\) up/)).toBeTruthy();
    expect(screen.getByText(t.highestDay)).toBeTruthy();
    expect(screen.getByText(t.lowestDay)).toBeTruthy();
    // Table rows newest first with kg.
    expect(screen.getByText("200 kg")).toBeTruthy();
    // Points are keyboard focusable with full labels; focus shows tooltip.
    const point = screen.getByRole("button", { name: /Average price ৳46\.00/ });
    fireEvent.focus(point);
    expect(await screen.findByRole("status")).toBeTruthy();
    expect(screen.getByText(/3 Sales · 150 kg/)).toBeTruthy();
  });

  it("range presets reload with new dates", async () => {
    render(
      <PriceHistoryPanel t={t} locale="en" items={items} refreshKey={0} notify={vi.fn()} />,
    );
    await screen.findByText(/Prices are per kg/);
    fireEvent.click(screen.getByRole("button", { name: t.today }));
    expect(priceHistory.mock.calls.length).toBeGreaterThan(1);
    const lastCall = priceHistory.mock.calls[priceHistory.mock.calls.length - 1] as unknown[];
    expect(lastCall[1]).toBe(lastCall[2]);
  });

  it("empty and single day states, per-unit basis note", async () => {
    priceHistory.mockImplementation(async () => ({ ...history, points: [] }));
    const { rerender } = render(
      <PriceHistoryPanel t={t} locale="en" items={items} refreshKey={0} notify={vi.fn()} />,
    );
    expect(await screen.findByText(t.noPriceHistory)).toBeTruthy();

    priceHistory.mockImplementation(async () => ({
      ...history,
      basis: "per_unit" as const,
      unit_id: "unit-bag",
      unit_name: "Bag",
      excluded_line_count: 0,
      points: [history.points[0]!],
    }));
    rerender(
      <PriceHistoryPanel t={t} locale="en" items={items} refreshKey={1} notify={vi.fn()} />,
    );
    expect(await screen.findByText(/prices are per Bag/)).toBeTruthy();
    expect(screen.getByText(/Only one day of sales/)).toBeTruthy();
  });

  it("bangla labels and digits", async () => {
    setMoneyLocale("bn");
    const bn = messages("bn");
    render(
      <PriceHistoryPanel t={bn} locale="bn" items={items} refreshKey={0} notify={vi.fn()} />,
    );
    expect(await screen.findByText(/দাম প্রতি কেজি হিসাবে/)).toBeTruthy();
    expect(screen.getByText(/২০০ কেজি/)).toBeTruthy();
  });
});
