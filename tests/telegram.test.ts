import test from "node:test";
import assert from "node:assert/strict";
import {
  formatBalanceMessage,
  formatBudgetMessage,
  formatReminderNotification,
  formatRemindersMessage,
  formatSummaryMessage,
  parseTelegramCommand,
  telegramHelpMessage,
  telegramPrivacyAiMessage,
} from "../src/lib/telegram";
import { todayISO } from "../src/lib/format";
import { addTx, makeStore } from "./helpers";

test("parser perintah Telegram menangani argumen dan username bot", () => {
  assert.deepEqual(parseTelegramCommand("/start ABC123"), { command: "start", args: "ABC123" });
  assert.deepEqual(parseTelegramCommand("/ringkasan@PantauDuitBot"), { command: "ringkasan", args: "" });
  assert.deepEqual(parseTelegramCommand("halo"), null);
});

test("format menu memakai angka dari engine dan menghormati mode privasi", () => {
  const store = makeStore();
  const month = todayISO().slice(0, 7);
  addTx(store, { type: "income", amount: 5_000_000, wallet_id: "w-bank", occurred_at: `${month}-02T12:00:00+07:00` });
  addTx(store, { type: "expense", amount: 1_250_000, wallet_id: "w-bank", occurred_at: `${month}-03T12:00:00+07:00` });
  store.budgets = [
    { id: "b-food", category_id: "cat-exp-food", amount: 1_000_000, warn_pct: 80, period: "monthly" as const, created_at: `${month}-01T00:00:00+07:00` },
  ];

  const summary = formatSummaryMessage(store);
  assert.ok(summary.includes("Rp5.000.000"));
  assert.ok(summary.includes("Rp1.250.000"));
  assert.ok(summary.includes("75,0%"));

  const balance = formatBalanceMessage(store);
  assert.ok(balance.includes("Total: Rp1.500.000"));

  const budget = formatBudgetMessage(store);
  assert.ok(budget.includes("Terlampaui"));

  store.profile.hide_balances = true;
  assert.ok(!formatSummaryMessage(store).includes("5.000.000"));
  assert.ok(formatSummaryMessage(store).includes("Rp••••••"));
  assert.ok(!formatBalanceMessage(store).includes("1.500.000"));
  assert.ok(formatBudgetMessage(store).includes("nominal disembunyikan"));
});

test("pesan pengingat dan bantuan terbentuk", () => {
  const store = makeStore();
  store.reminders = [
    {
      id: "r-1",
      title: "Internet",
      amount: 350_000,
      due_date: todayISO(),
      repeat: "none",
      remind_time: "09:00",
      remind_before_days: 1,
      is_active: true,
      created_at: new Date().toISOString(),
    },
  ];
  const list = formatRemindersMessage(store);
  assert.ok(list.includes("Internet"));
  assert.ok(list.includes("Rp350.000"));
  const notification = formatReminderNotification(store, store.reminders[0]);
  assert.ok(notification.includes("Jatuh tempo hari ini"));
  assert.ok(telegramHelpMessage(true).includes("/anggaran"));
  assert.ok(telegramHelpMessage(true).includes("pertanyaan bebas"));
  assert.ok(telegramHelpMessage(false).includes("belum tertaut"));
  assert.ok(telegramPrivacyAiMessage().includes("Mode privasi"));
});
