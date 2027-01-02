import { describe, expect, it } from "vitest";
import {
  canonicalDecimalInput,
  errorText,
  formatCount,
  formatMoney,
  formatQuantity,
  messages,
  parseDecimalInput,
  setMoneyLocale,
} from "./messages";

describe("i18n", () => {
  it("has Bangla and English strings for core workflow", () => {
    expect(messages("en").farmer).toBe("Farmer");
    expect(messages("bn").farmer).toBe("কৃষক");
    expect(Object.keys(messages("bn")).sort()).toEqual(Object.keys(messages("en")).sort());
  });
  it("formats money", () => {
    setMoneyLocale("en");
    expect(formatMoney("4000")).toContain("4,000.00");
    expect(formatMoney("-2500")).toBe("-\u09f32,500.00");
    expect(formatMoney(undefined)).toBe("-");
  });
  it("formats money with Bangla digits in Bangla locale", () => {
    setMoneyLocale("bn");
    expect(formatMoney("4000")).toContain("\u09ea,\u09e6\u09e6\u09e6.\u09e6\u09e6");
    setMoneyLocale("en");
  });
  it("formats lakh, crore, zero, quantity and counts in both languages", () => {
    setMoneyLocale("en");
    expect(formatMoney("38344")).toBe("৳38,344.00");
    expect(formatMoney("12345678.5")).toBe("৳1,23,45,678.50");
    expect(formatMoney("0")).toBe("৳0.00");
    expect(formatMoney("1.999")).toBe("৳2.00");
    expect(formatQuantity("8")).toBe("8");
    expect(formatQuantity("1234567.500")).toBe("12,34,567.5");
    expect(formatCount(0)).toBe("0");
    expect(formatCount(100000)).toBe("1,00,000");
    setMoneyLocale("bn");
    expect(formatMoney("38344")).toBe("৳৩৮,৩৪৪.০০");
    expect(formatQuantity("8")).toBe("৮");
    expect(formatQuantity("64.79")).toBe("৬৪.৭৯");
    expect(formatCount(132)).toBe("১৩২");
    expect(formatCount(10000000)).toBe("১,০০,০০,০০০");
    setMoneyLocale("en");
  });
  it("canonicalizes comma decimal and grouped paste", () => {
    expect(canonicalDecimalInput("64,79")).toBe("64.79");
    expect(canonicalDecimalInput("৬৪,৭৯")).toBe("64.79");
    expect(canonicalDecimalInput("38,344.00")).toBe("38344.00");
    expect(canonicalDecimalInput("1,00,000")).toBe("100000");
  });
  it("parses Bangla digits in decimal inputs", () => {
    expect(parseDecimalInput("\u09e7\u09e6\u09e6.\u09eb")).toBe(100.5);
  });
  it("localizes errors and hides SQL and UUID details", () => {
    const bn = messages("bn");
    expect(errorText("conflict: item Potato already exists", bn)).toBe(
      "Potato পণ্য আগেই আছে। দাম ও ইতিহাস একসাথে রাখতে আগের পণ্য ব্যবহার করুন।",
    );
    const storage = errorText(
      "storage: UNIQUE constraint failed: units.market_id, units.name",
      bn,
    );
    expect(storage).toBe(bn.errorStorage);
    expect(storage).not.toContain("UNIQUE");
    expect(
      errorText("not_found: party 123e4567-e89b-12d3-a456-426614174000", bn),
    ).toBe(bn.errorNotFound);
  });
  it("proper localized messages: no raw validation prefix in Bangla or English", () => {
    const bn = messages("bn");
    const en = messages("en");
    const raw = "validation: validation: commission cannot be more than the sale total";
    expect(errorText(raw, bn)).toBe(bn.errCommissionTooMuch);
    expect(errorText(raw, bn)).not.toContain("validation");
    expect(errorText(raw, bn)).not.toContain("commission cannot");
    expect(errorText(raw, en)).toBe(en.errCommissionTooMuch);
    expect(errorText("validation: kg weight is missing for Pineapple in Crate; set kg per unit or a pack kg weight before saving", bn)).toContain("Pineapple");
    expect(errorText("validation: kg weight is missing for Pineapple in Crate; set kg per unit or a pack kg weight before saving", bn)).toContain("কেজি ওজন");
    expect(errorText("validation: Rahim is inactive and cannot be used in a new sale", bn)).toContain("বন্ধ আছে");
    expect(errorText("validation: some new English detail", bn)).toBe(bn.errorValidation);
    expect(errorText("validation: some new English detail", en)).toBe("Some new English detail.");
    expect(errorText("validation: too many wrong tries; wait 30 seconds and try again", bn)).toContain("৩০");
  });
  it("has no corrupted replacement characters", () => {
    for (const locale of ["en", "bn"] as const) {
      for (const value of Object.values(messages(locale))) {
        expect(value).not.toContain("\ufffd");
      }
    }
  });
});
