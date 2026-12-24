import type { AppStore } from "./types";
import type { ReceiptDraft } from "./ai/receipt";
import {
  summarizeTransactionPayload,
  summarizeWalletBalanceDraft,
} from "./ai/receipt";
import { parseAiCommand } from "./ai/commands";
import { MAX_RECEIPT_BYTES } from "./validation";
import type { TelegramInlineButton } from "./telegram";

const CONFIDENCE_LABELS: Record<string, string> = {
  high: "yakin",
  medium: "cukup yakin",
  low: "kurang yakin",
};

export const RECEIPT_CONFIRM_KEYBOARD: TelegramInlineButton[][] = [
  [
    { text: "Simpan", callback_data: "rcpt:save" },
    { text: "Ubah", callback_data: "rcpt:edit" },
    { text: "Batal", callback_data: "rcpt:cancel" },
  ],
];

export interface DownloadedTelegramImage {
  buffer: Buffer;
  dataUrl: string;
  mime: string;
  name: string;
}

export async function downloadTelegramImage(
  fileId: string,
): Promise<{ ok: true; image: DownloadedTelegramImage } | { ok: false; error: string }> {
  const token = (process.env.TELEGRAM_BOT_TOKEN ?? "").trim();
  if (!token) return { ok: false, error: "Bot Telegram belum dikonfigurasi." };
  try {
    const infoResponse = await fetch(
      `https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`,
      { signal: AbortSignal.timeout(15_000) },
    );
    if (!infoResponse.ok) {
      return { ok: false, error: "Gambar tidak bisa diambil dari Telegram. Coba kirim ulang." };
    }
    const info = (await infoResponse.json()) as {
      ok?: boolean;
      result?: { file_path?: string };
    };
    const filePath = info.result?.file_path;
    if (!info.ok || !filePath) {
      return { ok: false, error: "Gambar tidak bisa diambil dari Telegram. Coba kirim ulang." };
    }
    const rawExt = filePath.split(".").pop()?.toLowerCase() ?? "jpg";
    const ext = rawExt === "jpeg" ? "jpg" : rawExt;
    const mime =
      ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : ext === "jpg" ? "image/jpeg" : "";
    if (!mime) {
      return { ok: false, error: "Gambar harus JPG, PNG, atau WebP." };
    }
    const fileResponse = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`, {
      signal: AbortSignal.timeout(20_000),
    });
    if (!fileResponse.ok) {
      return { ok: false, error: "Gambar tidak bisa diambil dari Telegram. Coba kirim ulang." };
    }
    const arrayBuffer = await fileResponse.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_RECEIPT_BYTES) {
      return { ok: false, error: "Ukuran gambar maksimal 5 MB. Kirim foto dengan ukuran lebih kecil." };
    }
    const buffer = Buffer.from(arrayBuffer);
    const dataUrl = `data:${mime};base64,${buffer.toString("base64")}`;
    return {
      ok: true,
      image: { buffer, dataUrl, mime, name: `telegram-struk.${ext}` },
    };
  } catch {
    return { ok: false, error: "Gambar belum bisa diambil. Coba kirim ulang beberapa saat." };
  }
}

export function formatReceiptConfirmation(draft: ReceiptDraft): string {
  if (draft.kind === "clarify") return draft.text;
  const confidence = CONFIDENCE_LABELS[draft.confidence] ?? "cukup yakin";
  if (draft.kind === "wallet_balance") {
    return [
      "Aku baca gambar ini:",
      "",
      draft.summary,
      `Keyakinan bacaan: ${confidence}.`,
      ...(draft.note ? [`Catatan: ${draft.note}`] : []),
      "",
      "Gambar hanya dipakai untuk membaca data, tidak disimpan.",
      "Tekan Simpan untuk mengubah saldo, Ubah untuk koreksi, atau Batal.",
    ].join("\n");
  }
  return [
    "Aku baca gambar ini:",
    "",
    draft.summary,
    `Merchant: ${draft.merchant}`,
    ...(draft.items.length > 0 ? [`Item: ${draft.items.length} item`] : []),
    `Keyakinan bacaan: ${confidence}.`,
    ...(draft.note ? [`Catatan: ${draft.note}`] : []),
    "",
    "Gambar hanya dipakai untuk membaca data, tidak disimpan.",
    "Tekan Simpan untuk mencatat transaksi, Ubah untuk koreksi, atau Batal.",
  ].join("\n");
}

export type ReceiptRevision =
  | { ok: true; draft: ReceiptDraft }
  | { ok: false; text: string };

export function reviseReceiptDraft(store: AppStore, draft: ReceiptDraft, text: string): ReceiptRevision {
  if (draft.kind === "clarify") {
    return {
      ok: false,
      text: "Draf ini belum bisa dikoreksi. Kirim foto ulang atau ketik perintah biasa.",
    };
  }
  const parsed = parseAiCommand(store, text);
  if (parsed.status === "clarify") return { ok: false, text: parsed.text };
  if (parsed.status === "none") {
    return {
      ok: false,
      text: 'Koreksi belum terbaca. Contoh: "pengeluaran 50000 Belanja pakai BCA" atau "set saldo BCA 2jt". Ketik "batal" untuk membatalkan.',
    };
  }
  const command = parsed.command;
  if (draft.kind === "transaction") {
    if (command.kind !== "create_transaction" || command.payload.type === "transfer") {
      return {
        ok: false,
        text: 'Untuk koreksi transaksi, tulis jenis dan nominalnya. Contoh: "pengeluaran 50000 Belanja pakai BCA".',
      };
    }
    const payload = {
      ...draft.payload,
      type: command.payload.type,
      amount: command.payload.amount,
      date: command.payload.date,
      wallet_id: command.payload.wallet_id,
      category_id: command.payload.category_id,
      to_wallet_id: null,
      description: command.payload.description || draft.payload.description,
      payment_method: command.payload.payment_method,
    };
    return {
      ok: true,
      draft: { ...draft, payload, summary: summarizeTransactionPayload(store, payload) },
    };
  }
  if (command.kind !== "update_wallet_balance") {
    return { ok: false, text: 'Untuk koreksi saldo, tulis misalnya "set saldo BCA 2jt".' };
  }
  const wallet = store.wallets.find((item) => item.id === command.target_id);
  if (!wallet) return { ok: false, text: "Dompet tidak ditemukan." };
  return {
    ok: true,
    draft: {
      ...draft,
      target_id: wallet.id,
      wallet_name: wallet.name,
      target_balance: command.payload.target_balance,
      current_balance: wallet.current_balance,
      summary: summarizeWalletBalanceDraft(
        wallet.name,
        wallet.current_balance,
        command.payload.target_balance,
      ),
    },
  };
}
