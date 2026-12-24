"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPercent } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export function KpiCard({
  label,
  value,
  sublabel,
  delta,
  icon,
  href,
  featured = false,
  bare = false,
  className,
}: {
  label: string;
  value: ReactNode;
  sublabel?: ReactNode;
  delta?: { value: number | null; label: string; goodWhenUp?: boolean };
  icon?: ReactNode;
  href?: string;
  featured?: boolean;
  bare?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const deltaValue = delta?.value ?? null;
  const direction = deltaValue === null ? "none" : deltaValue > 0 ? "up" : deltaValue < 0 ? "down" : "flat";
  const tone =
    direction === "none" || direction === "flat"
      ? "text-muted-foreground"
      : delta?.goodWhenUp === false
        ? direction === "up"
          ? "text-danger"
          : "text-primary"
        : direction === "up"
          ? "text-primary"
          : "text-danger";

  const body = (
    <div
      className={cn(
        !bare &&
          "card-panel flex h-full min-w-0 flex-col gap-1.5 p-3.5 transition-colors sm:gap-2 sm:p-5",
        !bare && href && "hover:border-primary/40",
        !bare &&
          featured &&
          "col-span-2 border-primary/25 bg-[linear-gradient(135deg,color-mix(in_srgb,var(--primary)_14%,var(--surface)),var(--surface))] sm:col-span-1",
        bare && "flex min-w-0 flex-col gap-1.5 p-1",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="section-label leading-4">{t(label)}</p>
        {icon ? (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
            {icon}
          </span>
        ) : null}
      </div>
      <p
        className={cn(
          "tabular break-words font-bold tracking-tight text-ink",
          featured ? "text-2xl sm:text-3xl lg:text-[2.125rem]" : "text-lg leading-tight sm:text-[1.65rem]",
        )}
      >
        {value}
      </p>
      {delta ? (
        <p className={cn("flex flex-wrap items-center gap-1 text-xs", tone)}>
          {direction === "up" ? (
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          ) : direction === "down" ? (
            <ArrowDownRight className="size-3.5" aria-hidden="true" />
          ) : (
            <Minus className="size-3.5" aria-hidden="true" />
          )}
          <span className="tabular font-medium">
            {deltaValue === null ? "-" : formatPercent(Math.abs(deltaValue))}
          </span>
          <span className="text-muted-foreground">{delta.label}</span>
        </p>
      ) : null}
      {sublabel ? <div className="mt-auto text-xs text-muted-foreground">{sublabel}</div> : null}
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={cn(
          "block h-full rounded-[1.25rem] focus-visible:outline-offset-4",
          featured && "col-span-2 sm:col-span-1",
        )}
      >
        {body}
      </Link>
    );
  }
  return body;
}
