import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateAssistantReply } from "@/lib/ai/provider";
import { parseAiCommand, type AiCommand } from "@/lib/ai/commands";
import { evaluateGuardrails } from "@/lib/ai/guardrails";
import { buildReceiptDraft, extractReceiptFromImage, type ReceiptDraft } from "@/lib/ai/receipt";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  answerTelegramCallback,
  clearTelegramInlineKeyboard,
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
  type TelegramInlineButton,
} from "@/lib/telegram";
import {
  downloadTelegramImage,
  formatReceiptConfirmation,
  RECEIPT_CONFIRM_KEYBOARD,
  reviseReceiptDraft,
} from "@/lib/telegram-receipt";
import { loadTelegramStore } from "@/lib/telegram-data";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { safeEqualText } from "@/lib/secure-compare";
import { consumeMonthlyQuota } from "@/lib/api/plan-quota";
import { featureMessage, hasCapacity, limitMessage } from "@/lib/entitlements";
import { getPlanInfoForUser } from "@/lib/subscriptions";
import { dateToOccurredAt, formatRupiah, setDisplayPreferences } from "@/lib/format";
import { MAX_RECEIPT_BYTES } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function telegramAccessBlock(admin: SupabaseClient, userId: string): Promise<string | null> {
  const { entitlements } = await getPlanInfoForUser(admin, userId);
  if (entitlements.telegramAccess) return null;
  return `${featureMessage(entitlements, "Bot Telegram")} Upgrade paket untuk menautkan dan memakai bot Telegram.`;
}

type Row = Record<string, unknown>;

interface TelegramUpdate {
  message?: {
    chat?: { id?: number; username?: string };
    from?: { username?: string; first_name?: string };
    text?: string;
    caption?: string;
    photo?: Array<{ file_id?: string; file_size?: number; width?: number; height?: number }>;
    document?: { file_id?: string; file_size?: number; mime_type?: string; file_name?: string };
  };
  callback_query?: {
    id?: string;
    data?: string;
    from?: { username?: string };
    message?: { chat?: { id?: number }; message_id?: number };
  };
}

interface DraftRow {
  chat_id: number;
  user_id: string;
  draft: ReceiptDraft;
  status: string;
  expires_at: string;
}

type SendMessage = (
  chatId: number,
  message: string,
  options?: { inlineKeyboard?: TelegramInlineButton[][] },
) => Promise<boolean>;

function isMissingSchemaError(error: unknown): boolean {
  const err = (error ?? {}) as { code?: string; message?: string };
  const raw = `${err.code ?? ""} ${err.message ?? ""}`.toUpperCase();
  return (
    err.code === "42P01" ||
    err.code === "PGRST205" ||
    err.code === "PGRST202" ||
    raw.includes("SCHEMA CACHE") ||
    raw.includes("DOES NOT EXIST")
  );
}

async function removeDraft(admin: SupabaseClient, chatId: number): Promise<void> {
  await admin.from("telegram_receipt_drafts").delete().eq("chat_id", chatId);
}

async function cleanupExpiredDrafts(admin: SupabaseClient): Promise<void> {
  try {
    const { data } = await admin
      .from("telegram_receipt_drafts")
      .select("chat_id")
      .lt("expires_at", new Date().toISOString())
      .limit(20);
    if (!Array.isArray(data) || data.length === 0) return;
    await admin
      .from("telegram_receipt_drafts")
      .delete()
      .in(
        "chat_id",
        data.map((row) => (row as Row).chat_id),
      );
  } catch {
    // Best-effort; draf kedaluwarsa tetap ditolak saat diakses.
  }
}

async function loadDraft(
  admin: SupabaseClient,
  chatId: number,
  userId: string,
): Promise<DraftRow | null> {
  const { data, error } = await admin
    .from("telegram_receipt_drafts")
    .select("chat_id,user_id,draft,status,expires_at")
    .eq("chat_id", chatId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as Row;
  const expiresAt = new Date(String(row.expires_at ?? "")).getTime();
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    await removeDraft(admin, chatId);
    return null;
  }
  return {
    chat_id: chatId,
    user_id: userId,
    draft: row.draft as ReceiptDraft,
    status: typeof row.status === "string" ? row.status : "pending",
    expires_at: String(row.expires_at ?? ""),
  };
}

