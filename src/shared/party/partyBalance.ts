import type { Party, PartyKind } from "../api/client";
import { formatMoney, localizeDigits, type MessageKey } from "../i18n/messages";
import type { SelectOption } from "../ui/SearchableSelect";

export type BalanceTone = "due" | "advance" | "settled";

export function balanceTone(balance: string): BalanceTone {
  const negative = balance.trim().startsWith("-");
  const nonzero = /[1-9]/.test(balance);
  if (!nonzero) return "settled";
  return negative ? "advance" : "due";
}

export function partyBalanceLabel(
  t: Record<MessageKey, string>,
  kind: PartyKind,
  balance: string,
): string {
  const tone = balanceTone(balance);
  const label =
    tone === "settled"
      ? t.settled
      : kind === "farmer"
        ? tone === "due"
          ? t.farmerPayableDue
          : t.farmerAdvancePaid
        : tone === "due"
          ? t.wholesalerOutstandingDue
          : t.wholesalerAdvanceReceived;
  return `${label}: ${formatMoney(balance.startsWith("-") ? balance.slice(1) : balance)}`;
}

export function partyOption(
  t: Record<MessageKey, string>,
  party: Party,
  includeKind = false,
): SelectOption {
  const detail = partyBalanceLabel(t, party.kind, party.balance);
  const subtitleParts = [
    includeKind ? (party.kind === "farmer" ? t.farmer : t.wholesaler) : null,
    party.phone ? localizeDigits(party.phone) : null,
    party.address,
  ].filter(Boolean);
  return {
    value: party.id,
    code: party.code,
    label: party.name,
    detail,
    detailTone: balanceTone(party.balance),
    avatar: { partyId: party.id, name: party.name, hasPhoto: party.has_photo },
    ...(subtitleParts.length ? { subtitle: subtitleParts.join(" · ") } : {}),
  };
}
