// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";
import { api } from "../../shared/api/client";
import { SaleEntry } from "./SaleEntry";

vi.mock("../../shared/api/client", () => ({
  isDesktop: () => true,
  api: {
    suggestedPrice: vi.fn(async () => null),
    recordSale: vi.fn(),
    editSale: vi.fn(),
    checkPartyDuplicates: vi.fn(async () => ({ exact: [], warnings: [] })),
    createParty: vi.fn(),
    updateParty: vi.fn(),
    createItem: vi.fn(),
    createUnit: vi.fn(),
  },
}));

afterEach(() => {
  cleanup();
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
    await user.click(screen.getByRole("button", { name: "Cancel" }));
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
