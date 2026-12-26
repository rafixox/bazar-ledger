import { describe, expect, it } from "vitest";
import { formatMoney, messages } from "./messages";

describe("i18n", () => {
  it("has Bangla and English strings for core workflow", () => {
    expect(messages("en").farmer).toBe("Farmer");
    expect(messages("bn").farmer).toBe("কৃষক");
    expect(Object.keys(messages("bn")).sort()).toEqual(Object.keys(messages("en")).sort());
  });
  it("formats money", () => {
    expect(formatMoney("4000")).toContain("4,000.00");
    expect(formatMoney(undefined)).toBe("-");
  });
});
