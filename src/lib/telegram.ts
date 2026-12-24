import type { AppStore } from "./types";
import {
  getBudgetProgress,
  getCurrentMonthSummary,
  getWalletTotal,
} from "./finance";
import {
  currentYearMonth,
  formatDateID,
  formatMonthYear,
  formatPercent,
  formatRupiah,
  todayISO,
} from "./format";
import {
  daysUntilReminder,
  getUpcomingReminders,
  nextReminderDue,
  reminderStatusLabel,
} from "./reminders";

export const TELEGRAM_COMMANDS = [
  { command: "/ringkasan", description: "Ringkasan pemasukan dan pengeluaran bulan ini" },
  { command: "/saldo", description: "Total dan rincian saldo dompet" },
  { command: "/anggaran", description: "Status anggaran bulan ini" },
  { command: "/pengingat", description: "Daftar pengingat aktif" },
  { command: "/bantuan", description: "Bantuan dan daftar perintah" },
] as const;

export interface ParsedTelegramCommand {
  command: string;
  args: string;
}

export function parseTelegramCommand(text: string): ParsedTelegramCommand | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("/")) return null;
  const [head, ...rest] = trimmed.split(/\s+/);
  const command = head.slice(1).split("@")[0]?.toLowerCase() ?? "";
  if (!command) return null;
  return { command, args: rest.join(" ").trim() };
}

export function telegramHelpMessage(linked: boolean): string {
  const lines = [
    "PantauDuit - bantuan bot",
    "",
    ...TELEGRAM_COMMANDS.map((item) => `${item.command} - ${item.description}`),
    "",
    "Kirim pertanyaan bebas, misalnya \"Berapa saldo dompet saya?\" atau \"Bagaimana kondisi keuangan saya bulan ini?\", untuk bertanya ke AI Assistant.",
    "Kirim foto struk atau tangkapan layar mutasi rekening untuk dicatat lewat tombol konfirmasi.",
    "Bot hanya membaca data akun yang tertaut. Nominal disembunyikan jika mode privasi aktif di aplikasi.",
  ];
  if (!linked) {
    lines.push("", "Akun belum tertaut. Buka aplikasi PantauDuit > Pengaturan > Pengingat, buat kode penautan, lalu kirim /start KODE di chat ini.");
  }
  return lines.join("\n");
}

export function telegramPrivacyAiMessage(): string {
  return [
    "Mode privasi sedang aktif di aplikasi PantauDuit.",
    "Nominal disembunyikan sehingga pertanyaan bebas ke AI dinonaktifkan sementara.",
    "Matikan mode privasi di aplikasi untuk bertanya lewat AI, atau gunakan /ringkasan, /saldo, /anggaran, /pengingat.",
  ].join("\n");
}

export function telegramUnlinkedMessage(): string {
  return [
    "Akun Telegram ini belum tertaut ke PantauDuit.",
    "Buka aplikasi PantauDuit > Pengaturan > Pengingat > Buat kode penautan, lalu kirim /start KODE di sini.",
  ].join("\n");
}

export function telegramLinkSuccessMessage(name: string): string {
  return [
    `Akun PantauDuit${name ? ` milik ${name}` : ""} berhasil ditautkan.`,
    "Ketik /bantuan untuk melihat daftar menu, atau langsung kirim pertanyaan ke AI Assistant.",
  ].join("\n");
}

export function telegramLinkFailedMessage(): string {
  return "Kode penautan tidak valid atau sudah kedaluwarsa. Buat kode baru di aplikasi PantauDuit > Pengingat.";
}

function moneyOf(store: AppStore, value: number): string {
  return store.profile.hide_balances ? "Rp••••••" : formatRupiah(value);
}

export function formatSummaryMessage(store: AppStore): string {
  const { year, month } = currentYearMonth();
  const summary = getCurrentMonthSummary(store);
  const rate = summary.saving_rate === null ? "N/A" : formatPercent(summary.saving_rate);
  return [
    `Ringkasan ${formatMonthYear(year, month)}`,
    `Pemasukan: ${moneyOf(store, summary.income)}`,
    `Pengeluaran: ${moneyOf(store, summary.expense)}`,
    `Arus kas bersih: ${moneyOf(store, summary.net)}`,
    `Saving rate: ${store.profile.hide_balances ? "••••" : rate}`,
    "",
    "Transfer tidak dihitung sebagai pemasukan atau pengeluaran.",
  ].join("\n");
}

export function formatBalanceMessage(store: AppStore): string {
  const wallets = store.wallets.filter((wallet) => !wallet.is_archived);
  if (wallets.length === 0) return "Belum ada dompet aktif.";
  const lines = [`Saldo dompet (${wallets.length} aktif)`, `Total: ${moneyOf(store, getWalletTotal(store))}`];
  for (const wallet of wallets) {
    lines.push(`- ${wallet.name}: ${moneyOf(store, wallet.current_balance)}`);
  }
  return lines.join("\n");
}

