// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages, setMoneyLocale } from "../../shared/i18n/messages";
import { api } from "../../shared/api/client";
import { SaleEntry } from "./SaleEntry";

vi.mock("../../shared/api/client", () => ({
  isDesktop: () => true,
  api: {
    suggestedPrice: vi.fn(async () => null),
    arotSettings: vi.fn(async () => ({
      commission_mode: "per_product",
      commission_enabled: true,
      commission_basis: "percent",
      commission_rate: "5",
      khajna_enabled: false,
      khajna_basis: "percent",
      khajna_rate: "0",
      khajna_recipient_name: "",
      khajna_recipient_kind: "samity",
      revision: 1,
    })),
    previewSale: vi.fn(async (input: { commission_mode?: string | null; commission_override_amount?: string | null }) => ({
      gross_total: "4000.00",
      total_kg: "500",
      commission_mode: input.commission_mode ?? "per_product",
      commission_basis: input.commission_mode === "full_sale" ? "percent" : null,
      commission_rate: input.commission_mode === "full_sale" ? "5" : null,
      commission_source: input.commission_mode === "full_sale" ? "global" : "per_product",
      commission_total: input.commission_override_amount ?? (input.commission_mode === "full_sale" ? "200.00" : "1000.00"),
      farmer_net_total: String(4000 - Number(input.commission_override_amount ?? (input.commission_mode === "full_sale" ? "200" : "1000"))),
      khajna_total: "0.00",
      wholesaler_total: "4000.00",
      khajna_basis: null,
      khajna_rate: null,
      khajna_recipient_name: null,
      khajna_recipient_kind: null,
      lines: [{
        item_id: "item-1",
        unit_id: "unit-1",
        line_total: "4000.00",
        kg_per_unit: "50",
        total_kg: "500",
        missing_kg: false,
        commission_amount: input.commission_mode === "full_sale" ? "0.00" : "1000.00",
        commission_basis: input.commission_mode === "full_sale" ? null : "per_kg",
        commission_rate: input.commission_mode === "full_sale" ? null : "2",
        commission_source: input.commission_mode === "full_sale" ? "full_sale" : "global",
      }],
      missing_kg_count: 0,
      can_save: true,
      warnings: [],
    })),
    recordSale: vi.fn(),
    recordPayment: vi.fn(async (input: { amount: string }) => ({ amount: input.amount })),
    editSale: vi.fn(),
    listSaleDrafts: vi.fn(async () => []),
    saveSaleDraft: vi.fn(),
    deleteSaleDraft: vi.fn(async () => undefined),
    checkPartyDuplicates: vi.fn(async () => ({ exact: [], warnings: [] })),
    createParty: vi.fn(),
    updateParty: vi.fn(),
    createItem: vi.fn(),
    createUnit: vi.fn(),
  },
}));

afterEach(() => {
  cleanup();
  setMoneyLocale("en");
});

const wholesaler = {
  id: "wholesaler-1",
  code: "W-0012",
  kind: "wholesaler" as const,
  name: "Akter Enterprise",
  phone: null,
  address: null,
  active: true,
  merged_into_id: null,
  balance: "10190.00",
  revision: 1, has_photo: false
};

const farmer = {
  id: "farmer-1",
  code: "F-0001",
  kind: "farmer" as const,
  name: "Rahim",
  phone: null,
  address: null,
  active: true,
  merged_into_id: null,
  balance: "0.00",
  revision: 1, has_photo: false
};

