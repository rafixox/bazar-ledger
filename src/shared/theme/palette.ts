export interface Hsl {
  h: number;
  s: number;
  l: number;
}

export type PaletteMode = "light" | "dark";

export interface GeneratedPalette {
  primary: string;
  secondary: string;
  tertiary: string;
  adjusted: boolean;
  vars: Record<string, string>;
}

export const DEFAULT_COLOR = "#3e2a78";
export const DEFAULT_DARK_COLOR = "#d6cdf5";

export const PRESET_COLORS = [
  { name: "Bazar Violet", hex: "#3e2a78" },
  { name: "Indigo", hex: "#3457d5" },
  { name: "Teal", hex: "#0f766e" },
  { name: "Burgundy", hex: "#8e2a3c" },
  { name: "Rose", hex: "#9f1239" },
  { name: "Slate Blue", hex: "#3d5a80" },
  { name: "Plum", hex: "#6d28a8" },
  { name: "Brick", hex: "#9c3a1c" },
] as const;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
const wrapHue = (hue: number) => ((hue % 360) + 360) % 360;

export function parseHex(value: string): string | null {
  const match = value.trim().match(/^#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/);
  if (!match) return null;
  let hex = (match[1] ?? "").toLowerCase();
  if (hex.length === 3) hex = hex.split("").map((char) => char + char).join("");
  return `#${hex}`;
}

export function hexToHsl(hex: string): Hsl {
  const parsed = parseHex(hex) ?? "#3e2a78";
  const r = parseInt(parsed.slice(1, 3), 16) / 255;
  const g = parseInt(parsed.slice(3, 5), 16) / 255;
  const b = parseInt(parsed.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const delta = max - min;
  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / delta + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / delta + 2) * 60;
  else h = ((r - g) / delta + 4) * 60;
  return { h, s: s * 100, l: l * 100 };
}

export function hslToHex({ h, s, l }: Hsl): string {
  const hue = wrapHue(h) / 360;
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;
  const channel = (n: number) => {
    const k = (n + hue * 12) % 12;
    const a = sat * Math.min(light, 1 - light);
    const value = light - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

function luminance(hex: string): number {
  const parsed = parseHex(hex) ?? "#000000";
  const linear = [1, 3, 5].map((index) => {
    const value = parseInt(parsed.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
}

export function contrastRatio(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  const [high, low] = first >= second ? [first, second] : [second, first];
  return (high + 0.05) / (low + 0.05);
}

/** Move lightness until the color reaches the target contrast on `against`. */
function ensureContrast(color: Hsl, against: string, target: number, mode: PaletteMode): Hsl {
  let result = { ...color };
  const step = mode === "light" ? -2 : 2;
  for (let i = 0; i < 60; i += 1) {
    if (contrastRatio(hslToHex(result), against) >= target) break;
    const next = clamp(result.l + step, 4, 96);
    if (next === result.l) break;
    result = { ...result, l: next };
  }
  return result;
}

function hueDistance(a: number, b: number): number {
  const diff = Math.abs(wrapHue(a) - wrapHue(b));
  return Math.min(diff, 360 - diff);
}

/** Keep a semantic hue inside its family but away from the primary hue. */
function semanticHue(primaryHue: number, family: [number, number], preferred: number): number {
  if (hueDistance(primaryHue, preferred) >= 32) return preferred;
  const candidates = [family[0], family[1], (family[0] + family[1]) / 2];
  return (
    candidates.sort((a, b) => hueDistance(primaryHue, b) - hueDistance(primaryHue, a))[0] ??
    preferred
  );
}

export function generatePalette(primaryHex: string, mode: PaletteMode): GeneratedPalette {
  const primary = parseHex(primaryHex) ?? "#3e2a78";
  const base = hexToHsl(primary);
  const monochrome = base.s < 10;
  const hue = base.h;
  const sat = monochrome ? base.s : clamp(base.s, 32, 82);
  const tintSat = monochrome ? 0 : clamp(base.s * 0.45, 8, 30);

  const light = mode === "light";
  const bg = hslToHex({ h: hue, s: tintSat, l: light ? 96 : 9 });
  const surface = hslToHex({ h: hue, s: tintSat * 0.6, l: light ? 99 : 14 });
  const surfaceMuted = hslToHex({ h: hue, s: tintSat, l: light ? 92 : 20 });
  const border = hslToHex({ h: hue, s: tintSat, l: light ? 80 : 30 });

  let text = ensureContrast(
    { h: hue, s: monochrome ? 0 : clamp(base.s * 0.5, 10, 32), l: light ? 13 : 93 },
    surface,
    7,
    mode,
  );
  text = ensureContrast(text, bg, 7, mode);
  let muted = ensureContrast(
    { h: hue, s: monochrome ? 0 : clamp(base.s * 0.4, 8, 26), l: light ? 38 : 72 },
    surface,
    4.5,
    mode,
  );
  muted = ensureContrast(muted, surfaceMuted, 4.5, mode);
  muted = ensureContrast(muted, bg, 4.5, mode);
  const borderStrong = hslToHex(
    ensureContrast({ h: hue, s: tintSat, l: light ? 58 : 48 }, surface, 3, mode),
  );

  // Accent: the primary, lightness adjusted so button text stays AA.
  let accent: Hsl = { h: hue, s: sat, l: clamp(base.l, light ? 18 : 32, light ? 62 : 78) };
  const accentTextFor = (color: Hsl) =>
    contrastRatio(hslToHex(color), "#ffffff") >= contrastRatio(hslToHex(color), "#101510")
      ? "#ffffff"
      : "#101510";
  let accentText = accentTextFor(accent);
  for (let i = 0; i < 60 && contrastRatio(hslToHex(accent), accentText) < 4.5; i += 1) {
    accent = { ...accent, l: clamp(accent.l + (accentText === "#ffffff" ? -2 : 2), 6, 94) };
    accentText = accentTextFor(accent);
  }
  // Accent must also read as text/links on the surface.
  accent = ensureContrast(accent, surface, 4.5, mode);
  accentText = accentTextFor(accent);
  for (let i = 0; i < 60 && contrastRatio(hslToHex(accent), accentText) < 4.5; i += 1) {
    accent = { ...accent, l: clamp(accent.l + (accentText === "#ffffff" ? -2 : 2), 6, 94) };
    accentText = accentTextFor(accent);
  }
  const adjusted = Math.abs(accent.l - base.l) > 4 || Math.abs(sat - base.s) > 6;

  const secondaryBase: Hsl = {
    h: wrapHue(hue + 42),
    s: monochrome ? 0 : clamp(sat * 0.9, 30, 78),
    l: light ? 38 : 68,
  };
  const secondary = ensureContrast(secondaryBase, surface, 4.5, mode);
  const tertiaryBase: Hsl = {
    h: wrapHue(hue + 180),
    s: monochrome ? 0 : clamp(sat * 0.85, 28, 74),
    l: light ? 40 : 66,
  };
  const tertiary = ensureContrast(tertiaryBase, surface, 3.2, mode);
  const focus = ensureContrast(
    { h: secondary.h, s: secondary.s, l: light ? 36 : 72 },
    surface,
    4.5,
    mode,
  );

  const semantic = (family: [number, number], preferred: number, satValue: number) =>
    hslToHex(
      ensureContrast(
        {
          h: semanticHue(hue, family, preferred),
          s: satValue,
          l: light ? 34 : 70,
        },
        surface,
        4.5,
        mode,
      ),
    );

  const vars: Record<string, string> = {
    "--bg": bg,
    "--surface": surface,
    "--surface-muted": surfaceMuted,
    "--text": hslToHex(text),
    "--muted": hslToHex(muted),
    "--border": border,
    "--accent": hslToHex(accent),
    "--accent-text": accentText,
    "--accent-hover": hslToHex({ ...accent, l: clamp(accent.l + (light ? -6 : 6), 4, 96) }),
    "--accent-active": hslToHex({ ...accent, l: clamp(accent.l + (light ? -11 : 11), 4, 96) }),
    "--secondary": hslToHex(secondary),
    "--tertiary": hslToHex(tertiary),
    "--selected": hslToHex(accent),
    "--link": hslToHex(secondary),
    "--focus": hslToHex(focus),
    "--success": semantic([125, 165], 145, 62),
    "--warning": semantic([28, 48], 38, 82),
    "--danger": semantic([0, 14], 4, 72),
    "--danger-text":
      contrastRatio(semantic([0, 14], 4, 72), "#ffffff") >=
      contrastRatio(semantic([0, 14], 4, 72), "#1a0d0b")
        ? "#ffffff"
        : "#1a0d0b",
    "--border-strong": borderStrong,
    "--farmer": semantic([120, 168], 145, 60),
    "--wholesaler": semantic([10, 34], 18, 68),
  };

  return {
    primary,
    secondary: vars["--secondary"] ?? primary,
    tertiary: vars["--tertiary"] ?? primary,
    adjusted,
    vars,
  };
}
