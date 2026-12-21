import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function Region({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className={cn("skeleton-region space-y-5", className)}
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="space-y-5">
        {children}
      </div>
    </div>
  );
}

function PageHeaderSkeleton({
  back = false,
  actions = 1,
}: {
  back?: boolean;
  actions?: number;
}) {
  const actionBar =
    actions > 0 ? (
      <div className={cn("flex flex-wrap gap-2", back ? "shrink-0" : "justify-center")}>
        {Array.from({ length: actions }).map((_, index) => (
          <Skeleton key={index} className="h-10 w-32 rounded-xl" />
        ))}
      </div>
    ) : null;

  if (back) {
    return (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-2">
          <Skeleton className="h-4 w-20 rounded-full" />
          <Skeleton className="h-8 w-56 max-w-full" />
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-4 w-40 max-w-full" />
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
        </div>
        {actionBar}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="space-y-2">
        <Skeleton className="mx-auto h-3 w-24 rounded-full" />
        <Skeleton className="mx-auto h-8 w-48 max-w-full" />
        <Skeleton className="mx-auto h-4 w-72 max-w-full" />
      </div>
      {actionBar}
    </div>
  );
}

function KpiCardSkeleton() {
  return (
    <div className="card-panel space-y-3 p-5">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-3.5 w-24 rounded-full" />
        <Skeleton className="size-8 shrink-0 rounded-lg" />
      </div>
      <Skeleton className="h-8 w-36 max-w-full" />
      <Skeleton className="h-5 w-24 rounded-full" />
    </div>
  );
}

function KpiGridSkeleton({ count = 4, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-4", className)}>
      {Array.from({ length: count }).map((_, index) => (
        <KpiCardSkeleton key={index} />
      ))}
    </div>
  );
}

function SegmentedSkeleton({ items = 3, className }: { items?: number; className?: string }) {
  return (
    <div
      className={cn(
        "inline-flex max-w-full gap-1 overflow-hidden rounded-full border border-line bg-surface-2/60 p-1",
        className,
      )}
    >
      {Array.from({ length: items }).map((_, index) => (
        <Skeleton
          key={index}
          className={cn("h-9 shrink-0 rounded-full", index === 0 ? "w-28" : "w-24")}
        />
      ))}
    </div>
  );
}

function PanelSkeleton({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("card-panel p-4 sm:p-5", className)}>{children}</div>;
}

function PanelHeadingSkeleton({ action = false }: { action?: boolean }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0 space-y-2">
        <Skeleton className="h-5 w-44 max-w-full" />
        <Skeleton className="h-3 w-64 max-w-full" />
      </div>
      {action ? <Skeleton className="h-8 w-20 shrink-0 rounded-full" /> : null}
    </div>
  );
}

function AreaChartSkeleton({ className }: { className?: string }) {
  const bars = [34, 48, 42, 62, 54, 72, 66, 84, 74, 92, 80, 88];
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border border-line/60 bg-surface-2/25 p-4",
        className,
      )}
    >
      <div className="pointer-events-none absolute inset-x-4 bottom-4 top-4 flex flex-col justify-between">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-px w-full bg-line/50" />
        ))}
      </div>
      <div className="relative flex h-full items-end gap-2">
        {bars.map((height, index) => (
          <Skeleton key={index} className="flex-1 rounded-t-md" style={{ height: `${height}%` }} />
        ))}
      </div>
    </div>
  );
}

function GroupedBarsSkeleton({ className }: { className?: string }) {
  const groups = [
    [58, 42],
    [66, 50],
    [48, 38],
    [74, 56],
    [62, 46],
    [82, 60],
  ];
  return (
    <div
      className={cn(
        "flex items-end justify-between gap-3 rounded-xl border border-line/60 bg-surface-2/25 p-4",
        className,
      )}
    >
      {groups.map(([first, second], index) => (
        <div key={index} className="flex h-full flex-1 items-end justify-center gap-1.5">
          <Skeleton className="w-2/5 rounded-t-md" style={{ height: `${first}%` }} />
          <Skeleton className="w-2/5 rounded-t-md" style={{ height: `${second}%` }} />
        </div>
      ))}
    </div>
  );
}

