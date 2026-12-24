import { generateAssistantReply } from "@/lib/ai/provider";
import { parseAiCommand } from "@/lib/ai/commands";
import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  formatBalanceMessage,
  formatBudgetMessage,
  formatRemindersMessage,
  formatSummaryMessage,
  getTelegramConfig,
  parseTelegramCommand,
  resolveTelegramWebAppUrl,
  sendTelegramMessage,
  telegramHelpMessage,
  telegramLinkFailedMessage,
  telegramLinkSuccessMessage,
  telegramPrivacyAiMessage,
  telegramUnlinkedMessage,
} from "@/lib/telegram";
import { loadTelegramStore } from "@/lib/telegram-data";
import { checkRateLimit } from "@/lib/api/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface TelegramUpdate {
  message?: {
    chat?: { id?: number; username?: string };
    from?: { username?: string; first_name?: string };
    text?: string;
  };
}

export async function POST(request: Request) {
  const config = getTelegramConfig();
  if (!config) {
    return NextResponse.json({ ok: false, error: "Telegram belum dikonfigurasi." }, { status: 503 });
  }
  const secret = request.headers.get("x-telegram-bot-api-secret-token");
  if (!secret || secret !== config.webhookSecret) {
    return NextResponse.json({ ok: false, error: "Tidak diizinkan." }, { status: 401 });
  }
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "Supabase service role belum dikonfigurasi." }, { status: 503 });
  }
  const webAppUrl = resolveTelegramWebAppUrl(new URL(request.url).origin);
  const send = (targetChatId: number, message: string) =>
    sendTelegramMessage(targetChatId, message, { webAppUrl });

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  const chatId = update.message?.chat?.id;
  const text = update.message?.text ?? "";
  if (!chatId || !text) return NextResponse.json({ ok: true });

  try {
    const parsed = parseTelegramCommand(text);
    if (parsed?.command === "start") {
      const code = parsed.args.trim().toUpperCase();
      if (code) {
        const { data: codeRow, error: codeError } = await admin
          .from("telegram_link_codes")
          .select("user_id, expires_at")
          .eq("code", code)
          .maybeSingle();
        if (codeError) throw codeError;
        const expiresAt = codeRow ? new Date(String(codeRow.expires_at)).getTime() : 0;
        if (!codeRow || !Number.isFinite(expiresAt) || expiresAt < Date.now()) {
          await send(chatId, telegramLinkFailedMessage());
          return NextResponse.json({ ok: true });
        }
        const userId = String(codeRow.user_id);
        await admin.from("telegram_links").delete().eq("chat_id", chatId);
        const { error: linkError } = await admin.from("telegram_links").upsert(
          {
            user_id: userId,
            chat_id: chatId,
            username: update.message?.from?.username ?? update.message?.chat?.username ?? null,
            linked_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );
        if (linkError) throw linkError;
        await admin.from("telegram_link_codes").delete().eq("user_id", userId);
        const { data: profile } = await admin.from("profiles").select("full_name").eq("id", userId).maybeSingle();
        const name = typeof profile?.full_name === "string" ? profile.full_name : "";
        await send(chatId, telegramLinkSuccessMessage(name));
        return NextResponse.json({ ok: true });
      }
      await send(chatId, telegramHelpMessage(false));
      return NextResponse.json({ ok: true });
    }

    const { data: link, error: linkError } = await admin
      .from("telegram_links")
      .select("user_id")
      .eq("chat_id", chatId)
      .maybeSingle();
    if (linkError) throw linkError;
    if (!link) {
      await send(chatId, telegramUnlinkedMessage());
      return NextResponse.json({ ok: true });
    }
    const userId = String(link.user_id);

    if (!parsed) {
      const limit = checkRateLimit(`telegram-ai:${chatId}`, 8, 60_000);
      if (!limit.allowed) {
        await send(chatId, `Terlalu banyak pertanyaan. Tunggu ${limit.retryAfter} detik lalu coba lagi.`);
        return NextResponse.json({ ok: true });
      }
      const store = await loadTelegramStore(admin, userId);
      if (store.profile.hide_balances) {
        await send(chatId, telegramPrivacyAiMessage());
        return NextResponse.json({ ok: true });
      }
      const command = parseAiCommand(store, text);
      if (command.status === "clarify") {
        await send(chatId, command.text);
        return NextResponse.json({ ok: true });
      }
      if (command.status === "command") {
        const action = command.command;
        if (action.kind === "update_wallet_balance") {
          const wallet = store.wallets.find((item) => item.id === action.target_id);
          if (!wallet) {
            await send(chatId, "Dompet tidak ditemukan.");
            return NextResponse.json({ ok: true });
          }
          const target = action.payload.target_balance;
          const nextAdjustment =
            Math.round(((wallet.balance_adjustment ?? 0) + (target - wallet.current_balance)) * 100) / 100;
          const { error: updateError } = await admin
            .from("wallets")
            .update({ balance_adjustment: nextAdjustment, current_balance: target })
            .eq("id", wallet.id)
            .eq("user_id", userId);
          if (updateError) {
            await send(
              chatId,
              "Saldo dompet gagal diperbarui. Pastikan migrasi database terbaru sudah dijalankan, lalu coba lagi.",
            );
            return NextResponse.json({ ok: true });
          }
          await send(chatId, action.summary);
          return NextResponse.json({ ok: true });
        }
        await send(
          chatId,
          "Perintah ini belum tersedia di bot Telegram. Untuk mencatat transaksi, anggaran, pengingat, atau target, gunakan aplikasi PantauDuit.",
        );
        return NextResponse.json({ ok: true });
      }
      const reply = await generateAssistantReply(store, text, [], "Telegram bot PantauDuit");
      await send(chatId, reply.text);
      return NextResponse.json({ ok: true });
    }

    if (parsed.command === "bantuan" || parsed.command === "help") {
      await send(chatId, telegramHelpMessage(true));
      return NextResponse.json({ ok: true });
    }
    if (!["ringkasan", "saldo", "anggaran", "pengingat"].includes(parsed.command)) {
      await send(chatId, telegramHelpMessage(true));
      return NextResponse.json({ ok: true });
    }

    const store = await loadTelegramStore(admin, userId);
    let reply = "";
    if (parsed.command === "ringkasan") reply = formatSummaryMessage(store);
    else if (parsed.command === "saldo") reply = formatBalanceMessage(store);
    else if (parsed.command === "anggaran") reply = formatBudgetMessage(store);
    else reply = formatRemindersMessage(store);
    await send(chatId, reply);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
