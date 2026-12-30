import type { DayClose, Party, Payment, Sale, StoreProfile } from "../api/client";
import {
  formatBusinessDateTime,
  formatDisplayDate,
  formatDisplayDateTime,
  type DateFormatPreference,
  type TimeFormatPreference,
} from "../date/dateFormat";
import {
  formatCount,
  formatMoney,
  formatQuantity,
  localizeDigits,
  methodLabel,
  type Locale,
  type MessageKey,
} from "../i18n/messages";
import { partyBalanceLabel } from "../party/partyBalance";
import {
  commissionDetailLabel,
  commissionModeLabel,
} from "../arot/commission";

interface ReceiptContext {
  t: Record<MessageKey, string>;
  locale: Locale;
  dateFormat?: DateFormatPreference | undefined;
  timeFormat?: TimeFormatPreference | undefined;
  store?: StoreProfile | null | undefined;
}

function storeLines({ t, store }: ReceiptContext): string[] {
  if (!store?.store_name) return [t.appName];
  return [
    store.store_name,
    store.owner_name || null,
    store.phone ? localizeDigits(store.phone) : null,
    store.address || null,
  ].filter((line): line is string => Boolean(line));
}

function partyLine(name: string, code: string | null | undefined): string {
  return code ? `${name} (${code})` : name;
}

export function saleReceiptText(sale: Sale, context: ReceiptContext): string {
  const { t, locale, dateFormat, timeFormat } = context;
  const lines = [
    ...storeLines(context),
    t.saleReceipt,
    `${t.dateTime}: ${formatBusinessDateTime(sale.business_date, sale.created_at, locale, dateFormat, timeFormat)}`,
    `${t.farmer}: ${partyLine(sale.farmer_name, sale.farmer_code)}`,
    `${t.wholesaler}: ${partyLine(sale.wholesaler_name, sale.wholesaler_code)}`,
    ...sale.lines.map(
      (line) =>
        `${line.item_name}: ${formatQuantity(line.quantity)} ${line.unit_name} x ${formatMoney(line.unit_price)} = ${formatMoney(line.line_total)}${Number(line.total_kg ?? 0) > 0 ? ` (${formatQuantity(line.total_kg ?? "0")} ${t.kg})` : ""}${sale.commission_mode !== "full_sale" && Number(line.commission_amount ?? 0) > 0 ? ` - ${t.commission}: ${formatMoney(line.commission_amount ?? "0")}${commissionDetailLabel(t, line.commission_basis, line.commission_rate, line.commission_source)} - ${t.farmerNet}: ${formatMoney(String(Number(line.line_total) - Number(line.commission_amount ?? 0)))}` : ""}`,
    ),
    `${t.grossTotal}: ${formatMoney(sale.total)}`,
    ...(Number(sale.commission_total ?? 0) > 0
      ? [
          `${t.commission} (${commissionModeLabel(t, sale.commission_mode)})${sale.commission_mode === "full_sale" ? commissionDetailLabel(t, sale.commission_basis, sale.commission_rate, sale.commission_source) : ""}: ${formatMoney(sale.commission_total ?? "0")}`,
          ...(sale.commission_mode === "full_sale" ? [t.commissionItemRatesIgnored] : []),
          `${t.farmerNet}: ${formatMoney(sale.farmer_net_total ?? sale.total)}`,
        ]
      : []),
    ...(Number(sale.khajna_total ?? 0) > 0
      ? [`${t.khajna}${sale.khajna_recipient_name ? ` (${sale.khajna_recipient_name})` : ""}: ${formatMoney(sale.khajna_total ?? "0")}`, `${t.wholesalerTotal}: ${formatMoney(sale.wholesaler_total ?? sale.total)}`]
      : []),
    ...(Number(sale.total_kg ?? 0) > 0 ? [`${t.totalKg}: ${formatQuantity(sale.total_kg ?? "0")} ${t.kg}`] : []),
    `${sale.status === "voided" ? t.voided : t.posted}`,
  ];
  if (sale.note) lines.push(`${t.note}: ${sale.note}`);
  return lines.join("\n");
}