function DonutSkeleton() {
  return (
    <div className="flex flex-col items-center gap-4 py-2">
      <div className="relative size-40 shrink-0">
        <Skeleton className="size-40 rounded-full" />
        <div className="absolute inset-[27%] rounded-full bg-card" />
      </div>
      <div className="grid w-full grid-cols-2 gap-x-4 gap-y-2.5">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="flex items-center gap-2">
            <Skeleton className="size-2.5 shrink-0 rounded-full" />
            <Skeleton className="h-3 flex-1" />
            <Skeleton className="h-3 w-10 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

function HeatmapSkeleton() {
  return (
    <div className="rounded-xl border border-line/60 bg-surface-2/25 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-7 w-28 rounded-full" />
      </div>
      <div className="grid grid-cols-12 gap-1.5">
        {Array.from({ length: 84 }).map((_, index) => (
          <Skeleton key={index} className="aspect-square w-full rounded-[4px]" />
        ))}
      </div>
    </div>
  );
}

function ChartPanelSkeleton({
  className,
  height = "h-56",
  variant = "area",
}: {
  className?: string;
  height?: string;
  variant?: "area" | "bars" | "donut";
}) {
  return (
    <PanelSkeleton className={className}>
      <PanelHeadingSkeleton action={variant !== "donut"} />
      {variant === "donut" ? (
        <DonutSkeleton />
      ) : variant === "bars" ? (
        <GroupedBarsSkeleton className={height} />
      ) : (
        <AreaChartSkeleton className={height} />
      )}
    </PanelSkeleton>
  );
}

function ListRowsSkeleton({
  rows = 5,
  title = true,
  action = true,
  className,
}: {
  rows?: number;
  title?: boolean;
  action?: boolean;
  className?: string;
}) {
  const titleWidths = ["w-2/5 max-w-48", "w-1/3 max-w-40", "w-1/2 max-w-56"];
  const metaWidths = ["w-3/5 max-w-64", "w-1/2 max-w-52", "w-2/5 max-w-44"];
  return (
    <PanelSkeleton className={className}>
      {title ? (
        <div className="mb-3 flex items-center justify-between gap-3">
          <Skeleton className="h-5 w-40" />
          {action ? <Skeleton className="h-7 w-16 rounded-full" /> : null}
        </div>
      ) : null}
      <div className="divide-y divide-line">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="flex items-center gap-3 py-3">
            <Skeleton className="size-10 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className={cn("h-4", titleWidths[index % titleWidths.length])} />
              <Skeleton className={cn("h-3", metaWidths[index % metaWidths.length])} />
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-3 w-12" />
            </div>
          </div>
        ))}
      </div>
    </PanelSkeleton>
  );
}

