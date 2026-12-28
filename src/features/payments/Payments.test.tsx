// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";
import { Payments } from "./Payments";
import { api } from "../../shared/api/client";

const recordPayment = vi.fn(async (input: Record<string, unknown>) => { void input; return { amount: "400.00" }; });
const openingBalance = vi.fn(async (...args: unknown[]) => { void args; });
vi.mock("../../shared/api/client", () => ({
  isDesktop: () => false,
  api: {
    listPayments: vi.fn(async () => ({ items: [], total: 0 })),
    recordPayment: (input: Record<string, unknown>) => recordPayment(input),
    openingBalance: (...args: unknown[]) => openingBalance(...args),
    checkPartyDuplicates: vi.fn(async () => ({ exact: [], warnings: [] })),
    createParty: vi.fn(),
    updateParty: vi.fn(),
  },
}));

afterEach(() => {
  cleanup();
  recordPayment.mockClear();
  openingBalance.mockClear();
});

const farmer = {
  id: "farmer-1",
  code: "F-0001",
  kind: "farmer" as const,
  name: "Abdul Karim",
  phone: null,
  address: null,
  active: true,
  merged_into_id: null,
  balance: "1000.00",
  revision: 1, has_photo: false
};
const wholesaler = {
  ...farmer,
  id: "wholesaler-1",
  code: "W-0012",
  kind: "wholesaler" as const,
  name: "Akter Enterprise",
  balance: "500.00",
};

function renderPayments() {
  return render(
    <Payments
      t={messages("en")}
      date="2026-12-26"
      farmers={[farmer]}
      wholesalers={[wholesaler]}
      refreshKey={0}
      onOpenProfile={vi.fn()}
      onChanged={vi.fn(async () => undefined)}
      notify={vi.fn()}
    />,
  );
}

function pickParty(name: RegExp) {
  const input = screen.getAllByRole("combobox")[0] as HTMLInputElement;
  fireEvent.focus(input);
  fireEvent.mouseDown(screen.getByRole("option", { name }));
}

describe("Payments simple flow", () => {
  it("one job at a time: pay steps, exact save label, no generic Save", () => {
    renderPayments();
    expect(screen.getByRole("tab", { name: /Pay farmer/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Receive from wholesaler/ })).toBeTruthy();
    expect(screen.getByText("1. Who")).toBeTruthy();
    expect(screen.getByText("2. How much")).toBeTruthy();
    expect(screen.getByText("3. How")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    // Opening and history are quiet tabs, not stacked forms.
    expect(screen.queryByText(/Money owed from before this app/)).toBeNull();
  });

  it("empty save explains party and amount in the fields", () => {
    renderPayments();
    fireEvent.click(screen.getByRole("button", { name: "Pay farmer" }));
    expect(screen.getByText("Select a farmer or wholesaler")).toBeTruthy();
    expect(screen.getByText("Enter amount")).toBeTruthy();
    expect(recordPayment).not.toHaveBeenCalled();
  });

  it("partial payment previews due left and saves to the named farmer", async () => {
    renderPayments();
    pickParty(/Abdul Karim/);
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: "400" } });
    expect(screen.getAllByText(/Due left after this/)[0]).toBeTruthy();
    const save = screen.getByRole("button", {
      name: "Save payment to Abdul Karim",
    });
    fireEvent.click(save);
    await vi.waitFor(() => expect(recordPayment).toHaveBeenCalledTimes(1));
    expect(recordPayment.mock.calls[0]?.[0]).toMatchObject({
      party_kind: "farmer",
      direction: "paid_to_farmer",
      amount: "400",
    });
  });

  it("full due button fills the amount and previews settled", () => {
    renderPayments();
    pickParty(/Abdul Karim/);
    fireEvent.click(screen.getByRole("button", { name: /Pay full due/ }));
    expect((screen.getByLabelText(/Amount/) as HTMLInputElement).value).toBe(
      "1000.00",
    );
    expect(screen.getAllByText("Due will be fully settled")[0]).toBeTruthy();
  });

  it("paying more than due warns about advance, does not block", () => {
    renderPayments();
    pickParty(/Abdul Karim/);
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: "1500" } });
    expect(
      screen.getByText(/More than the due amount\. The extra will be kept as advance/),
    ).toBeTruthy();
    expect(screen.getAllByText(/Advance after this/)[0]).toBeTruthy();
  });

  it("receive tab only lists wholesalers and saves a receipt", async () => {
    renderPayments();
    fireEvent.click(screen.getByRole("tab", { name: /Receive from wholesaler/ }));
    pickParty(/Akter Enterprise/);
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: "500" } });
    fireEvent.click(
      screen.getByRole("button", { name: "Save receipt from Akter Enterprise" }),
    );
    await vi.waitFor(() => expect(recordPayment).toHaveBeenCalledTimes(1));
    expect(recordPayment.mock.calls[0]?.[0]).toMatchObject({
      party_kind: "wholesaler",
      direction: "received_from_wholesaler",
    });
  });

  it("opening balance is its own quiet tab with its own save", async () => {
    renderPayments();
    fireEvent.click(screen.getByRole("tab", { name: /Old due/ }));
    expect(screen.getByText(/Money owed from before this app/)).toBeTruthy();
    pickParty(/Abdul Karim/);
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: "2000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save old due" }));
    await vi.waitFor(() => expect(openingBalance).toHaveBeenCalledTimes(1));
  });

  it("history is its own tab with search", () => {
    renderPayments();
    fireEvent.click(screen.getByRole("tab", { name: /History/ }));
    expect(screen.getByPlaceholderText("Search")).toBeTruthy();
    expect(screen.getByText(/No payments yet/)).toBeTruthy();
  });
});

describe("Payments add-from-search", () => {
  it("searched farmer enrolls prefilled, returns selected, amount preserved", async () => {
    const user = userEvent.setup();
    vi.mocked(api.createParty).mockResolvedValue({
      ...farmer, id: "farmer-2", code: "F-0002", name: "New Farmer", balance: "0.00",
    });
    const { rerender } = renderPayments();
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: "400" } });
    const input = screen.getAllByRole("combobox")[0] as HTMLInputElement;
    await user.click(input);
    await user.keyboard("New Farmer");
    await user.click(screen.getByRole("option", { name: /Add farmer “New Farmer”/ }));
    expect((screen.getByLabelText(/Name/) as HTMLInputElement).value).toBe("New Farmer");
    await user.click(
      within(screen.getByRole("dialog", { name: "Add farmer" })).getByRole("button", { name: "Add farmer" }),
    );
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    rerender(
      <Payments
        t={messages("en")}
        date="2026-12-26"
        farmers={[farmer, { ...farmer, id: "farmer-2", code: "F-0002", name: "New Farmer", balance: "0.00" }]}
        wholesalers={[wholesaler]}
        refreshKey={1}
        onOpenProfile={vi.fn()}
        onChanged={vi.fn(async () => undefined)}
        notify={vi.fn()}
      />,
    );
    expect(input.value).toBe("F-0002 New Farmer");
    expect((screen.getByLabelText(/Amount/) as HTMLInputElement).value).toBe("400");
  });
});
