// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { messages, setMoneyLocale } from "../i18n/messages";
import { partyBalanceLabel, partyOption } from "./partyBalance";
import type { Party } from "../api/client";

const party: Party = {
  id: "p1", code: "F-0001", kind: "farmer", name: "Rahim Uddin",
  phone: "01700000101", address: "Charpara", active: true,
  merged_into_id: null, balance: "1250.00", revision: 1, has_photo: false
};

describe("party due and advance labels", () => {
  it("labels farmer due, advance, and settled in English", () => {
    const t = messages("en");
    expect(partyBalanceLabel(t, "farmer", "1250.00")).toBe("Payable due: ৳1,250.00");
    expect(partyBalanceLabel(t, "farmer", "-500.00")).toBe("Advance paid: ৳500.00");
    expect(partyBalanceLabel(t, "farmer", "0.00")).toBe("Settled: ৳0.00");
  });

  it("labels wholesaler due and advance in English", () => {
    const t = messages("en");
    expect(partyBalanceLabel(t, "wholesaler", "900.00")).toContain("Outstanding due");
    expect(partyBalanceLabel(t, "wholesaler", "-900.00")).toContain("Advance received");
  });

  it("labels both kinds in Bangla market words", () => {
    const t = messages("bn");
    expect(partyBalanceLabel(t, "farmer", "10")).toContain("কৃষকের পাওনা বাকি");
    expect(partyBalanceLabel(t, "farmer", "-10")).toContain("কৃষককে অগ্রিম দেওয়া");
    expect(partyBalanceLabel(t, "wholesaler", "10")).toContain("পাইকারের বাকি");
    expect(partyBalanceLabel(t, "wholesaler", "-10")).toContain("পাইকারের অগ্রিম নেওয়া");
    expect(partyBalanceLabel(t, "wholesaler", "0")).toContain("হিসাব মেলানো");
  });

  it("builds picker options with code beside name data and searchable phone", () => {
    const option = partyOption(messages("en"), party);
    expect(option.code).toBe("F-0001");
    expect(option.label).toBe("Rahim Uddin");
    expect(option.detail).toContain("Payable due");
    expect(option.subtitle).toContain("01700000101");
  });
});

describe("Bangla picker numbers", () => {
  it("localizes balance and phone, keeps code canonical", () => {
    setMoneyLocale("bn");
    const option = partyOption(messages("bn"), party);
    expect(option.code).toBe("F-0001");
    expect(option.detail).toContain("৳১,২৫০.০০");
    expect(option.subtitle).toContain("০১৭০০০০০১০১");
    setMoneyLocale("en");
  });
});