function mapDraftSaveError(error: unknown): string {
  const err = (error ?? {}) as { code?: string; message?: string; details?: string };
  const raw = `${err.message ?? ""} ${err.details ?? ""}`.toUpperCase();
  if (raw.includes("SALDO_TIDAK_CUKUP")) {
    return "Saldo dompet tidak cukup untuk transaksi ini. Tekan Ubah untuk mengganti dompet atau nominal, atau Batal.";
  }
  if (raw.includes("DOMPET_DIARSIPKAN")) {
    return "Dompet sudah diarsipkan. Tekan Ubah untuk memilih dompet lain.";
  }
  if (raw.includes("KATEGORI_DIARSIPKAN")) {
    return "Kategori sudah diarsipkan. Tekan Ubah untuk memilih kategori lain.";
  }
  if (raw.includes("KATEGORI_TIDAK_SESUAI_TIPE")) {
    return "Kategori tidak sesuai dengan jenis transaksi. Tekan Ubah untuk mengoreksi.";
  }
  if (raw.includes("DOMPET_TIDAK_DITEMUKAN")) {
    return "Dompet tidak ditemukan. Tekan Ubah untuk memilih dompet lain.";
  }
  if (raw.includes("KATEGORI_TIDAK_DITEMUKAN")) {
    return "Kategori tidak ditemukan. Tekan Ubah untuk memilih kategori lain.";
  }
  if (err.code === "PGRST202" || err.code === "42883" || raw.includes("COULD NOT FIND THE FUNCTION")) {
    return "Fitur konfirmasi struk di bot belum aktif. Jalankan migrasi database terbaru.";
  }
  if (err.code === "42703" || raw.includes("BALANCE_ADJUSTMENT")) {
    return "Fitur ubah saldo lewat bot belum aktif. Jalankan migrasi database terbaru.";
  }
  if (isMissingSchemaError(error)) {
    return "Fitur konfirmasi struk di bot belum aktif. Jalankan migrasi database terbaru.";
  }
  return "Gagal menyimpan. Coba lagi beberapa saat.";
}

function mapCommandSaveError(error: unknown): string {
  const err = (error ?? {}) as { code?: string; message?: string; details?: string };
  const raw = `${err.message ?? ""} ${err.details ?? ""}`.toUpperCase();
  if (raw.includes("SALDO_TIDAK_CUKUP")) return "Saldo dompet tidak cukup untuk transaksi ini.";
  if (raw.includes("DOMPET_DIARSIPKAN")) return "Dompet sudah diarsipkan. Pilih dompet aktif lain.";
  if (raw.includes("KATEGORI_DIARSIPKAN")) return "Kategori sudah diarsipkan. Gunakan kategori aktif lain.";
  if (raw.includes("KATEGORI_TIDAK_SESUAI_TIPE")) return "Kategori tidak sesuai dengan jenis transaksi.";
  if (raw.includes("DOMPET_TIDAK_DITEMUKAN")) return "Dompet tidak ditemukan.";
  if (raw.includes("KATEGORI_TIDAK_DITEMUKAN")) return "Kategori tidak ditemukan.";
  if (err.code === "PGRST202" || err.code === "42883" || raw.includes("COULD NOT FIND THE FUNCTION")) {
    return "Fitur pencatatan lewat bot belum aktif. Jalankan migrasi database terbaru.";
  }
  if (isMissingSchemaError(error)) {
    return "Fitur pencatatan lewat bot belum aktif. Jalankan migrasi database terbaru.";
  }
  return "Gagal menyimpan. Coba lagi beberapa saat.";
}

