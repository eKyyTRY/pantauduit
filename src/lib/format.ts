import { addMonths, format, parseISO, subMonths } from "date-fns";
import {
  ar as localeAR,
  de as localeDE,
  enUS as localeEN,
  id as localeID,
  ja as localeJA,
  ms as localeMS,
  zhCN as localeZH,
  type Locale,
} from "date-fns/locale";
import type { CurrencyCode, LanguageCode } from "./types";
import { countryByCurrency } from "./validation";

const JAKARTA_TZ = "Asia/Jakarta";

const DATE_LOCALES: Record<LanguageCode, Locale> = {
  id: localeID,
  ms: localeMS,
  en: localeEN,
  ja: localeJA,
  zh: localeZH,
  de: localeDE,
  ar: localeAR,
};

const NUMBER_LOCALES: Record<LanguageCode, string> = {
  id: "id-ID",
  ms: "ms-MY",
  en: "en-US",
  ja: "ja-JP",
  zh: "zh-CN",
  de: "de-DE",
  ar: "ar-SA",
};

let activeLocale: LanguageCode = "id";
let activeCurrency: CurrencyCode = "IDR";

export function setDisplayPreferences(prefs: { locale?: LanguageCode; currency?: CurrencyCode }): void {
  if (prefs.locale) activeLocale = prefs.locale;
  if (prefs.currency) activeCurrency = prefs.currency;
}

export function getDisplayPreferences(): { locale: LanguageCode; currency: CurrencyCode } {
  return { locale: activeLocale, currency: activeCurrency };
}

export function numberLocale(locale: LanguageCode = activeLocale): string {
  return NUMBER_LOCALES[locale];
}

export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: JAKARTA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function datePart(value: string): string {
  return value.slice(0, 10);
}

export function dateToOccurredAt(date: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: JAKARTA_TZ,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  return `${datePart(date)}T${pick("hour")}:${pick("minute")}:${pick("second")}+07:00`;
}

export function formatDateID(value: string | null | undefined): string {
  if (!value) return "-";
  const date = parseISO(datePart(value));
  if (Number.isNaN(date.getTime())) return "-";
  return format(date, "d MMM yyyy", { locale: DATE_LOCALES[activeLocale] });
}

export function formatDateShort(value: string | null | undefined): string {
  if (!value) return "-";
  const date = parseISO(datePart(value));
  if (Number.isNaN(date.getTime())) return "-";
  return format(date, "d MMM", { locale: DATE_LOCALES[activeLocale] });
}

