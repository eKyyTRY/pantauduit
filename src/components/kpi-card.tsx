"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPercent } from "@/lib/format";

export function KpiCard({
  label,
  value,
  sublabel,
  delta,
  href,
  featured = false,
  className,
}: {
  label: string;
  value: ReactNode;
  sublabel?: ReactNode;
  delta?: { value: number | null; label: string; goodWhenUp?: boolean };
  href?: string;
  featured?: boolean;
  className?: string;
}) {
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
        "card-panel flex h-full flex-col gap-2 p-5 transition-colors",
        href && "hover:border-primary/50",
        featured && "border-primary/35 bg-surface-2/40",
        className,
      )}
    >
      <p className="text-xs font-medium tracking-wide text-muted-foreground">{label}</p>
      <p
        className={cn(
          "tabular font-bold tracking-tight text-ink",
          featured ? "text-3xl sm:text-4xl" : "text-2xl",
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
            {deltaValue === null ? "Belum ada pembanding" : formatPercent(Math.abs(deltaValue))}
          </span>
          <span className="text-muted-foreground">{delta.label}</span>
        </p>
      ) : null}
      {sublabel ? <div className="mt-auto text-xs text-muted-foreground">{sublabel}</div> : null}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full rounded-3xl focus-visible:outline-offset-4">
        {body}
      </Link>
    );
  }
  return body;
}
