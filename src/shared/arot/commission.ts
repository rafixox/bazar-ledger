import type { ChargeBasis, CommissionMode } from "../api/client";
import {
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
