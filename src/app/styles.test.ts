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

describe("khata brand identity", () => {
  it("defines the brand tokens in both themes", () => {
    for (const token of [
      "--brand:",
      "--marigold:",
      "--farmer:",
      "--wholesaler:",
      "--money-in:",
      "--money-out:",
      "--due:",
      "--paid:",
      "--voided:",
      "--focus:",
      "--selected:",
    ]) {
      expect(styles.split(token).length - 1).toBeGreaterThanOrEqual(2);
    }
    expect(styles).toContain("--brand: #0e4d31");
    expect(styles).toContain("--marigold: #df9a26");
  });

  it("never brings back the old generic palette", () => {
    const banned = [
      "#f4f6f3",
      "#e9efe8",
      "#cfd8cf",
      "#176b3a",
      "#0b57d0",
      "#8ab4f8",
      "#62c98a",
      "#14532d",
      "#e8a33d",
      "#ffffff",
    ];
    const lower = styles.toLowerCase();
    for (const color of banned) {
      expect(lower).not.toContain(color);
    }
  });

  it("bundles brand fonts locally with no web font loading", () => {
    expect(styles).toContain('"Hind Siliguri"');
    expect(styles).toContain('"Fraunces"');
    expect(styles).toContain('"Noto Serif Bengali"');
    expect(styles).toContain('"IBM Plex Mono"');
    expect(styles).not.toContain("http://");
    expect(styles).not.toContain("https://");
    expect(styles).not.toContain("fonts.googleapis");
  });
});
