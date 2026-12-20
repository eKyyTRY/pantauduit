"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Info, TriangleAlert } from "lucide-react";
import { PageHeader, Field, SegmentedControl, StatusBadge, IconBadge } from "@/components/controls";
import { KpiCard } from "@/components/kpi-card";
import { Money, useMoney } from "@/components/money";
import { CashflowChart, ChartCard, type DonutDatum } from "@/components/charts";
import { DonutChart } from "@/components/charts";
import { DynamicIcon } from "@/components/icons";
import { EmptyState, PageSkeleton } from "@/components/states";
import { useStore } from "@/lib/store";
import {
  D,
  getMonthlySummary,
  getRangeSummary,
  roundMoney,
  roundPct,
} from "@/lib/finance";
import {
  buildActivityDays,
  buildMonthlyRows,
  buildYearlyRows,
  bucketTrend,
  getComparisonBreakdown,
  getRangeAlerts,
  resolveAnalyticsRange,
  type ActivityDay,
  type RangePreset,
} from "@/lib/analytics";
import {
  datePart,
  formatDateID,
  formatMonthShort,
  formatMonthYear,
  formatPercent,
  shiftYearMonth,
  todayISO,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CashflowPoint } from "@/lib/types";

const PRESET_OPTIONS: Array<{ value: RangePreset; label: string }> = [
  { value: "this_month", label: "Bulan ini" },
  { value: "last_month", label: "Bulan lalu" },
  { value: "3m", label: "3 bulan terakhir" },
  { value: "6m", label: "6 bulan terakhir" },
  { value: "12m", label: "12 bulan terakhir" },
  { value: "this_year", label: "Tahun ini" },
  { value: "custom", label: "Rentang kustom" },
];

function weekdayIndex(date: string): number {
  const day = new Date(`${date}T00:00:00`).getDay();
  return (day + 6) % 7;
}

function buildWeeks(days: ActivityDay[]): Array<Array<ActivityDay | null>> {
  const weeks: Array<Array<ActivityDay | null>> = [];
  if (days.length === 0) return weeks;
  let current: Array<ActivityDay | null> = new Array(7).fill(null);
  let cursor = weekdayIndex(days[0].date);
  for (const day of days) {
    if (cursor === 0 && current.some((cell) => cell !== null)) {
      weeks.push(current);
      current = new Array(7).fill(null);
    }
    current[cursor] = day;
    cursor += 1;
    if (cursor === 7) cursor = 0;
  }
  if (current.some((cell) => cell !== null)) weeks.push(current);
  return weeks;
}

function deltaLabel(
  deltaPct: number | null,
  current: number,
  previous: number,
): { text: string; tone: "up" | "down" | "flat" | "new" } {
  if (previous === 0 && current > 0) return { text: "baru", tone: "new" };
  if (deltaPct === null) return { text: "—", tone: "flat" };
  if (deltaPct > 0) return { text: `+${formatPercent(deltaPct)}`, tone: "up" };
  if (deltaPct < 0) return { text: `−${formatPercent(Math.abs(deltaPct))}`, tone: "down" };
  return { text: formatPercent(0), tone: "flat" };
}

