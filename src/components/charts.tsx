"use client";

import { useState, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartColumn, Table2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDateShort } from "@/lib/format";
import type { CashflowPoint } from "@/lib/types";
import { useMoney } from "./money";

interface TooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  valueFormatter?: (value: number, name?: string) => string;
  labelFormatter?: (label: string | number) => string;
}

function ChartTooltip({ active, payload, label, valueFormatter, labelFormatter }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs shadow-xl">
      <p className="mb-1 font-medium text-ink">
        {labelFormatter && label !== undefined ? labelFormatter(label) : String(label ?? "")}
      </p>
      <div className="space-y-1">
        {payload.map((entry, index) => (
          <p key={index} className="flex items-center gap-2 text-muted-foreground">
            <span
              className="inline-block size-2 shrink-0 rounded-full"
              style={{ backgroundColor: entry.color ?? CHART.primary }}
              aria-hidden="true"
            />
            <span>{String(entry.name ?? "")}</span>
            <span className="tabular ml-auto pl-3 font-medium text-ink">
              {valueFormatter
                ? valueFormatter(Number(entry.value ?? 0), String(entry.name ?? ""))
                : String(entry.value ?? "")}
            </span>
          </p>
        ))}
      </div>
    </div>
  );
}

export function ChartCard({
  id,
  title,
  description,
  summary,
  children,
  table,
  actions,
  className,
}: {
  id?: string;
  title: string;
  description?: string;
  summary?: string;
  children: ReactNode;
  table?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <section id={id} className={cn("card-panel min-w-0 p-4 sm:p-5", className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h2 className="text-base font-bold leading-snug tracking-tight text-ink">{title}</h2>
          {description ? <p className="sr-only">{description}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          {table ? (
            <div
              className="inline-flex rounded-full border border-line bg-surface-2/60 p-1"
              role="group"
              aria-label="Pilih tampilan grafik atau tabel"
            >
              <button
                type="button"
                aria-pressed={view === "chart"}
                onClick={() => setView("chart")}
                className={cn(
                  "inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors sm:h-8 sm:px-3",
                  view === "chart" ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground hover:text-ink",
                )}
              >
                <ChartColumn className="size-3.5" aria-hidden="true" />
                Grafik
              </button>
              <button
                type="button"
                aria-pressed={view === "table"}
                onClick={() => setView("table")}
                className={cn(
                  "inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors sm:h-8 sm:px-3",
                  view === "table" ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground hover:text-ink",
                )}
              >
                <Table2 className="size-3.5" aria-hidden="true" />
                Tabel
              </button>
            </div>
          ) : null}
        </div>
      </div>
      {summary ? <p className="sr-only">{summary}</p> : null}
      {view === "chart" ? children : <div className="overflow-x-auto">{table}</div>}
    </section>
  );
}

/**
 * Warna chart memakai literal hex, bukan `var(--token)`.
 * Recharts menuliskan `stroke` dan `fill` sebagai presentational attribute SVG, dan
 * `var(--token)` tidak di-resolve di sana sehingga garis, batang, dan label sumbu
 * berakhir tidak terlihat. Nilai ini disinkronkan dengan token di `globals.css`.
 */
const CHART = {
  primary: "#22c58b",
  danger: "#f26b6b",
  brandBlue: "#4a9ff5",
  line: "#273646",
  surface: "#16202b",
  surface2: "#1e2b39",
  muted: "#8ea1b6",
} as const;

const AXIS_TICK = { fill: CHART.muted, fontSize: 12 };

export interface NetWorthPoint {
  date: string;
  net_worth: number;
  wallets_total: number;
  assets_total: number;
  investments_total: number;
}

export function NetWorthChart({ data, height = 260 }: { data: NetWorthPoint[]; height?: number }) {
  const { format, axis } = useMoney();
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={CHART.line} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(value: string) => formatDateShort(value)}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: CHART.line }}
            minTickGap={32}
          />
          <YAxis
            tickFormatter={(value: number) => axis(value)}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={88}
            domain={[(min: number) => Math.round(min * 0.99), (max: number) => Math.round(max * 1.01)]}
          />
          <Tooltip
            content={(props) => (
              <ChartTooltip
                {...(props as unknown as ChartTooltipProps)}
                labelFormatter={(value) => formatDateShort(String(value))}
                valueFormatter={(value) => format(value)}
              />
            )}
          />
          <Area
            type="monotone"
            dataKey="net_worth"
            name="Kekayaan bersih"
            stroke={CHART.primary}
            strokeWidth={2}
            fill={CHART.primary}
            fillOpacity={0.14}
            dot={false}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CashflowChart({ data, height = 260 }: { data: CashflowPoint[]; height?: number }) {
  const { format, axis } = useMoney();
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="cashflow-income" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CHART.primary} stopOpacity={0.35} />
              <stop offset="100%" stopColor={CHART.primary} stopOpacity={0} />
            </linearGradient>
            <linearGradient id="cashflow-expense" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CHART.danger} stopOpacity={0.3} />
              <stop offset="100%" stopColor={CHART.danger} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={CHART.line} vertical={false} />
          <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.line }} />
          <YAxis tickFormatter={(value: number) => axis(value)} tick={AXIS_TICK} tickLine={false} axisLine={false} width={88} />
          <Tooltip
            cursor={{ stroke: CHART.line }}
            content={(props) => (
              <ChartTooltip {...(props as unknown as ChartTooltipProps)} valueFormatter={(value) => format(value)} />
            )}
          />
          <Area
            type="monotone"
            dataKey="income"
            name="Pemasukan"
            stroke={CHART.primary}
            strokeWidth={2}
            fill="url(#cashflow-income)"
            dot={false}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="expense"
            name="Pengeluaran"
            stroke={CHART.danger}
            strokeWidth={2}
            fill="url(#cashflow-expense)"
            dot={false}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface DonutDatum {
  name: string;
  value: number;
  color: string;
}

