"use client";

import { useCallback } from "react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { formatRupiah, formatRupiahShort, getDisplayPreferences, numberLocale } from "@/lib/format";
import { countryByCurrency } from "@/lib/validation";

export const MASKED_AMOUNT = "••••••";

function maskedAmount(): string {
  const { currency } = getDisplayPreferences();
  const country = countryByCurrency(currency);
  return `${country.code === "IDR" ? country.symbol : `${country.symbol} `}••••••`;
}

export function useMoney() {
  const { store } = useStore();
  const masked = store.profile.hide_balances;
  const format = useCallback(
    (value: number, options?: { signed?: boolean }) =>
      masked ? maskedAmount() : formatRupiah(value, options),
    [masked],
  );
  const short = useCallback(
    (value: number) => (masked ? maskedAmount() : formatRupiahShort(value)),
    [masked],
  );
  const axis = useCallback(
    (value: number) => {
      if (masked) return maskedAmount();
      const { locale } = getDisplayPreferences();
      const numberFmt = numberLocale(locale);
      const abs = Math.abs(value);
      const sign = value < 0 ? "-" : "";
      const suffix = locale === "id" || locale === "ms" ? { b: "M", m: "jt", k: "rb" } : { b: "B", m: "M", k: "K" };
      if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toLocaleString(numberFmt, { maximumFractionDigits: 1 })} ${suffix.b}`;
      if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toLocaleString(numberFmt, { maximumFractionDigits: 1 })} ${suffix.m}`;
      if (abs >= 1_000) return `${sign}${(abs / 1_000).toLocaleString(numberFmt, { maximumFractionDigits: 0 })} ${suffix.k}`;
      return `${sign}${abs}`;
    },
    [masked],
  );
  return { masked, format, short, axis };
}

export function Money({
  value,
  signed,
  short,
  className,
}: {
  value: number;
  signed?: boolean;
  short?: boolean;
  className?: string;
}) {
  const money = useMoney();
  return (
    <span className={cn("tabular whitespace-nowrap", className)}>
      {short ? money.short(value) : money.format(value, { signed })}
    </span>
  );
}
