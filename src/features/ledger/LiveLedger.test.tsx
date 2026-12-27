// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";
import { LiveLedger } from "./LiveLedger";

const listSales = vi.fn();
const listItems = vi.fn(async () => [{ id: "item-1", name: "Onion", active: true }]);

vi.mock("../../shared/api/client", () => ({
  isDesktop: () => true,
  api: {
    listSales: (...args: unknown[]) => listSales(...args),
    listItems: (...args: unknown[]) => listItems(...(args as [])),
    voidSale: vi.fn(),
  },
}));

const sale = {
  id: "sale-1",
  farmer_id: "farmer-1",
  farmer_name: "Rahim Uddin",
  farmer_code: "F-0001",
  wholesaler_id: "wholesaler-1",
  wholesaler_name: "Karim Traders",
  wholesaler_code: "W-0002",
  business_date: "2026-12-26",
  created_at: "2026-12-26T06:00:00Z",
  total: "6600.00",
  status: "posted",
  revision: 1,
  note: null,
  lines: [
    {
      id: "line-1",
      item_id: "item-1",
      item_name: "Onion",
      unit_id: "unit-1",
      unit_name: "Kilogram",
      quantity: "120",
      unit_price: "55.00",
      line_total: "6600.00",
    },
  ],
};

beforeEach(() => listSales.mockReset());
afterEach(() => cleanup());

describe("LiveLedger", () => {
  it("uses icon-only row actions with labels for assistive tech and paginates", async () => {
    listSales.mockResolvedValue({ items: [sale], total: 132, limit: 25, offset: 0 });
    render(
      <LiveLedger
        t={messages("en")}
        refreshKey={0}
        onChanged={vi.fn(async () => undefined)}
        notify={vi.fn()}
        onEdit={vi.fn()}
        onOpenProfile={vi.fn()}
      />,
    );
    const edit = await screen.findByRole("button", { name: "Edit" });
    const voidButton = screen.getByRole("button", { name: "Cancel" });
    expect(edit.textContent).toBe("");
    expect(voidButton.textContent).toBe("");
    expect(edit.getAttribute("title")).toBe("Edit");
    expect(screen.getByText("1–25 of 132")).toBeTruthy();
    expect(listSales).toHaveBeenCalledWith(null, "", null, 25, 0);
    expect(screen.getByText("F-0001")).toBeTruthy();
    expect(screen.getByText("W-0002")).toBeTruthy();
    expect(screen.getByPlaceholderText("All items")).toBeTruthy();
  });
});
