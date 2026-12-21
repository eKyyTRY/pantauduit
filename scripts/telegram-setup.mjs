import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index <= 0) continue;
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim().replace(/^["']|["']$/g, "");
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile(resolve(process.cwd(), ".env.local"));

const token = (process.env.TELEGRAM_BOT_TOKEN ?? "").trim();
const secret = (process.env.TELEGRAM_WEBHOOK_SECRET ?? "").trim();
const baseUrl = (process.argv[2] ?? process.env.TELEGRAM_WEBHOOK_BASE_URL ?? "").trim().replace(/\/+$/, "");

if (!token) {
  console.error("TELEGRAM_BOT_TOKEN belum diisi di .env.local.");
  process.exit(1);
}
if (!secret) {
  console.error("TELEGRAM_WEBHOOK_SECRET belum diisi di .env.local.");
  process.exit(1);
}
if (!baseUrl || !/^https:\/\//.test(baseUrl)) {
  console.error("Pakai: npm run telegram:setup -- https://domain-pantauduit.vercel.app");
  process.exit(1);
}

const commands = [
  { command: "start", description: "Tautkan akun dengan kode dari aplikasi" },
  { command: "ringkasan", description: "Ringkasan pemasukan dan pengeluaran bulan ini" },
  { command: "saldo", description: "Total dan rincian saldo dompet" },
  { command: "anggaran", description: "Status anggaran bulan ini" },
  { command: "pengingat", description: "Daftar pengingat aktif" },
  { command: "bantuan", description: "Bantuan dan daftar perintah" },
];

async function call(method, payload) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) {
    throw new Error(`${method} gagal: ${data?.description ?? response.status}`);
  }
  return data.result;
}

try {
  const webhookUrl = `${baseUrl}/api/telegram/webhook`;
  await call("setWebhook", {
    url: webhookUrl,
    secret_token: secret,
    allowed_updates: ["message"],
  });
  await call("setMyCommands", { commands });
  await call("setChatMenuButton", {
    menu_button: {
      type: "web_app",
      text: "Dashboard",
      web_app: { url: `${baseUrl}/telegram-app` },
    },
  });
  const me = await call("getMe", {});
  console.log(`Webhook aktif: ${webhookUrl}`);
  console.log(`Bot: @${me.username}`);
  console.log(`Menu Mini App: ${baseUrl}/telegram-app`);
  console.log("Perintah bot sudah didaftarkan.");
  console.log("Jadwalkan cron harian ke /api/cron/notifications dengan header Authorization: Bearer <CRON_SECRET>.");
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
