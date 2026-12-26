import type { Locale } from "../i18n/messages";

export type DateFormatPreference =
  | "d-mmm-yy"
  | "d-mmm-yyyy"
  | "yyyy-mm-dd"
  | "dd/mm/yyyy"
  | "dd-mm-yyyy";

export const DEFAULT_DATE_FORMAT: DateFormatPreference = "d-mmm-yy";
export const DATE_FORMAT_OPTIONS: Array<{ value: DateFormatPreference; pattern: string }> = [
  { value: "d-mmm-yy", pattern: "12 Dec 26" },
  { value: "d-mmm-yyyy", pattern: "12 Dec 2026" },
  { value: "yyyy-mm-dd", pattern: "2026-12-12" },
  { value: "dd/mm/yyyy", pattern: "12/12/2026" },
  { value: "dd-mm-yyyy", pattern: "12-12-2026" },
];

const STORAGE_KEY = "bazar-ledger-date-format";

export type TimeFormatPreference = "12h" | "24h";
export const DEFAULT_TIME_FORMAT: TimeFormatPreference = "12h";
const TIME_STORAGE_KEY = "bazar-ledger-time-format";

export function storedTimeFormat(): TimeFormatPreference {
  try {
    return localStorage.getItem(TIME_STORAGE_KEY) === "24h" ? "24h" : "12h";
  } catch {
    return DEFAULT_TIME_FORMAT;
  }
}

export function storeTimeFormat(value: TimeFormatPreference): void {
  try {
    localStorage.setItem(TIME_STORAGE_KEY, value);
  } catch {
    // Display preference only; storage failure must not block work.
  }
}

export function storedDateFormat(): DateFormatPreference {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return DATE_FORMAT_OPTIONS.some((option) => option.value === value)
      ? (value as DateFormatPreference)
      : DEFAULT_DATE_FORMAT;
  } catch {
    return DEFAULT_DATE_FORMAT;
  }
}

export function storeDateFormat(value: DateFormatPreference): void {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Display preference only; storage failure must not block work.
  }
}

function parseDate(value: string): Date | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (iso) {
    const date = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function digits(value: number, locale: Locale, width: number): string {
  const text = String(value).padStart(width, "0");
  if (locale !== "bn") return text;
  return text.replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)] ?? digit);
}

export function formatDisplayDate(
  value: string | null | undefined,
  locale: Locale,
  preference: DateFormatPreference = DEFAULT_DATE_FORMAT,
): string {
  if (!value) return "-";
  const date = parseDate(value);
  if (!date) return value;
  const day = date.getDate();
  const month = date.getMonth() + 1;
  const year = date.getFullYear();
  if (preference === "yyyy-mm-dd") {
    return `${digits(year, locale, 4)}-${digits(month, locale, 2)}-${digits(day, locale, 2)}`;
  }
  if (preference === "dd/mm/yyyy") {
    return `${digits(day, locale, 2)}/${digits(month, locale, 2)}/${digits(year, locale, 4)}`;
  }
  if (preference === "dd-mm-yyyy") {
    return `${digits(day, locale, 2)}-${digits(month, locale, 2)}-${digits(year, locale, 4)}`;
  }
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
    day: "numeric",
    month: "short",
    year: preference === "d-mmm-yy" ? "2-digit" : "numeric",
  }).format(date);
}

/**
 * Local time of a stored timestamp. created_at values are UTC
 * RFC3339 from Rust; the operator sees their own clock. 12 hour with
 * AM/PM is the default (9:41 AM); 24 hour is a Settings option.
 * Bangla uses Bangla numerals and localized AM/PM words.
 */
export function formatDisplayTime(
  value: string | null | undefined,
  locale: Locale,
  timePreference: TimeFormatPreference = DEFAULT_TIME_FORMAT,
): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-US", {
    hour: "numeric",
    minute: "2-digit",
    hourCycle: timePreference === "24h" ? "h23" : "h12",
  }).format(date);
}

export function formatDisplayDateTime(
  value: string | null | undefined,
  locale: Locale,
  preference: DateFormatPreference = DEFAULT_DATE_FORMAT,
  timePreference: TimeFormatPreference = DEFAULT_TIME_FORMAT,
): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${formatDisplayDate(value, locale, preference)}, ${formatDisplayTime(value, locale, timePreference)}`;
}

/**
 * Ledger row stamp: the selected business date with the real local
 * time the record was entered. The date is never invented from the
 * clock and the time is never invented from the date; a backdated
 * sale keeps its business date and shows when it was typed in.
 */
export function formatBusinessDateTime(
  businessDate: string | null | undefined,
  createdAt: string | null | undefined,
  locale: Locale,
  preference: DateFormatPreference = DEFAULT_DATE_FORMAT,
  timePreference: TimeFormatPreference = DEFAULT_TIME_FORMAT,
): string {
  const datePart = formatDisplayDate(businessDate, locale, preference);
  if (!createdAt || Number.isNaN(new Date(createdAt).getTime())) return datePart;
  return `${datePart}, ${formatDisplayTime(createdAt, locale, timePreference)}`;
}
