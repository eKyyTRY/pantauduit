import { addMonths, format, parseISO, subMonths } from "date-fns";
import { id as localeID } from "date-fns/locale";

const JAKARTA_TZ = "Asia/Jakarta";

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
  return `${datePart(date)}T12:00:00+07:00`;
}

export function formatDateID(value: string | null | undefined): string {
  if (!value) return "-";
  const date = parseISO(datePart(value));
  if (Number.isNaN(date.getTime())) return "-";
  return format(date, "d MMM yyyy", { locale: localeID });
}

export function formatDateShort(value: string | null | undefined): string {
  if (!value) return "-";
  const date = parseISO(datePart(value));
  if (Number.isNaN(date.getTime())) return "-";
  return format(date, "d MMM", { locale: localeID });
}

export function formatDateTimeID(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  const parts = new Intl.DateTimeFormat("id-ID", {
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
  return `${pick("day")} ${pick("month")} ${pick("year")}, ${pick("hour")}:${pick("minute")} WIB`;
}

export function formatMonthYear(year: number, month: number): string {
  const date = new Date(year, month - 1, 1);
  return format(date, "MMMM yyyy", { locale: localeID });
}

export function formatMonthShort(year: number, month: number): string {
  const date = new Date(year, month - 1, 1);
  return format(date, "MMM yy", { locale: localeID });
}

export function formatRupiah(value: number, options?: { signed?: boolean }): string {
  const abs = Math.abs(value);
  const formatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(Math.round(abs));
  const sign = value < 0 ? "-" : options?.signed && value > 0 ? "+" : "";
  return `${sign}Rp${formatted}`;
}

export function formatRupiahShort(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    return `${sign}Rp${(abs / 1_000_000_000).toLocaleString("id-ID", {
      maximumFractionDigits: 1,
    })} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp${(abs / 1_000_000).toLocaleString("id-ID", {
      maximumFractionDigits: 1,
    })} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp${(abs / 1_000).toLocaleString("id-ID", {
      maximumFractionDigits: 0,
    })} rb`;
  }
  return formatRupiah(value);
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/A";
  const formatted = value.toLocaleString("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${formatted}%`;
}

export function formatNumber(value: number, digits = 0): string {
  return value.toLocaleString("id-ID", {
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
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} hari lalu`;
  return formatDateID(iso);
}
