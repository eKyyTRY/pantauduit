import test from "node:test";
import assert from "node:assert/strict";
import {
  bucketTrend,
  buildActivityDays,
  buildMonthlyRows,
  buildYearlyRows,
  getComparisonBreakdown,
  getRangeAlerts,
  resolveAnalyticsRange,
  type AnalyticsRange,
} from "../src/lib/analytics";
import { getRangeSummary } from "../src/lib/finance";
import type { CategoryBreakdownItem } from "../src/lib/types";
import { addTx, makeStore } from "./helpers";

test("resolveAnalyticsRange: bulan berjalan memakai irisan hari yang setara", () => {
  const result = resolveAnalyticsRange("this_month", undefined, "2026-03-15");
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.range.start, "2026-03-01");
  assert.equal(result.range.end, "2026-03-15");
  assert.equal(result.range.prevStart, "2026-02-01");
  assert.equal(result.range.prevEnd, "2026-02-15");
  assert.equal(result.range.span_days, 15);
});

test("resolveAnalyticsRange: akhir bulan panjang dibatasi akhir bulan sebelumnya", () => {
  const result = resolveAnalyticsRange("this_month", undefined, "2026-03-31");
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.range.prevStart, "2026-02-01");
  assert.equal(result.range.prevEnd, "2026-02-28");
});

test("resolveAnalyticsRange: bulan lalu, tahun ini, dan kustom", () => {
  const lastMonth = resolveAnalyticsRange("last_month", undefined, "2026-01-10");
  assert.equal(lastMonth.ok, true);
  if (lastMonth.ok) {
    assert.equal(lastMonth.range.start, "2025-12-01");
    assert.equal(lastMonth.range.end, "2025-12-31");
    assert.equal(lastMonth.range.prevStart, "2025-11-01");
    assert.equal(lastMonth.range.prevEnd, "2025-11-30");
  }

  const thisYear = resolveAnalyticsRange("this_year", undefined, "2026-03-15");
  assert.equal(thisYear.ok, true);
  if (thisYear.ok) {
    assert.equal(thisYear.range.start, "2026-01-01");
    assert.equal(thisYear.range.prevStart, "2025-10-19");
    assert.equal(thisYear.range.prevEnd, "2025-12-31");
  }

  const custom = resolveAnalyticsRange("custom", { start: "2026-03-10", end: "2026-03-19" }, "2026-03-20");
  assert.equal(custom.ok, true);
  if (custom.ok) {
    assert.equal(custom.range.span_days, 10);
    assert.equal(custom.range.prevStart, "2026-02-28");
    assert.equal(custom.range.prevEnd, "2026-03-09");
  }
});

test("resolveAnalyticsRange: validasi rentang kustom", () => {
  assert.equal(resolveAnalyticsRange("custom", { start: "", end: "" }, "2026-03-20").ok, false);
  assert.equal(resolveAnalyticsRange("custom", { start: "2026-03-20", end: "2026-03-10" }, "2026-03-20").ok, false);
  assert.equal(resolveAnalyticsRange("custom", { start: "2026-03-01", end: "2026-03-21" }, "2026-03-20").ok, false);
  assert.equal(resolveAnalyticsRange("custom", { start: "2020-01-01", end: "2026-03-20" }, "2026-03-20").ok, false);
});

test("bucketTrend: granularitas dan total sama dengan ringkasan rentang", () => {
  const store = makeStore();
  addTx(store, { type: "income", amount: 1_000_000, wallet_id: "w-bank", occurred_at: "2026-03-05T12:00:00+07:00" });
  addTx(store, { type: "expense", amount: 400_000, wallet_id: "w-bank", occurred_at: "2026-03-06T12:00:00+07:00" });
  addTx(store, { type: "transfer", amount: 100_000, wallet_id: "w-bank", to_wallet_id: "w-cash", occurred_at: "2026-03-07T12:00:00+07:00" });

  const daily = bucketTrend(store, "2026-03-01", "2026-03-10");
  assert.equal(daily.granularity, "daily");
  assert.equal(daily.points.length, 10);
  assert.equal(daily.points.reduce((sum, p) => sum + p.income, 0), 1_000_000);
  assert.equal(daily.points.reduce((sum, p) => sum + p.expense, 0), 400_000);

  const weekly = bucketTrend(store, "2026-01-01", "2026-03-01");
  assert.equal(weekly.granularity, "weekly");
  const monthly = bucketTrend(store, "2026-01-01", "2026-07-31");
  assert.equal(monthly.granularity, "monthly");
  assert.equal(monthly.points.length, 7);
  assert.equal(monthly.points.reduce((sum, p) => sum + p.income, 0), 1_000_000);

  const summary = getRangeSummary(store, "2026-03-01", "2026-03-10");
  assert.equal(summary.income, 1_000_000);
  assert.equal(summary.expense, 400_000);
});

