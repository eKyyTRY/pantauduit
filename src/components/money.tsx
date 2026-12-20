"use client";

import { useCallback } from "react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { formatRupiah, formatRupiahShort } from "@/lib/format";

export const MASKED_AMOUNT = "Rp••••••";

export function useMoney() {
  const { store } = useStore();
  const masked = store.profile.hide_balances;
  const format = useCallback(
    (value: number, options?: { signed?: boolean }) =>
      masked ? MASKED_AMOUNT : formatRupiah(value, options),
    [masked],
  );
  const short = useCallback(
    (value: number) => (masked ? MASKED_AMOUNT : formatRupiahShort(value)),
    [masked],
  );
  const axis = useCallback(
    (value: number) => {
      if (masked) return MASKED_AMOUNT;
      const abs = Math.abs(value);
      const sign = value < 0 ? "-" : "";
      if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} M`;
      if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
      if (abs >= 1_000) return `${sign}${(abs / 1_000).toLocaleString("id-ID", { maximumFractionDigits: 0 })} rb`;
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