async function executeTelegramCommand(
  admin: SupabaseClient,
  userId: string,
  action: AiCommand,
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  if (action.kind === "create_transaction") {
    const payload = action.payload;
    if (payload.type === "transfer") {
      if (!payload.to_wallet_id) return { ok: false, error: "Dompet tujuan tidak ditemukan." };
      const { error } = await admin.rpc("telegram_create_transfer", {
        p_user_id: userId,
        p_amount: payload.amount,
        p_occurred_at: dateToOccurredAt(payload.date),
        p_from_wallet_id: payload.wallet_id,
        p_to_wallet_id: payload.to_wallet_id,
        p_description: payload.description,
        p_payment_method: payload.payment_method,
        p_idempotency_key: action.idempotency_key,
      });
      if (error) return { ok: false, error: mapCommandSaveError(error) };
      return { ok: true, message: `${action.summary}\nTransfer tersimpan di riwayat.` };
    }
    const { error } = await admin.rpc("telegram_create_transaction", {
      p_user_id: userId,
      p_type: payload.type,
      p_amount: payload.amount,
      p_occurred_at: dateToOccurredAt(payload.date),
      p_wallet_id: payload.wallet_id,
      p_category_id: payload.category_id,
      p_description: payload.description,
      p_payment_method: payload.payment_method,
      p_receipt_path: null,
      p_idempotency_key: action.idempotency_key,
    });
    if (error) return { ok: false, error: mapCommandSaveError(error) };
    return { ok: true, message: `${action.summary}\nTransaksi tersimpan di riwayat.` };
  }
  if (action.kind === "create_reminder") {
    const payload = action.payload;
    const { entitlements } = await getPlanInfoForUser(admin, userId);
    if (entitlements.maxReminders <= 0) {
      return { ok: false, error: featureMessage(entitlements, "pengingat") };
    }
    const { count } = await admin
      .from("reminders")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("is_active", true);
    if (!hasCapacity(count ?? 0, entitlements.maxReminders)) {
      return { ok: false, error: limitMessage(entitlements, "pengingat aktif", entitlements.maxReminders) };
    }
    const { error } = await admin.from("reminders").insert({
      user_id: userId,
      title: payload.title,
      amount: payload.amount ?? null,
      due_date: payload.due_date,
      repeat: payload.repeat,
      remind_time: payload.remind_time ?? null,
      remind_before_days: payload.remind_before_days,
      is_active: true,
      is_demo: false,
    });
    if (error) return { ok: false, error: mapCommandSaveError(error) };
    return {
      ok: true,
      message: `${action.summary}\nPengingat tersimpan. Aku ingatkan lewat Telegram di jam yang dipilih.`,
    };
  }
  return {
    ok: false,
    error:
      "Perintah ini belum tersedia di bot Telegram. Di bot kamu bisa mencatat transaksi, transfer, mengubah saldo, dan membuat pengingat. Untuk fitur lain gunakan aplikasi PantauDuit.",
  };
}

async function confirmDraftSave(
  admin: SupabaseClient,
  userId: string,
  chatId: number,
  row: DraftRow,
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const draft = row.draft;
  if (!draft || typeof draft !== "object" || (draft.kind !== "transaction" && draft.kind !== "wallet_balance")) {
    await removeDraft(admin, chatId);
    return { ok: false, error: "Draf tidak valid. Silakan kirim ulang foto." };
  }
  if (draft.kind === "transaction") {
    const payload = draft.payload;
    const { error } = await admin.rpc("telegram_create_transaction", {
      p_user_id: userId,
      p_type: payload.type,
      p_amount: payload.amount,
      p_occurred_at: dateToOccurredAt(payload.date),
      p_wallet_id: payload.wallet_id,
      p_category_id: payload.category_id,
      p_description: payload.description,
      p_payment_method: payload.payment_method,
      p_receipt_path: null,
      p_idempotency_key: draft.idempotency_key,
    });
    if (error) return { ok: false, error: mapDraftSaveError(error) };
    await admin.from("telegram_receipt_drafts").delete().eq("chat_id", chatId);
    return {
      ok: true,
      message: `${draft.summary}\nTransaksi tersimpan.`,
    };
  }
  const { error } = await admin.rpc("telegram_set_wallet_balance", {
    p_user_id: userId,
    p_wallet_id: draft.target_id,
    p_target: draft.target_balance,
  });
  if (error) return { ok: false, error: mapDraftSaveError(error) };
  await admin.from("telegram_receipt_drafts").delete().eq("chat_id", chatId);
  return {
    ok: true,
    message: `Saldo dompet ${draft.wallet_name} sudah diubah jadi ${formatRupiah(draft.target_balance)}.`,
  };
}

