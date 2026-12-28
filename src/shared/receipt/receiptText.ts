import type { DayClose, Party, Payment, Sale, StoreProfile } from "../api/client";
import {
  formatBusinessDateTime,
  formatDisplayDate,
  type DateFormatPreference,
  type TimeFormatPreference,
} from "../date/dateFormat";
import {
  formatMoney,
  methodLabel,
  type Locale,
  type MessageKey,
} from "../i18n/messages";
import { partyBalanceLabel } from "../party/partyBalance";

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
    store.phone || null,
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
        `${line.item_name}: ${line.quantity} ${line.unit_name} x ${formatMoney(line.unit_price)} = ${formatMoney(line.line_total)}`,
    ),
    `${t.total}: ${formatMoney(sale.total)}`,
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
  const { t, locale, dateFormat } = context;
  const backup =
    close.backup_status === "missing"
      ? t.backupMissing
      : close.backup_status === "old"
        ? t.backupOld
        : t.backupRecent;
  const lines = [
    ...storeLines(context),
    t.dayClose,
    `${t.date}: ${formatDisplayDate(close.business_date, locale, dateFormat)}`,
    `${t.turnoverAll}: ${formatMoney(close.turnover)} (${close.sale_count} ${t.sales})`,
    `${t.recordedReceived}: ${formatMoney(close.received)} (${close.wholesaler_receipt_count})`,
    `${t.recordedPaid}: ${formatMoney(close.paid)} (${close.farmer_payment_count})`,
    `${t.farmerPayable}: ${formatMoney(close.farmer_payable)}`,
    `${t.wholesalerOutstanding}: ${formatMoney(close.wholesaler_outstanding)}`,
    `${t.cancelledSales}: ${close.cancelled_sale_count}`,
    `${t.cancelledPayments}: ${close.cancelled_payment_count}`,
    `${t.backup}: ${backup}`,
    t.dayCloseNote,
  ];
  if (close.top_items.length > 0) {
    lines.splice(
      8,
      0,
      `${t.topItems}: ${close.top_items
        .map((item) => `${item.item_name} ${item.quantity} ${item.unit_name} ${formatMoney(item.total)}`)
        .join("; ")}`,
    );
  }
  return lines.join("\n");
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
