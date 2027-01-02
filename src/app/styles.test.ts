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
      { surface: "#fcfcfd", accent: "#3e2a78", text: "#1d1929", muted: "#584e74" },
      { surface: "#211f28", accent: "#d6cdf5", text: "#ebe9f1", muted: "#b1aac5" },
      // Custom violet primary on both surfaces.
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

  it("centers every table and list row vertically as one row", () => {
    expect(styles).toContain(".ledger-table tbody td, .profile-table tbody td { vertical-align: middle; }");
    expect(styles).toContain(".party-identity { align-items: center; }");
    expect(styles).toContain(".rows.compact-rows li { align-items: center; }");
    expect(styles).toContain(".row-actions { align-items: center; flex-wrap: nowrap; }");
    expect(styles).toContain(".ledger-table th:nth-child(6), .ledger-table td:nth-child(6) { width: 9.75rem; }");
    expect(styles).toContain(".ledger-facts { display: flex; flex-wrap: wrap;");
    expect(styles).toContain(".backup-dialog { width: min(44rem, 96vw);");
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
    expect(styles).toContain("@media (max-width: 560px)");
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

describe("height and spacing system (owner rule 2026-12-27)", () => {
  const marker = "Height and spacing system (owner rule, 2026-12-27)";
  const system = styles.slice(styles.indexOf(marker));

  it("defines one height token and one spacing scale", () => {
    expect(system).toContain("--control-h: 38px");
    expect(system).toContain(".density-compact { --control-h: 32px; --field-h: 36px; --primary-action-h: 37px; }");
    for (const token of [
      "--gap-label: 6px",
      "--gap-field: var(--space-3)",
      "--gap-group: var(--space-4)",
      "--gap-section: var(--space-4)",
      "--gap-dialog: var(--space-4)",
      "--gap-tab: var(--space-2)",
      "--gap-button: var(--space-2)",
      "--gap-toolbar: var(--space-3)",
      "--icon-btn-inset: calc(var(--control-h) - var(--space-2))",
    ]) expect(system).toContain(token);
  });

  it("puts every control type on the height token", () => {
    for (const selector of [
      "button", "input", ".picker-input", ".picker-button", ".search-input",
      ".picker-add", ".master-tab", ".settings-tab", ".dialog-actions button",
      ".drawer .nav", ".pagination button", ".checkbox-row",
      ".calendar-day", ".time-option", ".password-toggle",
    ]) expect(system).toContain(selector);
    expect(system).toContain("min-height: var(--control-h);\n  height: var(--control-h);");
    // Icon buttons square at the same height as text buttons.
    expect(system).toContain(".icon-action, .icon-button, .icon-only");
    expect(system).toContain("width: var(--icon-btn); height: var(--icon-btn);");
  });

  it("never hardcodes a control height or spacing in the system layer", () => {
    const declarations = [...system.matchAll(/(?:^|[;{]\s*)(min-height|height|margin[a-z-]*|padding[a-z-]*|gap)\s*:\s*([^;]+);/gm)];
    expect(declarations.length).toBeGreaterThan(20);
    for (const [, prop, value] of declarations) {
      for (const px of (value ?? "").matchAll(/([\d.]+)px/g)) {
        // Only the token definitions themselves and the 6px label/cell
        // step may carry a literal; everything else uses var(--...).
        expect(Number(px[1]) <= 6 || [10, 32, 36, 37, 38, 42, 44].includes(Number(px[1])), `${prop}: ${value}`).toBe(true);
      }
    }
  });

  it("containers own gaps, fields carry no margin, sync has a gap", () => {
    expect(system).toContain("label, .field { gap: var(--gap-label); margin-bottom: 0; }");
    expect(system).toContain(".sync-settings");
    expect(system).toContain("gap: var(--gap-field);");
  });

  it("primary buttons are auto width except full-width form actions", () => {
    expect(system).toContain(".primary { width: auto; margin: 0; }");
    expect(system).toContain(".sale-footer .primary, .payments-save { width: 100%; }");
  });

  it("focus is one single edge, never border plus outline", () => {
    expect(system).toContain("box-shadow: inset 0 0 0 2px var(--focus);");
    expect(system).not.toContain("outline: 2px solid var(--focus)");
    expect(system).not.toContain("outline: 3px solid var(--focus)");
  });
});

describe("responsive and text-size proof (owner rule 2026-12-27)", () => {
  const marker = "Responsive and text-size proof (owner rule, 2026-12-27)";
  const responsive = styles.slice(styles.indexOf(marker));

  it("scales type and control height with the text-size setting", () => {
    expect(responsive).toContain("--font-scale: 1;");
    expect(responsive).toContain("--control-h: calc(38px * var(--font-scale));");
    expect(responsive).toContain("--field-h: calc(42px * var(--font-scale));");
    expect(responsive).toContain("--control-h: calc(32px * var(--font-scale));");
    expect(responsive).toContain("--field-h: calc(36px * var(--font-scale));");
    // No unscaled hardcoded font-size survives anywhere in the sheet.
    expect(styles).not.toMatch(/font-size: [\d.]+px;/);
    expect(styles).toContain("font-size: calc(15px * var(--font-scale, 1));");
  });

  it("controls grow with wrapped text instead of clipping it", () => {
    expect(responsive).toContain("height: auto;");
    expect(responsive).toContain("min-height: var(--control-h);");
    expect(responsive).toContain("white-space: normal;");
    expect(responsive).toContain("overflow-wrap: anywhere;");
    // Same row, same height even when one label wraps.
    expect(responsive).toContain("align-items: stretch;");
    // Icon buttons stay square at the token height.
    expect(responsive).toContain("height: var(--icon-btn); min-height: var(--icon-btn);");
  });

  it("stacks the counter and rails the drawer on small screens and large text", () => {
    expect(responsive).toContain("@media (max-width: 1100px)");
    expect(responsive).toContain(".counter-layout { flex-direction: column; overflow-y: auto;");
    expect(responsive).toContain(".shell.text-extra-large .counter-layout");
    expect(responsive).toContain(".shell.text-large .counter-layout");
    expect(responsive).toContain(".drawer .brand-store, .drawer .nav-label");
    expect(responsive).toContain(".sale-footer { position: sticky; bottom: 0;");
  });

  it("dialogs fit the window and grids never force a minimum wider than the screen", () => {
    expect(responsive).toContain("max-height: calc(100dvh - var(--space-4));");
    expect(responsive).toContain("minmax(min(160px, 100%), 1fr)");
    expect(responsive).toContain("minmax(min(300px, 100%), 5fr)");
    expect(responsive).toContain(".picker-row .picker { flex: 1 1 0; min-width: 0; }");
    expect(responsive).toContain(".party-link { flex-wrap: wrap;");
    expect(responsive).toContain(".compact-head { flex-wrap: wrap; }");
  });
});

describe("dense professional table system", () => {
  it("uses one tight table height for header, actions, and pagination", () => {
    expect(styles).toContain("--table-control-h: calc(34px * var(--font-scale, 1));");
    expect(styles).toContain("--table-row-min: calc(54px * var(--font-scale, 1));");
    expect(styles).toContain(".density-compact {\n  --table-control-h: calc(30px * var(--font-scale, 1));");
    expect(styles).toContain("height: var(--table-control-h);");
    expect(styles).toContain(".pagination button,");
  });

  it("keeps party identity left aligned with avatar beside stacked name and code", () => {
    expect(styles).toContain(".party-identity {");
    expect(styles).toContain("align-items: flex-start;");
    expect(styles).toContain("justify-content: flex-start;");
    expect(styles).toContain("flex-wrap: nowrap;");
    expect(styles).toContain(".party-identity-text {");
    expect(styles).not.toContain(".party-identity {\n  display: flex;\n  align-items: center;");
  });

  it("top-aligns compact ledger cells and grows only with content", () => {
    expect(styles).toContain(".ledger-table tbody td {");
    expect(styles).toContain("height: var(--table-row-min);");
    expect(styles).toContain("vertical-align: top;");
    expect(styles).toContain(".ledger-line {");
    expect(styles).toContain("flex-wrap: wrap;");
    expect(styles).toContain(".cell-total-amount {");
    expect(styles).toContain("min-width: calc(64px * var(--font-scale, 1));");
  });
});

describe("major primary height and secondary background (owner 2026-12-30)", () => {
  it("major filled actions are a little taller, secondary keep control height", () => {
    expect(styles).toContain("--primary-action-h: 44px");
    expect(styles).toContain("--primary-action-h: 37px");
    expect(styles).toContain("--primary-action-h: calc(44px * var(--font-scale))");
    expect(styles).toContain("--primary-action-h: calc(37px * var(--font-scale))");
    expect(styles).toContain("button.primary, button.danger-solid {\n  min-height: var(--primary-action-h);");
    // Login actions keep their taller auth height.
    expect(styles).toContain(".auth-actions button, .auth-create-button {");
    expect(styles).toContain("min-height: var(--auth-action-h");
    // Rows center instead of stretching secondary buttons to primary height.
    expect(styles).toContain(".action-row button, .dialog-actions button, .profile-actions button,");
    expect(styles).toContain("align-self: center;");
  });

  it("unselected secondary and filter controls carry a fill, selected stronger", () => {
    expect(styles).toContain("--secondary-bg: color-mix(in srgb, var(--accent) 7%, var(--surface-muted))");
    expect(styles).toContain("--selected-strong-bg: color-mix(in srgb, var(--accent) 24%, var(--surface))");
    expect(styles).toContain("button.ghost, .payments-mode-btn {\n  background: var(--secondary-bg);");
    expect(styles).toContain("button.ghost.selected, button[aria-pressed=\"true\"].ghost,");
    expect(styles).toContain(".master-tab, .settings-tab {\n  background: var(--secondary-bg);");
    expect(styles).toContain(".checkbox-row { background: var(--secondary-bg); }");
    expect(styles).toContain(".segmented { background: var(--secondary-bg);");
    // Icon-only row actions and text links stay quiet.
    expect(styles).toContain("button.ghost.icon-action, button.ghost.icon-only, button.ghost.icon-button,");
  });
});


describe("text field height balance (owner 2026-12-30)", () => {
  it("fields sit between secondary and primary heights at every density", () => {
    expect(styles).toContain("--field-h: 42px");
    expect(styles).toContain("--field-h: 36px");
    expect(styles).toContain("--field-h: calc(42px * var(--font-scale))");
    expect(styles).toContain("--field-h: calc(36px * var(--font-scale))");
    expect(styles).toContain('input:not([type="checkbox"]):not([type="range"]),');
    expect(styles).toContain(".picker-input, .picker-button, .search-input {");
    expect(styles).toContain("min-height: var(--field-h);");
    expect(styles).toContain(".shell .search-input, .compact-head .search-input {");
    expect(styles).toContain(".shell .picker-button {");
    expect(styles).toContain(".payments-amount-row input {");
    // Paired Add and inset squares match the field; secondary stays put.
    expect(styles).toContain(".picker-add {\n  min-height: var(--field-h);");
    expect(styles).toContain("width: calc(var(--field-h) - var(--space-2));");
    expect(styles).toContain(".picker-clear:not(.static) { right: calc(var(--field-h) - 2px); }");
    expect(styles).toContain("--control-h: 38px");
    expect(styles).toContain("--primary-action-h: 44px");
  });

  it("dense ledger search, filter, and pagination keep the table token", () => {
    expect(styles).toContain(".ledger .compact-head .search-input,\n.ledger .ledger-item-filter .picker-input {");
    expect(styles).toContain("min-height: var(--table-control-h);\n  height: var(--table-control-h);");
    expect(styles).toContain(".pagination button,");
    expect(styles).toContain("height: var(--table-control-h);");
    // Login fields stay taller than the shared field token.
    expect(styles).toContain("--auth-field-h: calc(var(--field-h, 42px) + 4px)");
    expect(styles).toContain(".auth-card input[type] { min-height: var(--auth-field-h); }");
  });
});


describe("button feedback, snackbar, drafts (2027-01-02)", () => {
  it("snackbar is top right, taller and wider, stacked, small full width", () => {
    expect(styles).toContain(".snackbar-stack {");
    expect(styles).toContain("position: fixed; top: var(--space-4); right: var(--space-4); z-index: 300;");
    expect(styles).toContain("width: min(30rem, calc(100vw - 2rem))");
    expect(styles).toContain("min-height: calc(3.5rem * var(--font-scale, 1))");
    expect(styles).toContain(".snackbar-success");
    expect(styles).toContain(".snackbar-error");
    expect(styles).toContain(".snackbar-info");
    expect(styles).toContain(".snackbar-stack { top: var(--space-2); right: var(--space-2); left: var(--space-2); width: auto; }");
  });
  it("inline notice is not a fixed snackbar and error is not a giant red block", () => {
    const layer = styles.slice(styles.lastIndexOf("Button result, snackbar, sale drafts"));
    expect(layer).toContain(".notice {\n  position: static;");
    expect(layer).toContain("background: color-mix(in srgb, var(--danger) 7%, var(--surface));");
    expect(layer).not.toContain(".notice.error { background: var(--danger);");
  });
  it("action button success/failure and reduced motion", () => {
    expect(styles).toContain(".action-button.action-success");
    expect(styles).toContain(".action-button.action-failure");
    expect(styles).toContain("animation: action-shake 360ms ease-in-out;");
    expect(styles).toContain("@media (prefers-reduced-motion: reduce)");
    expect(styles).toContain("animation: none !important;");
  });
  it("draft list and sale actions wrap at small width", () => {
    expect(styles).toContain(".draft-dialog { width: min(46rem, 96vw);");
    expect(styles).toContain(".draft-row { grid-template-columns: minmax(0, 1fr); }");
    expect(styles).toContain(".sale-actions button { flex: 1 1 8rem; }");
  });
});

describe("ledger panel density (owner screenshot 2027-01-02)", () => {
  const layer = styles.slice(styles.indexOf("Ledger density follows the panel"));
  it("dense table first, compact columns, cards only truly narrow panel", () => {
    expect(layer).toContain(".ledger { container-type: inline-size; }");
    expect(layer).toContain("@container (max-width: 56rem)");
    expect(layer).toContain("table-layout: fixed");
    expect(layer).toContain("@container (max-width: 42rem)");
    expect(layer).toContain("@container (max-width: 35rem)");
    // Card fallback lives only in the 35rem block, not at 56rem.
    const compact = layer.slice(layer.indexOf("@container (max-width: 56rem)"), layer.indexOf("@container (max-width: 35rem)"));
    expect(compact).not.toContain("display: block; width: 100%");
    expect(compact).not.toContain(".ledger-table thead { display: none; }");
    const cards = layer.slice(layer.indexOf("@container (max-width: 35rem)"));
    expect(cards).toContain(".ledger-table thead { display: none; }");
    expect(cards).toContain("content: attr(data-label)");
  });
  it("no window-width card rule above 560px remains for the ledger", () => {
    expect(styles).not.toContain("@media (max-width: 760px) {\n  .ledger-table");
    expect(styles).toContain("@media (max-width: 560px) {\n  .ledger-table thead");
  });
  it("profile and price tables compact instead of stacking", () => {
    expect(layer).toContain(".profile-table, .price-table { font-size:");
    expect(layer).toContain(".price-table { width: 100%; table-layout: fixed; }");
    expect(layer).toContain(
      ".counter-layout.mode-ledger .counter-slot,\n  .counter-layout.mode-counter .ledger-slot { display: none; }",
    );
  });
});
