"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { LockKeyhole, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { PlanEntitlements } from "@/lib/entitlements";

export function UpgradeNotice({
  message,
  title = "Fitur terkunci",
  className,
  compact = false,
}: {
  message: string;
  title?: string;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/[0.14] via-surface to-surface",
        compact ? "p-3.5 sm:p-4" : "p-4 sm:p-5",
        className,
      )}
      role="status"
    >
      <div
        className="pointer-events-none absolute -right-10 -top-14 size-40 rounded-full bg-primary/15 blur-3xl"
        aria-hidden="true"
      />
      <div className="relative flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-primary/25 bg-primary/12 text-primary shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]">
            <LockKeyhole className="size-[18px]" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{title}</p>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-[13px]">{message}</p>
          </div>
        </div>
        <Link
          href="/pricing"
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          Lihat paket
        </Link>
      </div>
    </div>
  );
}

export function LockedFeaturePage({
  title,
  message,
  entitlements,
  icon,
  className,
}: {
  title: string;
  message: string;
  entitlements: PlanEntitlements;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-3xl border border-line bg-surface px-5 py-12 text-center sm:px-8 sm:py-16",
        className,
      )}
      role="status"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(60%_100%_at_50%_0%,color-mix(in_oklab,var(--primary)_18%,transparent),transparent)]"
        aria-hidden="true"
      />
      <div className="relative mx-auto flex max-w-md flex-col items-center gap-4">
        <span className="flex size-16 items-center justify-center rounded-[22px] border border-primary/30 bg-primary/12 text-primary shadow-[0_16px_40px_-16px_var(--primary)]">
          {icon ?? <LockKeyhole className="size-7" aria-hidden="true" />}
        </span>
        <span className="inline-flex items-center rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-muted-foreground">
          Paket aktif: <span className="ml-1 font-semibold text-ink">{entitlements.name}</span>
        </span>
        <div className="space-y-2">
          <h2 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">{title}</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">{message}</p>
        </div>
        <Link
          href="/pricing"
          className="mt-1 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          Lihat paket
        </Link>
      </div>
    </section>
  );
}

export function FeatureLockedDialog({
  open,
  onOpenChange,
  message,
  entitlements,
  title = "Fitur terbatas",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  message: string;
  entitlements: PlanEntitlements;
  title?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="w-[min(calc(100%-1.5rem),420px)] max-w-[calc(100%-1.5rem)] gap-0 overflow-hidden rounded-3xl border border-line bg-surface p-0 text-center shadow-[0_36px_90px_-24px_rgba(0,0,0,0.85)] sm:max-w-[420px]"
      >
        <div className="relative flex flex-col items-center gap-5 px-6 pb-6 pt-9 sm:px-8">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(65%_100%_at_50%_0%,color-mix(in_oklab,var(--primary)_24%,transparent),transparent)]"
            aria-hidden="true"
          />
          <span className="relative flex size-16 items-center justify-center rounded-[22px] border border-primary/30 bg-primary/12 text-primary shadow-[0_16px_40px_-16px_var(--primary)]">
            <LockKeyhole className="size-7" aria-hidden="true" />
            <Sparkles className="absolute -right-1.5 -top-1.5 size-4 text-warning" aria-hidden="true" />
          </span>
          <div className="relative space-y-2">
            <span className="inline-flex items-center rounded-full border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium text-muted-foreground">
              Paket aktif: <span className="ml-1 font-semibold text-ink">{entitlements.name}</span>
            </span>
            <DialogTitle className="text-xl font-bold tracking-tight text-ink">{title}</DialogTitle>
            <DialogDescription className="mx-auto max-w-[19rem] text-sm leading-relaxed text-muted-foreground">
              {message}
            </DialogDescription>
          </div>
          <div className="relative flex w-full flex-col gap-2 pt-1 sm:flex-row-reverse">
            <Link
              href="/pricing"
              className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              Langganan
            </Link>
            <Button
              type="button"
              variant="ghost"
              className="h-11 flex-1 rounded-xl text-muted-foreground hover:bg-surface-2 hover:text-ink"
              onClick={() => onOpenChange(false)}
            >
              Tutup
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
