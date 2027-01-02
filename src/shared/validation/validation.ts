import {
  canonicalDecimalInput,
  normalizeNumberDigits,
  parseDecimalInput,
  type MessageKey,
} from "../i18n/messages";

/**
 * Inline field validation, shared by every form.
 *
 * Pattern (documented in docs/VALIDATION.md): the save button stays
 * enabled so pressing it always explains what is wrong. Errors appear
 * under the field itself on blur and on save, clear as soon as the
 * value is fixed, and save focuses the first invalid field. Rust
 * validation stays the authority; these checks mirror it so the
 * operator sees the same rule before the round trip.
 */

export type FieldErrors = Record<string, MessageKey | undefined>;

export function normalizeDigits(value: string): string {
  return normalizeNumberDigits(value);
}

export type NumericKind = "money" | "quantity" | "phone";

export interface SanitizedNumericInput {
  /** Canonical value kept in form state and sent to Rust. */
  value: string;
  /** Plain message key when typed/pasted characters were removed. */
  error?: MessageKey | undefined;
}

function decimalLimit(kind: Exclude<NumericKind, "phone">): number {
  return kind === "money" ? 2 : 3;
}

function decimalLimitMessage(kind: Exclude<NumericKind, "phone">): MessageKey {
  return kind === "money" ? "valMoneyDecimals" : "valQuantityDecimals";
}

/**
 * Clean a typed or pasted numeric field without silently accepting
 * junk. Latin and Bangla digits are kept, one dot or comma becomes
 * the decimal point, grouping commas in a pasted amount are removed,
 * and letters, symbols, minus signs, extra decimal points, and extra
 * decimal places are removed with a message for under the field.
 * The returned value is canonical Latin text; TextField localizes
 * the digits it displays.
 */
export function sanitizeNumericInput(
  raw: string,
  kind: NumericKind,
): SanitizedNumericInput {
  if (kind === "phone") {
    const normalized = normalizeDigits(raw);
    let error: MessageKey | undefined;
    let value = "";
    for (const char of normalized) {
      if (/[0-9\s()-]/.test(char)) value += char;
      else if (char === "+" && value.trim() === "") value += char;
      else error = "valPhoneDigitsOnly";
    }
    return { value, error };
  }

  const normalized = normalizeDigits(raw);
  let error: MessageKey | undefined;
  if (/[^\d.,\s]/.test(normalized)) error = "valNumberOnly";

  // Repeated commas, or commas beside a dot, are grouping in a
  // pasted amount. One comma alone is the decimal separator.
  const commaCount = (normalized.match(/,/g) ?? []).length;
  const hasDot = normalized.includes(".");
  let text = normalized.replace(/[^\d.,]/g, "");
  if (hasDot && commaCount > 0) text = text.replace(/,/g, "");
  else if (commaCount > 1) text = text.replace(/,/g, "");
  else if (commaCount === 1) text = text.replace(",", ".");

  const parts = text.split(".");
  if (parts.length > 2) {
    error = "valDecimalOnce";
    text = `${parts[0]}.${parts.slice(1).join("")}`;
  }
  const [whole = "", fraction] = text.split(".");
  if (fraction !== undefined && fraction.length > decimalLimit(kind)) {
    error = decimalLimitMessage(kind);
    text = `${whole}.${fraction.slice(0, decimalLimit(kind))}`;
  }
  return { value: text, error };
}

/** Strict decimal text: digits with an optional fraction, Bangla digits ok. */
export function isDecimalText(value: string, maxDecimals?: number): boolean {
  const canonical = canonicalDecimalInput(value);
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(canonical)) return false;
  if (maxDecimals === undefined) return true;
  return (canonical.split(".")[1]?.length ?? 0) <= maxDecimals;
}

function decimalSyntaxError(
  value: string,
  kind: Exclude<NumericKind, "phone">,
): MessageKey | undefined {
  const canonical = canonicalDecimalInput(value);
  if ((canonical.match(/\./g) ?? []).length > 1) return "valDecimalOnce";
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(canonical)) return "valNumberOnly";
  if ((canonical.split(".")[1]?.length ?? 0) > decimalLimit(kind)) {
    return decimalLimitMessage(kind);
  }
  return undefined;
}

export function requiredSelect(
  value: string,
  message: MessageKey,
): MessageKey | undefined {
  return value.trim() ? undefined : message;
}

export function requiredText(
  value: string,
  message: MessageKey,
): MessageKey | undefined {
  return value.trim() ? undefined : message;
}

