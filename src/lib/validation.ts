import { z } from "zod";
import type { CurrencyCode, LanguageCode, WorkspaceInviteRole, WorkspaceKind, WorkspaceRole } from "./types";

export const WORKSPACE_KINDS = ["family", "class", "couple", "other"] as const;
export const WORKSPACE_KIND_LABELS: Record<WorkspaceKind, string> = {
  family: "Keluarga",
  class: "Kas kelas",
  couple: "Pasangan",
  other: "Lainnya",
};

export const WORKSPACE_ROLES = ["owner", "admin", "member", "viewer"] as const;
export const WORKSPACE_ROLE_LABELS: Record<WorkspaceRole, string> = {
  owner: "Pemilik",
  admin: "Admin",
  member: "Anggota",
  viewer: "Hanya lihat",
};

export const WORKSPACE_INVITE_ROLES = ["admin", "member", "viewer"] as const;
export const WORKSPACE_INVITE_ROLE_LABELS: Record<WorkspaceInviteRole, string> = {
  admin: "Admin",
  member: "Anggota",
  viewer: "Hanya lihat",
};

export const PALETTE = [
  "#10B981",
  "#3B82F6",
  "#8B5CF6",
  "#F59E0B",
  "#F43F5E",
  "#06B6D4",
  "#84CC16",
  "#FB923C",
] as const;

export const COLOR_PRESETS = [
  ...PALETTE,
  "#0EA5E9",
  "#14B8A6",
  "#22C55E",
  "#EAB308",
  "#EF4444",
  "#EC4899",
  "#6366F1",
  "#64748B",
] as const;

export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

export const WALLET_TYPES = ["bank", "ewallet", "cash", "marketplace", "investment", "other"] as const;
export const WALLET_TYPE_LABELS: Record<(typeof WALLET_TYPES)[number], string> = {
  bank: "Bank",
  ewallet: "Dompet digital",
  cash: "Tunai",
  marketplace: "Marketplace",
  investment: "Rekening investasi",
  other: "Lainnya",
};

export const ASSET_CATEGORIES = ["gold", "mutual_fund", "bond", "property", "vehicle", "other"] as const;
export const ASSET_CATEGORY_LABELS: Record<(typeof ASSET_CATEGORIES)[number], string> = {
  gold: "Emas",
  mutual_fund: "Reksa dana",
  bond: "Obligasi",
  property: "Properti",
  vehicle: "Kendaraan",
  other: "Lainnya",
};

export const PAYMENT_METHODS = [
  "cash",
  "debit",
  "credit",
  "bank_transfer",
  "ewallet",
  "qris",
  "other",
] as const;
export const PAYMENT_METHOD_LABELS: Record<(typeof PAYMENT_METHODS)[number], string> = {
  cash: "Tunai",
  debit: "Kartu debit",
  credit: "Kartu kredit",
  bank_transfer: "Transfer bank",
  ewallet: "Dompet digital",
  qris: "QRIS",
  other: "Lainnya",
};

export const WALLET_ICONS = ["landmark", "smartphone", "banknote", "line-chart", "wallet", "credit-card", "store", "coins"] as const;
export const GOAL_ICONS = ["shield", "laptop", "plane", "home", "car", "gift", "graduation-cap", "piggy-bank"] as const;
export const CATEGORY_ICONS = [
  "utensils",
  "bus",
  "graduation-cap",
  "home",
  "receipt",
  "clapperboard",
  "heart-pulse",
  "shopping-bag",
  "circle-ellipsis",
  "wallet",
  "laptop",
  "store",
  "tag",
  "trending-up",
  "gift",
  "plus-circle",
] as const;

export const RECEIPT_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
export const MAX_REPORT_ROWS = 10_000;
export const AI_DAILY_QUOTA = 30;
export const AI_MAX_INPUT = 1000;

