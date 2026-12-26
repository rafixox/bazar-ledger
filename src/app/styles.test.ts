import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const styles = readFileSync("src/app/styles.css", "utf8");

describe("border radius rule", () => {
  it("defines radius tokens at or below 4px", () => {
    const tokens = [...styles.matchAll(/--radius(?:-sm)?:\s*([\d.]+)px/g)].map((m) =>
      Number(m[1]),
    );
    expect(tokens.length).toBeGreaterThan(0);
    for (const value of tokens) {
      expect(value).toBeLessThanOrEqual(4);
    }
  });

  it("never hardcodes a radius above 4px or a percentage radius", () => {
    const declarations = [...styles.matchAll(/border-radius:\s*([^;]+);/g)].map(
      (m) => m[1] ?? "",
    );
    expect(declarations.length).toBeGreaterThan(0);
    for (const value of declarations) {
      expect(value).not.toContain("%");
      for (const px of value.matchAll(/([\d.]+)px/g)) {
        expect(Number(px[1])).toBeLessThanOrEqual(4);
      }
    }
  });
});
