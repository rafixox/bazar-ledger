// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";
import { MasterData } from "./MasterData";
import { api } from "../../shared/api/client";

vi.mock("../../shared/api/client", () => ({
  isDesktop: () => false,
  api: {
    createItem: vi.fn(),
    createUnit: vi.fn(),
    checkPartyDuplicates: vi.fn(async () => ({ exact: [], warnings: [] })),
    createParty: vi.fn(),
    deletePriceRule: vi.fn(async () => undefined),
    setPriceRule: vi.fn(async () => undefined),
    updateParty: vi.fn(async () => undefined),
  },
}));

const t = messages("en");

function renderMaster() {
  return render(
    <MasterData
      t={t}
      date="2026-12-26"
      farmers={[]}
      wholesalers={[]}
      items={[{ id: "item-1", name: "Onion", active: true, revision: 1 }]}
      units={[{ id: "unit-1", name: "Kilogram", symbol: "kg", active: true, revision: 1 }]}
      priceRules={[]}
      refreshKey={0}
      onChanged={vi.fn(async () => {})}
      notify={vi.fn()}
      partyKind="farmer"
      onPartyKindChange={vi.fn()}
      onOpenProfile={vi.fn()}
    />,
  );
}

afterEach(cleanup);

describe("MasterData tabs", () => {
  it("shows one task at a time with an enroll empty state", () => {
    renderMaster();
    for (const label of [t.farmers, t.wholesalers, t.items, t.units, t.priceRules]) {
      expect(screen.getByRole("tab", { name: new RegExp(label) })).toBeTruthy();
    }
    expect(screen.getByText(t.noFarmersYet)).toBeTruthy();
    expect(screen.queryByText("Onion")).toBeNull();
    expect(screen.queryByText("0–0 of 0")).toBeNull();
  });

  it("opens enrollment in a dialog from the primary button", () => {
    renderMaster();
    fireEvent.click(screen.getAllByRole("button", { name: new RegExp(t.enrollFarmer) })[0]!);
    expect(screen.getByRole("dialog", { name: t.enrollFarmer })).toBeTruthy();
  });

  it("switches to items and price rules lists", () => {
    renderMaster();
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(t.items) }));
    expect(screen.getByText("Onion")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(t.priceRules) }));
    expect(screen.getByText(t.noPriceRulesMasterYet)).toBeTruthy();
  });

  it("keeps merge behind a separate dialog", () => {
    renderMaster();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(t.mergeParties) }));
    expect(screen.getByRole("dialog", { name: t.mergeParties })).toBeTruthy();
    expect(screen.getByText(new RegExp("same person was enrolled twice"))).toBeTruthy();
  });
});

describe("MasterData price-rule add-from-search", () => {
  it("searched item adds prefilled and returns to the rule form selected", async () => {
    const user = userEvent.setup();
    vi.mocked(api.createItem).mockResolvedValue({
      id: "item-2", name: "Green chilli", active: true, revision: 1,
    });
    const { rerender } = renderMaster();
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(t.priceRules) }));
    fireEvent.click(screen.getAllByRole("button", { name: new RegExp(t.addPriceRule) })[0]!);
    fireEvent.change(screen.getByLabelText(/Unit price/), { target: { value: "55" } });
    const itemInput = screen.getAllByRole("combobox")[0] as HTMLInputElement;
    await user.click(itemInput);
    await user.keyboard("Green chilli");
    await user.click(screen.getByRole("option", { name: /Add item “Green chilli”/ }));
    expect((screen.getByLabelText(/Item/) as HTMLInputElement).value).toBe("Green chilli");
    await user.click(
      within(screen.getByRole("dialog", { name: t.addItem })).getByRole("button", { name: t.addItem }),
    );
    await vi.waitFor(() =>
      expect(screen.getByRole("dialog", { name: t.addPriceRule })).toBeTruthy(),
    );
    rerender(
      <MasterData
        t={t}
        date="2026-12-26"
        farmers={[]}
        wholesalers={[]}
        items={[
          { id: "item-1", name: "Onion", active: true, revision: 1 },
          { id: "item-2", name: "Green chilli", active: true, revision: 1 },
        ]}
        units={[{ id: "unit-1", name: "Kilogram", symbol: "kg", active: true, revision: 1 }]}
        priceRules={[]}
        refreshKey={1}
        onChanged={vi.fn(async () => {})}
        notify={vi.fn()}
        partyKind="farmer"
        onPartyKindChange={vi.fn()}
        onOpenProfile={vi.fn()}
      />,
    );
    expect(itemInput.value).toBe("Green chilli");
    expect((screen.getByLabelText(/Unit price/) as HTMLInputElement).value).toBe("55");
  });
});

describe("MasterData destructive confirmation", () => {
  it("price trash asks once with exact details, then Undo restores", async () => {
    const user = userEvent.setup();
    const notify = vi.fn();
    render(
      <MasterData
        t={t}
        date="2026-12-26"
        farmers={[]}
        wholesalers={[{ id: "w-1", code: "W-0001", kind: "wholesaler", name: "Akter Traders", phone: null, address: null, active: true, merged_into_id: null, balance: "0.00", revision: 1, has_photo: false }]}
        items={[{ id: "item-1", name: "Onion", active: true, revision: 1 }]}
        units={[{ id: "unit-1", name: "Kilogram", symbol: "kg", active: true, revision: 1 }]}
        priceRules={[{ id: "rule-1", item_id: "item-1", unit_id: "unit-1", wholesaler_id: "w-1", price: "55.00" }]}
        refreshKey={0}
        onChanged={vi.fn(async () => {})}
        notify={notify}
        partyKind="farmer"
        onPartyKindChange={vi.fn()}
        onOpenProfile={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(t.priceRules) }));
    await user.click(screen.getByRole("button", { name: t.delete }));
    expect(api.deletePriceRule).not.toHaveBeenCalled();
    const dialog = screen.getByRole("alertdialog", { name: t.deleteSetPrice });
    expect(dialog.textContent).toContain("Onion");
    expect(dialog.textContent).toContain("Kilogram");
    expect(dialog.textContent).toContain("Akter Traders");
    expect(dialog.textContent).toContain("55");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(api.deletePriceRule).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: t.delete }));
    await user.click(screen.getByRole("button", { name: t.deleteSetPrice }));
    await vi.waitFor(() => expect(api.deletePriceRule).toHaveBeenCalledWith("rule-1"));
    const undoCall = notify.mock.calls.find((call) => call[2]?.label === t.undo);
    expect(undoCall).toBeTruthy();
    undoCall?.[2]?.run();
    await vi.waitFor(() =>
      expect(api.setPriceRule).toHaveBeenCalledWith("item-1", "unit-1", "w-1", "55.00"),
    );
  });
});
