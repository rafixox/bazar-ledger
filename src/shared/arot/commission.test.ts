import { describe, expect, it } from "vitest";
import {
  addMoneyAmounts,
  balanceAfterFarmerPayment,
  commissionAmountFromPercent,
  commissionExceedsGross,
  commissionPercentFromAmount,
  grossFromSaleLines,
} from "./commission";

describe("inline commission decimal math", () => {
  it("percent and amount sync exactly on the owner case", () => {
    expect(commissionAmountFromPercent("1517.82", "5")).toBe("75.89");
    expect(commissionAmountFromPercent("1517.82", "10")).toBe("151.78");
    expect(commissionPercentFromAmount("1517.82", "400")).toBe("26.354");
    expect(commissionPercentFromAmount("1517.82", "1517.82")).toBe("100");
    expect(commissionExceedsGross("1517.82", "1517.83")).toBe(true);
    expect(commissionExceedsGross("1517.82", "0")).toBe(false);
  });

  it("gross rounds each line to paisa like Rust", () => {
    expect(grossFromSaleLines([{ quantity: "12.34", unitPrice: "123" }])).toBe("1517.82");
    expect(grossFromSaleLines([
      { quantity: "1.005", unitPrice: "10" },
      { quantity: "2", unitPrice: "3.33" },
    ])).toBe("16.71");
  });

  it("Bangla digits parse as canonical decimals", () => {
    expect(commissionAmountFromPercent("১৫১৭.৮২", "১০")).toBe("151.78");
  });
});

describe("farmer balance preview math", () => {
  it("adds sale net to earlier due and subtracts payment exactly", () => {
    expect(addMoneyAmounts("1000.00", "3800.00")).toBe("4800.00");
    expect(addMoneyAmounts("-250.00", "3800.00")).toBe("3550.00");
    expect(balanceAfterFarmerPayment("4800.00", "3800.00")).toBe("1000.00");
    expect(balanceAfterFarmerPayment("500.00", "700.00")).toBe("-200.00");
    expect(balanceAfterFarmerPayment("0.00", "250.00")).toBe("-250.00");
  });
});
