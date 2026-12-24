"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { clampPercent } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export function PageHeader({
  title,
  description,
  actions,
  backHref,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  backHref?: string;
}) {
  const { t } = useI18n();
  const heading = t(title);
  const sub = typeof description === "string" ? t(description) : description;
  if (backHref) {
    return (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <Link
            href={backHref}
            className="-ml-1 mb-0.5 inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-ink sm:min-h-0"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            {t("Kembali")}
          </Link>
          <h1 className="page-title">{heading}</h1>
          {sub ? <div className="page-subtitle max-w-2xl">{sub}</div> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="min-w-0 space-y-1">
        <h1 className="page-title">{heading}</h1>
        {sub ? <div className="page-subtitle mx-auto max-w-2xl">{sub}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center justify-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  options: Array<{ value: T; label: string; icon?: ReactNode }>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <div
      role="group"
      aria-label={t(ariaLabel)}
      className={cn(
        "flex w-full min-w-0 max-w-full rounded-full border border-line bg-surface-2/60 p-1 sm:inline-flex sm:w-auto",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex h-11 min-w-0 flex-1 basis-0 items-center justify-center gap-1.5 rounded-full px-1 text-xs font-medium transition-colors [&_svg]:shrink-0 min-[360px]:px-1.5 min-[360px]:text-[13px] sm:h-9 sm:flex-none sm:px-3.5 sm:text-sm",
              active
                ? "bg-primary font-semibold text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-ink",
            )}
          >
            {option.icon}
            <span className="truncate">{t(option.label)}</span>
          </button>
        );
      })}
    </div>
  );
}

export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

const STATUS_TONES: Record<StatusTone, string> = {
  success: "border-primary/30 bg-primary/15 text-primary",
  warning: "border-warning/30 bg-warning/15 text-warning",
  danger: "border-danger/30 bg-danger/15 text-danger",
  info: "border-brand-blue/30 bg-brand-blue/15 text-brand-blue",
  neutral: "border-line bg-surface-2 text-muted-foreground",
};

export function StatusBadge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: StatusTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 w-fit shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium",
        STATUS_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function goalStatusTone(label: string): StatusTone {
  if (label === "Tercapai") return "success";
  if (label === "On-track") return "info";
  if (label === "Terlambat") return "danger";
  if (label === "Belum ada data") return "warning";
  return "neutral";
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Hapus",
  cancelLabel = "Batal",
  destructive = true,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t(title)}</AlertDialogTitle>
          <AlertDialogDescription>
            {typeof description === "string" ? t(description) : description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel>{t(cancelLabel)}</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            {t(confirmLabel)}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string | null;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <div className={cn("min-w-0 space-y-2", className)}>
      <label htmlFor={htmlFor} className="block text-xs font-medium text-muted-foreground">
        {t(label)}
      </label>
      {children}
      {hint && !error ? (
        <p id={htmlFor ? `${htmlFor}-hint` : undefined} className="text-xs text-muted-foreground">
          {t(hint)}
        </p>
      ) : null}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function ProgressLine({
  value,
  color,
  className,
  label,
}: {
  value: number;
  color?: string;
  className?: string;
  label?: string;
}) {
  const clamped = clampPercent(value);
  return (
    <div
      role="progressbar"
      aria-label={label ?? "Progress"}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-surface-2", className)}
    >
      <div
        className="h-full rounded-full transition-[width] duration-300"
        style={{ width: `${clamped}%`, backgroundColor: color ?? "var(--primary)" }}
      />
    </div>
  );
}

export function IconBadge({
  icon,
  color,
  className,
}: {
  icon: ReactNode;
  color: string;
  className?: string;
}) {
  return (
    <span
      className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-xl", className)}
      style={{ backgroundColor: `${color}22`, color }}
      aria-hidden="true"
    >
      {icon}
    </span>
  );
}

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
  id,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  const { t } = useI18n();
  return (
    <section id={id} className={cn("card-panel p-4 sm:p-5", className)}>
      {title || action ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            {title ? <h2 className="text-base font-bold tracking-tight text-ink">{t(title)}</h2> : null}
            {description ? <p className="text-xs text-muted-foreground">{t(description)}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}