async function handleReceiptPhoto(
  admin: SupabaseClient,
  chatId: number,
  userId: string,
  message: NonNullable<TelegramUpdate["message"]>,
  send: SendMessage,
): Promise<void> {
  const limit = checkRateLimit(`telegram-receipt:${chatId}`, 5, 60_000);
  if (!limit.allowed) {
    await send(chatId, `Terlalu banyak gambar. Tunggu ${limit.retryAfter} detik lalu coba lagi.`);
    return;
  }
  const caption = (message.caption ?? "").trim().slice(0, 240);
  if (caption) {
    const guard = evaluateGuardrails(caption);
    if (guard.blocked) {
      await send(chatId, guard.reply ?? "Keterangan gambar tidak dapat diproses.");
      return;
    }
  }
  const { entitlements } = await getPlanInfoForUser(admin, userId);
  if (entitlements.receiptScansPerMonth <= 0) {
    await send(chatId, featureMessage(entitlements, "scan struk"));
    return;
  }
  const store = await loadTelegramStore(admin, userId);
  if (store.profile.hide_balances) {
    await send(chatId, telegramPrivacyAiMessage());
    return;
  }
  setDisplayPreferences({ currency: store.profile.currency, locale: store.profile.locale });
  const quota = await consumeMonthlyQuota(
    admin,
    userId,
    "receipt_scan",
    entitlements.receiptScansPerMonth,
    "scan struk",
    entitlements,
  );
  if (!quota.allowed) {
    await send(chatId, quota.error ?? "Kuota scan struk sudah habis.");
    return;
  }

  const photos = [...(message.photo ?? [])]
    .filter((photo) => photo.file_id)
    .sort((a, b) => (a.file_size ?? 0) - (b.file_size ?? 0));
  const fitting = photos.filter((photo) => (photo.file_size ?? 0) <= MAX_RECEIPT_BYTES);
  const candidate = fitting[fitting.length - 1] ?? photos[photos.length - 1];
  const document =
    message.document && /^image\/(jpeg|png|webp)$/i.test(message.document.mime_type ?? "")
      ? message.document
      : undefined;
  const fileId = document?.file_id ?? candidate?.file_id;
  if (!fileId) {
    await send(chatId, "Gambar tidak ditemukan. Kirim ulang foto struk ya.");
    return;
  }

  const downloaded = await downloadTelegramImage(fileId);
  if (!downloaded.ok) {
    await send(chatId, downloaded.error);
    return;
  }
  await cleanupExpiredDrafts(admin);

  const extracted = await extractReceiptFromImage(store, downloaded.image.dataUrl, caption);
  if (!extracted.ok) {
    await send(chatId, extracted.error);
    return;
  }
  const draft = buildReceiptDraft(store, extracted.extraction, {
    caption,
    idempotencyKey: crypto.randomUUID(),
  });
  if (draft.kind === "clarify") {
    await send(chatId, draft.text);
    return;
  }

  const { error: draftError } = await admin.from("telegram_receipt_drafts").upsert(
    {
      chat_id: chatId,
      user_id: userId,
      draft,
      status: "pending",
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    },
    { onConflict: "chat_id" },
  );
  if (draftError) {
    await send(
      chatId,
      isMissingSchemaError(draftError)
        ? "Fitur konfirmasi struk di bot belum aktif. Jalankan migrasi database terbaru."
        : "Draf struk gagal disimpan. Coba lagi beberapa saat.",
    );
    return;
  }

  await send(chatId, formatReceiptConfirmation(draft), {
    inlineKeyboard: RECEIPT_CONFIRM_KEYBOARD,
  });
}

async function handlePendingReceiptText(
  admin: SupabaseClient,
  chatId: number,
  userId: string,
  text: string,
  send: SendMessage,
): Promise<boolean> {
  const row = await loadDraft(admin, chatId, userId);
  if (!row) return false;
  const lower = text.trim().toLowerCase();
  const wantsSave = /^(simpan|ya|iya|ok|okay)$/i.test(lower);
  const wantsCancel = /^(batal|cancel|tidak)$/i.test(lower);

  if (wantsCancel) {
    await removeDraft(admin, chatId);
    await send(chatId, "Dibatalkan. Tidak ada data yang diubah.");
    return true;
  }
  if (wantsSave) {
    const result = await confirmDraftSave(admin, userId, chatId, row);
    await send(chatId, result.ok ? result.message : result.error);
    return true;
  }
  if (row.status !== "editing") return false;

  const store = await loadTelegramStore(admin, userId);
  setDisplayPreferences({ currency: store.profile.currency, locale: store.profile.locale });
  const revised = reviseReceiptDraft(store, row.draft, text);
  if (!revised.ok) {
    await send(chatId, revised.text);
    return true;
  }
  const { error } = await admin
    .from("telegram_receipt_drafts")
    .update({
      draft: revised.draft,
      status: "pending",
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    })
    .eq("chat_id", chatId);
  if (error) {
    await send(chatId, "Koreksi gagal disimpan. Coba lagi beberapa saat.");
    return true;
  }
  await send(chatId, formatReceiptConfirmation(revised.draft), {
    inlineKeyboard: RECEIPT_CONFIRM_KEYBOARD,
  });
  return true;
}

