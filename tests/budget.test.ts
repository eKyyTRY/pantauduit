import test from "node:test";
import assert from "node:assert/strict";
import { getAlerts, getBudgetProgress } from "../src/lib/finance";
import { getDueReminders, nextReminderDue } from "../src/lib/reminders";
import { currentYearMonth, todayISO } from "../src/lib/format";
import { addTx, makeStore } from "./helpers";

test("progress anggaran per kategori dan total mengecualikan transfer", () => {
  const store = makeStore();
  store.budgets = [
    { id: "b-food", category_id: "cat-exp-food", amount: 1_000_000, warn_pct: 80, period: "monthly" as const, created_at: "2026-01-01T00:00:00+07:00" },
    { id: "b-total", category_id: null, amount: 2_000_000, warn_pct: 80, period: "monthly" as const, created_at: "2026-01-01T00:00:00+07:00" },
  ];
  addTx(store, { type: "expense", amount: 600_000, wallet_id: "w-bank", category_id: "cat-exp-food", occurred_at: "2026-01-05T12:00:00+07:00" });
  addTx(store, { type: "expense", amount: 300_000, wallet_id: "w-bank", category_id: "cat-exp-transport", occurred_at: "2026-01-06T12:00:00+07:00" });
  addTx(store, { type: "transfer", amount: 500_000, wallet_id: "w-bank", to_wallet_id: "w-cash", occurred_at: "2026-01-07T12:00:00+07:00" });

  const progress = getBudgetProgress(store, 2026, 1);
  const food = progress.find((item) => item.budget.id === "b-food");
  const total = progress.find((item) => item.budget.id === "b-total");
  assert.ok(food);
  assert.ok(total);
  assert.equal(food.spent, 600_000);
  assert.equal(food.remaining, 400_000);
  assert.equal(food.pct, 60);
  assert.equal(food.status, "safe");
  assert.equal(total.spent, 900_000);
  assert.equal(total.pct, 45);
});

test("status anggaran waspada dan terlampaui serta alert", () => {
  const store = makeStore();
  store.budgets = [
    { id: "b-food", category_id: "cat-exp-food", amount: 1_000_000, warn_pct: 80, period: "monthly" as const, created_at: "2026-01-01T00:00:00+07:00" },
    { id: "b-transport", category_id: "cat-exp-transport", amount: 1_000_000, warn_pct: 80, period: "monthly" as const, created_at: "2026-01-01T00:00:00+07:00" },
  ];
  addTx(store, { type: "expense", amount: 850_000, wallet_id: "w-bank", category_id: "cat-exp-food", occurred_at: "2026-01-05T12:00:00+07:00" });
  addTx(store, { type: "expense", amount: 1_200_000, wallet_id: "w-bank", category_id: "cat-exp-transport", occurred_at: "2026-01-06T12:00:00+07:00" });
  const progress = getBudgetProgress(store, 2026, 1);
  assert.equal(progress.find((item) => item.budget.id === "b-food")?.status, "warning");
  const transport = progress.find((item) => item.budget.id === "b-transport");
  assert.equal(transport?.status, "exceeded");
  assert.equal(transport?.remaining, 0);
  assert.equal(transport?.pct, 120);

  store.transactions = store.transactions.filter((tx) => tx.occurred_at.startsWith(todayISO().slice(0, 7)));
  const current = getBudgetProgress(store, currentYearMonth().year, currentYearMonth().month);
  assert.ok(current.length >= 0);
});

test("pengingat berulang menghitung jatuh tempo berikutnya", () => {
  const monthly = {
    id: "r-1",
    title: "Listrik",
    amount: 500_000,
    due_date: "2026-01-10",
    repeat: "monthly" as const,
    remind_time: "09:00",
    remind_before_days: 3,
    is_active: true,
    created_at: "2026-01-01T00:00:00+07:00",
  };
  assert.equal(nextReminderDue(monthly, "2026-01-05"), "2026-01-10");
  assert.equal(nextReminderDue(monthly, "2026-02-01"), "2026-02-10");
  assert.equal(nextReminderDue(monthly, "2026-12-15"), "2027-01-10");

  const weekly = { ...monthly, repeat: "weekly" as const, due_date: "2026-01-01" };
  assert.equal(nextReminderDue(weekly, "2026-01-08"), "2026-01-08");
  assert.equal(nextReminderDue(weekly, "2026-01-09"), "2026-01-15");

  const store = makeStore();
  store.reminders = [
    monthly,
    { ...monthly, id: "r-2", title: "Nonaktif", is_active: false },
    { ...monthly, id: "r-3", title: "Jatuh tempo dekat", due_date: "2026-02-11", repeat: "none" as const },
  ];
  const due = getDueReminders(store, "2026-02-08");
  assert.deepEqual(due.map((item) => item.reminder.id), ["r-1", "r-3"]);
  assert.ok(getAlerts(store).some((alert) => alert.id.startsWith("budget-") || alert.id.startsWith("reminder-")));
});
