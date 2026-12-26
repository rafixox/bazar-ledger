import { describe, expect, it } from "vitest";
import { autoCheckEnabled, progressPercent, shouldOfferUpdate } from "./updateState";

describe("update state logic", () => {
  it("auto check defaults on and can be turned off", () => {
    expect(autoCheckEnabled(null)).toBe(true);
    expect(autoCheckEnabled("on")).toBe(true);
    expect(autoCheckEnabled("off")).toBe(false);
  });

  it("skipped version is not offered again on auto check, manual check still shows it", () => {
    expect(shouldOfferUpdate("0.3.0", "0.3.0", false)).toBe(false);
    expect(shouldOfferUpdate("0.3.0", "0.3.0", true)).toBe(true);
    expect(shouldOfferUpdate("0.4.0", "0.3.0", false)).toBe(true);
    expect(shouldOfferUpdate("0.3.0", null, false)).toBe(true);
  });

  it("progress percent is honest when total is unknown", () => {
    expect(progressPercent(50, 200)).toBe(25);
    expect(progressPercent(300, 200)).toBe(100);
    expect(progressPercent(50, 0)).toBeNull();
  });
});