async function handleTelegramCallback(
  admin: SupabaseClient,
  callback: NonNullable<TelegramUpdate["callback_query"]>,
  send: SendMessage,
): Promise<void> {
  const callbackId = callback.id;
  const chatId = callback.message?.chat?.id;
  const messageId = callback.message?.message_id;
  if (!callbackId) return;
  if (!chatId) {
    await answerTelegramCallback(callbackId);
    return;
  }
  const data = callback.data ?? "";
  if (!data.startsWith("rcpt:")) {
    await answerTelegramCallback(callbackId);
    return;
  }
  const { data: link } = await admin
    .from("telegram_links")
    .select("user_id")
    .eq("chat_id", chatId)
    .maybeSingle();
  if (!link) {
    await answerTelegramCallback(callbackId, "Akun belum tertaut.");
    return;
  }
  const userId = String((link as Row).user_id);
  const blocked = await telegramAccessBlock(admin, userId);
  if (blocked) {
    await answerTelegramCallback(callbackId, "Bot Telegram tidak tersedia di paket ini.");
    if (messageId) await clearTelegramInlineKeyboard(chatId, messageId);
    await send(chatId, blocked);
    return;
  }
  const action = data.slice("rcpt:".length);
  const row = await loadDraft(admin, chatId, userId);
  if (!row) {
    await answerTelegramCallback(callbackId, "Konfirmasi sudah tidak tersedia.");
    if (messageId) await clearTelegramInlineKeyboard(chatId, messageId);
    return;
  }

  if (action === "cancel") {
    await removeDraft(admin, chatId);
    await answerTelegramCallback(callbackId, "Dibatalkan");
    if (messageId) await clearTelegramInlineKeyboard(chatId, messageId);
    await send(chatId, "Dibatalkan. Tidak ada data yang diubah.");
    return;
  }
  if (action === "edit") {
    const { error } = await admin
      .from("telegram_receipt_drafts")
      .update({
        status: "editing",
        expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      })
      .eq("chat_id", chatId);
    await answerTelegramCallback(callbackId, error ? "Gagal membuka koreksi" : "Kirim koreksi");
    if (messageId) await clearTelegramInlineKeyboard(chatId, messageId);
    if (error) {
      await send(chatId, "Gagal membuka mode koreksi. Coba lagi beberapa saat.");
      return;
    }
    const example =
      row.draft.kind === "wallet_balance"
        ? '"set saldo BCA 2jt"'
        : '"pengeluaran 50000 Belanja pakai BCA"';
    await send(chatId, `Kirim koreksi dalam satu pesan, contoh:\n${example}\natau ketik "batal".`);
    return;
  }
  if (action === "save") {
    const result = await confirmDraftSave(admin, userId, chatId, row);
    await answerTelegramCallback(callbackId, result.ok ? "Tersimpan" : "Gagal menyimpan");
    if (result.ok) {
      if (messageId) await clearTelegramInlineKeyboard(chatId, messageId);
      await send(chatId, result.message);
    } else {
      await send(chatId, result.error);
    }
    return;
  }
  await answerTelegramCallback(callbackId);
}

