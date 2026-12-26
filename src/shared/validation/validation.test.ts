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
      "valQuantityPositive",
    );
    expect(positiveDecimal("1,000", "valEnterQuantity", "valQuantityPositive")).toBe(
      "valQuantityPositive",
    );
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
    expect(optionalPhone("call me")).toBe("valPhoneInvalid");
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
