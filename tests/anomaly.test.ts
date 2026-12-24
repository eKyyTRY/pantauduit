import test from "node:test";
import assert from "node:assert/strict";
import { generateAnomalyInsight } from "../src/lib/ai/provider";
import { getSpendingAnomalyTool } from "../src/lib/ai/tools";
import {
  ANOMALY_NOTIFY_GLOBAL_COOLDOWN_MS,
  ANOMALY_NOTIFY_SAME_COOLDOWN_MS,
  markAnomalyNotified,
  parseAnomalyNotifyState,
  pickAnomalyToNotify,
} from "../src/lib/anomaly-notify";
import { getSpendingAnomalies } from "../src/lib/finance";
import { currentYearMonth, monthKey, shiftYearMonth, todayISO } from "../src/lib/format";
import { addTx, makeStore } from "./helpers";

function anomalyStore() {
  const store = makeStore();
  const { year, month } = currentYearMonth();
  const currentMonth = monthKey(year, month);
  addTx(store, {
    type: "expense",
    amount: 1_500_000,
    wallet_id: "w-bank",
    category_id: "cat-exp-food",
    occurred_at: `${currentMonth}-01T12:00:00+07:00`,
  });
  addTx(store, {
    type: "expense",
    amount: 250_000,
    wallet_id: "w-bank",
    category_id: "cat-exp-transport",
    occurred_at: `${currentMonth}-01T12:00:00+07:00`,
  });
  addTx(store, {
    type: "income",
    amount: 5_000_000,
    wallet_id: "w-bank",
    category_id: "cat-income-salary",
    occurred_at: `${currentMonth}-01T12:00:00+07:00`,
  });
  for (let i = 1; i <= 3; i += 1) {
    const prev = shiftYearMonth(year, month, -i);
    const prevMonth = monthKey(prev.year, prev.month);
    addTx(store, {
      type: "expense",
      amount: 500_000,
      wallet_id: "w-bank",
      category_id: "cat-exp-food",
      occurred_at: `${prevMonth}-15T12:00:00+07:00`,
    });
    addTx(store, {
      type: "expense",
      amount: 200_000,
      wallet_id: "w-bank",
      category_id: "cat-exp-transport",
      occurred_at: `${prevMonth}-15T12:00:00+07:00`,
    });
  }
  return store;
}

test("deteksi pengeluaran tidak wajar membandingkan rata-rata 3 bulan sebelumnya", () => {
  const store = anomalyStore();
  const anomalies = getSpendingAnomalies(store);
  assert.equal(anomalies.length, 1);
  const food = anomalies[0];
  assert.equal(food.id, "spike-cat-exp-food");
  assert.equal(food.category_name, "Makanan & Minuman");
  assert.equal(food.amount, 1_500_000);
  assert.equal(food.previous_average, 500_000);
  assert.equal(food.delta_amount, 1_000_000);
  assert.equal(food.delta_pct, 200);
  assert.equal(food.transaction_count, 1);
  assert.equal(food.largest_transaction?.amount, 1_500_000);
  assert.ok(food.month_label.length > 0);
});

test("tool AI pengeluaran tidak wajar memuat proyeksi dan status anggaran", () => {
  const store = anomalyStore();
  store.budgets = [
    {
      id: "b-food",
      category_id: "cat-exp-food",
      amount: 2_000_000,
      warn_pct: 80,
      period: "monthly" as const,
      created_at: `${todayISO().slice(0, 7)}-01T00:00:00+07:00`,
    },
  ];
  const tool = getSpendingAnomalyTool(store, "spike-cat-exp-food");
  const data = tool.data as {
    available: boolean;
    anomaly: { id: string; category: string; current_amount: number };
    monthly: { projected_expense: number };
    category_budget: { limit: number; spent: number; pct: number } | null;
  };
  assert.equal(data.available, true);
  assert.equal(data.anomaly.id, "spike-cat-exp-food");
  assert.equal(data.anomaly.category, "Makanan & Minuman");
  assert.equal(data.anomaly.current_amount, 1_500_000);
  assert.ok(data.monthly.projected_expense >= 1_500_000);
  assert.equal(data.category_budget?.limit, 2_000_000);
  assert.equal(data.category_budget?.spent, 1_500_000);
  assert.equal(data.category_budget?.pct, 75);
});

test("prediksi pengeluaran tidak wajar punya fallback lokal dan menghormati mode privasi", async () => {
  const savedGemini = process.env.GEMINI_API_KEY;
  const savedGoogle = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  try {
    const store = anomalyStore();
    const result = await generateAnomalyInsight(store, "spike-cat-exp-food");
    assert.equal(result.mode, "fallback");
    assert.equal(result.anomalyId, "spike-cat-exp-food");
    assert.equal(result.title, "Pengeluaran Makanan & Minuman tidak wajar");
    assert.ok(result.text.includes("Rp1.500.000"));
    assert.ok(result.text.includes("Rp500.000"));
    assert.ok(result.text.includes("proyeksi"));

    store.profile.hide_balances = true;
    const hidden = await generateAnomalyInsight(store);
    assert.equal(hidden.text, "");

    store.profile.hide_balances = false;
    const missing = await generateAnomalyInsight(store, "spike-tidak-ada");
    assert.equal(missing.text, "");
  } finally {
    if (savedGemini !== undefined) process.env.GEMINI_API_KEY = savedGemini;
    if (savedGoogle !== undefined) process.env.GOOGLE_GENERATIVE_AI_API_KEY = savedGoogle;
  }
});

test("throttle notifikasi anomali membatasi frekuensi global dan per kategori", () => {
  const anomalies = [{ id: "spike-a" }, { id: "spike-b" }];
  const now = 1_800_000_000_000;
  const empty = parseAnomalyNotifyState(null);
  assert.equal(parseAnomalyNotifyState("bukan-json").last_notified_at, 0);

  const first = pickAnomalyToNotify(anomalies, empty, now);
  assert.equal(first?.id, "spike-a");

  const afterFirst = markAnomalyNotified(empty, "spike-a", now);
  assert.equal(pickAnomalyToNotify(anomalies, afterFirst, now + 60_000), null);
  assert.equal(
    pickAnomalyToNotify(anomalies, afterFirst, now + ANOMALY_NOTIFY_GLOBAL_COOLDOWN_MS + 1)?.id,
    "spike-b",
  );

  const afterSecond = markAnomalyNotified(afterFirst, "spike-b", now + ANOMALY_NOTIFY_GLOBAL_COOLDOWN_MS + 1);
  assert.equal(
    pickAnomalyToNotify(anomalies, afterSecond, now + ANOMALY_NOTIFY_GLOBAL_COOLDOWN_MS + 3_600_000),
    null,
  );
  assert.equal(
    pickAnomalyToNotify(anomalies, afterSecond, now + ANOMALY_NOTIFY_SAME_COOLDOWN_MS + 3_600_000)?.id,
    "spike-a",
  );
  assert.equal(
    parseAnomalyNotifyState(JSON.stringify(afterSecond)).anomalies["spike-b"],
    now + ANOMALY_NOTIFY_GLOBAL_COOLDOWN_MS + 1,
  );
});