export const transactionSchema = z
  .object({
    type: z.enum(["income", "expense", "transfer"]),
    amount: z.number({ error: "Nominal wajib diisi" }).finite("Nominal tidak valid").positive("Nominal harus lebih dari 0"),
    date: z.string().min(10, "Tanggal wajib diisi"),
    wallet_id: z.string().min(1, "Pilih dompet"),
    category_id: z.string().nullable(),
    to_wallet_id: z.string().nullable(),
    description: z.string().trim().max(160, "Deskripsi maksimal 160 karakter"),
    payment_method: z.enum(PAYMENT_METHODS),
    receipt_data_url: z.string().nullable().optional(),
    receipt_name: z.string().nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.type === "transfer") {
      if (!value.to_wallet_id) {
        ctx.addIssue({ code: "custom", path: ["to_wallet_id"], message: "Pilih dompet tujuan" });
      }
      if (value.to_wallet_id && value.to_wallet_id === value.wallet_id) {
        ctx.addIssue({ code: "custom", path: ["to_wallet_id"], message: "Dompet tujuan tidak boleh sama dengan dompet asal" });
      }
    } else if (!value.category_id) {
      ctx.addIssue({ code: "custom", path: ["category_id"], message: "Pilih kategori" });
    }
  });

export type TransactionFormInput = z.infer<typeof transactionSchema>;

export const workspaceSchema = z.object({
  name: z.string().trim().min(1, "Nama ruang wajib diisi.").max(80, "Nama ruang maksimal 80 karakter."),
  kind: z.enum(WORKSPACE_KINDS),
  kind_label: z.string().trim().max(40, "Nama jenis ruang maksimal 40 karakter.").nullable().optional(),
  require_approval: z.boolean(),
});

export type WorkspaceFormInput = z.infer<typeof workspaceSchema>;

export const workspaceTransactionSchema = z
  .object({
    type: z.enum(["income", "expense", "transfer"]),
    amount: z.number({ error: "Nominal wajib diisi" }).finite("Nominal tidak valid").positive("Nominal harus lebih dari 0"),
    date: z.string().min(10, "Tanggal wajib diisi"),
    wallet_id: z.string().min(1, "Pilih dompet"),
    category_id: z.string().nullable(),
    to_wallet_id: z.string().nullable(),
    description: z.string().trim().max(160, "Deskripsi maksimal 160 karakter"),
    payment_method: z.enum(PAYMENT_METHODS),
  })
  .superRefine((value, ctx) => {
    if (value.type === "transfer") {
      if (!value.to_wallet_id) {
        ctx.addIssue({ code: "custom", path: ["to_wallet_id"], message: "Pilih dompet tujuan" });
      }
      if (value.to_wallet_id && value.to_wallet_id === value.wallet_id) {
        ctx.addIssue({ code: "custom", path: ["to_wallet_id"], message: "Dompet tujuan tidak boleh sama dengan dompet asal" });
      }
    } else if (!value.category_id) {
      ctx.addIssue({ code: "custom", path: ["category_id"], message: "Pilih kategori" });
    }
  });

export type WorkspaceTransactionFormInput = z.infer<typeof workspaceTransactionSchema>;

export interface WorkspaceWalletFormInput {
  name: string;
  type: (typeof WALLET_TYPES)[number];
  institution?: string;
  initial_balance: number;
  color: string;
  icon: string;
}

export interface WorkspaceInviteFormInput {
  role: WorkspaceInviteRole;
  expires_in_days: number;
  max_uses: number | null;
}

export const BUDGET_PERIODS = ["daily", "weekly", "monthly"] as const;
export const BUDGET_PERIOD_LABELS: Record<(typeof BUDGET_PERIODS)[number], string> = {
  daily: "Harian",
  weekly: "Mingguan",
  monthly: "Bulanan",
};

export const REMINDER_REPEATS = ["none", "daily", "weekly", "monthly"] as const;
export const REMINDER_REPEAT_LABELS: Record<(typeof REMINDER_REPEATS)[number], string> = {
  none: "Sekali",
  daily: "Harian",
  weekly: "Mingguan",
  monthly: "Bulanan",
};

export interface WalletFormInput {
  name: string;
  type: (typeof WALLET_TYPES)[number];
  institution?: string;
  initial_balance: number;
  color: string;
  icon: string;
}

export interface CategoryFormInput {
  name: string;
  type: "income" | "expense";
  color: string;
  icon: string;
}

