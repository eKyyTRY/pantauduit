import test from "node:test";
import assert from "node:assert/strict";
import { addDays, format, parseISO } from "date-fns";
import {
  getGoalProgress,
  getGoalReminders,
  getMonthComparison,
  getNetWorthBreakdown,
  getRangeSummary,
  recalcWalletBalances,
} from "../src/lib/finance";
import { createDemoStore } from "../src/lib/seed";
import { todayISO } from "../src/lib/format";
import { addTx, makeStore, setStockPrice } from "./helpers";

function shiftDays(days: number): string {
  return format(addDays(parseISO(todayISO()), days), "yyyy-MM-dd");
}

test("saldo dompet dari income, expense, dan transfer", () => {
  const store = makeStore();
  addTx(store, { type: "income", amount: 2_000_000, wallet_id: "w-bank" });
  addTx(store, { type: "expense", amount: 750_000, wallet_id: "w-bank" });
  addTx(store, { type: "transfer", amount: 300_000, wallet_id: "w-bank", to_wallet_id: "w-cash" });
  recalcWalletBalances(store);
  const bank = store.wallets.find((w) => w.id === "w-bank");
  const cash = store.wallets.find((w) => w.id === "w-cash");
  assert.equal(bank?.current_balance, 1_000_000 + 2_000_000 - 750_000 - 300_000);
  assert.equal(cash?.current_balance, 500_000 + 300_000);
});

test("penyesuaian saldo dompet ikut dihitung saat rekonsiliasi", () => {
  const store = makeStore();
  addTx(store, { type: "income", amount: 2_000_000, wallet_id: "w-bank" });
  const bank = store.wallets.find((w) => w.id === "w-bank");
  assert.ok(bank);
  bank.balance_adjustment = -500_000;
  recalcWalletBalances(store);
  assert.equal(bank.current_balance, 1_000_000 + 2_000_000 - 500_000);
});

test("transfer tidak dihitung sebagai pemasukan atau pengeluaran", () => {
  const store = makeStore();
  addTx(store, { type: "income", amount: 8_000_000, wallet_id: "w-bank", occurred_at: "2026-01-05T12:00:00+07:00" });
  addTx(store, { type: "expense", amount: 5_000_000, wallet_id: "w-bank", occurred_at: "2026-01-06T12:00:00+07:00" });
  addTx(store, { type: "transfer", amount: 1_000_000, wallet_id: "w-bank", to_wallet_id: "w-cash", occurred_at: "2026-01-07T12:00:00+07:00" });
  const summary = getRangeSummary(store, "2026-01-01", "2026-01-31");
  assert.equal(summary.income, 8_000_000);
  assert.equal(summary.expense, 5_000_000);
  assert.equal(summary.net, 3_000_000);
  assert.equal(summary.saving_rate, 37.5);
  assert.equal(summary.transaction_count, 3);
});

test("saving rate N/A saat pemasukan nol", () => {
  const store = makeStore();
  addTx(store, { type: "expense", amount: 500_000, wallet_id: "w-bank", occurred_at: "2026-01-06T12:00:00+07:00" });
  const summary = getRangeSummary(store, "2026-01-01", "2026-01-31");
  assert.equal(summary.saving_rate, null);
  assert.equal(summary.net, -500_000);
});

test("kekayaan bersih = dompet + aset non-kas + portofolio", () => {
  const store = makeStore();
  store.assets.push({
    id: "asset-1",
    name: "Emas uji",
    category: "gold",
    purchase_date: "2025-01-01",
    purchase_price: 1_500_000,
    quantity: 1,
    unit: "gram",
    current_value: 2_000_000,
    valuation_source: "manual",
    valuation_updated_at: "2026-01-01T00:00:00+07:00",
    notes: "",
    created_at: "2025-01-01T00:00:00+07:00",
  });
  setStockPrice(store, "BBCA", 9750, 9650);
  store.portfolio_transactions.push({
    id: "ptx-1",
    symbol: "BBCA",
    type: "buy",
    lots: 1,
    price_per_share: 9000,
    fee: 0,
    transaction_date: "2025-06-01",
    note: "",
    created_at: "2025-06-01T12:00:00+07:00",
  });
  const breakdown = getNetWorthBreakdown(store);
  assert.equal(breakdown.wallets, 1_500_000);
  assert.equal(breakdown.assets, 2_000_000);
  assert.equal(breakdown.portfolio, 975_000);
  assert.equal(breakdown.total, 4_475_000);
});

test("data contoh sesuai angka PRD", () => {
  const store = createDemoStore();
  const netWorth = getNetWorthBreakdown(store);
  assert.equal(netWorth.wallets, 25_500_000);
  assert.equal(netWorth.assets, 25_700_000);
  assert.equal(netWorth.portfolio, 23_075_000);
  assert.equal(netWorth.total, 74_275_000);
  const summary = getRangeSummary(store, `${todayISO().slice(0, 7)}-01`, todayISO());
  assert.equal(summary.income, 8_000_000);
  assert.equal(summary.expense, 5_000_000);
  assert.equal(summary.net, 3_000_000);
  assert.equal(summary.saving_rate, 37.5);
});

