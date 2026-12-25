import { NextResponse } from "next/server";
import { authorizeCron } from "@/lib/cron-auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { daysUntilReminder, nextReminderDue } from "@/lib/reminders";
import { todayISO } from "@/lib/format";
import { formatReminderNotification, resolveTelegramWebAppUrl, sendTelegramMessage } from "@/lib/telegram";
import { loadTelegramStore } from "@/lib/telegram-data";
import { getPlanInfoForUser } from "@/lib/subscriptions";
import type { ReminderRepeat } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function wibTimeNow(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${pick("hour")}:${pick("minute")}`;
}

function normalizeRepeat(value: unknown): ReminderRepeat {
  if (value === "monthly" || value === "weekly" || value === "daily") return value;
  return "none";
}

async function createExpiryNotifications(admin: NonNullable<ReturnType<typeof getSupabaseAdminClient>>): Promise<number> {
  try {
    const now = new Date();
    const until = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const { data, error } = await admin
      .from("subscriptions")
      .select("user_id, plan_code, current_period_end")
      .eq("status", "active")
      .neq("plan_code", "free")
      .gte("current_period_end", now.toISOString())
      .lte("current_period_end", until.toISOString());
    if (error || !data) return 0;
    const since = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString();
    let created = 0;
    const planNames: Record<string, string> = { catat: "Catat", pantau: "Pantau", bareng: "Bareng" };
    for (const row of data as Array<{ user_id: string; plan_code: string; current_period_end: string }>) {
      const { data: existing } = await admin
        .from("notifications")
        .select("id")
        .eq("target_type", "user")
        .eq("target_value", row.user_id)
        .eq("title", "Langganan segera berakhir")
        .gte("created_at", since)
        .limit(1);
      if (existing && existing.length > 0) continue;
      const end = new Date(row.current_period_end);
      const dateLabel = new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(end);
      const { error: insertError } = await admin.from("notifications").insert({
        title: "Langganan segera berakhir",
        body: `Paket ${planNames[row.plan_code] ?? row.plan_code} kamu berakhir pada ${dateLabel}. Perpanjang agar fitur tetap aktif.`,
        severity: "warning",
        target_type: "user",
        target_value: row.user_id,
        href: "/settings?tab=subscription",
        is_active: true,
      });
      if (!insertError) created += 1;
    }
    return created;
  } catch {
    return 0;
  }
}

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
  const expiryNotifications = await createExpiryNotifications(admin);
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    return NextResponse.json({
      ok: true,
      sent: 0,
      expiry_notifications: expiryNotifications,
      note: "TELEGRAM_BOT_TOKEN belum dikonfigurasi.",
    });
  }

  const today = todayISO();
  const nowWib = wibTimeNow();
  const webAppUrl = resolveTelegramWebAppUrl(new URL(request.url).origin);
  const [remindersResult, linksResult, logsResult] = await Promise.all([
    admin
      .from("reminders")
      .select("id, user_id, title, amount, due_date, repeat, remind_time, remind_before_days, is_active")
      .eq("is_active", true),
    admin.from("telegram_links").select("user_id, chat_id"),
    admin
      .from("notification_logs")
      .select("reminder_id")
      .eq("channel", "telegram")
      .eq("sent_for_date", today),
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

  if (reminders.length === 0) {
    return NextResponse.json({
      ok: true,
      checked: 0,
      sent: 0,
      skipped: 0,
      failed: 0,
      expiry_notifications: expiryNotifications,
    });
  }

  const stores = new Map<string, Awaited<ReturnType<typeof loadTelegramStore>>>();
  const telegramAllowed = new Map<string, boolean>();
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
    let allowed = telegramAllowed.get(userId);
    if (allowed === undefined) {
      const { entitlements } = await getPlanInfoForUser(admin, userId);
      allowed = entitlements.telegramAccess;
      telegramAllowed.set(userId, allowed);
    }
    if (!allowed) {
      skipped += 1;
      continue;
    }
    const remindTime =
      typeof row.remind_time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(row.remind_time)
        ? row.remind_time
        : null;
    if (remindTime && nowWib < remindTime) {
      skipped += 1;
      continue;
    }
    const reminder = {
      id: String(row.id),
      title: String(row.title ?? ""),
      amount: row.amount === null || row.amount === undefined ? null : Number(row.amount),
      due_date: String(row.due_date ?? "").slice(0, 10),
      repeat: normalizeRepeat(row.repeat),
      remind_time: remindTime,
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

  return NextResponse.json({
    ok: true,
    date: today,
    checked,
    sent,
    skipped,
    failed,
    expiry_notifications: expiryNotifications,
    next_due_example:
      reminders.length > 0 && reminders[0]?.due_date
        ? nextReminderDue(
            {
              id: String(reminders[0].id),
              title: String(reminders[0].title ?? ""),
              amount: null,
              due_date: String(reminders[0].due_date).slice(0, 10),
              repeat: normalizeRepeat(reminders[0].repeat),
              remind_time: null,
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