export interface AssetFormInput {
  name: string;
  category: (typeof ASSET_CATEGORIES)[number];
  purchase_date: string;
  purchase_price: number;
  quantity: number;
  unit: string;
  current_value: number | null;
  auto_valuation?: boolean;
  notes: string;
}

export interface GoalFormInput {
  name: string;
  target_amount: number;
  deadline: string;
  start_date: string;
  icon: string;
  color: string;
  notes: string;
}

export interface ContributionFormInput {
  amount: number;
  date: string;
  note: string;
}

export interface BudgetFormInput {
  category_id: string | null;
  amount: number;
  warn_pct: number;
  period: "daily" | "weekly" | "monthly";
}

export interface ReminderFormInput {
  title: string;
  amount: number | null;
  due_date: string;
  repeat: "none" | "monthly" | "weekly" | "daily";
  remind_time: string | null;
  remind_before_days: number;
}

export interface PortfolioTransactionFormInput {
  symbol: string;
  type: "buy" | "sell";
  lots: number;
  price_per_share: number;
  fee: number;
  transaction_date: string;
  note: string;
  wallet_id?: string | null;
}

export interface DividendFormInput {
  symbol: string;
  amount: number;
  payment_date: string;
  note: string;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidPhone(phone: string, options?: { required?: boolean }): boolean {
  const trimmed = phone.trim();
  if (!trimmed) return !options?.required;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return false;
  return /^\+?[0-9\s().-]+$/.test(trimmed);
}

export interface CountryOption {
  code: CurrencyCode;
  label: string;
  shortLabel: string;
  flag: string;
  countryFlag?: string;
  country: string;
  iso: string;
  dialCode: string;
  language: LanguageCode;
  symbol: string;
  decimals: number;
  /** Perkiraan nilai 1 unit mata uang ini dalam Rupiah untuk konversi tampilan. */
  idrPerUnit: number;
}

export const CURRENCY_OPTIONS: CountryOption[] = [
  { code: "IDR", label: "IDR (Rupiah Indonesia)", shortLabel: "Rupiah", flag: "🇮🇩", country: "Indonesia", iso: "ID", dialCode: "+62", language: "id", symbol: "Rp", decimals: 0, idrPerUnit: 1 },
  { code: "MYR", label: "MYR (Ringgit Malaysia)", shortLabel: "Ringgit", flag: "🇲🇾", country: "Malaysia", iso: "MY", dialCode: "+60", language: "ms", symbol: "RM", decimals: 2, idrPerUnit: 3650 },
  { code: "SGD", label: "SGD (Singapore Dollar)", shortLabel: "Dolar Singapura", flag: "🇸🇬", country: "Singapura", iso: "SG", dialCode: "+65", language: "en", symbol: "S$", decimals: 2, idrPerUnit: 12000 },
  { code: "USD", label: "USD (US Dollar)", shortLabel: "Dolar AS", flag: "🇺🇸", country: "Amerika Serikat", iso: "US", dialCode: "+1", language: "en", symbol: "$", decimals: 2, idrPerUnit: 16200 },
  { code: "JPY", label: "JPY (Yen)", shortLabel: "Yen Jepang", flag: "🇯🇵", country: "Jepang", iso: "JP", dialCode: "+81", language: "ja", symbol: "¥", decimals: 0, idrPerUnit: 105 },
  { code: "CNY", label: "CNY (Yuan)", shortLabel: "Yuan Tiongkok", flag: "🇨🇳", country: "Tiongkok", iso: "CN", dialCode: "+86", language: "zh", symbol: "¥", decimals: 2, idrPerUnit: 2230 },
  { code: "EUR", label: "EUR (Euro Eropa)", shortLabel: "Euro Eropa", flag: "🇪🇺", countryFlag: "🇩🇪", country: "Jerman", iso: "DE", dialCode: "+49", language: "de", symbol: "€", decimals: 2, idrPerUnit: 17600 },
  { code: "SAR", label: "SAR (Saudi Riyal)", shortLabel: "Riyal Saudi", flag: "🇸🇦", country: "Arab Saudi", iso: "SA", dialCode: "+966", language: "ar", symbol: "SAR", decimals: 2, idrPerUnit: 4320 },
];

export const LANGUAGE_OPTIONS: Array<{
  code: LanguageCode;
  label: string;
  native: string;
  flag: string;
  dir: "ltr" | "rtl";
}> = [
  { code: "id", label: "Bahasa Indonesia", native: "Bahasa Indonesia", flag: "🇮🇩", dir: "ltr" },
  { code: "ms", label: "Bahasa Melayu", native: "Bahasa Melayu", flag: "🇲🇾", dir: "ltr" },
  { code: "en", label: "English", native: "English", flag: "🇬🇧", dir: "ltr" },
  { code: "ja", label: "日本語", native: "日本語", flag: "🇯🇵", dir: "ltr" },
  { code: "zh", label: "简体中文", native: "简体中文", flag: "🇨🇳", dir: "ltr" },
  { code: "de", label: "Deutsch", native: "Deutsch", flag: "🇩🇪", dir: "ltr" },
  { code: "ar", label: "العربية", native: "العربية", flag: "🇸🇦", dir: "rtl" },
];

export function isValidCurrency(value: string): value is CurrencyCode {
  return CURRENCY_OPTIONS.some((item) => item.code === value);
}

export function isValidLanguage(value: string): value is LanguageCode {
  return LANGUAGE_OPTIONS.some((item) => item.code === value);
}

export function countryByCurrency(currency: CurrencyCode): CountryOption {
  return CURRENCY_OPTIONS.find((item) => item.code === currency) ?? CURRENCY_OPTIONS[0];
}

export function languageOption(locale: LanguageCode) {
  return LANGUAGE_OPTIONS.find((item) => item.code === locale) ?? LANGUAGE_OPTIONS[0];
}

const PHONE_GROUPS: Record<string, number[]> = {
  ID: [3, 4, 4],
  MY: [2, 3, 4],
  SG: [3, 4, 4],
  US: [3, 3, 4],
  JP: [3, 4, 4],
  CN: [3, 4, 4],
  DE: [3, 4, 4],
  SA: [2, 3, 4],
};

export function phoneDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function formatPhoneNational(digits: string, iso: string): string {
  const groups = PHONE_GROUPS[iso] ?? [3, 4, 4];
  const chunks: string[] = [];
  let index = 0;
  for (const size of groups) {
    if (index >= digits.length) break;
    chunks.push(digits.slice(index, index + size));
    index += size;
  }
  if (index < digits.length) chunks.push(digits.slice(index));
  return chunks.join("-");
}

export function findCountryByPhone(value: string): CountryOption | null {
  const digits = phoneDigits(value);
  if (!digits) return null;
  const sorted = [...CURRENCY_OPTIONS].sort((a, b) => phoneDigits(b.dialCode).length - phoneDigits(a.dialCode).length);
  for (const country of sorted) {
    if (digits.startsWith(phoneDigits(country.dialCode))) return country;
  }
  return null;
}

export function phoneMaxNationalDigits(country: CountryOption): number {
  return Math.max(4, 15 - phoneDigits(country.dialCode).length);
}

export function passwordIssue(password: string): string | null {
  if (password.length < 8) return "Kata sandi minimal 8 karakter.";
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "Kata sandi harus memuat huruf dan angka.";
  }
  return null;
}

export function validateReceiptDataUrl(dataUrl: string): string | null {
  const match = /^data:([a-z/+-]+);base64,(.*)$/.exec(dataUrl);
  if (!match) return "Format lampiran tidak dikenali.";
  const mime = match[1];
  if (!(RECEIPT_MIME_TYPES as readonly string[]).includes(mime)) {
    return "Tipe lampiran harus JPG, PNG, WebP, atau PDF.";
  }
  const base64 = match[2] ?? "";
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const bytes = Math.floor((base64.length * 3) / 4) - padding;
  if (bytes > MAX_RECEIPT_BYTES) return "Ukuran lampiran maksimal 5 MB.";
  return null;
}

export function isPositiveAmount(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value <= 9_999_999_999_999;
}