test("buildActivityDays dan buildMonthlyRows", () => {
  const store = makeStore();
  addTx(store, { type: "expense", amount: 100_000, wallet_id: "w-bank", occurred_at: "2026-03-05T12:00:00+07:00" });
  addTx(store, { type: "expense", amount: 50_000, wallet_id: "w-bank", occurred_at: "2026-03-05T15:00:00+07:00" });
  const days = buildActivityDays(store, "2026-03-01", "2026-03-10");
  assert.equal(days.length, 10);
  const day = days.find((item) => item.date === "2026-03-05");
  assert.equal(day?.expense, 150_000);
  assert.equal(day?.count, 2);

  const rows = buildMonthlyRows(store, "2026-03-01", "2026-03-31");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].expense, 150_000);
  assert.equal(rows[0].saving_rate, null);
  const yearly = buildYearlyRows(rows);
  assert.equal(yearly.length, 1);
  assert.equal(yearly[0].expense, 150_000);
  assert.equal(yearly[0].months, 1);
});

test("getRangeAlerts: overspending, lonjakan kategori, dan penurunan saving rate", () => {
  const resolved = resolveAnalyticsRange("this_month", undefined, "2026-03-15");
  assert.equal(resolved.ok, true);
  if (!resolved.ok) return;
  const range: AnalyticsRange = resolved.range;
  const item = (
    id: string,
    amount: number,
    previous: number,
    delta: number | null,
  ): CategoryBreakdownItem => ({
    category_id: id,
    name: id,
    color: "#F59E0B",
    amount,
    pct: 0,
    previous_amount: previous,
    delta_pct: delta,
    is_archived: false,
  });
  const breakdown = [
    item("baru", 250_000, 0, null),
    item("kecil", 250_000, 100_000, 150),
    item("spike", 350_000, 100_000, 250),
  ];
  const alerts = getRangeAlerts(
    range,
    { start: range.start, end: range.end, income: 500_000, expense: 600_000, net: -100_000, saving_rate: -20, transaction_count: 3 },
    { start: range.prevStart, end: range.prevEnd, income: 1_000_000, expense: 500_000, net: 500_000, saving_rate: 50, transaction_count: 3 },
    breakdown,
  );
  const ids = alerts.map((alert) => alert.id);
  assert.ok(ids.includes("range-overspending"));
  assert.ok(ids.includes("range-spike-baru"));
  assert.ok(ids.includes("range-spike-spike"));
  assert.ok(!ids.includes("range-spike-kecil"));
  assert.ok(ids.includes("range-saving-rate"));
});

test("getComparisonBreakdown membandingkan periode setara", () => {
  const store = makeStore();
  addTx(store, { type: "expense", amount: 300_000, wallet_id: "w-bank", occurred_at: "2026-03-05T12:00:00+07:00" });
  addTx(store, { type: "expense", amount: 200_000, wallet_id: "w-bank", occurred_at: "2026-02-05T12:00:00+07:00" });
  const resolved = resolveAnalyticsRange("this_month", undefined, "2026-03-15");
  assert.equal(resolved.ok, true);
  if (!resolved.ok) return;
  const breakdown = getComparisonBreakdown(store, resolved.range, "expense");
  assert.equal(breakdown.length, 1);
  assert.equal(breakdown[0].amount, 300_000);
  assert.equal(breakdown[0].previous_amount, 200_000);
  assert.equal(breakdown[0].delta_pct, 50);
});