export function formatDateTimeID(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  const parts = new Intl.DateTimeFormat(NUMBER_LOCALES[activeLocale], {
    timeZone: JAKARTA_TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  const zone = activeLocale === "id" || activeLocale === "ms" ? "WIB" : "GMT+7";
  return `${pick("day")} ${pick("month")} ${pick("year")}, ${pick("hour")}:${pick("minute")} ${zone}`;
}

export function formatTimeID(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  const parts = new Intl.DateTimeFormat(NUMBER_LOCALES[activeLocale], {
    timeZone: JAKARTA_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${pick("hour")}:${pick("minute")}`;
}

export function formatMonthYear(year: number, month: number): string {
  const date = new Date(year, month - 1, 1);
  return format(date, "MMMM yyyy", { locale: DATE_LOCALES[activeLocale] });
}

export function formatMonthShort(year: number, month: number): string {
  const date = new Date(year, month - 1, 1);
  return format(date, "MMM yy", { locale: DATE_LOCALES[activeLocale] });
}

function currencyPrefix(): string {
  const country = countryByCurrency(activeCurrency);
  return country.code === "IDR" ? country.symbol : `${country.symbol} `;
}

export function formatRupiah(value: number, options?: { signed?: boolean }): string {
  const country = countryByCurrency(activeCurrency);
  const converted = value / country.idrPerUnit;
  const abs = Math.abs(converted);
  const rounded = country.decimals === 0 ? Math.round(abs) : Math.round(abs * 100) / 100;
  const formatted = new Intl.NumberFormat(NUMBER_LOCALES[activeLocale], {
    minimumFractionDigits: 0,
    maximumFractionDigits: country.decimals,
  }).format(rounded);
  const sign = converted < 0 ? "-" : options?.signed && converted > 0 ? "+" : "";
  return `${sign}${currencyPrefix()}${formatted}`;
}

export function formatRupiahShort(value: number): string {
  const country = countryByCurrency(activeCurrency);
  const converted = value / country.idrPerUnit;
  const abs = Math.abs(converted);
  const sign = converted < 0 ? "-" : "";
  const prefix = currencyPrefix();
  const locale = NUMBER_LOCALES[activeLocale];
  const suffixes =
    activeLocale === "id" || activeLocale === "ms"
      ? { billion: "M", million: "jt", thousand: "rb" }
      : { billion: "B", million: "M", thousand: "K" };
  if (abs >= 1_000_000_000) {
    return `${sign}${prefix}${(abs / 1_000_000_000).toLocaleString(locale, { maximumFractionDigits: 1 })} ${suffixes.billion}`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${prefix}${(abs / 1_000_000).toLocaleString(locale, { maximumFractionDigits: 1 })} ${suffixes.million}`;
  }
  if (abs >= 1_000) {
    return `${sign}${prefix}${(abs / 1_000).toLocaleString(locale, { maximumFractionDigits: 0 })} ${suffixes.thousand}`;
  }
  return formatRupiah(value);
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/A";
  const formatted = value.toLocaleString(NUMBER_LOCALES[activeLocale], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${formatted}%`;
}

export function formatNumber(value: number, digits = 0): string {
  return value.toLocaleString(NUMBER_LOCALES[activeLocale], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatLots(lots: number): string {
  return `${formatNumber(lots)} lot`;
}

export function monthKeyFromDate(dateStr: string): string {
  return datePart(dateStr).slice(0, 7);
}

export function monthLabelFromKey(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return formatMonthYear(year, month);
}

export function monthRange(year: number, month: number): { start: string; end: string } {
  const first = new Date(year, month - 1, 1);
  const last = new Date(year, month, 0);
  return {
    start: format(first, "yyyy-MM-dd"),
    end: format(last, "yyyy-MM-dd"),
  };
}

export function currentYearMonth(): { year: number; month: number } {
  const [year, month] = todayISO().split("-").map(Number);
  return { year, month };
}

export function shiftYearMonth(year: number, month: number, offset: number): { year: number; month: number } {
  const base = new Date(year, month - 1, 1);
  const shifted = offset >= 0 ? addMonths(base, offset) : subMonths(base, Math.abs(offset));
  return { year: shifted.getFullYear(), month: shifted.getMonth() + 1 };
}

export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function parseAmount(input: string): number | null {
  if (!input) return null;
  let text = input.toLowerCase().trim().replace(/rp/g, "").replace(/\s/g, "");
  if (!text) return null;

  let multiplier = 1;
  if (text.endsWith("juta") || text.endsWith("jt")) {
    multiplier = 1_000_000;
    text = text.replace(/(juta|jt)$/, "");
  } else if (text.endsWith("ribu") || text.endsWith("rb") || text.endsWith("k")) {
    multiplier = 1_000;
    text = text.replace(/(ribu|rb|k)$/, "");
  }

  if (!/^[0-9.,]+$/.test(text)) return null;

  let normalized = text;
  const hasComma = text.includes(",");
  const hasDot = text.includes(".");

  if (hasComma && hasDot) {
    normalized = text.replace(/\./g, "").replace(",", ".");
  } else if (hasComma) {
    normalized = text.replace(",", ".");
  } else if (hasDot) {
    const isThousands = /^\d{1,3}(\.\d{3})+$/.test(text);
    normalized = isThousands ? text.replace(/\./g, "") : text;
  }

  const decimalPart = normalized.split(".")[1] ?? "";
  if (decimalPart.length > 2) return null;

  const value = Number(normalized) * multiplier;
  if (!Number.isFinite(value) || value <= 0) return null;
  if (value > 999_999_999_999_999) return null;
  return Math.round(value * 100) / 100;
}

export function parseBalanceInput(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (/^0+([.,]0+)?$/.test(trimmed)) return 0;
  return parseAmount(trimmed);
}

export function formatMoneyInput(raw: string): string {
  if (!raw) return "";
  if (/[a-zA-Z]/.test(raw)) return raw;
  const cleaned = raw.replace(/[^\d.,]/g, "");
  if (!cleaned) return "";
  const commaIndex = cleaned.indexOf(",");
  let intDigits: string;
  let decDigits: string | null = null;
  if (commaIndex >= 0) {
    intDigits = cleaned.slice(0, commaIndex).replace(/[^\d]/g, "");
    decDigits = cleaned.slice(commaIndex + 1).replace(/[^\d]/g, "").slice(0, 2);
  } else {
    // Titik hanya berfungsi sebagai pemisah ribuan; semua titik dibuang agar
    // mengetik angka lanjutan setelah "1.400" tidak dianggap pecahan desimal.
    intDigits = cleaned.replace(/[^\d]/g, "");
  }
  if (!intDigits && decDigits === null) return "";
  const normalized = intDigits.replace(/^0+(?=\d)/, "") || "0";
  const grouped = Number(normalized).toLocaleString("id-ID");
  return decDigits !== null ? `${grouped},${decDigits}` : grouped;
}

export function formatMoneyInputWithCaret(
  raw: string,
  caretPosition: number,
): { value: string; caret: number } {
  const caret = Math.max(0, Math.min(caretPosition, raw.length));
  if (/[a-zA-Z]/.test(raw)) return { value: raw, caret };
  const value = formatMoneyInput(raw);
  if (!value) return { value, caret: 0 };
  const significantBefore = (raw.slice(0, caret).match(/[\d,]/g) ?? []).length;
  if (significantBefore === 0) return { value, caret: 0 };
  let seen = 0;
  for (let index = 0; index < value.length; index += 1) {
    if (/[\d,]/.test(value[index])) {
      seen += 1;
      if (seen === significantBefore) return { value, caret: index + 1 };
    }
  }
  return { value, caret: value.length };
}

export function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function isFutureDate(dateStr: string): boolean {
  return datePart(dateStr) > todayISO();
}

export function daysBetween(fromDate: string, toDate: string): number {
  const from = parseISO(datePart(fromDate)).getTime();
  const to = parseISO(datePart(toDate)).getTime();
  return Math.ceil((to - from) / (1000 * 60 * 60 * 24));
}

export function relativeTimeID(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60000);
  const rtf = new Intl.RelativeTimeFormat(NUMBER_LOCALES[activeLocale], { numeric: "auto" });
  if (minutes < 1) {
    const justNow: Record<LanguageCode, string> = {
      id: "baru saja",
      ms: "baru sahaja",
      en: "just now",
      ja: "たった今",
      zh: "刚刚",
      de: "gerade eben",
      ar: "الآن",
    };
    return justNow[activeLocale];
  }
  if (minutes < 60) return rtf.format(-minutes, "minute");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return rtf.format(-hours, "hour");
  const days = Math.floor(hours / 24);
  if (days < 30) return rtf.format(-days, "day");
  return formatDateID(iso);
}
