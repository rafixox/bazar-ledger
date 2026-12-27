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

function hex(value: string): [number, number, number] {
  const n = parseInt(value.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a: string, b: string, weightA: number): [number, number, number] {
  const ca = hex(a);
  const cb = hex(b);
  return ca.map((v, i) => v * weightA + (cb[i] ?? 0) * (1 - weightA)) as [
    number,
    number,
    number,
  ];
}
function luminance([r, g, b]: [number, number, number]): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}
function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

describe("selected state contrast", () => {
  it("uses a tinted selected background, not solid accent", () => {
    expect(styles).toContain(
      "--selected-bg: color-mix(in srgb, var(--accent) 14%, var(--surface))",
    );
    expect(styles).toContain(".drawer .nav.active");
  });

  it("keeps text and shortcut readable on the selected tint, light and dark", () => {
    const themes = [
      { surface: "#ffffff", accent: "#176b3a", text: "#17211a", muted: "#5b6a60" },
      { surface: "#1a211c", accent: "#62c98a", text: "#edf3ee", muted: "#a9b8ad" },
      // Custom green primary on both surfaces.
      { surface: "#ffffff", accent: "#1e7d46", text: "#17211a", muted: "#5b6a60" },
      { surface: "#1a211c", accent: "#4cc38a", text: "#edf3ee", muted: "#a9b8ad" },
    ];
    for (const theme of themes) {
      const selected = mix(theme.accent, theme.surface, 0.14);
      expect(contrast(hex(theme.text), selected)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(hex(theme.muted), selected)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("control height token", () => {
  it("defines one control height and applies it to every control", () => {
    expect(styles).toContain("--control-h: 38px");
    expect(styles).toContain(".density-compact { --control-h: 32px; }");
    for (const selector of ["input", ".picker-input", ".search-input", "button", ".master-tab"]) {
      expect(styles).toContain(selector);
    }
    expect(styles).toContain("min-height: var(--control-h)");
  });
});


describe("spacing system", () => {
  it("defines gap tokens on one 4px scale", () => {
    for (const token of [
      "--space-5: 24px",
      "--gap-button: var(--space-2)",
      "--gap-toolbar: var(--space-3)",
      "--gap-tab: var(--space-1)",
      "--gap-form: var(--space-2)",
      "--gap-section: var(--space-3)",
      "--gap-card: var(--space-3)",
      "--gap-dialog: var(--space-2)",
      "--gap-drawer: var(--space-1)",
    ]) expect(styles).toContain(token);
  });

  it("keeps action groups, tabs, toolbars, and dialogs on token gaps", () => {
    expect(styles).toContain(".action-row, .dialog-actions");
    expect(styles).toContain("gap: var(--gap-button)");
    expect(styles).toContain(".master-tabs { gap: var(--gap-tab)");
    expect(styles).toContain(".master-toolbar, .compact-head, .date-range { gap: var(--gap-toolbar)");
    expect(styles).toContain(".drawer nav { gap: var(--gap-drawer)");
    expect(styles).toContain(".report-tab {");
    expect(styles).toContain(".backup-preview { display: grid; gap: var(--gap-section)");
  });

  it("keeps disabled danger actions readable instead of washed out", () => {
    expect(styles).toContain(".danger-solid:disabled");
    expect(styles).toContain("color: var(--text); opacity: 1;");
  });
});


describe("form rhythm", () => {
  it("uses one label gap, control height, and item-section spacing", () => {
    expect(styles).toContain("form {\n  display: grid;\n  gap: var(--gap-form);");
    expect(styles).toContain("height: var(--control-h);");
    expect(styles).toContain("gap: var(--gap-form) var(--gap-toolbar);\n  padding: var(--pad-card);");
    expect(styles).toContain(".sale-footer {");
    expect(styles).toContain("position: sticky;");
  });
});


describe("square icon buttons", () => {
  it("keeps icon button width equal to height with no stretch", () => {
    expect(styles).toContain("--icon-btn: var(--control-h);");
    expect(styles).toContain("--icon-btn-compact: 32px;");
    expect(styles).toContain("width: var(--icon-btn);\n  height: var(--icon-btn);");
    expect(styles).toContain("width: var(--icon-btn-compact);\n  height: var(--icon-btn-compact);");
    expect(styles).toContain("aspect-ratio: 1;");
    expect(styles).toContain("align-self: center;");
  });
});


describe("design system compliance", () => {
  it("keeps tabs and profile sections on tokens without stretch", () => {
    expect(styles).toContain(".profile-tabs { margin-bottom: 0; }");
    expect(styles).toContain("grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);");
    expect(styles).toContain("height: var(--control-h);\n  min-height: var(--control-h);");
    expect(styles).toContain(".profile-balance {\n  margin-left: 0;");
  });
});

describe("no visible scrollbars rule", () => {
  it("hides scrollbar track and thumb globally for every engine", () => {
    // Standard (Firefox) and legacy Edge/IE properties on all elements.
    expect(styles).toContain("html, body, * {");
    expect(styles).toContain("scrollbar-width: none;");
    expect(styles).toContain("-ms-overflow-style: none;");
    // WebKit/Chromium (Tauri webviews on macOS, Windows, Linux).
    expect(styles).toContain("*::-webkit-scrollbar {");
    expect(styles).toContain("display: none;");
    expect(styles).toContain("width: 0;");
    expect(styles).toContain("height: 0;");
  });

  it("never reserves scrollbar space or styles a visible thumb", () => {
    expect(styles).not.toContain("scrollbar-gutter: stable");
    expect(styles).not.toContain("scrollbar-color:");
    expect(styles).not.toContain("::-webkit-scrollbar-thumb");
    expect(styles).not.toContain("::-webkit-scrollbar-track");
  });
});

describe("2026-12-27 combined round", () => {
  it("portals popovers above dialogs with internal scroll", () => {
    expect(styles).toContain(".portal-popover {");
    expect(styles).toContain("z-index: 200");
    expect(styles).toContain("position: fixed; z-index: 200; overflow-y: auto;");
    // Fixed popover width comes from the trigger; min-width:100% would
    // stretch it to the whole viewport.
    expect(styles).toContain(".picker-popover.portal-popover { top: auto; left: auto; right: auto; bottom: auto; min-width: 0; }");
  });

  it("keeps every control on the one height token", () => {
    expect(styles).toContain(".payments-mode-btn, .payments-methods button,");
    expect(styles).toContain("min-height: var(--control-h);\n  height: var(--control-h);");
    expect(styles).not.toContain("min-height: 52px");
    expect(styles).not.toContain("min-height: 48px");
  });

  it("payments and master fill the width, no centered narrow column", () => {
    expect(styles).toContain(".payments-simple { max-width: none; margin: 0; width: 100%; }");
    expect(styles).toContain("grid-template-columns: minmax(0, 7fr) minmax(300px, 5fr);");
    expect(styles).toContain(".master-panel { max-width: none; margin: 0; }");
  });

  it("ledger never truncates names, items, or amounts", () => {
    expect(styles).toContain("overflow: visible; text-overflow: clip; white-space: normal;");
    expect(styles).toContain(".ledger-line { display: block;");
    expect(styles).toContain("@media (max-width: 760px)");
    expect(styles).toContain("content: attr(data-label);");
  });
});

describe("row hover highlight rule", () => {
  it("highlights every table and list row on hover with one token", () => {
    expect(styles).toContain("--row-hover:");
    expect(styles).toContain("tbody tr:hover");
    expect(styles).toContain(".rows > li:hover");
    expect(styles).toContain(".picker-option:hover");
    expect(styles).toContain("background: var(--row-hover)");
  });
});

describe("professional bundled font rule", () => {
  it("bundles IBM Plex Sans and Noto Sans Bengali offline", () => {
    expect(styles).toContain('font-family: "IBM Plex Sans"');
    expect(styles).toContain('font-family: "Noto Sans Bengali"');
    expect(styles).toContain("ibm-plex-sans-latin.woff2");
    expect(styles).toContain("noto-sans-bengali.woff2");
    expect(styles).toContain("--font-sans:");
    expect(styles).not.toContain("fonts.googleapis.com");
    expect(styles).not.toContain("Georgia");
    expect(styles).not.toContain(", serif");
  });

  it("uses tabular numbers and type tokens", () => {
    expect(styles).toContain("font-variant-numeric: tabular-nums");
    for (const token of [
      "--text-title",
      "--text-section",
      "--text-body",
      "--text-table",
      "--text-amount",
      "--text-label",
      "--text-helper",
      "--text-badge",
    ]) {
      expect(styles).toContain(token);
    }
  });
});
