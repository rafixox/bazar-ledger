import { describe, expect, it } from "vitest";
import { messages } from "../i18n/messages";
import {
  dateRange,
  fieldForRustError,
  maxLength,
  optionalNonNegativeDecimal,
  optionalPhone,
  positiveDecimal,
  requiredSelect,
  requiredText,
  sanitizeNumericInput,
} from "./validation";

describe("field validators", () => {
  it("required select and text name the field, never generic", () => {
    expect(requiredSelect("", "valSelectUnit")).toBe("valSelectUnit");
    expect(requiredSelect("kg", "valSelectUnit")).toBeUndefined();
    expect(requiredText("  ", "valEnterName")).toBe("valEnterName");
    expect(messages("en").valSelectUnit).toBe("Select a unit");
    expect(messages("bn").valSelectUnit).toBe("একক বেছে নিন");
    expect(messages("en").valEnterPrice).toBe("Enter unit price");
  });

  it("positive decimal separates empty from zero, negative, and text", () => {
    expect(positiveDecimal("", "valEnterQuantity", "valQuantityPositive")).toBe(
      "valEnterQuantity",
    );
    expect(positiveDecimal("0", "valEnterQuantity", "valQuantityPositive")).toBe(
      "valQuantityPositive",
    );
    expect(positiveDecimal("-2", "valEnterQuantity", "valQuantityPositive")).toBe(
      "valQuantityPositive",
    );
    expect(positiveDecimal("abc", "valEnterQuantity", "valQuantityPositive")).toBe(
      "valNumberOnly",
    );
    // One comma is a decimal separator: 1,000 means 1.000.
    expect(
      positiveDecimal("1,000", "valEnterQuantity", "valQuantityPositive", "quantity"),
    ).toBeUndefined();
    expect(positiveDecimal("64,79", "valEnterPrice", "valPricePositive")).toBeUndefined();
    expect(positiveDecimal("1.2.3", "valEnterPrice", "valPricePositive")).toBe(
      "valDecimalOnce",
    );
    expect(positiveDecimal("10.999", "valEnterPrice", "valPricePositive")).toBe(
      "valMoneyDecimals",
    );
    expect(
      positiveDecimal("1.2345", "valEnterQuantity", "valQuantityPositive", "quantity"),
    ).toBe("valQuantityDecimals");
    expect(
      positiveDecimal("12.5", "valEnterQuantity", "valQuantityPositive"),
    ).toBeUndefined();
    // Bangla digits are real input at the counter.
    expect(
      positiveDecimal("১২", "valEnterQuantity", "valQuantityPositive"),
    ).toBeUndefined();
    expect(positiveDecimal("০", "valEnterQuantity", "valQuantityPositive")).toBe(
      "valQuantityPositive",
    );
  });

  it("optional amount and phone allow blank, reject junk", () => {
    expect(optionalNonNegativeDecimal("", "valOpeningAmount")).toBeUndefined();
    expect(optionalNonNegativeDecimal("0", "valOpeningAmount")).toBeUndefined();
    expect(optionalNonNegativeDecimal("-5", "valOpeningAmount")).toBe(
      "valOpeningAmount",
    );
    expect(optionalPhone("")).toBeUndefined();
    expect(optionalPhone("01712345678")).toBeUndefined();
    expect(optionalPhone("+880 1712-345678")).toBeUndefined();
    expect(optionalPhone("123")).toBe("valPhoneInvalid");
    expect(optionalPhone("call me")).toBe("valPhoneDigitsOnly");
    expect(optionalPhone("০১৭১২৩৪৫৬৭৮")).toBeUndefined();
  });

  it("sanitizer cleans typing and paste with a message", () => {
    expect(sanitizeNumericInput("৬৪,৭৯", "money")).toEqual({ value: "64.79" });
    expect(sanitizeNumericInput("12a3", "money")).toEqual({
      value: "123",
      error: "valNumberOnly",
    });
    expect(sanitizeNumericInput("-5", "money")).toEqual({
      value: "5",
      error: "valNumberOnly",
    });
    expect(sanitizeNumericInput("1.2.3", "money")).toEqual({
      value: "1.23",
      error: "valDecimalOnce",
    });
    expect(sanitizeNumericInput("10.999", "money")).toEqual({
      value: "10.99",
      error: "valMoneyDecimals",
    });
    expect(sanitizeNumericInput("1.2345", "quantity")).toEqual({
      value: "1.234",
      error: "valQuantityDecimals",
    });
    expect(sanitizeNumericInput("38,344.00", "money")).toEqual({ value: "38344.00" });
    expect(sanitizeNumericInput("০১৭০০abc১০১", "phone")).toEqual({
      value: "01700101",
      error: "valPhoneDigitsOnly",
    });
  });

  it("length and date range rules", () => {
    expect(maxLength("x".repeat(501), 500, "valNoteTooLong")).toBe(
      "valNoteTooLong",
    );
    expect(maxLength("short", 500, "valNoteTooLong")).toBeUndefined();
    expect(dateRange("2026-12-27", "2026-12-26")).toBe("valDateRange");
    expect(dateRange("2026-12-26", "2026-12-26")).toBeUndefined();
  });

  it("maps Rust validation errors back to fields", () => {
    expect(fieldForRustError("validation: quantity must be greater than zero")).toBe(
      "quantity",
    );
    expect(fieldForRustError("validation: unit price must be positive")).toBe(
      "unitPrice",
    );
    expect(fieldForRustError("validation: amount must be greater than zero")).toBe(
      "amount",
    );
    expect(fieldForRustError("storage: disk full")).toBeUndefined();
  });
});