export default function StatisticsPage() {
  const { store, ready } = useStore();
  const { format } = useMoney();
  const today = todayISO();

  const [preset, setPreset] = useState<RangePreset>("this_month");
  const [customStart, setCustomStart] = useState(`${today.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState(today);
  const [categoryType, setCategoryType] = useState<"expense" | "income">("expense");
  const [heatMetric, setHeatMetric] = useState<"expense" | "income">("expense");

  const resolved = useMemo(
    () => resolveAnalyticsRange(preset, { start: customStart, end: customEnd }, today),
    [preset, customStart, customEnd, today],
  );

  const data = useMemo(() => {
    if (!resolved.ok) return null;
    const range = resolved.range;
    const current = getRangeSummary(store, range.start, range.end);
    const previous = getRangeSummary(store, range.prevStart, range.prevEnd);
    const monthly = buildMonthlyRows(store, range.start, range.end);
    const monthsCount = Math.max(monthly.length, 1);
    const yearly = buildYearlyRows(monthly);
    const trend = bucketTrend(store, range.start, range.end);
    const breakdown = getComparisonBreakdown(store, range, categoryType);
    const alerts = getRangeAlerts(range, current, previous, getComparisonBreakdown(store, range, "expense"));
    const days = buildActivityDays(store, range.start, range.end);
    const avgIncome = roundMoney(D(current.income).div(monthsCount));
    const avgExpense = roundMoney(D(current.expense).div(monthsCount));
    const avgTransaction =
      current.transaction_count > 0
        ? roundMoney(D(current.income).plus(current.expense).div(current.transaction_count))
        : 0;
    const endYM = { year: Number(range.end.slice(0, 4)), month: Number(range.end.slice(5, 7)) };
    const monthSeries: CashflowPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const ym = shiftYearMonth(endYM.year, endYM.month, -i);
      const summary = getMonthlySummary(store, ym.year, ym.month);
      monthSeries.push({
        key: `${ym.year}-${String(ym.month).padStart(2, "0")}`,
        label: formatMonthShort(ym.year, ym.month),
        income: summary.income,
        expense: summary.expense,
        net: summary.net,
      });
    }
    const incomeDelta =
      previous.income > 0 ? roundPct(D(current.income).minus(previous.income).div(previous.income).mul(100)) : null;
    const expenseDelta =
      previous.expense > 0
        ? roundPct(D(current.expense).minus(previous.expense).div(previous.expense).mul(100))
        : null;
    const savingDelta =
      current.saving_rate !== null && previous.saving_rate !== null
        ? roundPct(D(current.saving_rate).minus(previous.saving_rate))
        : null;
    return {
      range,
      current,
      previous,
      monthly,
      yearly,
      trend,
      breakdown,
      alerts,
      days,
      avgIncome,
      avgExpense,
      avgTransaction,
      monthSeries,
      incomeDelta,
      expenseDelta,
      savingDelta,
      monthsCount,
    };
  }, [resolved, store, categoryType]);

  if (!ready) return <PageSkeleton />;

  const filterBar = (
    <div className="card-panel space-y-4 p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Periode analisis" htmlFor="stats-preset" className="sm:col-span-2 lg:col-span-1">
          <select
            id="stats-preset"
            className="field-base h-10"
            value={preset}
            onChange={(event) => setPreset(event.target.value as RangePreset)}
          >
            {PRESET_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
        {preset === "custom" ? (
          <>
            <Field label="Tanggal mulai" htmlFor="stats-start">
              <input
                id="stats-start"
                type="date"
                className="field-base h-10"
                value={customStart}
                max={today}
                onChange={(event) => setCustomStart(event.target.value)}
              />
            </Field>
            <Field label="Tanggal akhir" htmlFor="stats-end">
              <input
                id="stats-end"
                type="date"
                className="field-base h-10"
                value={customEnd}
                max={today}
                onChange={(event) => setCustomEnd(event.target.value)}
              />
            </Field>
          </>
        ) : null}
      </div>
      {resolved.ok ? (
        <p className="text-xs text-muted-foreground">
          Periode aktif: <span className="font-medium text-ink">{resolved.range.label}</span> · Pembanding:{" "}
          <span className="font-medium text-ink">{resolved.range.prevLabel}</span>
        </p>
      ) : (
        <p role="alert" className="text-xs text-danger">
          {resolved.error}
        </p>
      )}
    </div>
  );

  const header = (
    <PageHeader
      title="Statistik"
      description="Analisis kebiasaan keuangan dari riwayat transaksi. Transfer antardompet tidak dihitung sebagai pemasukan atau pengeluaran."
    />
  );

  if (!resolved.ok || !data) {
    return (
      <div className="space-y-6">
        {header}
        {filterBar}
      </div>
    );
  }

  const { range, current, previous, monthly, yearly, trend, breakdown, alerts, days } = data;
  const granularityLabel =
    trend.granularity === "daily" ? "harian" : trend.granularity === "weekly" ? "mingguan" : "bulanan";
  const isIncome = categoryType === "income";
  const hasData = current.transaction_count > 0;

  const donutItems = breakdown.slice(0, 5).map((item) => ({
    name: item.name,
    value: item.amount,
    color: item.color,
  }));
  const restTotal = breakdown.slice(5).reduce((sum, item) => sum.plus(D(item.amount)), D(0));
  const donutData: DonutDatum[] =
    restTotal.gt(0) && donutItems.length > 0
      ? [...donutItems, { name: "Lainnya", value: restTotal.toNumber(), color: "#64748B" }]
      : donutItems;
  const categoryTotal = breakdown.reduce((sum, item) => sum.plus(D(item.amount)), D(0)).toNumber();
  const topCategory = breakdown[0] ?? null;

  const maxHeat = days.reduce(
    (max, day) => Math.max(max, heatMetric === "expense" ? day.expense : day.income),
    0,
  );
  const weeks = buildWeeks(days);
  const topDays = [...days]
    .filter((day) => day.count > 0)
    .sort((a, b) => (heatMetric === "expense" ? b.expense - a.expense : b.income - a.income))
    .slice(0, 12);
  const heatClipped = range.span_days > 371;

  const heatCellClass = (day: ActivityDay | null): string => {
    if (!day) return "bg-transparent";
    const value = heatMetric === "expense" ? day.expense : day.income;
    if (value <= 0 || maxHeat <= 0) return "bg-surface-2";
    const ratio = value / maxHeat;
    if (ratio <= 0.25) return "bg-primary/20";
    if (ratio <= 0.5) return "bg-primary/40";
    if (ratio <= 0.75) return "bg-primary/65";
    return "bg-primary/90";
  };

  return (
    <div className="space-y-6">
      {header}
      {filterBar}

      {!hasData ? (
        <EmptyState
          title="Belum ada transaksi pada periode ini"
          description={`Tidak ada pemasukan atau pengeluaran yang tercatat antara ${formatDateID(range.start)} dan ${formatDateID(range.end)}. Pilih periode lain atau catat transaksi baru.`}
          className="py-14"
        />
      ) : (
        <>
          <section aria-label="Ringkasan periode" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Total Pemasukan"
              value={<Money value={current.income} />}
              delta={{ value: data.incomeDelta, label: `vs ${range.prevLabel}` }}
              sublabel={`${formatDateID(range.start)} – ${formatDateID(range.end)}`}
            />
            <KpiCard
              label="Total Pengeluaran"
              value={<Money value={current.expense} />}
              delta={{ value: data.expenseDelta, label: `vs ${range.prevLabel}`, goodWhenUp: false }}
              sublabel={`Pembanding: ${format(previous.expense)}`}
            />
            <KpiCard
              label="Arus Kas Bersih"
              value={<Money value={current.net} signed />}
              sublabel={
                <span className="tabular">
                  Saving rate{" "}
                  {current.saving_rate === null ? "N/A" : formatPercent(current.saving_rate)}
                  {data.savingDelta !== null ? (
                    <span
                      className={cn(
                        "ml-1 font-medium",
                        data.savingDelta >= 0 ? "text-primary" : "text-danger",
                      )}
                    >
                      ({data.savingDelta >= 0 ? "+" : "−"}
                      {formatPercent(Math.abs(data.savingDelta))} poin)
                    </span>
                  ) : null}
                </span>
              }
            />
            <KpiCard
              label="Jumlah Transaksi"
              value={<span className="tabular">{current.transaction_count.toLocaleString("id-ID")}</span>}
              sublabel={
                <span className="tabular">
                  Rata-rata nilai transaksi {format(data.avgTransaction)}
                </span>
              }
            />
            <KpiCard
              label="Rata-rata Pemasukan / Bulan"
              value={<Money value={data.avgIncome} />}
              sublabel={`Dibagi ${data.monthsCount} bulan kalender dalam periode`}
            />
            <KpiCard
              label="Rata-rata Pengeluaran / Bulan"
              value={<Money value={data.avgExpense} />}
              sublabel={`Dibagi ${data.monthsCount} bulan kalender dalam periode`}
            />
            <KpiCard
              label="Saving Rate"
              value={
                <span className="tabular">
                  {current.saving_rate === null ? "N/A" : formatPercent(current.saving_rate)}
                </span>
              }
              sublabel={
                current.saving_rate === null
                  ? "Belum ada pemasukan pada periode ini"
                  : "(Pemasukan − Pengeluaran) ÷ Pemasukan × 100%"
              }
            />
            <KpiCard
              label="Pembanding Periode Sebelumnya"
              value={<Money value={previous.expense} />}
              sublabel={`Pengeluaran ${range.prevLabel}`}
            />
          </section>

          <ChartCard
            title={`Bagaimana tren pemasukan dan pengeluaran (${granularityLabel})?`}
            description={`${range.label}. Batang hijau pemasukan, batang merah pengeluaran.`}
            summary={`Tren ${granularityLabel} dengan ${trend.points.length} titik data. Total pemasukan ${format(current.income)}, total pengeluaran ${format(current.expense)}.`}
            table={
              <table className="w-full min-w-[420px] text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr className="border-b border-line">
                    <th className="py-2 pr-3 font-medium">Tanggal / bucket</th>
                    <th className="py-2 pr-3 text-right font-medium">Pemasukan</th>
                    <th className="py-2 pr-3 text-right font-medium">Pengeluaran</th>
                    <th className="py-2 text-right font-medium">Arus kas</th>
                  </tr>
                </thead>
                <tbody>
                  {trend.points.map((point) => (
                    <tr key={point.key} className="border-b border-line/60">
                      <td className="py-2 pr-3 text-muted-foreground">{point.label}</td>
                      <td className="py-2 pr-3 text-right">
                        <Money value={point.income} />
                      </td>
                      <td className="py-2 pr-3 text-right">
                        <Money value={point.expense} />
                      </td>
                      <td className={cn("py-2 text-right", point.net >= 0 ? "text-primary" : "text-danger")}>
                        <Money value={point.net} signed />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            }
          >
            <CashflowChart data={trend.points} />
          </ChartCard>

          <div className="grid gap-4 lg:grid-cols-3">
            <section className="card-panel min-w-0 p-5 lg:col-span-2">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-ink">
                    {isIncome ? "Dari mana pemasukan berasal?" : "Ke mana pengeluaran pergi?"}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {topCategory ? (
                      <>
                        Terbesar: <span className="font-medium text-ink">{topCategory.name}</span> (
                        {formatPercent(topCategory.pct)} dari total) · {range.label}
                      </>
                    ) : (
                      range.label
                    )}
                  </p>
                </div>
                <SegmentedControl
                  ariaLabel="Jenis kategori"
                  value={categoryType}
                  onChange={setCategoryType}
                  options={[
                    { value: "expense", label: "Pengeluaran" },
                    { value: "income", label: "Pemasukan" },
                  ]}
                />
              </div>
              {breakdown.length === 0 ? (
                <EmptyState
                  title={isIncome ? "Belum ada pemasukan berkategori" : "Belum ada pengeluaran berkategori"}
                  description="Catat transaksi pada periode ini agar rincian kategori muncul."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="text-xs text-muted-foreground">
                      <tr className="border-b border-line">
                        <th className="py-2 pr-3 font-medium">Kategori</th>
                        <th className="py-2 pr-3 text-right font-medium">Nominal</th>
                        <th className="py-2 pr-3 text-right font-medium">Porsi</th>
                        <th className="py-2 pr-3 text-right font-medium">Periode sebelumnya</th>
                        <th className="py-2 text-right font-medium">Perubahan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {breakdown.map((item) => {
                        const delta = deltaLabel(item.delta_pct, item.amount, item.previous_amount);
                        const category = store.categories.find((cat) => cat.id === item.category_id);
                        return (
                          <tr key={item.category_id} className="border-b border-line/60">
                            <td className="py-2.5 pr-3">
                              <Link
                                href={`/transactions?type=${categoryType}&category=${item.category_id}`}
                                className="inline-flex max-w-full items-center gap-2 text-ink hover:text-primary"
                              >
                                <IconBadge
                                  icon={<DynamicIcon name={category?.icon ?? "circle-ellipsis"} className="size-3.5" />}
                                  color={item.color}
                                  className="size-7 rounded-lg"
                                />
                                <span className="truncate font-medium">{item.name}</span>
                                {item.is_archived ? <StatusBadge tone="neutral">Arsip</StatusBadge> : null}
                              </Link>
                            </td>
                            <td className="tabular py-2.5 pr-3 text-right font-medium text-ink">
                              <Money value={item.amount} />
                            </td>
                            <td className="tabular py-2.5 pr-3 text-right text-muted-foreground">
                              {formatPercent(item.pct)}
                            </td>
                            <td className="tabular py-2.5 pr-3 text-right text-muted-foreground">
                              {item.previous_amount > 0 ? <Money value={item.previous_amount} /> : "—"}
                            </td>
                            <td
                              className={cn(
                                "tabular py-2.5 text-right text-xs font-medium",
                                delta.tone === "up"
                                  ? isIncome
                                    ? "text-primary"
                                    : "text-danger"
                                  : delta.tone === "down"
                                    ? isIncome
                                      ? "text-danger"
                                      : "text-primary"
                                    : delta.tone === "new"
                                      ? "text-brand-blue"
                                      : "text-muted-foreground",
                              )}
                            >
                              {delta.text}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Klik nama kategori untuk melihat transaksi terfilter. Perubahan dihitung terhadap periode
                    pembanding dengan panjang setara ({range.prevLabel}).
                  </p>
                </div>
              )}
            </section>

            <ChartCard
              title={isIncome ? "Bagaimana komposisi pemasukan?" : "Bagaimana komposisi pengeluaran?"}
              description={range.label}
              summary={`Total ${format(categoryTotal)} dari ${breakdown.length} kategori.`}
              table={
                <table className="w-full text-left text-xs">
                  <thead className="text-muted-foreground">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-3 font-medium">Kategori</th>
                      <th className="py-2 pr-3 text-right font-medium">Nominal</th>
                      <th className="py-2 text-right font-medium">Porsi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {breakdown.map((item) => (
                      <tr key={item.category_id} className="border-b border-line/60">
                        <td className="py-2 pr-3 text-ink">{item.name}</td>
                        <td className="py-2 pr-3 text-right">
                          <Money value={item.amount} />
                        </td>
                        <td className="tabular py-2 text-right text-muted-foreground">{formatPercent(item.pct)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              }
            >
              {donutData.length === 0 ? (
                <EmptyState title="Belum ada data kategori" description="Pilih periode lain." className="h-[230px]" />
              ) : (
                <>
                  <DonutChart data={donutData} />
                  <ul className="mt-3 space-y-2">
                    {donutData.map((item) => (
                      <li key={item.name} className="flex items-center gap-2 text-xs">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">{item.name}</span>
                        <span className="tabular font-medium text-ink">{format(item.value)}</span>
                        <span className="tabular w-12 text-right text-muted-foreground">
                          {categoryTotal > 0 ? formatPercent((item.value / categoryTotal) * 100) : "0,0%"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title="Bagaimana perbandingan pengeluaran antarbulan?"
              description={`Enam bulan hingga ${formatMonthYear(Number(range.end.slice(0, 4)), Number(range.end.slice(5, 7)))}.`}
              summary={`Perbandingan pemasukan dan pengeluaran bulanan, dengan pengeluaran periode aktif ${format(current.expense)}.`}
              table={
                <table className="w-full min-w-[380px] text-left text-xs">
                  <thead className="text-muted-foreground">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-3 font-medium">Bulan</th>
                      <th className="py-2 pr-3 text-right font-medium">Pemasukan</th>
                      <th className="py-2 text-right font-medium">Pengeluaran</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.monthSeries.map((point) => (
                      <tr key={point.key} className="border-b border-line/60">
                        <td className="py-2 pr-3 text-muted-foreground">{point.label}</td>
                        <td className="py-2 pr-3 text-right">
                          <Money value={point.income} />
                        </td>
                        <td className="py-2 text-right">
                          <Money value={point.expense} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              }
            >
              <CashflowChart data={data.monthSeries} />
            </ChartCard>

            <ChartCard
              title="Pada hari apa pengeluaran paling besar?"
              description={
                heatClipped
                  ? `Menampilkan 371 hari terakhir dari periode. ${range.label}`
                  : `${formatDateID(days[0]?.date ?? range.start)} – ${formatDateID(range.end)}.`
              }
              summary={`Kalender aktivitas ${days.length} hari. Hari paling aktif: ${
                topDays[0]
                  ? `${formatDateID(topDays[0].date)} dengan ${heatMetric === "expense" ? "pengeluaran" : "pemasukan"} ${format(heatMetric === "expense" ? topDays[0].expense : topDays[0].income)}`
                  : "belum ada transaksi"
              }.`}
              actions={
                <SegmentedControl
                  ariaLabel="Metrik kalender aktivitas"
                  value={heatMetric}
                  onChange={setHeatMetric}
                  options={[
                    { value: "expense", label: "Pengeluaran" },
                    { value: "income", label: "Pemasukan" },
                  ]}
                />
              }
              table={
                <table className="w-full min-w-[360px] text-left text-xs">
                  <thead className="text-muted-foreground">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-3 font-medium">Tanggal</th>
                      <th className="py-2 pr-3 text-right font-medium">Pemasukan</th>
                      <th className="py-2 pr-3 text-right font-medium">Pengeluaran</th>
                      <th className="py-2 text-right font-medium">Transaksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topDays.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-muted-foreground">
                          Belum ada transaksi pada periode ini.
                        </td>
                      </tr>
                    ) : (
                      topDays.map((day) => (
                        <tr key={day.date} className="border-b border-line/60">
                          <td className="py-2 pr-3 text-muted-foreground">{formatDateID(day.date)}</td>
                          <td className="py-2 pr-3 text-right">
                            <Money value={day.income} />
                          </td>
                          <td className="py-2 pr-3 text-right">
                            <Money value={day.expense} />
                          </td>
                          <td className="tabular py-2 text-right text-muted-foreground">{day.count}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              }
            >
              <div className="space-y-3">
                <div className="overflow-x-auto pb-1">
                  <div className="flex gap-1" role="img" aria-label={`Kalender aktivitas ${heatMetric === "expense" ? "pengeluaran" : "pemasukan"} harian`}>
                    {weeks.map((week, weekIndex) => (
                      <div key={weekIndex} className="flex flex-col gap-1">
                        {week.map((day, dayIndex) => {
                          if (!day) {
                            return <span key={dayIndex} className="size-3.5 rounded-[3px] bg-transparent" />;
                          }
                          const value = heatMetric === "expense" ? day.expense : day.income;
                          return (
                            <span
                              key={day.date}
                              title={`${formatDateID(day.date)} · Pemasukan ${format(day.income)} · Pengeluaran ${format(day.expense)} · ${day.count} transaksi`}
                              aria-label={`${formatDateID(day.date)}: pemasukan ${format(day.income)}, pengeluaran ${format(day.expense)}`}
                              className={cn("size-3.5 rounded-[3px]", heatCellClass(day))}
                              data-empty={value <= 0 ? "true" : "false"}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span>
                    Intensitas {heatMetric === "expense" ? "pengeluaran" : "pemasukan"} harian. Arahkan kursor ke
                    kotak untuk melihat nominal.
                  </span>
                  <span className="flex shrink-0 items-center gap-1" aria-hidden="true">
                    Sedikit
                    <span className="size-3 rounded-[3px] bg-surface-2" />
                    <span className="size-3 rounded-[3px] bg-primary/20" />
                    <span className="size-3 rounded-[3px] bg-primary/40" />
                    <span className="size-3 rounded-[3px] bg-primary/65" />
                    <span className="size-3 rounded-[3px] bg-primary/90" />
                    Banyak
                  </span>
                </div>
              </div>
            </ChartCard>
          </div>

          <section className="card-panel p-5">
            <div className="mb-4 space-y-1">
              <h2 className="text-base font-semibold text-ink">Peringatan periode ini</h2>
              <p className="text-xs text-muted-foreground">
                Dihitung otomatis: pengeluaran melebihi pemasukan, kenaikan kategori ≥ 40% dan ≥ Rp200.000, atau
                saving rate turun lebih dari 10 poin.
              </p>
            </div>
            {alerts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted-foreground">
                Tidak ada peringatan pada periode ini.
              </p>
            ) : (
              <ul className="space-y-2">
                {alerts.map((alert) => (
                  <li key={alert.id}>
                    <Link
                      href={alert.href}
                      className={cn(
                        "flex items-start gap-3 rounded-xl border p-3 transition-colors",
                        alert.severity === "danger"
                          ? "border-danger/30 bg-danger/10 hover:bg-danger/15"
                          : alert.severity === "warning"
                            ? "border-warning/30 bg-warning/10 hover:bg-warning/15"
                            : "border-brand-blue/30 bg-brand-blue/10 hover:bg-brand-blue/15",
                      )}
                    >
                      {alert.severity === "danger" ? (
                        <TriangleAlert className="size-4 shrink-0 text-danger" aria-hidden="true" />
                      ) : alert.severity === "warning" ? (
                        <TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden="true" />
                      ) : (
                        <Info className="size-4 shrink-0 text-brand-blue" aria-hidden="true" />
                      )}
                      <span className="min-w-0 space-y-0.5">
                        <span className="block text-sm font-medium text-ink">{alert.title}</span>
                        <span className="block text-xs text-muted-foreground">{alert.description}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card-panel p-5">
            <div className="mb-4 space-y-1">
              <h2 className="text-base font-semibold text-ink">Ringkasan bulanan</h2>
              <p className="text-xs text-muted-foreground">
                Pemasukan, pengeluaran, arus kas bersih, dan saving rate per bulan kalender dalam periode.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b border-line">
                    <th className="py-2 pr-3 font-medium">Bulan</th>
                    <th className="py-2 pr-3 text-right font-medium">Pemasukan</th>
                    <th className="py-2 pr-3 text-right font-medium">Pengeluaran</th>
                    <th className="py-2 pr-3 text-right font-medium">Arus kas</th>
                    <th className="py-2 pr-3 text-right font-medium">Saving rate</th>
                    <th className="py-2 text-right font-medium">Transaksi</th>
                  </tr>
                </thead>
                <tbody>
                  {[...monthly].reverse().map((row) => (
                    <tr key={`${row.year}-${row.month}`} className="border-b border-line/60">
                      <td className="py-2.5 pr-3 text-ink">{row.label}</td>
                      <td className="py-2.5 pr-3 text-right">
                        <Money value={row.income} />
                      </td>
                      <td className="py-2.5 pr-3 text-right">
                        <Money value={row.expense} />
                      </td>
                      <td className={cn("py-2.5 pr-3 text-right", row.net >= 0 ? "text-primary" : "text-danger")}>
                        <Money value={row.net} signed />
                      </td>
                      <td className="tabular py-2.5 pr-3 text-right text-muted-foreground">
                        {row.saving_rate === null ? "N/A" : formatPercent(row.saving_rate)}
                      </td>
                      <td className="tabular py-2.5 text-right text-muted-foreground">{row.transaction_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-6 space-y-3">
              <h3 className="text-sm font-semibold text-ink">Ringkasan tahunan</h3>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-3 font-medium">Tahun</th>
                      <th className="py-2 pr-3 text-right font-medium">Pemasukan</th>
                      <th className="py-2 pr-3 text-right font-medium">Pengeluaran</th>
                      <th className="py-2 pr-3 text-right font-medium">Arus kas</th>
                      <th className="py-2 text-right font-medium">Saving rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {yearly.map((row) => (
                      <tr key={row.year} className="border-b border-line/60">
                        <td className="tabular py-2.5 pr-3 text-ink">
                          {row.year}{" "}
                          <span className="text-xs text-muted-foreground">({row.months} bulan)</span>
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <Money value={row.income} />
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <Money value={row.expense} />
                        </td>
                        <td className={cn("py-2.5 pr-3 text-right", row.net >= 0 ? "text-primary" : "text-danger")}>
                          <Money value={row.net} signed />
                        </td>
                        <td className="tabular py-2.5 text-right text-muted-foreground">
                          {row.saving_rate === null ? "N/A" : formatPercent(row.saving_rate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {data.incomeDelta !== null && data.incomeDelta >= 0 ? (
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            ) : (
              <ArrowDownRight className="size-3.5" aria-hidden="true" />
            )}
            Semua angka dihitung dari {current.transaction_count} transaksi pada {formatDateID(range.start)} –{" "}
            {formatDateID(range.end)}. Data per {formatDateID(datePart(today))} (Asia/Jakarta).
          </p>
        </>
      )}
    </div>
  );
}