describe("SaleEntry", () => {
  it("fresh counter has no add-three-things banner, Add paths stay", () => {
    const { container } = render(
      <SaleEntry
        t={messages("en")}
        date="2026-12-26"
        farmers={[]}
        wholesalers={[]}
        items={[]}
        units={[]}
        onSaved={vi.fn(async () => undefined)}
        notify={vi.fn()}
        editing={null}
        onCancelEdit={vi.fn()}
      />,
    );
    expect(container.querySelector(".setup-checklist")).toBeNull();
    expect(screen.queryByText(/add these three things/)).toBeNull();
    expect(screen.getByRole("button", { name: /Add farmer/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Add wholesaler/ })).toBeTruthy();
  });

  it("quick enroll modal is not nested inside the sale form", () => {
    const { container } = render(
      <SaleEntry
        t={messages("en")}
        date="2026-12-26"
        farmers={[farmer]}
        wholesalers={[]}
        items={[]}
        units={[]}
        onSaved={vi.fn(async () => undefined)}
        notify={vi.fn()}
        editing={null}
        onCancelEdit={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Add farmer/ }));
    const dialog = screen.getByRole("dialog", { name: "Add farmer" });
    expect(dialog.closest("form")).toBeNull();
    const forms = container.querySelectorAll("form");
    for (const form of forms) {
      expect(form.querySelector("form")).toBeNull();
    }
  });

  it("missing unit and price show both field messages and focus unit", async () => {
    const notify = vi.fn();
    render(
      <SaleEntry
        t={messages("en")}
        date="2026-12-26"
        farmers={[farmer]}
        wholesalers={[wholesaler]}
        items={[{ id: "item-1", name: "Brinjal", active: true, revision: 1 }]}
        units={[{ id: "unit-1", name: "Kilogram", symbol: "kg", active: true, revision: 1 }]}
        onSaved={vi.fn(async () => undefined)}
        notify={notify}
        editing={null}
        onCancelEdit={vi.fn()}
      />,
    );
    // Parties are never pre-selected (audit P0): choose both first.
    const farmerInput = screen.getAllByRole("combobox")[0] as HTMLInputElement;
    fireEvent.focus(farmerInput);
    fireEvent.mouseDown(screen.getByRole("option", { name: /Rahim/ }));
    const wholesalerInput = screen.getAllByRole("combobox")[1] as HTMLInputElement;
    fireEvent.focus(wholesalerInput);
    fireEvent.mouseDown(screen.getByRole("option", { name: /Akter/ }));
    // Pick the item and type quantity, leave unit and price empty:
    // exactly Sebastian's v0.2.5 screenshot.
    const itemInput = screen.getAllByRole("combobox")[2] as HTMLInputElement;
    fireEvent.focus(itemInput);
    fireEvent.mouseDown(screen.getByRole("option", { name: /Brinjal/ }));
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: "12" } });
    const save = screen.getByRole("button", { name: "Save sale" }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    expect(screen.getByText("Select a unit")).toBeTruthy();
    expect(screen.getByText("Enter unit price")).toBeTruthy();
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(screen.getAllByRole("combobox")[3]);
    });
    // Fixing the price clears its message live.
    fireEvent.change(screen.getByLabelText(/Unit price/), { target: { value: "40" } });
    expect(screen.queryByText("Enter unit price")).toBeNull();
    expect(screen.getByText("Select a unit")).toBeTruthy();
  });

  it("inline commission fields, no dialog, amount edits percent and Add applies", async () => {
    const editing = {
      id: "sale-1",
      farmer_id: farmer.id,
      farmer_name: farmer.name,
      farmer_code: farmer.code,
      wholesaler_id: wholesaler.id,
      wholesaler_name: wholesaler.name,
      wholesaler_code: wholesaler.code,
      business_date: "2026-12-30",
      created_at: "2026-12-30T05:00:00Z",
      total: "4000.00",
      total_kg: "500",
      commission_mode: "per_product" as const,
      commission_total: "1000.00",
      farmer_net_total: "3000.00",
      status: "posted" as const,
      revision: 1,
      note: null,
      lines: [{
        id: "line-1",
        item_id: "item-1",
        item_name: "Potato",
        unit_id: "unit-1",
        unit_name: "Bag",
        quantity: "10",
        unit_price: "400.00",
        line_total: "4000.00",
        total_kg: "500",
        commission_amount: "1000.00",
        commission_basis: "per_kg" as const,
        commission_rate: "2",
        commission_source: "global",
      }],
      farmer_has_photo: false,
      wholesaler_has_photo: false,
    };
    render(
      <SaleEntry
        t={messages("en")}
        date="2026-12-30"
        farmers={[farmer]}
        wholesalers={[wholesaler]}
        items={[{ id: "item-1", name: "Potato", active: true, revision: 1 }]}
        units={[{ id: "unit-1", name: "Bag", symbol: "bag", active: true, revision: 1 }]}
        onSaved={vi.fn(async () => undefined)}
        notify={vi.fn()}
        editing={editing}
        onCancelEdit={vi.fn()}
      />,
    );
    // No commission mode selector and no Adjust dialog on the counter.
    expect(screen.queryByLabelText(/Commission calculation/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Adjust commission" })).toBeNull();
    expect(screen.getByLabelText(/Commission \(%\)/)).toBeTruthy();
    expect(screen.getByLabelText(/Commission amount/)).toBeTruthy();
    await vi.waitFor(() =>
      expect(screen.getByText(/Commission \(Per product\)/)).toBeTruthy(),
    );
    expect(screen.getAllByText(/Commission \(Per product\)/).length).toBe(1);
    // Per-product preview 1000 on gross 4000 prefills equivalent 25%.
    await vi.waitFor(() =>
      expect((screen.getByLabelText(/Commission amount/) as HTMLInputElement).value).toBe("1000.00"),
    );
    expect((screen.getByLabelText(/Commission \(%\)/) as HTMLInputElement).value).toBe("25");
    expect(screen.queryByLabelText(/Reason/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/Commission amount/), { target: { value: "800" } });
    expect((screen.getByLabelText(/Commission \(%\)/) as HTMLInputElement).value).toBe("20");
    expect(screen.getByText(/not added yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add commission" }));
    expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Adjust commission" })).toBeNull();
    await vi.waitFor(() =>
      expect(vi.mocked(api.previewSale)).toHaveBeenCalledWith(
        expect.objectContaining({
          editing_sale_id: "sale-1",
          commission_mode: null,
          commission_override_amount: "800.00",
          commission_override_reason: null,
        }),
      ),
    );
  });

  it("does not auto-select an inactive farmer", () => {
    render(
      <SaleEntry
        t={messages("en")}
        date="2026-12-26"
        farmers={[{ ...farmer, active: false }]}
        wholesalers={[]}
        items={[]}
        units={[]}
        onSaved={vi.fn(async () => undefined)}
        notify={vi.fn()}
        editing={null}
        onCancelEdit={vi.fn()}
      />,
    );
    const farmerInput = screen.getAllByRole("combobox")[0] as HTMLInputElement;
    expect(farmerInput.value).toBe("");
  });
});

describe("SaleEntry add-from-search", () => {
  const item = { id: "item-1", name: "Brinjal", active: true, revision: 1 };
  const unit = { id: "unit-1", name: "Kilogram", symbol: "kg", active: true, revision: 1 };

  function renderCounter() {
    return render(
      <SaleEntry
        t={messages("en")}
        date="2026-12-28"
        farmers={[farmer]}
        wholesalers={[wholesaler]}
        items={[item]}
        units={[unit]}
        onSaved={vi.fn(async () => undefined)}
        notify={vi.fn()}
        editing={null}
        onCancelEdit={vi.fn()}
      />,
    );
  }

  it("searched farmer opens enroll prefilled, saves selected, sale form preserved", async () => {
    const user = userEvent.setup();
    vi.mocked(api.createParty).mockResolvedValue({
      ...farmer, id: "farmer-2", code: "F-0002", name: "Rahim Uddin",
    });
    const { rerender } = renderCounter();
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: "12" } });
    fireEvent.change(screen.getByLabelText(/Note/), { target: { value: "morning lot" } });
    const farmerInput = screen.getAllByRole("combobox")[0] as HTMLInputElement;
    await user.click(farmerInput);
    await user.keyboard("Rahim Uddin");
    await user.click(screen.getByRole("option", { name: /Add farmer “Rahim Uddin”/ }));
    const dialog = screen.getByRole("dialog", { name: "Add farmer" });
    expect((screen.getByLabelText(/Name/) as HTMLInputElement).value).toBe("Rahim Uddin");
    expect(document.activeElement).toBe(screen.getByLabelText(/Phone/));
    await user.click(within(dialog).getByRole("button", { name: "Add farmer" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // Parent refresh after save brings the new farmer into options.
    rerender(
      <SaleEntry
        t={messages("en")}
        date="2026-12-28"
        farmers={[farmer, { ...farmer, id: "farmer-2", code: "F-0002", name: "Rahim Uddin" }]}
        wholesalers={[wholesaler]}
        items={[item]}
        units={[unit]}
        onSaved={vi.fn(async () => undefined)}
        notify={vi.fn()}
        editing={null}
        onCancelEdit={vi.fn()}
      />,
    );
    expect(farmerInput.value).toBe("F-0002 Rahim Uddin");
    expect((screen.getByLabelText(/Quantity/) as HTMLInputElement).value).toBe("12");
    expect((screen.getByLabelText(/Note/) as HTMLInputElement).value).toBe("morning lot");
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(screen.getAllByRole("combobox")[1]),
    );
    expect(dialog).toBeTruthy();
  });

  it("cancel from prefilled enroll returns with search text and sale data", async () => {
    const user = userEvent.setup();
    renderCounter();
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: "7" } });
    const farmerInput = screen.getAllByRole("combobox")[0] as HTMLInputElement;
    await user.click(farmerInput);
    await user.keyboard("New Person");
    await user.click(screen.getByRole("option", { name: /Add farmer “New Person”/ }));
    expect((screen.getByLabelText(/Name/) as HTMLInputElement).value).toBe("New Person");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await vi.waitFor(() => expect(farmerInput.value).toBe("New Person"));
    expect(screen.getByRole("option", { name: /Add farmer “New Person”/ })).toBeTruthy();
    expect((screen.getByLabelText(/Quantity/) as HTMLInputElement).value).toBe("7");
  });

  it("searched item opens add prefilled and saves selected on the line", async () => {
    const user = userEvent.setup();
    vi.mocked(api.createItem).mockResolvedValue({
      id: "item-2", name: "Green chilli", active: true, revision: 1,
    });
    const { rerender } = renderCounter();
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: "5" } });
    const itemInput = screen.getAllByRole("combobox")[2] as HTMLInputElement;
    await user.click(itemInput);
    await user.keyboard("Green chilli");
    await user.click(screen.getByRole("option", { name: /Add item “Green chilli”/ }));
    expect((screen.getByLabelText(/Name/) as HTMLInputElement).value).toBe("Green chilli");
    await user.click(
      within(screen.getByRole("dialog", { name: "Add item" })).getByRole("button", { name: "Add item" }),
    );
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    rerender(
      <SaleEntry
        t={messages("en")}
        date="2026-12-28"
        farmers={[farmer]}
        wholesalers={[wholesaler]}
        items={[item, { id: "item-2", name: "Green chilli", active: true, revision: 1 }]}
        units={[unit]}
        onSaved={vi.fn(async () => undefined)}
        notify={vi.fn()}
        editing={null}
        onCancelEdit={vi.fn()}
      />,
    );
    expect(itemInput.value).toBe("Green chilli");
    expect((screen.getByLabelText(/Quantity/) as HTMLInputElement).value).toBe("5");
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText(/Quantity/)),
    );
  });
});


