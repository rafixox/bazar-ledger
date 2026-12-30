import { describe, expect, it } from "vitest";
import type { DayClose, Party, Payment, Sale } from "../api/client";
import { messages } from "../i18n/messages";
import {
  balanceProofText,
  daySummaryText,
  paymentReceiptText,
  saleReceiptText,
} from "./receiptText";

const store = {
  store_name: "Rahim Traders",
  owner_name: "Rahim Uddin",
  phone: "01700000000",
  address: "Karwan Bazar",
};

const sale: Sale = {
  id: "sale-1",
  farmer_id: "farmer-1",
  farmer_name: "Abdul Karim",
  farmer_code: "F-0001",
  wholesaler_id: "wholesaler-1",
  wholesaler_name: "Akter Enterprise",
  wholesaler_code: "W-0001",
  business_date: "2026-12-26",
  created_at: "2026-12-26T05:30:00Z",
  total: "4000.00",
  status: "posted",
  revision: 1,
  note: null,
  lines: [
    {
      id: "line-1",
      item_id: "item-1",
      item_name: "Potato",
      unit_id: "unit-1",
      unit_name: "Bag",
      quantity: "10",
      unit_price: "400.00",
      line_total: "4000.00",
    },
  ],
  farmer_has_photo: false,
  wholesaler_has_photo: false,
};

const payment: Payment = {
  id: "payment-1",
  party_kind: "wholesaler",
  party_id: "wholesaler-1",
  party_name: "Akter Enterprise",
  party_code: "W-0001",
  direction: "received_from_wholesaler",
  amount: "2500.00",
  method: "cash",
  reference: "R-12",
  business_date: "2026-12-26",
  created_at: "2026-12-26T06:00:00Z",
  status: "posted",
  revision: 1,
  party_has_photo: false,
};

const party: Party = {
  id: "wholesaler-1",
  code: "W-0001",
  kind: "wholesaler",
  name: "Akter Enterprise",
  phone: "01700000002",
  address: null,
  active: true,
  merged_into_id: null,
  balance: "1500.00",
  revision: 1,
  has_photo: false,
};

const close: DayClose = {
  business_date: "2026-12-26",
  turnover: "4000.00",
  received: "2500.00",
  paid: "3000.00",
  farmer_payable: "1000.00",
  wholesaler_outstanding: "1500.00",
  sale_count: 1,
  cancelled_sale_count: 1,
  farmer_payment_count: 1,
  wholesaler_receipt_count: 1,
  cancelled_payment_count: 1,
  top_items: [
    {
      item_name: "Potato",
      unit_name: "Bag",
      quantity: "10",
      total: "4000.00",
      sale_count: 1,
    },
  ],
  due_follow_up: {
    as_of: "2026-12-26",
    farmer_due_total: "1000.00",
    wholesaler_due_total: "1500.00",
    farmer_due_count: 1,
    wholesaler_due_count: 1,
    farmer_advance_total: "0.00",
    wholesaler_advance_total: "0.00",
    farmer_advance_count: 0,
    wholesaler_advance_count: 0,
    entries: [],
  },
  last_backup_at: null,
  backup_age_days: null,
  backup_status: "missing",
};

describe("receipt text", () => {
  it("builds a plain English sale receipt with store and line proof", () => {
    const text = saleReceiptText(sale, { t: messages("en"), locale: "en", store });
    expect(text).toContain("Rahim Traders");
    expect(text).toContain("Sale receipt");
    expect(text).toContain("Abdul Karim (F-0001)");
    expect(text).toContain("Akter Enterprise (W-0001)");
    expect(text).toContain("Potato: 10 Bag");
    expect(text).toContain("Gross total: ৳4,000.00");
    expect(text).toContain("Saved");
  });

  it("shows per-product commission lines and one full-sale commission", () => {
    const perProduct: Sale = {
      ...sale,
      total_kg: "500",
      commission_mode: "per_product",
      commission_total: "1500.00",
      farmer_net_total: "2500.00",
      lines: sale.lines.map((line) => ({
        ...line,
        total_kg: "500",
        commission_amount: "1500.00",
        commission_basis: "per_kg" as const,
        commission_rate: "3",
        commission_source: "item",
      })),
    };
    const perText = saleReceiptText(perProduct, {
      t: messages("en"),
      locale: "en",
      store,
    });
    expect(perText).toContain("Commission: ৳1,500.00 (৳3.00/kg, item rate)");
    expect(perText).toContain("Commission (Per product): ৳1,500.00");

    const fullSale: Sale = {
      ...perProduct,
      commission_mode: "full_sale",
      commission_basis: "per_kg",
      commission_rate: "1",
      commission_source: "farmer",
      commission_total: "500.00",
      farmer_net_total: "3500.00",
      lines: perProduct.lines.map((line) => ({
        ...line,
        commission_amount: "0.00",
        commission_basis: null,
        commission_rate: null,
        commission_source: "full_sale",
      })),
    };
    const fullText = saleReceiptText(fullSale, {
      t: messages("bn"),
      locale: "bn",
      store,
    });
    expect(fullText).toContain("কমিশন (পুরো বিক্রিতে)");
    expect(fullText).toContain("পণ্যের হার ব্যবহার হবে না");
    expect(fullText).not.toContain("পণ্যের হার)");
  });

  it("builds payment and balance proof without sending anything", () => {
    const t = messages("en");
    const receipt = paymentReceiptText(payment, { t, locale: "en", store });
    expect(receipt).toContain("Payment receipt");
    expect(receipt).toContain("Received from wholesaler: ৳2,500.00");
    expect(receipt).toContain("Receipt no. (optional): R-12");

    const balance = balanceProofText(party, "2026-12-26", { t, locale: "en", store });
    expect(balance).toContain("Balance proof");
    expect(balance).toContain("Outstanding due: ৳1,500.00");
  });

  it("builds Bangla day summary and warns backup is missing", () => {
    const text = daySummaryText(close, { t: messages("bn"), locale: "bn", store });
    expect(text).toContain("দিন শেষ ও বাকি");
    expect(text).toContain("লেখা প্রাপ্তি");
    expect(text).toContain("লেখা পরিশোধ");
    expect(text).toContain("এখনো ব্যাকআপ নেই");
    expect(text).toContain("হাতে থাকা নগদ টাকার হিসাব নয়");
  });
});