test("pembanding bulanan memakai irisan hari yang setara", () => {
  const store = makeStore();
  addTx(store, { type: "income", amount: 1_000_000, wallet_id: "w-bank", occurred_at: "2025-02-05T12:00:00+07:00" });
  addTx(store, { type: "income", amount: 2_000_000, wallet_id: "w-bank", occurred_at: "2025-01-10T12:00:00+07:00" });
  addTx(store, { type: "income", amount: 5_000_000, wallet_id: "w-bank", occurred_at: "2025-01-30T12:00:00+07:00" });
  const comparison = getMonthComparison(store, 2025, 2);
  assert.equal(comparison.current.income, 1_000_000);
  assert.equal(comparison.previous.income, 2_000_000);
  assert.equal(comparison.previous.end, "2025-01-28");
  assert.equal(comparison.income_delta_pct, -50);
  assert.equal(comparison.is_partial, false);
});

test("progress target dan pengingat", () => {
  const store = makeStore();
  store.saving_goals.push({
    id: "goal-1",
    name: "Dana Darurat",
    target_amount: 10_000_000,
    deadline: shiftDays(60),
    start_date: shiftDays(-30),
    status: "active",
    icon: "shield",
    color: "#10B981",
    notes: "",
    created_at: "2025-01-01T00:00:00+07:00",
  });
  store.goal_contributions.push({
    id: "gc-1",
    goal_id: "goal-1",
    amount: 4_000_000,
    contributed_at: shiftDays(-5),
    note: "",
  });
  const progress = getGoalProgress(store, store.saving_goals[0]);
  assert.equal(progress.saved, 4_000_000);
  assert.equal(progress.remaining, 6_000_000);
  assert.equal(progress.progress_pct, 40);
  assert.equal(progress.is_late, false);
  assert.ok(progress.monthly_needed > 0);

  const late = getGoalProgress(store, { ...store.saving_goals[0], deadline: shiftDays(-2) });
  assert.equal(late.is_late, true);
  assert.equal(late.status_label, "Terlambat");
  assert.ok(getGoalReminders(store, late).some((item) => item.includes("Tenggat sudah lewat")));

  const emptyGoal = { ...store.saving_goals[0], id: "goal-2" };
  const emptyProgress = getGoalProgress(store, emptyGoal);
  assert.equal(emptyProgress.saved, 0);
  assert.ok(getGoalReminders(store, emptyProgress).some((item) => item.includes("Belum ada kontribusi")));

  store.goal_contributions.push({
    id: "gc-2",
    goal_id: "goal-1",
    amount: 6_000_000,
    contributed_at: shiftDays(-1),
    note: "",
  });
  const achieved = getGoalProgress(store, store.saving_goals[0]);
  assert.equal(achieved.status_label, "Tercapai");
  assert.deepEqual(getGoalReminders(store, achieved), []);
});

test("pengingat deadline dekat dan progres rendah", () => {
  const store = makeStore();
  store.saving_goals.push({
    id: "goal-close",
    name: "Liburan",
    target_amount: 8_000_000,
    deadline: shiftDays(10),
    start_date: shiftDays(-90),
    status: "active",
    icon: "plane",
    color: "#3B82F6",
    notes: "",
    created_at: "2025-01-01T00:00:00+07:00",
  });
  store.goal_contributions.push({
    id: "gc-close",
    goal_id: "goal-close",
    amount: 1_000_000,
    contributed_at: shiftDays(-40),
    note: "",
  });
  const progress = getGoalProgress(store, store.saving_goals[0]);
  const reminders = getGoalReminders(store, progress);
  assert.ok(reminders.some((item) => item.includes("Tenggat tinggal")));
  assert.ok(reminders.some((item) => item.includes("hari sejak kontribusi terakhir")));
});

test("pembelian saham dari dompet mengurangi saldo dan penjualan menambah saldo bersih", () => {
  const store = makeStore();
  store.portfolio_transactions.push({
    id: "ptx-buy-wallet",
    symbol: "BBCA",
    type: "buy",
    lots: 1,
    price_per_share: 9_000,
    fee: 15_000,
    transaction_date: "2026-01-05",
    note: "",
    wallet_id: "w-bank",
    created_at: "2026-01-05T10:00:00+07:00",
  });
  store.portfolio_transactions.push({
    id: "ptx-sell-wallet",
    symbol: "BBCA",
    type: "sell",
    lots: 1,
    price_per_share: 9_500,
    fee: 10_000,
    transaction_date: "2026-02-05",
    note: "",
    wallet_id: "w-cash",
    created_at: "2026-02-05T10:00:00+07:00",
  });
  recalcWalletBalances(store);
  assert.equal(store.wallets.find((wallet) => wallet.id === "w-bank")?.current_balance, 85_000);
  assert.equal(store.wallets.find((wallet) => wallet.id === "w-cash")?.current_balance, 1_440_000);
});