describe("SaleEntry drafts and actions", () => {
  const item = { id: "item-1", name: "Pineapple", active: true, revision: 1 };
  const unit = { id: "unit-1", name: "Crate", symbol: "crate", active: true, revision: 1 };
  function renderDraftCounter(notify = vi.fn()) {
    return render(
      <SaleEntry
        t={messages("en")}
        date="2027-01-02"
        farmers={[farmer]}
        wholesalers={[wholesaler]}
        items={[item]}
        units={[unit]}
        onSaved={vi.fn(async () => undefined)}
        notify={notify}
        editing={null}
        onCancelEdit={vi.fn()}
      />,
    );
  }

  it("Save sale primary, Save draft secondary, Cancel quiet; empty silent, unsaved confirms", async () => {
    const user = userEvent.setup();
    vi.mocked(api.listSaleDrafts).mockResolvedValue([]);
    renderDraftCounter();
    expect(screen.getByRole("button", { name: "Save sale" }).className).toContain("primary");
    expect(screen.getByRole("button", { name: "Save draft" }).className).toContain("ghost");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: "12.34" } });
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    const dialog = screen.getByRole("alertdialog", { name: "Discard this unsaved sale?" });
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBe(document.activeElement);
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect((screen.getByLabelText(/Quantity/) as HTMLInputElement).value).toBe("12.34");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Discard" }));
    expect((screen.getByLabelText(/Quantity/) as HTMLInputElement).value).toBe("");
  });

  it("saves, lists, resumes, and discards a draft with exact values", async () => {
    const user = userEvent.setup();
    const draft = {
      id: "draft-1",
      farmer_id: null, farmer_name: null, farmer_code: null, farmer_active: false, farmer_merged: false,
      wholesaler_id: null, wholesaler_name: null, wholesaler_code: null, wholesaler_active: false, wholesaler_merged: false,
      business_date: "2027-01-02", note: "morning lot", manual_commission: "400",
      lines: [{ item_id: null, item_name: null, item_active: false, unit_id: null, unit_name: null, unit_active: false, quantity: "12.34", unit_price: "123", manual_price: true }],
      total: "1517.82", created_at: "2027-01-02T04:48:00Z", updated_at: "2027-01-02T04:48:00Z",
    };
    vi.mocked(api.listSaleDrafts).mockResolvedValueOnce([]).mockResolvedValue([draft]);
    vi.mocked(api.saveSaleDraft).mockResolvedValue(draft);
    vi.mocked(api.deleteSaleDraft).mockResolvedValue(undefined);
    const notify = vi.fn();
    renderDraftCounter(notify);
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: "12.34" } });
    fireEvent.change(screen.getByLabelText(/Unit price/), { target: { value: "123" } });
    fireEvent.change(screen.getByLabelText(/Note/), { target: { value: "morning lot" } });
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    await vi.waitFor(() => expect(api.saveSaleDraft).toHaveBeenCalledWith(expect.objectContaining({
      business_date: "2027-01-02",
      note: "morning lot",
      lines: [expect.objectContaining({ quantity: "12.34", unit_price: "123" })],
    })));
    expect(await screen.findByText(/Draft saved/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Drafts \(1\)/ }));
    const list = screen.getByRole("dialog", { name: "Saved drafts" });
    expect(within(list).getByText(/Farmer not chosen/)).toBeTruthy();
    expect(within(list).getByText(/৳1,517.82/)).toBeTruthy();
    await user.click(within(list).getByRole("button", { name: "Resume" }));
    expect((screen.getByLabelText(/Quantity/) as HTMLInputElement).value).toBe("12.34");
    expect((screen.getByLabelText(/Note/) as HTMLInputElement).value).toBe("morning lot");
    vi.mocked(api.listSaleDrafts).mockResolvedValueOnce([draft]).mockResolvedValue([]);
    await user.click(screen.getByRole("button", { name: /Drafts \(1\)/ }));
    await user.click(within(screen.getByRole("dialog", { name: "Saved drafts" })).getByRole("button", { name: "Discard draft" }));
    const confirm = screen.getByRole("alertdialog", { name: "Discard this draft?" });
    expect(within(confirm).getByText(/No saved sale or balance will change/)).toBeTruthy();
    await user.click(within(confirm).getByRole("button", { name: "Discard draft" }));
    await vi.waitFor(() => expect(api.deleteSaleDraft).toHaveBeenCalledWith("draft-1"));
  });

  it("inline commission: Settings percent prefills, two-way sync, bounds, Add 400", async () => {
    const user = userEvent.setup();
    vi.mocked(api.listSaleDrafts).mockResolvedValue([]);
    const notify = vi.fn();
    renderDraftCounter(notify);
    // Settings percent 5 prefills before the sale is typed.
    await vi.waitFor(() =>
      expect((screen.getByLabelText(/Commission \(%\)/) as HTMLInputElement).value).toBe("5"),
    );
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: "12.34" } });
    fireEvent.change(screen.getByLabelText(/Unit price/), { target: { value: "123" } });
    // 5% of 1517.82 = 75.89.
    await vi.waitFor(() =>
      expect((screen.getByLabelText(/Commission amount/) as HTMLInputElement).value).toBe("75.89"),
    );
    // Percent edits amount.
    fireEvent.change(screen.getByLabelText(/Commission \(%\)/), { target: { value: "10" } });
    expect((screen.getByLabelText(/Commission amount/) as HTMLInputElement).value).toBe("151.78");
    // Amount edits percent.
    fireEvent.change(screen.getByLabelText(/Commission amount/), { target: { value: "400" } });
    expect((screen.getByLabelText(/Commission \(%\)/) as HTMLInputElement).value).toBe("26.354");
    // Above gross rejected under the field, no dialog.
    fireEvent.change(screen.getByLabelText(/Commission amount/), { target: { value: "1517.83" } });
    await user.click(screen.getByRole("button", { name: "Add commission" }));
    expect(await screen.findByText(/Commission cannot be more than the sale total/)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.change(screen.getByLabelText(/Commission amount/), { target: { value: "400" } });
    await user.click(await screen.findByRole("button", { name: "Add commission" }, { timeout: 3000 }));
    expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("Commission added"));
    expect(screen.getByText(/Added commission: ৳400.00/)).toBeTruthy();
    // Amount intent stays fixed when lines change; percent equivalent updates.
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: "24.68" } });
    await vi.waitFor(() =>
      expect((screen.getByLabelText(/Commission \(%\)/) as HTMLInputElement).value).toBe("13.177"),
    );
    expect((screen.getByLabelText(/Commission amount/) as HTMLInputElement).value).toBe("400.00");
  });

  it("percent intent recalculates on line change; zero allowed; pending blocks save", async () => {
    const user = userEvent.setup();
    vi.mocked(api.listSaleDrafts).mockResolvedValue([]);
    renderDraftCounter();
    await vi.waitFor(() =>
      expect((screen.getByLabelText(/Commission \(%\)/) as HTMLInputElement).value).toBe("5"),
    );
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText(/Unit price/), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText(/Commission \(%\)/), { target: { value: "10" } });
    expect((screen.getByLabelText(/Commission amount/) as HTMLInputElement).value).toBe("100.00");
    // Pending changed commission blocks Save sale with a plain message.
    await user.click(screen.getByRole("button", { name: "Save sale" }));
    expect(screen.getAllByText(/Press Add commission/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Add commission" }));
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: "20" } });
    await vi.waitFor(() =>
      expect((screen.getByLabelText(/Commission amount/) as HTMLInputElement).value).toBe("200.00"),
    );
    // Zero commission is a real choice.
    fireEvent.change(screen.getByLabelText(/Commission \(%\)/), { target: { value: "0" } });
    expect((screen.getByLabelText(/Commission amount/) as HTMLInputElement).value).toBe("0.00");
    await user.click(await screen.findByRole("button", { name: "Add commission" }, { timeout: 3000 }));
    expect(screen.getByText(/Added commission: ৳0.00/)).toBeTruthy();
  });


  it("Bangla digits type and display in both commission fields", async () => {
    setMoneyLocale("bn");
    vi.mocked(api.listSaleDrafts).mockResolvedValue([]);
    render(
      <SaleEntry
        t={messages("bn")}
        locale="bn"
        date="2027-01-02"
        farmers={[farmer]}
        wholesalers={[wholesaler]}
        items={[item]}
        units={[unit]}
        onSaved={vi.fn(async () => undefined)}
        notify={vi.fn()}
        editing={null}
        onCancelEdit={vi.fn()}
      />,
    );
    await vi.waitFor(() =>
      expect((screen.getByLabelText(/কমিশন \(%\)/) as HTMLInputElement).value).toBe("৫"),
    );
    fireEvent.change(screen.getByLabelText(/^পরিমাণ/), { target: { value: "১২.৩৪" } });
    fireEvent.change(screen.getByLabelText(/একক মূল্য/), { target: { value: "১২৩" } });
    fireEvent.change(screen.getByLabelText(/কমিশন \(%\)/), { target: { value: "১০" } });
    expect((screen.getByLabelText(/কমিশনের পরিমাণ/) as HTMLInputElement).value).toBe("১৫১.৭৮");
    expect(screen.getByRole("button", { name: "কমিশন যোগ করুন" })).toBeTruthy();
  });

  it("per-kg Settings explains equivalent percent; full-sale editing prefills amount", async () => {
    vi.mocked(api.arotSettings).mockResolvedValueOnce({
      commission_mode: "full_sale",
      commission_enabled: true,
      commission_basis: "per_kg",
      commission_rate: "2",
      khajna_enabled: false,
      khajna_basis: "percent",
      khajna_rate: "0",
      khajna_recipient_name: "",
      khajna_recipient_kind: "samity",
      revision: 1,
    });
    vi.mocked(api.listSaleDrafts).mockResolvedValue([]);
    renderDraftCounter();
    expect(await screen.findByText(/Settings rate ৳2.00 per kg/)).toBeTruthy();
    expect(screen.getByText(/same commission as a percent/)).toBeTruthy();
  });
});