export function positiveDecimal(
  value: string,
  emptyMessage: MessageKey,
  positiveMessage: MessageKey,
  kind: Exclude<NumericKind, "phone"> = "money",
): MessageKey | undefined {
  if (!value.trim()) return emptyMessage;
  if (canonicalDecimalInput(value).startsWith("-")) return positiveMessage;
  const syntax = decimalSyntaxError(value, kind);
  if (syntax) return syntax;
  if (!(parseDecimalInput(value) > 0)) return positiveMessage;
  return undefined;
}

/** Optional amount: blank is fine, a typed value must be a number >= 0. */
export function optionalNonNegativeDecimal(
  value: string,
  message: MessageKey,
  kind: Exclude<NumericKind, "phone"> = "money",
): MessageKey | undefined {
  if (!value.trim()) return undefined;
  if (canonicalDecimalInput(value).startsWith("-")) return message;
  const syntax = decimalSyntaxError(value, kind);
  if (syntax) return syntax;
  if (parseDecimalInput(value) < 0) return message;
  return undefined;
}

export function optionalPositiveDecimal(
  value: string,
  message: MessageKey,
  kind: Exclude<NumericKind, "phone"> = "money",
): MessageKey | undefined {
  if (!value.trim()) return undefined;
  if (canonicalDecimalInput(value).startsWith("-")) return message;
  const syntax = decimalSyntaxError(value, kind);
  if (syntax) return syntax;
  if (!(parseDecimalInput(value) > 0)) return message;
  return undefined;
}

/** Phone is optional; when typed it must look like a real number. */
export function optionalPhone(value: string): MessageKey | undefined {
  const trimmed = normalizeDigits(value.trim());
  if (!trimmed) return undefined;
  if (/[^\d+\s()-]/.test(trimmed)) return "valPhoneDigitsOnly";
  const digits = trimmed.replace(/[\s()-]/g, "");
  return /^\+?\d{7,15}$/.test(digits) ? undefined : "valPhoneInvalid";
}

export function maxLength(
  value: string,
  limit: number,
  message: MessageKey,
): MessageKey | undefined {
  return value.trim().length > limit ? message : undefined;
}

export function dateRange(
  from: string,
  to: string,
): MessageKey | undefined {
  return from && to && from > to ? "valDateRange" : undefined;
}

export function firstErrorField(
  errors: FieldErrors,
  order: string[],
): string | undefined {
  return order.find((field) => errors[field]);
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.values(errors).some(Boolean);
}

/**
 * Focus (and scroll to) the first invalid field inside a form.
 * Fields carry data-field="<name>"; the focusable control is the field
 * element itself or its first input/button descendant.
 */
export function focusField(root: ParentNode | null, field: string): void {
  if (!root) return;
  const wrapper = root.querySelector<HTMLElement>(`[data-field="${field}"]`);
  if (!wrapper) return;
  const target =
    wrapper.matches("input, button")
      ? wrapper
      : wrapper.querySelector<HTMLElement>(
          "input:not([type=hidden]), button.checkbox-row, button.picker-button",
        ) ?? wrapper;
  if (typeof target.scrollIntoView === "function") {
    target.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  target.focus({ preventScroll: true });
}

/**
 * Map a Rust validation error back to the form field it belongs to, so
 * a server-side rejection also lands under the right field instead of
 * only in the notice bar. Returns undefined when nothing matches.
 */
export function fieldForRustError(error: unknown): string | undefined {
  const raw = String(error).toLowerCase();
  if (!raw.startsWith("validation:") && !raw.startsWith("domain:")) {
    return undefined;
  }
  if (raw.includes("commission")) return "manualCommission";
  if (raw.includes("quantity")) return "quantity";
  if (raw.includes("unit price") || raw.includes("price")) return "unitPrice";
  if (raw.includes("amount")) return "amount";
  if (raw.includes("phone")) return "phone";
  if (raw.includes("name")) return "name";
  if (raw.includes("reason")) return "reason";
  if (raw.includes("farmer")) return "farmer";
  if (raw.includes("wholesaler")) return "wholesaler";
  if (raw.includes("item")) return "item";
  if (raw.includes("unit")) return "unit";
  if (raw.includes("date")) return "date";
  return undefined;
}

/** Parsed decimal or null when the text is not a plain decimal. */
export function parseDecimalInputSafe(value: string): number | null {
  if (!isDecimalText(value)) return null;
  const parsed = parseDecimalInput(value);
  return Number.isFinite(parsed) ? parsed : null;
}
