import type { ChargeBasis, CommissionMode } from "../api/client";
import {
  canonicalDecimalInput,
  formatMoney,
  formatQuantity,
  type MessageKey,
} from "../i18n/messages";

export function commissionModeLabel(
  t: Record<MessageKey, string>,
  mode: CommissionMode | null | undefined,
): string {
  return mode === "full_sale" ? t.commissionLegacyFull : t.commissionPerProduct;
}

export function commissionSourceLabel(
  t: Record<MessageKey, string>,
  source: string | null | undefined,
): string {
  switch (source) {
    case "item":
      return t.commissionSourceItem;
    case "farmer":
      return t.commissionSourceFarmer;
    case "global":
      return t.commissionSourceDefault;
    case "manual":
      return t.commissionSourceManual;
    default:
      return "";
  }
}

export function commissionRateLabel(
  t: Record<MessageKey, string>,
  basis: ChargeBasis | null | undefined,
  rate: string | null | undefined,
): string {
  if (!basis || !rate) return "";
  if (basis === "percent") return `${formatQuantity(rate)}%`;
  if (basis === "per_kg") return `${formatMoney(rate)}/${t.kg}`;
  return formatMoney(rate);
}

export function commissionDetailLabel(
  t: Record<MessageKey, string>,
  basis: ChargeBasis | null | undefined,
  rate: string | null | undefined,
  source: string | null | undefined,
): string {
  const parts = [commissionRateLabel(t, basis, rate), commissionSourceLabel(t, source)]
    .filter(Boolean);
  return parts.length > 0 ? ` (${parts.join(", ")})` : "";
}


/**
 * Exact decimal helpers for the inline commission fields. Money is
 * kept in paisa and percent in thousandths with BigInt, so typing a
 * percent or an amount never uses binary floating point for money.
 * Rust remains the authority when the sale is previewed and saved.
 */
function scaledDecimal(value: string, scale: number): bigint | null {
  const text = canonicalDecimalInput(value);
  const match = /^(-?)(\d+)(?:\.(\d+))?$|^(-?)\.(\d+)$/.exec(text);
  if (!match) return null;
  const whole = match[2] ?? "0";
  const fraction = match[3] ?? match[5] ?? "";
  if (fraction.length > scale) return null;
  const scaled =
    BigInt(whole) * 10n ** BigInt(scale) +
    BigInt(fraction.padEnd(scale, "0") || "0");
  return match[1] === "-" || match[4] === "-" ? -scaled : scaled;
}

function formatScaled(value: bigint, scale: number, fixed = false): string {
  const sign = value < 0n ? "-" : "";
  const digits = (value < 0n ? -value : value).toString().padStart(scale + 1, "0");
  const whole = digits.slice(0, -scale) || "0";
  let fraction = scale ? digits.slice(-scale) : "";
  if (!fixed) fraction = fraction.replace(/0+$/, "");
  return `${sign}${whole}${fraction ? `.${fraction}` : ""}`;
}

function divideRound(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) return 0n;
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  return remainder * 2n >= denominator ? quotient + 1n : quotient;
}

export function normalizeCommissionAmount(value: string): string {
  const paisa = scaledDecimal(value, 2);
  return paisa === null ? value.trim() : formatScaled(paisa, 2, true);
}

export function commissionAmountFromPercent(gross: string, percent: string): string {
  const grossPaisa = scaledDecimal(gross, 2);
  const percentMilli = scaledDecimal(percent, 3);
  if (grossPaisa === null || percentMilli === null) return "";
  return formatScaled(divideRound(grossPaisa * percentMilli, 100000n), 2, true);
}

export function commissionPercentFromAmount(gross: string, amount: string): string {
  const grossPaisa = scaledDecimal(gross, 2);
  const amountPaisa = scaledDecimal(amount, 2);
  if (grossPaisa === null || amountPaisa === null || grossPaisa === 0n) return "";
  return formatScaled(divideRound(amountPaisa * 100000n, grossPaisa), 3);
}

export function commissionExceedsGross(gross: string, amount: string): boolean {
  const grossPaisa = scaledDecimal(gross, 2);
  const amountPaisa = scaledDecimal(amount, 2);
  return grossPaisa !== null && amountPaisa !== null && amountPaisa > grossPaisa;
}

export function commissionPercentExceeds100(percent: string): boolean {
  const percentMilli = scaledDecimal(percent, 3);
  return percentMilli !== null && percentMilli > 100000n;
}

/** Gross from typed lines, each line rounded to paisa like Rust. */
export function grossFromSaleLines(
  lines: Array<{ quantity: string; unitPrice: string }>,
): string {
  let totalPaisa = 0n;
  let any = false;
  for (const line of lines) {
    const quantityMilli = scaledDecimal(line.quantity, 3);
    const pricePaisa = scaledDecimal(line.unitPrice, 2);
    if (quantityMilli === null || pricePaisa === null) continue;
    any = true;
    totalPaisa += divideRound(quantityMilli * pricePaisa, 1000n);
  }
  return any ? formatScaled(totalPaisa, 2, true) : "0.00";
}

/** Exact money addition for balance previews; Rust records the entry. */
export function addMoneyAmounts(left: string, right: string): string {
  const a = scaledDecimal(left, 2);
  const b = scaledDecimal(right, 2);
  if (a === null || b === null) return left;
  return formatScaled(a + b, 2, true);
}

/** Balance after paying a farmer: due falls, extra becomes advance. */
export function balanceAfterFarmerPayment(balance: string, amount: string): string {
  const current = scaledDecimal(balance, 2);
  const paid = scaledDecimal(amount, 2);
  if (current === null || paid === null) return balance;
  return formatScaled(current - paid, 2, true);
}