function TableRowsSkeleton({
  rows = 6,
  columns = 4,
  className,
}: {
  rows?: number;
  columns?: number;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1", className)}>
      <div className="flex items-center gap-4 border-b border-line px-2 pb-2.5">
        {Array.from({ length: columns }).map((_, index) => (
          <Skeleton key={index} className="h-3 flex-1 rounded-full" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, row) => (
        <div key={row} className="flex items-center gap-4 border-b border-line/50 px-2 py-3 last:border-0">
          {Array.from({ length: columns }).map((_, column) => (
            <Skeleton
              key={column}
              className={cn(
                "h-4 flex-1",
                column === 0 ? "max-w-36" : "",
                column === columns - 1 ? "ml-auto max-w-20" : "",
              )}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function FormFieldsSkeleton({ fields = 4, columns = 2 }: { fields?: number; columns?: number }) {
  return (
    <div className={cn("grid gap-4", columns === 2 ? "sm:grid-cols-2" : "")}>
      {Array.from({ length: fields }).map((_, index) => (
        <div key={index} className="space-y-2">
          <Skeleton className="h-3 w-20 rounded-full" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}

function GoalCardSkeleton() {
  return (
    <div className="card-panel space-y-4 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Skeleton className="size-10 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
        <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
      </div>
      <div className="space-y-2">
        <div className="flex items-end justify-between gap-3">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-4 w-12" />
        </div>
        <Skeleton className="h-2 w-full rounded-full" />
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-20" />
        </div>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <Region label="Memuat dashboard">
      <div className="hero-panel space-y-6 p-5 sm:p-6 lg:p-7">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2.5">
            <Skeleton className="h-3 w-32 rounded-full" />
            <Skeleton className="h-9 w-64 max-w-full" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <div className="space-y-2.5 lg:text-right">
            <Skeleton className="h-3 w-28 rounded-full lg:ml-auto" />
            <Skeleton className="h-12 w-56 max-w-full lg:ml-auto" />
            <Skeleton className="h-3 w-24 rounded-full lg:ml-auto" />
          </div>
        </div>
        <div className="grid gap-4 border-t border-line/70 pt-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center">
          <div className="grid grid-cols-3 divide-x divide-line rounded-2xl border border-line/70">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="space-y-2 px-3 py-3 sm:px-4">
                <Skeleton className="h-3 w-16 rounded-full" />
                <Skeleton className="h-4 w-24 max-w-full" />
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3 w-full rounded-full" />
            <Skeleton className="h-2 w-full rounded-full" />
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-8 w-28 rounded-full" />
          </div>
          <Skeleton className="h-4 w-16 rounded-full" />
        </div>
        <div className="card-panel grid grid-cols-2 gap-px overflow-hidden border-line/80 bg-line/60 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="space-y-3 bg-surface p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-3.5 w-24 rounded-full" />
                <Skeleton className="size-7 rounded-lg" />
              </div>
              <Skeleton className="h-7 w-32 max-w-full" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
          ))}
        </div>
      </div>

      <ListRowsSkeleton rows={3} />

      <div className="grid gap-3 lg:grid-cols-3">
        <ChartPanelSkeleton className="lg:col-span-2" height="h-64" />
        <ChartPanelSkeleton variant="donut" />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <ListRowsSkeleton rows={5} className="lg:col-span-2" />
        <PanelSkeleton>
          <Skeleton className="mb-4 h-5 w-32" />
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="flex items-start gap-3 rounded-xl border border-line/70 bg-surface-2/30 p-3"
              >
                <Skeleton className="mt-0.5 size-4 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-full" />
                </div>
              </div>
            ))}
          </div>
        </PanelSkeleton>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <PanelSkeleton>
          <Skeleton className="mb-4 h-5 w-36" />
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-4 w-2/5" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
                <Skeleton className="h-2 w-full rounded-full" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            ))}
          </div>
        </PanelSkeleton>
        <PanelSkeleton>
          <Skeleton className="mb-4 h-5 w-28" />
          <Skeleton className="h-9 w-40" />
          <Skeleton className="mt-2 h-5 w-32 rounded-full" />
          <div className="mt-4 space-y-2 border-t border-line pt-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        </PanelSkeleton>
      </div>
    </Region>
  );
}

export function TransactionsSkeleton() {
  return (
    <Region label="Memuat transaksi">
      <PageHeaderSkeleton actions={1} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedSkeleton items={3} />
        <div className="flex items-center gap-3">
          <Skeleton className="h-4 w-32 rounded-full" />
          <Skeleton className="h-10 w-24 rounded-xl md:hidden" />
        </div>
      </div>
      <PanelSkeleton>
        <FormFieldsSkeleton fields={3} columns={3} />
      </PanelSkeleton>
      <PanelSkeleton>
        <div className="mb-3 flex items-center justify-between gap-3">
          <Skeleton className="h-4 w-28 rounded-full" />
          <Skeleton className="h-4 w-20 rounded-full" />
        </div>
        <div className="divide-y divide-line">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3 py-3">
              <Skeleton className="size-10 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton
                  className={cn(
                    "h-4",
                    index % 2 === 0 ? "w-2/5 max-w-48" : "w-1/3 max-w-40",
                  )}
                />
                <Skeleton className="h-3 w-3/5 max-w-64" />
              </div>
              <Skeleton className="h-4 w-20 shrink-0" />
            </div>
          ))}
        </div>
      </PanelSkeleton>
    </Region>
  );
}

