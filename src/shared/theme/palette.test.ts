import { describe, expect, it } from "vitest";
import {
  PRESET_COLORS,
  contrastRatio,
  generatePalette,
  hexToHsl,
  parseHex,
} from "./palette";

const EXTREMES = ["#ff0000", "#ffff00", "#000000", "#ffffff", "#00ff41", "#ff00ff", "#808080"];

function hueDistance(a: string, b: string): number {
  const diff = Math.abs(hexToHsl(a).h - hexToHsl(b).h);
  return Math.min(diff, 360 - diff);
}

describe("custom palette generation", () => {
  it("validates hex input", () => {
    expect(parseHex("#176B3A")).toBe("#176b3a");
    expect(parseHex("abc")).toBe("#aabbcc");
    expect(parseHex("not-a-color")).toBeNull();
    expect(parseHex("#12345")).toBeNull();
  });

  it("keeps text, muted, accent text, and semantics at AA for extremes", () => {
    for (const primary of [...EXTREMES, ...PRESET_COLORS.map((preset) => preset.hex)]) {
      for (const mode of ["light", "dark"] as const) {
        const { vars } = generatePalette(primary, mode);
        const surface = vars["--surface"] as string;
        expect(contrastRatio(vars["--text"] as string, surface)).toBeGreaterThanOrEqual(7);
        expect(contrastRatio(vars["--muted"] as string, surface)).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(vars["--accent"] as string, vars["--accent-text"] as string),
        ).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(vars["--accent"] as string, surface)).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(vars["--focus"] as string, surface)).toBeGreaterThanOrEqual(4.5);
        for (const key of ["--success", "--warning", "--danger", "--farmer", "--wholesaler"]) {
          expect(contrastRatio(vars[key] as string, surface)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it("keeps farmer and wholesaler colors distinct from each other", () => {
    for (const primary of EXTREMES) {
      for (const mode of ["light", "dark"] as const) {
        const { vars } = generatePalette(primary, mode);
        expect(
          hueDistance(vars["--farmer"] as string, vars["--wholesaler"] as string),
        ).toBeGreaterThanOrEqual(60);
      }
    }
  });

  it("derives secondary and tertiary by hue rotation", () => {
    const palette = generatePalette("#3457d5", "light");
    expect(hueDistance(palette.primary, palette.secondary)).toBeGreaterThan(25);
    expect(hueDistance(palette.primary, palette.tertiary)).toBeGreaterThan(120);
  });

  it("flags lightness adjustment for unreadable primaries", () => {
    expect(generatePalette("#ffff00", "light").adjusted).toBe(true);
    expect(generatePalette("#ffffff", "light").adjusted).toBe(true);
  });
});