export function paymentReceiptText(payment: Payment, context: ReceiptContext): string {
  const { t, locale, dateFormat, timeFormat } = context;
  const partyLabel = payment.party_kind === "farmer" ? t.farmer : t.wholesaler;
  const direction =
    payment.direction === "paid_to_farmer" ? t.paidToFarmer : t.receivedFromWholesaler;
  const lines = [
    ...storeLines(context),
    t.paymentReceipt,
    `${t.dateTime}: ${formatBusinessDateTime(payment.business_date, payment.created_at, locale, dateFormat, timeFormat)}`,
    `${partyLabel}: ${partyLine(payment.party_name, payment.party_code)}`,
    `${direction}: ${formatMoney(payment.amount)}`,
    `${t.method}: ${methodLabel(t, payment.method)}`,
    `${payment.status === "voided" ? t.voided : t.posted}`,
  ];
  if (payment.reference) lines.push(`${t.reference}: ${payment.reference}`);
  return lines.join("\n");
}

export function balanceProofText(
  party: Party,
  date: string,
  context: ReceiptContext,
): string {
  const { t, locale, dateFormat } = context;
  const partyLabel = party.kind === "farmer" ? t.farmer : t.wholesaler;
  return [
    ...storeLines(context),
    t.balanceProof,
    `${t.dateShort}: ${formatDisplayDate(date, locale, dateFormat)}`,
    `${partyLabel}: ${partyLine(party.name, party.code)}`,
    partyBalanceLabel(t, party.kind, party.balance),
  ].join("\n");
}

export function daySummaryText(close: DayClose, context: ReceiptContext): string {
  const { t, locale, dateFormat, timeFormat } = context;
  const backup =
    close.backup_status === "missing"
      ? t.backupMissing
      : close.backup_status === "old"
        ? t.backupOld
        : t.backupToday;
  const lines = [
    ...storeLines(context),
    t.dayClose,
    `${t.date}: ${formatDisplayDate(close.business_date, locale, dateFormat)}`,
    `${t.turnoverAll}: ${formatMoney(close.turnover)} (${formatCount(close.sale_count)} ${t.sales})`,
    `${t.recordedReceived}: ${formatMoney(close.received)} (${formatCount(close.wholesaler_receipt_count)})`,
    `${t.recordedPaid}: ${formatMoney(close.paid)} (${formatCount(close.farmer_payment_count)})`,
    `${t.farmerPayable}: ${formatMoney(close.due_follow_up.farmer_due_total)} - ${t.farmerAdvancePaid} ${formatMoney(close.due_follow_up.farmer_advance_total)} = ${formatMoney(close.farmer_payable)}`,
    `${t.wholesalerOutstanding}: ${formatMoney(close.due_follow_up.wholesaler_due_total)} - ${t.wholesalerAdvanceReceived} ${formatMoney(close.due_follow_up.wholesaler_advance_total)} = ${formatMoney(close.wholesaler_outstanding)}`,
    `${t.totalKg}: ${formatQuantity(close.total_kg ?? "0")} ${t.kg}`,
    `${t.commissionIncome}: ${formatMoney(close.commission_total ?? "0")}`,
    `${t.expenses}: ${formatMoney(close.expenses_total ?? "0")}`,
    `${t.netProfit}: ${formatMoney(close.net_profit ?? "0")}`,
    `${t.khajnaCharged}: ${formatMoney(close.khajna_charged ?? "0")}`,
    `${t.khajnaOwed}: ${formatMoney(close.khajna_owed ?? "0")}`,
    `${t.cancelledSales}: ${formatCount(close.cancelled_sale_count)}`,
    `${t.cancelledPayments}: ${formatCount(close.cancelled_payment_count)}`,
  ];
  if (close.top_items.length > 0) {
    lines.push(
      `${t.topItems}: ${close.top_items
        .map((item) => `${item.item_name} ${formatQuantity(item.quantity)} ${item.unit_name} ${formatMoney(item.total)}`)
        .join("; ")}`,
    );
  }
  if (close.due_follow_up.entries.length > 0) {
    lines.push(`${t.dueFollowUp} (${t.oldestFirst}):`);
    for (const entry of close.due_follow_up.entries.slice(0, 10)) {
      lines.push(
        `- ${partyLine(entry.party_name, entry.party_code)}: ${formatMoney(entry.due_amount)} (${formatCount(entry.age_days)} ${t.daysOld})`,
      );
    }
  }
  lines.push(
    `${t.backup}: ${backup}${close.last_backup_at ? ` ${t.lastBackup}: ${formatDisplayDateTime(close.last_backup_at, locale, dateFormat, timeFormat)}` : ""}`,
    t.dayCloseNote,
  );
  return lines.join("\n");
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    window.dispatchEvent(new CustomEvent("bazar-copy-fallback", { detail: text }));
    return false;
  }
  window.dispatchEvent(new CustomEvent("bazar-copy-fallback", { detail: text }));
  return false;
}