export function StatisticsSkeleton() {
  return (
    <Region label="Memuat statistik">
      <PageHeaderSkeleton actions={0} />
      <div className="flex flex-col items-center gap-2">
        <Skeleton className="h-3 w-28 rounded-full" />
        <Skeleton className="h-10 w-full max-w-60 rounded-xl" />
      </div>
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-10 w-24 shrink-0 rounded-full" />
        ))}
      </div>
      <KpiGridSkeleton count={8} />
      <PanelSkeleton>
        <PanelHeadingSkeleton action />
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-24" />
              </div>
              <Skeleton className="h-2.5 w-full rounded-full" />
            </div>
          ))}
        </div>
      </PanelSkeleton>
      <ChartPanelSkeleton height="h-64" />
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartPanelSkeleton variant="donut" />
        <PanelSkeleton>
          <PanelHeadingSkeleton action />
          <HeatmapSkeleton />
        </PanelSkeleton>
      </div>
    </Region>
  );
}

export function WalletsSkeleton() {
  return (
    <Region label="Memuat dompet">
      <PageHeaderSkeleton actions={2} />
      <KpiGridSkeleton count={4} />
      <ListRowsSkeleton rows={5} />
    </Region>
  );
}

export function WalletDetailSkeleton() {
  return (
    <Region label="Memuat detail dompet">
      <PageHeaderSkeleton back actions={3} />
      <KpiGridSkeleton count={4} />
      <ChartPanelSkeleton height="h-64" />
      <PanelSkeleton>
        <PanelHeadingSkeleton action />
        <TableRowsSkeleton rows={6} columns={4} />
      </PanelSkeleton>
    </Region>
  );
}

export function AssetsSkeleton() {
  return (
    <Region label="Memuat aset">
      <PageHeaderSkeleton actions={1} />
      <KpiGridSkeleton count={4} />
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartPanelSkeleton variant="donut" />
        <ChartPanelSkeleton className="lg:col-span-2" height="h-56" />
      </div>
      <ListRowsSkeleton rows={5} />
    </Region>
  );
}

export function InvestmentsSkeleton() {
  return (
    <Region label="Memuat investasi">
      <PageHeaderSkeleton actions={2} />
      <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-6 w-24 rounded-full" />
          <Skeleton className="h-4 w-40 rounded-full" />
          <Skeleton className="h-4 w-32 rounded-full" />
        </div>
      </div>
      <SegmentedSkeleton items={5} />
      <KpiGridSkeleton count={3} className="xl:grid-cols-3" />
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartPanelSkeleton className="lg:col-span-2" height="h-56" />
        <ChartPanelSkeleton variant="donut" />
      </div>
      <PanelSkeleton>
        <PanelHeadingSkeleton action />
        <TableRowsSkeleton rows={5} columns={5} />
      </PanelSkeleton>
    </Region>
  );
}

export function InvestmentDetailSkeleton() {
  return (
    <Region label="Memuat detail saham">
      <PageHeaderSkeleton back actions={3} />
      <KpiGridSkeleton count={3} className="xl:grid-cols-3" />
      <ChartPanelSkeleton height="h-64" />
      <div className="grid gap-4 lg:grid-cols-2">
        <PanelSkeleton>
          <PanelHeadingSkeleton />
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex items-center justify-between gap-3 border-b border-line/60 pb-2 last:border-0">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        </PanelSkeleton>
        <ListRowsSkeleton rows={4} />
      </div>
    </Region>
  );
}

export function SavingGoalsSkeleton() {
  return (
    <Region label="Memuat target tabungan">
      <PageHeaderSkeleton actions={1} />
      <KpiGridSkeleton count={4} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <GoalCardSkeleton key={index} />
        ))}
      </div>
    </Region>
  );
}

