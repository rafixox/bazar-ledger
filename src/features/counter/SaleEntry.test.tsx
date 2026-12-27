// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";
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
