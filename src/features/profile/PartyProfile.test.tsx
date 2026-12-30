// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";
import { PartyProfile } from "./PartyProfile";

const partyProfile = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const updateParty = vi.fn<(...args: unknown[]) => Promise<unknown>>(async () => farmer);

vi.mock("../../shared/api/client", () => ({
  isDesktop: () => true,
  api: {
    partyProfile: (...args: unknown[]) => partyProfile(...args),
    updateParty: (...args: unknown[]) => updateParty(...args),
    recordPayment: vi.fn(async () => undefined),
    openingBalance: vi.fn(async () => undefined),
    mergeParties: vi.fn(async () => undefined),
    exportPartyLedgerPdf: vi.fn(async () => undefined),
  },
}));

const farmer = {
  id: "farmer-1",
  code: "F-0001",
  kind: "farmer" as const,
  name: "Rahim Uddin",
  phone: "01712345678",
  address: "Charpara",
  active: true,
  merged_into_id: null,
  balance: "1500.00",
  revision: 1, has_photo: false
};

function profileWith(overrides: Record<string, unknown>) {
  return {
    party: farmer,
    enrolled_at: "2026-12-01T10:00:00Z",
    totals: {
      sales_total: "0.00",
      payments_total: "0.00",
      opening_total: "0.00",
      current_balance: "0.00",
      sale_count: 0,
      payment_count: 0,
      last_activity: null,
    },
    sales: [],
    payments: [],
    ledger: [],
    item_summary: [],
    price_rules: [],
    has_more_sales: false,
    has_more_payments: false,
    has_more_ledger: false,
    ...overrides,
  };
}

beforeEach(() => {
  partyProfile.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("PartyProfile", () => {
  it("shows every farmer section with empty states and back navigation", async () => {
    partyProfile.mockResolvedValue(profileWith({}));
    const onBack = vi.fn(async () => undefined);
    render(
      <PartyProfile
        t={messages("en")}
        locale="en"
        partyId="farmer-1"
        date="2026-12-26"
        sameKindParties={[farmer]}
        onBack={onBack}
        onOpenProfile={vi.fn(async () => undefined)}
        onChanged={vi.fn(async () => undefined)}
        notify={vi.fn(async () => undefined)}
      />,
    );
    expect((await screen.findAllByText("Rahim Uddin")).length).toBeGreaterThan(0);
    expect(screen.getByRole("tab", { name: /Overview/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Selling/ }));
    expect(screen.getByText("Selling history")).toBeTruthy();
    expect(screen.getByText(/No selling yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Payments/ }));
    expect(screen.getByText("Payments to farmer")).toBeTruthy();
    expect(screen.getByText(/No payments yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Ledger/ }));
    expect(screen.getByText(/No ledger entries yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Items/ }));
    expect(screen.getByText("Items sold")).toBeTruthy();
    expect(screen.getByText(/No items yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Back/ }));
    expect(onBack).toHaveBeenCalled();
  });

  it("edits details in a dialog with dirty cancel and validation", async () => {
    const user = userEvent.setup();
    partyProfile.mockResolvedValue(profileWith({}));
    render(
      <PartyProfile
        t={messages("en")}
        locale="en"
        partyId="farmer-1"
        date="2026-12-26"
        sameKindParties={[farmer]}
        onBack={vi.fn(async () => undefined)}
        onOpenProfile={vi.fn(async () => undefined)}
        onChanged={vi.fn(async () => undefined)}
        notify={vi.fn(async () => undefined)}
      />,
    );
    await screen.findAllByText("Rahim Uddin");
    await user.click(screen.getByRole("button", { name: "Edit details" }));
    const dialog = screen.getByRole("dialog", { name: "Edit details" });
    expect(dialog).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Add photo" }));
    expect(screen.getByRole("button", { name: /Select from this device/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Wi-Fi phone camera/ })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeTruthy();
    const name = screen.getByLabelText(/Name/);
    await user.clear(name);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText(/Enter a name/)).toBeTruthy();
    expect(updateParty).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(screen.getByText("Discard your changes?")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    await user.type(name, "Rahim Uddin Mia");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(updateParty).toHaveBeenCalled();
  });

  it("shows wholesaler buying, receipts, and price rules", async () => {
    partyProfile.mockResolvedValue(
      profileWith({
        party: { ...farmer, id: "wholesaler-1", code: "W-0001", kind: "wholesaler", name: "Karim Traders" },
        totals: {
          sales_total: "3900.00",
          payments_total: "2500.00",
          opening_total: "0.00",
          current_balance: "1400.00",
          sale_count: 1,
          payment_count: 1,
          last_activity: "2026-12-26",
        },
        price_rules: [
          { item_name: "Potato", unit_name: "bag", price: "390.00", wholesaler_specific: true },
        ],
      }),
    );
    render(
      <PartyProfile
        t={messages("en")}
        locale="en"
        partyId="wholesaler-1"
        date="2026-12-26"
        sameKindParties={[]}
        onBack={vi.fn(async () => undefined)}
        onOpenProfile={vi.fn(async () => undefined)}
        onChanged={vi.fn(async () => undefined)}
        notify={vi.fn(async () => undefined)}
      />,
    );
    expect((await screen.findAllByText("Karim Traders")).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("tab", { name: /Buying/ }));
    expect(screen.getByText("Buying history")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Receipts/ }));
    expect(screen.getByText("Receipts from wholesaler")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Items/ }));
    expect(screen.getByText("Items bought")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Set prices/ }));
    expect(screen.getByText("Potato")).toBeTruthy();
    expect(screen.getByText("For this wholesaler")).toBeTruthy();
  });
});