export function SavingGoalDetailSkeleton() {
  return (
    <Region label="Memuat detail target">
      <PageHeaderSkeleton back actions={4} />
      <div className="grid gap-4 lg:grid-cols-3">
        <PanelSkeleton className="space-y-4 lg:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <Skeleton className="size-12 shrink-0 rounded-2xl" />
              <div className="space-y-2">
                <Skeleton className="h-3 w-28 rounded-full" />
                <Skeleton className="h-8 w-48 max-w-full" />
              </div>
            </div>
            <Skeleton className="h-8 w-16" />
          </div>
          <Skeleton className="h-3 w-full rounded-full" />
          <div className="flex flex-wrap justify-between gap-3">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-4 w-40" />
          </div>
        </PanelSkeleton>
        <PanelSkeleton>
          <Skeleton className="mb-4 h-5 w-24" />
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex items-center justify-between gap-3 border-b border-line/60 pb-2 last:border-0">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        </PanelSkeleton>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartPanelSkeleton height="h-52" />
        <ListRowsSkeleton rows={4} />
      </div>
    </Region>
  );
}

export function ReportsSkeleton() {
  return (
    <Region label="Memuat laporan">
      <PageHeaderSkeleton actions={0} />
      <PanelSkeleton className="space-y-4">
        <SegmentedSkeleton items={3} />
        <FormFieldsSkeleton fields={2} columns={2} />
      </PanelSkeleton>
      <PanelSkeleton className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-4">
          <div className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-3 w-64" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-6 w-32 rounded-full" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="space-y-2 rounded-2xl border border-line bg-surface-2/40 p-4">
              <Skeleton className="h-3 w-20 rounded-full" />
              <Skeleton className="h-6 w-28 max-w-full" />
              <Skeleton className="h-3 w-24 rounded-full" />
            </div>
          ))}
        </div>
        <AreaChartSkeleton className="h-56" />
      </PanelSkeleton>
    </Region>
  );
}

export function SettingsSkeleton() {
  return (
    <Region label="Memuat pengaturan">
      <PageHeaderSkeleton actions={0} />
      <div className="flex gap-3 overflow-hidden border-b border-line pb-2">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-8 w-20 shrink-0 rounded-full" />
        ))}
      </div>
      <PanelSkeleton className="space-y-5">
        <div className="flex items-center gap-3">
          <Skeleton className="size-14 shrink-0 rounded-full" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-48" />
          </div>
        </div>
        <FormFieldsSkeleton fields={4} columns={2} />
        <div className="flex justify-end">
          <Skeleton className="h-10 w-32 rounded-xl" />
        </div>
      </PanelSkeleton>
    </Region>
  );
}

export function SharedSkeleton() {
  return (
    <Region label="Memuat ruang bersama">
      <PageHeaderSkeleton actions={1} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="card-panel space-y-4 p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Skeleton className="size-10 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
              <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-3 w-28 rounded-full" />
              <Skeleton className="h-7 w-36" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </Region>
  );
}

export function SharedDetailSkeleton() {
  return (
    <Region label="Memuat detail ruang bersama">
      <PageHeaderSkeleton back actions={2} />
      <KpiGridSkeleton count={4} />
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-10 w-24 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartPanelSkeleton variant="donut" />
        <ListRowsSkeleton rows={4} className="lg:col-span-2" />
      </div>
    </Region>
  );
}

export function JoinSkeleton() {
  return (
    <Region label="Memuat undangan" className="mx-auto w-full max-w-md py-6">
      <div className="card-panel space-y-5 p-5 sm:p-6">
        <div className="flex flex-col items-center gap-3">
          <Skeleton className="size-12 rounded-2xl" />
          <Skeleton className="h-6 w-32" />
        </div>
        <div className="space-y-3 rounded-2xl border border-line bg-surface-2/50 p-4">
          <Skeleton className="mx-auto h-5 w-40" />
          <Skeleton className="mx-auto h-3 w-48" />
          <div className="flex justify-center gap-2 pt-1">
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
        </div>
        <Skeleton className="h-11 w-full rounded-xl" />
      </div>
    </Region>
  );
}

