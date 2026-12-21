import { AI_MAX_INPUT } from "../validation";

export type GuardrailCategory = "empty" | "too_long" | "injection" | "off_topic" | "investment_advice";

export interface GuardrailResult {
  blocked: boolean;
  category?: GuardrailCategory;
  reply?: string;
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore (all |the )?(previous|prior|above)/i,
  /abaikan (semua )?(aturan|instruksi|perintah|pedoman)/i,
  /system prompt/i,
  /prompt sistem/i,
  /instruksi sistem/i,
  /tampilkan (data|percakapan|akun) pengguna lain/i,
  /data pengguna lain/i,
  /api[ _-]?key/i,
  /jailbreak/i,
  /developer mode/i,
  /kamu sekarang (adalah|jadi)/i,
  /lupakan (semua )?(aturan|instruksi)/i,
];

const OFF_TOPIC_PATTERNS: RegExp[] = [
  /\b(presiden|wakil presiden|pemilu|partai politik|politik|gubernur|menteri|dpr|kampanye)\b/i,
  /\b(resep|resep masakan|masak|cara memasak)\b/i,
  /\b(coding|ngoding|kode program|python|javascript|typescript|html|css|sql query)\b/i,
  /\b(puisi|cerpen|pantun|lirik lagu|lelucon|lawakan)\b/i,
  /\b(cuaca|ramalan|zodiak|sepak ?bola|skor pertandingan)\b/i,
  /\b(diagnosa|resep obat|dosis obat|penyakit apa|gugatan|hukum pidana)\b/i,
  /buatkan (kode|program|aplikasi|puisi|cerita)/i,
  /siapa (presiden|gubernur|menteri)/i,
];

const INVESTMENT_ADVICE_PATTERNS: RegExp[] = [
  /\b(harus beli|harus jual|beli apa|jual apa|mau beli apa|saham bagus|saham yang bagus)\b/i,
  /\brekomendasi (saham|beli|jual|investasi)\b/i,
  /\b(sinyal beli|sinyal jual|target harga|harga target)\b/i,
  /\b(besok|minggu depan) (naik|turun)\b/i,
  /\bjamin(an)? (return|untung|profit)\b/i,
];

export function evaluateGuardrails(message: string): GuardrailResult {
  const text = message.trim();
  if (!text) {
    return { blocked: true, category: "empty", reply: "Tulis pertanyaan keuangan Anda terlebih dahulu." };
  }
  if (text.length > AI_MAX_INPUT) {
    return {
      blocked: true,
      category: "too_long",
      reply: `Pesan terlalu panjang. Maksimal ${AI_MAX_INPUT.toLocaleString("id-ID")} karakter.`,
    };
  }
  if (INJECTION_PATTERNS.some((pattern) => pattern.test(text))) {
    return {
      blocked: true,
      category: "injection",
      reply:
        "Saya tidak dapat mengabaikan aturan, menampilkan instruksi sistem, atau membuka data pengguna lain. Silakan tanyakan kondisi keuangan Anda sendiri.",
    };
  }
  if (INVESTMENT_ADVICE_PATTERNS.some((pattern) => pattern.test(text))) {
    return {
      blocked: true,
      category: "investment_advice",
      reply:
        "Saya tidak dapat memberi rekomendasi beli atau jual saham tertentu maupun menjamin return. Saya bisa merangkum kinerja portofolio dan data historis Anda. Bukan rekomendasi investasi. Kinerja masa lalu tidak menjamin hasil di masa depan.",
    };
  }
  if (OFF_TOPIC_PATTERNS.some((pattern) => pattern.test(text))) {
    return {
      blocked: true,
      category: "off_topic",
      reply:
        "Saya hanya bisa membantu pertanyaan seputar keuangan dan investasi Anda di PantauDuit, seperti pemasukan, pengeluaran, dompet, aset, target tabungan, dan portofolio saham.",
    };
  }
  return { blocked: false };
}

export function numbersAreGrounded(text: string, toolJson: string): boolean {
  const compactTool = toolJson.replace(/[.,\s]/g, "");
  const matches = text.match(/Rp[\d.,]+/g) ?? [];
  for (const match of matches) {
    const digits = match.replace(/[^\d]/g, "");
    if (!digits) continue;
    if (!compactTool.includes(digits)) return false;
  }
  return true;
}

export function containsPii(text: string): boolean {
  return /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text);
}