export function formatBudgetMessage(store: AppStore): string {
  const { year, month } = currentYearMonth();
  const progress = getBudgetProgress(store, year, month);
  if (progress.length === 0) return "Belum ada anggaran. Atur di menu Anggaran pada aplikasi.";
  const lines = [`Anggaran ${formatMonthYear(year, month)}`];
  for (const item of progress) {
    const label = item.status === "exceeded" ? "Terlampaui" : item.status === "warning" ? "Waspada" : "Aman";
    if (store.profile.hide_balances) {
      lines.push(`- ${item.category_name}: ${label} (nominal disembunyikan)`);
    } else {
      lines.push(
        `- ${item.category_name}: ${formatRupiah(item.spent)} / ${formatRupiah(item.budget.amount)} (${formatPercent(item.pct)}) ${label}`,
      );
    }
  }
  return lines.join("\n");
}

export function formatRemindersMessage(store: AppStore): string {
  const upcoming = getUpcomingReminders(store);
  if (upcoming.length === 0) return "Belum ada pengingat aktif. Tambahkan di menu Pengingat pada aplikasi.";
  const lines = ["Pengingat aktif:"];
  for (const item of upcoming.slice(0, 15)) {
    const reminder = item.reminder;
    const amount = reminder.amount ? ` - ${moneyOf(store, reminder.amount)}` : "";
    lines.push(`- ${reminder.title}: ${formatDateID(item.next_due)} (${reminderStatusLabel(item.days_left)})${amount}`);
  }
  if (upcoming.length > 15) lines.push(`... dan ${upcoming.length - 15} pengingat lain.`);
  return lines.join("\n");
}

export function formatReminderNotification(store: AppStore, reminder: AppStore["reminders"][number]): string {
  const today = todayISO();
  const daysLeft = daysUntilReminder(reminder, today);
  const due = nextReminderDue(reminder, today);
  const lines = [
    `Pengingat: ${reminder.title}`,
    `Jatuh tempo ${formatDateID(due)} (${reminderStatusLabel(daysLeft)})`,
  ];
  if (reminder.amount) lines.push(`Nominal: ${moneyOf(store, reminder.amount)}`);
  if (store.profile.hide_balances) lines.push("Mode privasi aktif: nominal disembunyikan.");
  return lines.join("\n");
}

export interface TelegramConfig {
  botToken: string;
  botUsername: string;
  webhookSecret: string;
}

export function getTelegramConfig(): TelegramConfig | null {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN ?? "").trim();
  const botUsername = (process.env.TELEGRAM_BOT_USERNAME ?? "").trim().replace(/^@/, "");
  const webhookSecret = (process.env.TELEGRAM_WEBHOOK_SECRET ?? "").trim();
  if (!botToken || !botUsername || !webhookSecret) return null;
  return { botToken, botUsername, webhookSecret };
}

export function resolveTelegramWebAppUrl(origin?: string): string | undefined {
  const configured = (process.env.NEXT_PUBLIC_APP_URL ?? process.env.APP_URL ?? "").trim().replace(/\/+$/, "");
  const base = /^https:\/\//.test(configured) ? configured : (origin ?? "").trim().replace(/\/+$/, "");
  return /^https:\/\//.test(base) ? `${base}/telegram-app` : undefined;
}

export interface TelegramInlineButton {
  text: string;
  callback_data?: string;
  web_app?: { url: string };
}

export async function sendTelegramMessage(
  chatId: number | string,
  text: string,
  options: { webAppUrl?: string; inlineKeyboard?: TelegramInlineButton[][] } = {},
): Promise<boolean> {
  const token = (process.env.TELEGRAM_BOT_TOKEN ?? "").trim();
  if (!token) return false;
  const webAppUrl = (options.webAppUrl ?? "").trim();
  const replyMarkup = options.inlineKeyboard
    ? { inline_keyboard: options.inlineKeyboard }
    : webAppUrl && /^https:\/\//.test(webAppUrl)
      ? {
          inline_keyboard: [
            [{ text: "Dashboard", web_app: { url: webAppUrl } }],
          ],
        }
      : undefined;
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function answerTelegramCallback(callbackQueryId: string, text?: string): Promise<void> {
  const token = (process.env.TELEGRAM_BOT_TOKEN ?? "").trim();
  if (!token) return;
  try {
    await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        ...(text ? { text: text.slice(0, 180) } : {}),
      }),
    });
  } catch {
    // Best-effort; callback tetap diproses walau jawaban spinner gagal dikirim.
  }
}

export async function clearTelegramInlineKeyboard(chatId: number | string, messageId: number): Promise<void> {
  const token = (process.env.TELEGRAM_BOT_TOKEN ?? "").trim();
  if (!token) return;
  try {
    await fetch(`https://api.telegram.org/bot${token}/editMessageReplyMarkup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        reply_markup: { inline_keyboard: [] },
      }),
    });
  } catch {
    // Best-effort; tombol lama tidak berbahaya karena draf sudah dihapus.
  }
}
