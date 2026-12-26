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
  revision: 1,
};

describe("SaleEntry", () => {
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
    fireEvent.click(screen.getByRole("button", { name: /Enroll farmer/ }));
    const dialog = screen.getByRole("dialog", { name: "Enroll farmer" });
    expect(dialog.closest("form")).toBeNull();
    const forms = container.querySelectorAll("form");
    for (const form of forms) {
      expect(form.querySelector("form")).toBeNull();
    }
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