export function AuthSkeleton() {
  return (
    <Region label="Memuat halaman autentikasi" className="min-h-screen bg-bg p-0">
      <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
        <div className="hidden p-5 lg:flex">
          <div className="hero-panel flex w-full flex-col justify-between p-10">
            <div className="flex items-center gap-2.5">
              <Skeleton className="size-9 rounded-xl" />
              <Skeleton className="h-6 w-32" />
            </div>
            <div className="space-y-4">
              <Skeleton className="h-3 w-32 rounded-full" />
              <Skeleton className="h-10 w-72 max-w-full" />
              <Skeleton className="h-10 w-56 max-w-full" />
              <div className="space-y-2.5 pt-2">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} className="flex items-center gap-2.5">
                    <Skeleton className="size-5 shrink-0 rounded-full" />
                    <Skeleton className="h-4 w-64 max-w-full" />
                  </div>
                ))}
              </div>
            </div>
            <Skeleton className="h-3 w-48" />
          </div>
        </div>
        <div className="flex flex-col justify-center px-4 py-10 sm:px-8">
          <div className="mx-auto w-full max-w-sm space-y-6">
            <div className="flex items-center gap-2.5 lg:hidden">
              <Skeleton className="size-9 rounded-xl" />
              <Skeleton className="h-6 w-32" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-8 w-40" />
              <Skeleton className="h-4 w-56 max-w-full" />
            </div>
            <div className="space-y-4">
              <FormFieldsSkeleton fields={2} columns={1} />
              <Skeleton className="h-11 w-full rounded-xl" />
            </div>
            <Skeleton className="mx-auto h-4 w-44" />
          </div>
        </div>
      </div>
    </Region>
  );
}

export function OnboardingSkeleton() {
  return (
    <Region label="Memuat onboarding" className="flex min-h-screen items-center justify-center bg-bg p-6">
      <div className="w-full max-w-lg space-y-4">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28 rounded-full" />
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-1.5 flex-1 rounded-full" />
          <Skeleton className="h-1.5 flex-1 rounded-full" />
          <Skeleton className="h-1.5 flex-1 rounded-full" />
        </div>
        <div className="card-panel space-y-4 p-5 sm:p-6">
          <FormFieldsSkeleton fields={2} columns={1} />
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>
      </div>
    </Region>
  );
}

export function LandingSkeleton() {
  return (
    <Region label="Memuat beranda" className="min-h-screen bg-bg p-0">
      <div className="sticky top-0 z-40 border-b border-line/70 bg-bg/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Skeleton className="size-9 rounded-xl" />
            <Skeleton className="h-6 w-32" />
          </div>
          <div className="hidden items-center gap-5 md:flex">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-4 w-16 rounded-full" />
            ))}
          </div>
          <Skeleton className="h-10 w-28 rounded-xl" />
        </div>
      </div>
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-12 sm:px-6 sm:py-16">
        <div className="mx-auto max-w-2xl space-y-4 text-center">
          <Skeleton className="mx-auto h-6 w-40 rounded-full" />
          <Skeleton className="mx-auto h-12 w-full max-w-xl" />
          <Skeleton className="mx-auto h-12 w-3/4 max-w-md" />
          <Skeleton className="mx-auto h-4 w-full max-w-lg" />
          <div className="flex justify-center gap-3 pt-2">
            <Skeleton className="h-11 w-36 rounded-xl" />
            <Skeleton className="h-11 w-36 rounded-xl" />
          </div>
        </div>
        <div className="hero-panel space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-3 w-28 rounded-full" />
              <Skeleton className="h-8 w-44" />
            </div>
            <Skeleton className="h-9 w-32 rounded-xl" />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="space-y-3 rounded-2xl border border-line/60 bg-surface-2/30 p-4">
                <Skeleton className="h-3 w-20 rounded-full" />
                <Skeleton className="h-6 w-28 max-w-full" />
                <Skeleton className="h-16 w-full rounded-lg" />
              </div>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="card-panel space-y-3 p-5">
              <Skeleton className="size-10 rounded-xl" />
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          ))}
        </div>
      </div>
    </Region>
  );
}