describe("SaleEntry post-sale farmer payment", () => {
  it("sale success has no raw id and offers pay now plus advance", async () => {
    const notify = vi.fn();
    vi.mocked(api.listSaleDrafts).mockResolvedValue([]);
    vi.mocked(api.recordSale).mockResolvedValue({
      id: "6de5ac17-0000-4000-8000-000000000000",
      farmer_id: farmer.id, farmer_name: farmer.name, farmer_code: farmer.code,
      wholesaler_id: wholesaler.id, wholesaler_name: wholesaler.name, wholesaler_code: wholesaler.code,
      business_date: "2027-01-02", created_at: "2027-01-02T10:00:00Z",
      total: "4000.00", commission_total: "1000.00", farmer_net_total: "3000.00",
      status: "posted", revision: 1, note: null,
      lines: [{
        id: "line-1", item_id: "item-1", item_name: "Pineapple", unit_id: "unit-1",
        unit_name: "Crate", quantity: "10", unit_price: "400.00", line_total: "4000.00",
      }],
      farmer_has_photo: false, wholesaler_has_photo: false,
    });
    render(
      <SaleEntry
        t={messages("en")}
        date="2027-01-02"
        farmers={[{ ...farmer, balance: "1000.00" }]}
        wholesalers={[wholesaler]}
        items={[{ id: "item-1", name: "Pineapple", active: true, revision: 1 }]}
        units={[{ id: "unit-1", name: "Crate", symbol: "crate", active: true, revision: 1 }]}
        onSaved={vi.fn(async () => undefined)}
        notify={notify}
        editing={null}
        onCancelEdit={vi.fn()}
      />,
    );
    const boxes = screen.getAllByRole("combobox");
    fireEvent.focus(boxes[0]!);
    fireEvent.mouseDown(screen.getByRole("option", { name: /Rahim/ }));
    fireEvent.focus(boxes[1]!);
    fireEvent.mouseDown(screen.getByRole("option", { name: /Akter/ }));
    fireEvent.focus(boxes[2]!);
    fireEvent.mouseDown(screen.getByRole("option", { name: /Pineapple/ }));
    fireEvent.focus(boxes[3]!);
    fireEvent.mouseDown(screen.getByRole("option", { name: /Crate/ }));
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText(/Unit price/), { target: { value: "400" } });
    fireEvent.click(screen.getByRole("button", { name: "Save sale" }));
    await vi.waitFor(() => expect(notify).toHaveBeenCalled());
    const [text, error, actions] = notify.mock.calls[0] as [
      string,
      boolean,
      Array<{ label: string; run: () => void }>,
    ];
    expect(text).toBe("Sale saved: Rahim · Farmer net ৳3,000.00");
    expect(text).not.toContain("6de5ac17");
    expect(error).toBe(false);
    expect(actions.map((action) => action.label)).toEqual([
      "Pay farmer now",
      "Add advance payment",
    ]);
    act(() => actions[0]!.run());
    const dialog = screen.getByRole("dialog", { name: "Pay farmer now" });
    expect((within(dialog).getByLabelText(/Amount/) as HTMLInputElement).value).toBe("3000.00");
    expect(dialog.textContent).toContain("Payable due: ৳1,000.00");
    expect(dialog.textContent).toContain("Payable due: ৳4,000.00");
    expect(dialog.textContent).not.toContain("6de5ac17");
  });
});
