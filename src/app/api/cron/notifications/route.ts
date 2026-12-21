import { NextResponse } from "next/server";
import { generateAnomalyInsight } from "@/lib/ai/provider";
import { authorizeCron } from "@/lib/cron-auth";
import { getSpendingAnomalies } from "@/lib/finance";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { daysUntilReminder, nextReminderDue } from "@/lib/reminders";
import { todayISO } from "@/lib/format";
import { formatReminderNotification, resolveTelegramWebAppUrl, sendTelegramMessage } from "@/lib/telegram";
import { loadTelegramStore } from "@/lib/telegram-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ANOMALY_TELEGRAM_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

async function handle(request: Request) {
  const auth = authorizeCron(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({
      ok: true,
      sent: 0,
      note: "Supabase belum dikonfigurasi; cron pengingat hanya berjalan di mode cloud.",
    });
  }
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    return NextResponse.json({
      ok: true,
      sent: 0,
      note: "TELEGRAM_BOT_TOKEN belum dikonfigurasi.",
    });
  }

  const today = todayISO();
  const webAppUrl = resolveTelegramWebAppUrl(new URL(request.url).origin);
  const anomalyCutoff = new Date(Date.now() - ANOMALY_TELEGRAM_COOLDOWN_MS).toISOString();
  const [remindersResult, linksResult, logsResult, anomalyLogsResult] = await Promise.all([
    admin
      .from("reminders")
      .select("id, user_id, title, amount, due_date, repeat, remind_before_days, is_active")
      .eq("is_active", true),
    admin.from("telegram_links").select("user_id, chat_id"),
    admin
      .from("notification_logs")
      .select("reminder_id")
      .eq("channel", "telegram")
      .eq("sent_for_date", today),
    admin
      .from("notification_logs")
      .select("user_id")
      .eq("channel", "telegram")
      .is("reminder_id", null)
      .gte("created_at", anomalyCutoff),
  ]);
  if (remindersResult.error) {
    return NextResponse.json({ ok: false, error: "Pengingat gagal dibaca." }, { status: 500 });
  }
  if (linksResult.error) {
    return NextResponse.json({ ok: false, error: "Tautan Telegram gagal dibaca." }, { status: 500 });
  }

  const reminders = remindersResult.data ?? [];
  const links = linksResult.data ?? [];
  const chatByUser = new Map<string, number>();
  for (const link of links) {
    chatByUser.set(String(link.user_id), Number(link.chat_id));
  }
  const sentToday = new Set(
    (logsResult.data ?? [])
      .filter((row) => row.reminder_id !== null && row.reminder_id !== undefined)
      .map((row) => String(row.reminder_id)),
  );
  const anomalyThrottledUsers = new Set(
    (anomalyLogsResult.data ?? []).map((row) => String(row.user_id)),
  );

  if (reminders.length === 0 && chatByUser.size === 0) {
    return NextResponse.json({
      ok: true,
      checked: 0,
      sent: 0,
      skipped: 0,
      anomaly_checked: 0,
      anomaly_sent: 0,
    });
  }

  const stores = new Map<string, Awaited<ReturnType<typeof loadTelegramStore>>>();
  let checked = 0;
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of reminders) {
    const userId = String(row.user_id);
    const chatId = chatByUser.get(userId);
    if (!chatId) {
      skipped += 1;
      continue;
    }
    const reminder = {
      id: String(row.id),
      title: String(row.title ?? ""),
      amount: row.amount === null || row.amount === undefined ? null : Number(row.amount),
      due_date: String(row.due_date ?? "").slice(0, 10),
      repeat: (row.repeat === "monthly" || row.repeat === "weekly" ? row.repeat : "none") as
        | "none"
        | "monthly"
        | "weekly",
      remind_before_days: Number(row.remind_before_days ?? 1),
      is_active: true,
      created_at: "",
    };
    if (!reminder.due_date) {
      skipped += 1;
      continue;
    }
    checked += 1;
    const daysLeft = daysUntilReminder(reminder, today);
    if (daysLeft < 0 || daysLeft > reminder.remind_before_days) {
      skipped += 1;
      continue;
    }
    if (sentToday.has(reminder.id)) {
      skipped += 1;
      continue;
    }
    let store = stores.get(userId);
    if (!store) {
      store = await loadTelegramStore(admin, userId);
      stores.set(userId, store);
    }
    const message = formatReminderNotification(store, reminder);
    const ok = await sendTelegramMessage(chatId, message, { webAppUrl });
    if (!ok) {
      failed += 1;
      continue;
    }
    await admin.from("notification_logs").upsert(
      {
        user_id: userId,
        reminder_id: reminder.id,
        channel: "telegram",
        sent_for_date: today,
      },
      { onConflict: "reminder_id,channel,sent_for_date", ignoreDuplicates: true },
    );
    sent += 1;
    sentToday.add(reminder.id);
  }

  let anomalyChecked = 0;
  let anomalySent = 0;
  let anomalySkipped = 0;
  let anomalyFailed = 0;

  for (const [userId, chatId] of chatByUser.entries()) {
    if (anomalyThrottledUsers.has(userId)) {
      anomalySkipped += 1;
      continue;
    }
    let store = stores.get(userId);
    if (!store) {
      try {
        store = await loadTelegramStore(admin, userId);
        stores.set(userId, store);
      } catch {
        anomalyFailed += 1;
        continue;
      }
    }
    if (store.profile.hide_balances) {
      anomalySkipped += 1;
      continue;
    }
    const anomalies = getSpendingAnomalies(store);
    if (anomalies.length === 0) {
      anomalySkipped += 1;
      continue;
    }
    anomalyChecked += 1;
    const top = anomalies[0];
    let insight;
    try {
      insight = await generateAnomalyInsight(store, top.id);
    } catch {
      anomalyFailed += 1;
      continue;
    }
    if (!insight.text.trim()) {
      anomalySkipped += 1;
      continue;
    }
    const title = insight.title ?? `Pengeluaran ${top.category_name} tidak wajar`;
    const message = [
      `Notifikasi PantauDuit: ${title}`,
      "",
      `${insight.mode === "llm" ? "Prediksi AI" : "Prediksi otomatis"}: ${insight.text}`,
    ].join("\n");
    const ok = await sendTelegramMessage(chatId, message, { webAppUrl });
    if (!ok) {
      anomalyFailed += 1;
      continue;
    }
    await admin.from("notification_logs").insert({
      user_id: userId,
      reminder_id: null,
      channel: "telegram",
      sent_for_date: today,
    });
    anomalyThrottledUsers.add(userId);
    anomalySent += 1;
  }

  return NextResponse.json({
    ok: true,
    date: today,
    checked,
    sent,
    skipped,
    failed,
    anomaly_checked: anomalyChecked,
    anomaly_sent: anomalySent,
    anomaly_skipped: anomalySkipped,
    anomaly_failed: anomalyFailed,
    next_due_example:
      reminders.length > 0 && reminders[0]?.due_date
        ? nextReminderDue(
            {
              id: String(reminders[0].id),
              title: String(reminders[0].title ?? ""),
              amount: null,
              due_date: String(reminders[0].due_date).slice(0, 10),
              repeat: (reminders[0].repeat === "monthly" || reminders[0].repeat === "weekly"
                ? reminders[0].repeat
                : "none") as "none" | "monthly" | "weekly",
              remind_before_days: Number(reminders[0].remind_before_days ?? 1),
              is_active: true,
              created_at: "",
            },
            today,
          )
        : null,
  });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
