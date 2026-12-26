import { describe, expect, it } from "vitest";
import {
  errorText,
  formatMoney,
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
  it("parses Bangla digits in decimal inputs", () => {
    expect(parseDecimalInput("\u09e7\u09e6\u09e6.\u09eb")).toBe(100.5);
  });
  it("localizes errors and hides SQL and UUID details", () => {
    const bn = messages("bn");
    expect(errorText("conflict: item Potato already exists", bn)).toContain(
      bn.errorConflict,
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
  it("has no corrupted replacement characters", () => {
    for (const locale of ["en", "bn"] as const) {
      for (const value of Object.values(messages(locale))) {
        expect(value).not.toContain("\ufffd");
      }
    }
  });
});
