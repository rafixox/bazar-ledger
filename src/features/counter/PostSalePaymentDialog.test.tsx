// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages, setMoneyLocale } from "../../shared/i18n/messages";
import { api } from "../../shared/api/client";
import { PostSalePaymentDialog } from "./PostSalePaymentDialog";

vi.mock("../../shared/api/client", () => ({
  api: {
    recordPayment: vi.fn(async (input: { amount: string }) => ({
      amount: input.amount,
    })),
  },
}));

const farmer = {
  id: "farmer-1", code: "F-0001", kind: "farmer" as const, name: "Rahim Uddin",
  phone: null, address: null, active: true, merged_into_id: null,
  balance: "4800.00", revision: 1, has_photo: false,
};
const otherFarmer = {
  ...farmer, id: "farmer-2", code: "F-0002", name: "Karim Mia", balance: "500.00",
};
const settledFarmer = {
  ...farmer, id: "farmer-3", code: "F-0003", name: "Selim", balance: "0.00",
};
const sale = {
  id: "6de5ac17-0000-4000-8000-000000000000",
  farmer_id: farmer.id, farmer_name: farmer.name, farmer_code: farmer.code,
  wholesaler_id: "wholesaler-1", wholesaler_name: "Akter Traders", wholesaler_code: "W-0001",
  business_date: "2027-01-02", created_at: "2027-01-02T10:00:00Z",
  total: "4000.00", commission_total: "200.00", farmer_net_total: "3800.00",
  status: "posted" as const, revision: 1, note: null,
  lines: [{
    id: "line-1", item_id: "item-1", item_name: "Potato", unit_id: "unit-1",
    unit_name: "Bag", quantity: "10", unit_price: "400.00", line_total: "4000.00",
  }],
  farmer_has_photo: false, wholesaler_has_photo: false,
};
const context = { sale, farmerBalanceBeforeSale: "1000.00" };

beforeEach(() => {
  vi.mocked(api.recordPayment).mockClear();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  setMoneyLocale("en");
});

function renderDialog(mode: "pay" | "advance", notify = vi.fn()) {
  const onClose = vi.fn();
  const onSaved = vi.fn(async () => undefined);
  render(
    <PostSalePaymentDialog
      t={messages("en")}
      locale="en"
      mode={mode}
      context={context}
      farmers={[farmer, otherFarmer, settledFarmer]}
      onClose={onClose}
      onSaved={onSaved}
      notify={notify}
    />,
  );
  return { notify, onClose, onSaved };
}

describe("PostSalePaymentDialog", () => {
  it("pay farmer now prefills farmer net and related sale info, no raw id", async () => {
    const user = userEvent.setup();
    const { notify, onClose, onSaved } = renderDialog("pay");
    const dialog = screen.getByRole("dialog", { name: "Pay farmer now" });
    expect(dialog.textContent).toContain("Rahim Uddin · F-0001");
    expect(dialog.textContent).toContain("Akter Traders · W-0001");
    expect(dialog.textContent).toContain("Potato 10 Bag");
    expect(dialog.textContent).toContain("Gross total");
    expect(dialog.textContent).toContain("৳4,000.00");
    expect(dialog.textContent).toContain("৳200.00");
    expect(dialog.textContent).toContain("Due before this sale");
    expect(dialog.textContent).toContain("Payable due: ৳1,000.00");
    expect(dialog.textContent).toContain("Due after this sale");
    expect(dialog.textContent).toContain("Payable due: ৳4,800.00");
    expect(dialog.textContent).not.toContain("6de5ac17");
    expect((screen.getByLabelText(/Amount/) as HTMLInputElement).value).toBe("3800.00");
    // Full farmer-net payment leaves the earlier 1000 due.
    expect(dialog.textContent).toContain("Due left after this");
    await user.click(within(dialog).getByRole("button", { name: /Save payment to Rahim Uddin/ }));
    await vi.waitFor(() => expect(api.recordPayment).toHaveBeenCalledTimes(1));
    expect(api.recordPayment).toHaveBeenCalledWith(expect.objectContaining({
      party_kind: "farmer",
      party_id: "farmer-1",
      direction: "paid_to_farmer",
      amount: "3800.00",
      method: "cash",
      business_date: "2027-01-02",
    }));
    expect(notify).toHaveBeenCalledWith("Payment saved: Rahim Uddin · ৳3,800.00");
    expect(onClose).toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalled();
  });

  it("partial payment preview keeps the rest due", async () => {
    renderDialog("pay");
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: "800" } });
    const dialog = screen.getByRole("dialog", { name: "Pay farmer now" });
    expect(dialog.textContent).toContain("Due left after this");
    expect(dialog.textContent).toContain("Payable due: ৳4,000.00");
  });

  it("advance to a farmer with due becomes advance above the due", async () => {
    const user = userEvent.setup();
    const { notify } = renderDialog("advance");
    const dialog = screen.getByRole("dialog", { name: "Add advance payment" });
    const farmerInput = within(dialog).getByRole("combobox") as HTMLInputElement;
    await user.click(farmerInput);
    await user.keyboard("Karim");
    await user.click(screen.getByRole("option", { name: /Karim Mia/ }));
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: "700" } });
    expect(dialog.textContent).toContain("Payable due: ৳500.00");
    expect(dialog.textContent).toContain("Advance after this");
    expect(dialog.textContent).toContain("Advance paid: ৳200.00");
    await user.click(within(dialog).getByRole("button", { name: /Save payment to Karim Mia/ }));
    await vi.waitFor(() => expect(api.recordPayment).toHaveBeenCalledTimes(1));
    expect(api.recordPayment).toHaveBeenCalledWith(expect.objectContaining({
      party_id: "farmer-2", amount: "700", direction: "paid_to_farmer",
    }));
    expect(notify).toHaveBeenCalledWith("Advance payment saved: Karim Mia · ৳700.00");
  });

  it("advance to a settled farmer is kept as advance", async () => {
    const user = userEvent.setup();
    renderDialog("advance");
    const dialog = screen.getByRole("dialog", { name: "Add advance payment" });
    const farmerInput = within(dialog).getByRole("combobox") as HTMLInputElement;
    await user.click(farmerInput);
    await user.keyboard("Selim");
    await user.click(screen.getByRole("option", { name: /Selim/ }));
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: "250" } });
    expect(dialog.textContent).toContain("Settled: ৳0.00");
    expect(dialog.textContent).toContain("Advance paid: ৳250.00");
    expect(screen.getByText(/Nothing is due now/)).toBeTruthy();
  });

  it("cancel closes with no payment entry", async () => {
    const user = userEvent.setup();
    const { onClose } = renderDialog("pay");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
    expect(api.recordPayment).not.toHaveBeenCalled();
  });
});