export function DonutChart({ data, height = 230 }: { data: DonutDatum[]; height?: number }) {
  const { format } = useMoney();
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Tooltip
            content={(props) => (
              <ChartTooltip {...(props as unknown as ChartTooltipProps)} valueFormatter={(value) => format(value)} />
            )}
          />
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="58%"
            outerRadius="86%"
            paddingAngle={2}
            stroke={CHART.surface}
            strokeWidth={2}
            isAnimationActive={false}
          >
            {data.map((entry, index) => (
              <Cell key={`${entry.name}-${index}`} fill={entry.color} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface PerformancePoint {
  date: string;
  market_value: number;
  cost_basis: number;
}

export function PortfolioPerformanceChart({ data, height = 260 }: { data: PerformancePoint[]; height?: number }) {
  const { format, axis } = useMoney();
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={CHART.line} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(value: string) => formatDateShort(value)}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: CHART.line }}
            minTickGap={32}
          />
          <YAxis
            tickFormatter={(value: number) => axis(value)}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={88}
            domain={[(min: number) => Math.round(min * 0.99), (max: number) => Math.round(max * 1.01)]}
          />
          <Tooltip
            content={(props) => (
              <ChartTooltip
                {...(props as unknown as ChartTooltipProps)}
                labelFormatter={(value) => formatDateShort(String(value))}
                valueFormatter={(value) => format(value)}
              />
            )}
          />
          <Area
            type="monotone"
            dataKey="market_value"
            name="Nilai pasar"
            stroke={CHART.primary}
            strokeWidth={2}
            fill={CHART.primary}
            fillOpacity={0.14}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="cost_basis"
            name="Biaya perolehan"
            stroke={CHART.muted}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface PricePoint {
  date: string;
  close: number;
}

export function PriceHistoryChart({ data, height = 260 }: { data: PricePoint[]; height?: number }) {
  const { format, axis } = useMoney();
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={CHART.line} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(value: string) => formatDateShort(value)}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: CHART.line }}
            minTickGap={32}
          />
          <YAxis tickFormatter={(value: number) => axis(value)} tick={AXIS_TICK} tickLine={false} axisLine={false} width={88} domain={["auto", "auto"]} />
          <Tooltip
            content={(props) => (
              <ChartTooltip
                {...(props as unknown as ChartTooltipProps)}
                labelFormatter={(value) => formatDateShort(String(value))}
                valueFormatter={(value) => format(value)}
              />
            )}
          />
          <Area
            type="monotone"
            dataKey="close"
            name="Harga penutupan"
            stroke={CHART.brandBlue}
            strokeWidth={2}
            fill={CHART.brandBlue}
            fillOpacity={0.12}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function WalletBalanceChart({
  data,
  color = CHART.primary,
  height = 220,
}: {
  data: Array<{ date: string; balance: number }>;
  color?: string;
  height?: number;
}) {
  const { format, axis } = useMoney();
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={CHART.line} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(value: string) => formatDateShort(value)}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: CHART.line }}
            minTickGap={32}
          />
          <YAxis
            tickFormatter={(value: number) => axis(value)}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={88}
            domain={[(min: number) => Math.round(min * 0.99), (max: number) => Math.round(max * 1.01)]}
          />
          <Tooltip
            content={(props) => (
              <ChartTooltip
                {...(props as unknown as ChartTooltipProps)}
                labelFormatter={(value) => formatDateShort(String(value))}
                valueFormatter={(value) => format(value)}
              />
            )}
          />
          <Area
            type="monotone"
            dataKey="balance"
            name="Saldo"
            stroke={color}
            strokeWidth={2}
            fill={color}
            fillOpacity={0.12}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
