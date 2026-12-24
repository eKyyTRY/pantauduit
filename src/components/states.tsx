"use client";

import type { ReactNode } from "react";
import { CircleAlert, Inbox, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line bg-surface/40 px-5 py-9 text-center",
        className,
      )}
    >
      <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        {icon ?? <Inbox className="size-5" aria-hidden="true" />}
      </div>
      <div className="space-y-1">
        <p className="text-base font-semibold text-ink">{t(title)}</p>
        {description ? <p className="mx-auto max-w-sm text-xs leading-relaxed text-muted-foreground">{t(description)}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function ErrorState({
  title = "Data gagal dimuat",
  description = "Terjadi kendala saat memuat data. Coba lagi beberapa saat.",
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  const { t } = useI18n();
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-danger/30 bg-danger/5 px-6 py-8 text-center"
    >
      <CircleAlert className="size-6 text-danger" aria-hidden="true" />
      <div className="space-y-1">
        <p className="text-sm font-semibold text-ink">{t(title)}</p>
        <p className="max-w-md text-sm text-muted-foreground">{t(description)}</p>
      </div>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw className="size-3.5" aria-hidden="true" />
          {t("Coba lagi")}
        </Button>
      ) : null}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Memuat halaman" className="space-y-5">
      <span className="sr-only">Memuat halaman</span>
      <div aria-hidden="true" className="space-y-5">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="space-y-1">
            <Skeleton className="mx-auto h-8 w-48 max-w-full" />
            <Skeleton className="mx-auto h-4 w-72 max-w-full" />
          </div>
          <Skeleton className="h-10 w-36 rounded-xl" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="card-panel space-y-3 p-5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-36 max-w-full" />
              <Skeleton className="h-3 w-28" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="card-panel p-5 lg:col-span-2">
            <Skeleton className="mb-4 h-5 w-52" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
          <div className="card-panel p-5">
            <Skeleton className="mb-4 h-5 w-40" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
        </div>
        <div className="card-panel p-5">
          <Skeleton className="mb-4 h-5 w-40" />
          <div className="divide-y divide-line">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 py-3">
                <Skeleton className="size-9 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-2/5 max-w-48" />
                  <Skeleton className="h-3 w-3/5 max-w-64" />
                </div>
                <Skeleton className="h-4 w-20 shrink-0" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function InlineError({ message }: { message: string }) {
  return (
    <p role="alert" className="flex items-start gap-1.5 text-xs text-danger">
      <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}