export async function POST(request: Request) {
  const config = getTelegramConfig();
  if (!config) {
    return NextResponse.json({ ok: false, error: "Telegram belum dikonfigurasi." }, { status: 503 });
  }
  const secret = request.headers.get("x-telegram-bot-api-secret-token");
  if (!secret || !safeEqualText(secret, config.webhookSecret)) {
    return NextResponse.json({ ok: false, error: "Tidak diizinkan." }, { status: 401 });
  }
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "Supabase service role belum dikonfigurasi." }, { status: 503 });
  }
  const webAppUrl = resolveTelegramWebAppUrl(new URL(request.url).origin);
  const send: SendMessage = (targetChatId, message, options = {}) =>
    sendTelegramMessage(targetChatId, message, { webAppUrl, ...options });

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  const rateChatId = update.message?.chat?.id ?? update.callback_query?.message?.chat?.id;
  if (rateChatId) {
    const generalLimit = checkRateLimit(`telegram-general:${rateChatId}`, 60, 60_000);
    if (!generalLimit.allowed) return NextResponse.json({ ok: true });
  }

  if (update.callback_query) {
    try {
      await handleTelegramCallback(admin, update.callback_query, send);
    } catch {
      // Webhook Telegram harus selalu dibalas 200 agar update tidak dikirim ulang terus-menerus.
    }
    return NextResponse.json({ ok: true });
  }

  const chatId = update.message?.chat?.id;
  if (!chatId) return NextResponse.json({ ok: true });
  const text = update.message?.text ?? "";
  const hasImage = Boolean(
    update.message?.photo?.length ||
      (update.message?.document && /^image\//i.test(update.message.document.mime_type ?? "")),
  );
  if (!text && !hasImage) return NextResponse.json({ ok: true });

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
        const blocked = await telegramAccessBlock(admin, userId);
        if (blocked) {
          await send(chatId, blocked);
          return NextResponse.json({ ok: true });
        }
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

    const blocked = await telegramAccessBlock(admin, userId);
    if (blocked) {
      await send(chatId, blocked);
      return NextResponse.json({ ok: true });
    }

    if (hasImage && update.message) {
      await handleReceiptPhoto(admin, chatId, userId, update.message, send);
      return NextResponse.json({ ok: true });
    }

    if (!parsed && text) {
      const handled = await handlePendingReceiptText(admin, chatId, userId, text, send);
      if (handled) return NextResponse.json({ ok: true });
    }

    if (!parsed) {
      const limit = checkRateLimit(`telegram-ai:${chatId}`, 8, 60_000);
      if (!limit.allowed) {
        await send(chatId, `Terlalu banyak pertanyaan. Tunggu ${limit.retryAfter} detik lalu coba lagi.`);
        return NextResponse.json({ ok: true });
      }
      const { entitlements } = await getPlanInfoForUser(admin, userId);
      if (entitlements.aiMessagesPerMonth <= 0) {
        await send(chatId, featureMessage(entitlements, "AI Assistant"));
        return NextResponse.json({ ok: true });
      }
      const quota = await consumeMonthlyQuota(
        admin,
        userId,
        "ai_chat",
        entitlements.aiMessagesPerMonth,
        "AI Assistant",
        entitlements,
      );
      if (!quota.allowed) {
        await send(chatId, quota.error ?? "Kuota AI Assistant sudah habis.");
        return NextResponse.json({ ok: true });
      }
      const store = await loadTelegramStore(admin, userId);
      if (store.profile.hide_balances) {
        await send(chatId, telegramPrivacyAiMessage());
        return NextResponse.json({ ok: true });
      }
      setDisplayPreferences({ currency: store.profile.currency, locale: store.profile.locale });
      const command = parseAiCommand(store, text);
      if (command.status === "clarify") {
        await send(chatId, command.text);
        return NextResponse.json({ ok: true });
      }
      if (command.status === "command") {
        const action = command.command;
        if (action.kind === "update_wallet_balance" || action.kind === "update_all_wallet_balances") {
          const targetIds =
            action.kind === "update_wallet_balance" ? [action.target_id] : action.target_ids;
          const target = action.payload.target_balance;
          let failed = false;
          for (const walletId of targetIds) {
            const wallet = store.wallets.find((item) => item.id === walletId);
            if (!wallet) {
              await send(chatId, "Dompet tidak ditemukan.");
              return NextResponse.json({ ok: true });
            }
            const nextAdjustment =
              Math.round(((wallet.balance_adjustment ?? 0) + (target - wallet.current_balance)) * 100) / 100;
            const { error: updateError } = await admin
              .from("wallets")
              .update({ balance_adjustment: nextAdjustment, current_balance: target })
              .eq("id", wallet.id)
              .eq("user_id", userId);
            if (updateError) {
              failed = true;
              break;
            }
          }
          if (failed) {
            await send(
              chatId,
              "Saldo dompet gagal diperbarui. Pastikan migrasi database terbaru sudah dijalankan, lalu coba lagi.",
            );
            return NextResponse.json({ ok: true });
          }
          await send(chatId, action.summary);
          return NextResponse.json({ ok: true });
        }
        const result = await executeTelegramCommand(admin, userId, action);
        await send(chatId, result.ok ? result.message : result.error);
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
    setDisplayPreferences({ currency: store.profile.currency, locale: store.profile.locale });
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
