import type { SupabaseClient, User } from "@supabase/supabase-js";
import type {
  AiConversation,
  AiMessage,
  AppStore,
  Asset,
  AssetCategory,
  AssetValuation,
  Budget,
  Category,
  Dividend,
  GoalContribution,
  GoalStatus,
  NetWorthSnapshot,
  PaymentMethod,
  PortfolioSnapshot,
  PortfolioTransaction,
  Profile,
  Reminder,
  SavingGoal,
  Stock,
  StockPriceBar,
  Transaction,
  Wallet,
  WalletType,
  WatchlistItem,
  Workspace,
  WorkspaceCategory,
  WorkspaceInvite,
  WorkspaceInviteRole,
  WorkspaceKind,
  WorkspaceMember,
  WorkspaceRole,
  WorkspaceTransaction,
  WorkspaceTransactionStatus,
  WorkspaceWallet,
} from "../types";
import { createDefaultCategories } from "../seed";
import { isValidCurrency, isValidLanguage } from "../validation";
import { MASTER_STOCKS } from "../market-data/types";
import { getSupabaseAdminClient } from "./admin";

type Row = Record<string, unknown>;

export const DEFAULT_CATEGORY_FALLBACK = "cat-exp-other";

export function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = toNumber(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : null;
}

function isMissingRelationError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; message?: string };
  const code = (err.code ?? "").toUpperCase();
  const message = (err.message ?? "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    message.includes("schema cache") ||
    message.includes("does not exist")
  );
}

function toText(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function toNullableText(value: unknown): string | null {  return typeof value === "string" && value.length > 0 ? value : null;
}

function toBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  return fallback;
}

function toIsoText(value: unknown, fallback: string): string {
  if (typeof value === "string" && value.trim() !== "") return value;
  return fallback;
}

function toDateText(value: unknown): string {
  if (typeof value === "string" && value.length >= 10) return value.slice(0, 10);
  return "";
}

function isRecord(value: unknown): value is Row {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function mapProfileRow(row: Row, email: string): Profile {
  const currencyRaw = toText(row.currency, "IDR");
  const localeRaw = toText(row.locale, "id");
  return {
    id: toText(row.id),
    full_name: toText(row.full_name),
    email,
    phone: toText(row.phone, ""),
    currency: isValidCurrency(currencyRaw) ? currencyRaw : "IDR",
    timezone: toText(row.timezone, "Asia/Jakarta"),
    locale: isValidLanguage(localeRaw) ? localeRaw : "id",
    hide_balances: toBoolean(row.hide_balances),
    onboarding_completed: Boolean(row.onboarding_completed_at),
    email_verified_at: Object.prototype.hasOwnProperty.call(row, "email_verified_at")
      ? toNullableText(row.email_verified_at)
      : undefined,
    avatar_url: toNullableText(row.avatar_url),
  };
}

export function mapWalletRow(row: Row): Wallet {
  const last4 = toNullableText(row.account_number_last4);
  return {
    id: toText(row.id),
    name: toText(row.name),
    type: (toText(row.type, "other") as WalletType) || "other",
    institution: toNullableText(row.institution) ?? undefined,
    account_number_last4: last4 ?? undefined,
    initial_balance: toNumber(row.initial_balance),
    balance_adjustment: toNumber(row.balance_adjustment),
    current_balance: toNumber(row.current_balance),
    currency: "IDR",
    color: toText(row.color, "#10B981"),
    icon: toText(row.icon, "wallet"),
    is_default: toBoolean(row.is_default),
    is_archived: toBoolean(row.is_archived),
    created_at: toIsoText(row.created_at, new Date().toISOString()),
  };
}

export function mapCategoryRow(row: Row): Category {
  return {
    id: toText(row.id),
    name: toText(row.name),
    type: toText(row.type, "expense") === "income" ? "income" : "expense",
    icon: toText(row.icon, "circle-ellipsis"),
    color: toText(row.color, "#94A3B8"),
    is_default: toBoolean(row.is_default),
    is_archived: toBoolean(row.is_archived),
    sort_order: Math.trunc(toNumber(row.sort_order)),
  };
}

export function mapTransactionRow(row: Row, receiptUrl: string | null = null): Transaction {
  const type = toText(row.type, "expense");
  const method = toText(row.payment_method, "other");
  return {
    id: toText(row.id),
    type: type === "income" || type === "transfer" ? type : "expense",
    amount: toNumber(row.amount),
    occurred_at: toIsoText(row.occurred_at, new Date().toISOString()),
    category_id: toNullableText(row.category_id),
    wallet_id: toText(row.wallet_id),
    to_wallet_id: toNullableText(row.to_wallet_id),
    description: toText(row.description),
    payment_method: method as PaymentMethod,
    receipt_data_url: receiptUrl ?? toNullableText(row.receipt_path) ?? null,
    receipt_name: toNullableText(row.receipt_name),
    idempotency_key: toNullableText(row.idempotency_key),
    created_at: toIsoText(row.created_at, new Date().toISOString()),
  };
}

export function mapWorkspaceRow(row: Row): Workspace {
  const kind = toText(row.kind, "other");
  return {
    id: toText(row.id),
    name: toText(row.name),
    kind: (kind === "family" || kind === "class" || kind === "couple" ? kind : "other") as WorkspaceKind,
    kind_label: toNullableText(row.kind_label),
    owner_id: toText(row.owner_id),
    require_approval: toBoolean(row.require_approval),
    is_archived: toBoolean(row.is_archived),
    created_at: toIsoText(row.created_at, new Date().toISOString()),
  };
}

export function mapWorkspaceMemberRow(row: Row): WorkspaceMember {
  const role = toText(row.role, "member");
  return {
    workspace_id: toText(row.workspace_id),
    user_id: toText(row.user_id),
    role: (role === "owner" || role === "admin" || role === "viewer" ? role : "member") as WorkspaceRole,
    display_name: toText(row.display_name, "Anggota"),
    joined_at: toIsoText(row.joined_at, new Date().toISOString()),
  };
}

export function mapWorkspaceInviteRow(row: Row): WorkspaceInvite {
  const role = toText(row.role, "member");
  return {
    id: toText(row.id),
    workspace_id: toText(row.workspace_id),
    role: (role === "admin" || role === "viewer" ? role : "member") as WorkspaceInviteRole,
    expires_at: toIsoText(row.expires_at, new Date().toISOString()),
    max_uses: toNullableNumber(row.max_uses),
    used_count: Math.trunc(toNumber(row.used_count)),
    created_by: toNullableText(row.created_by),
    revoked_at: toNullableText(row.revoked_at),
    created_at: toIsoText(row.created_at, new Date().toISOString()),
  };
}

export function mapWorkspaceWalletRow(row: Row): WorkspaceWallet {
  return {
    id: toText(row.id),
    workspace_id: toText(row.workspace_id),
    name: toText(row.name),
    type: (toText(row.type, "other") as WalletType) || "other",
    institution: toNullableText(row.institution) ?? undefined,
    initial_balance: toNumber(row.initial_balance),
    current_balance: toNumber(row.current_balance),
    currency: "IDR",
    color: toText(row.color, "#10B981"),
    icon: toText(row.icon, "wallet"),
    is_default: toBoolean(row.is_default),
    is_archived: toBoolean(row.is_archived),
    created_at: toIsoText(row.created_at, new Date().toISOString()),
  };
}

export function mapWorkspaceCategoryRow(row: Row): WorkspaceCategory {
  return {
    id: toText(row.id),
    workspace_id: toText(row.workspace_id),
    name: toText(row.name),
    type: toText(row.type, "expense") === "income" ? "income" : "expense",
    icon: toText(row.icon, "circle-ellipsis"),
    color: toText(row.color, "#94A3B8"),
    is_default: toBoolean(row.is_default),
    is_archived: toBoolean(row.is_archived),
    sort_order: Math.trunc(toNumber(row.sort_order)),
  };
}

export function mapWorkspaceTransactionRow(row: Row): WorkspaceTransaction {
  const type = toText(row.type, "expense");
  const status = toText(row.status, "approved");
  const method = toText(row.payment_method, "other");
  return {
    id: toText(row.id),
    workspace_id: toText(row.workspace_id),
    type: type === "income" || type === "transfer" ? type : "expense",
    amount: toNumber(row.amount),
    occurred_at: toIsoText(row.occurred_at, new Date().toISOString()),
    category_id: toNullableText(row.category_id),
    wallet_id: toText(row.wallet_id),
    to_wallet_id: toNullableText(row.to_wallet_id),
    description: toText(row.description),
    payment_method: method as PaymentMethod,
    status: (status === "pending" || status === "rejected" ? status : "approved") as WorkspaceTransactionStatus,
    created_by: toNullableText(row.created_by),
    created_by_name: toText(row.created_by_name, "Anggota"),
    idempotency_key: toNullableText(row.idempotency_key),
    created_at: toIsoText(row.created_at, new Date().toISOString()),
    updated_at: toIsoText(row.updated_at, new Date().toISOString()),
  };
}

export function mapAssetRow(row: Row): Asset {
  return {
    id: toText(row.id),
    name: toText(row.name),
    category: (toText(row.category, "other") as AssetCategory) || "other",
    purchase_date: toDateText(row.purchase_date),
    purchase_price: toNumber(row.purchase_price),
    quantity: toNumber(row.quantity, 1),
    unit: toText(row.unit, "unit"),
    current_value: toNullableNumber(row.current_value),
    valuation_source: toText(row.valuation_source, "manual") === "api" ? "api" : "manual",
    auto_valuation: toBoolean(row.auto_valuation),
    valuation_updated_at: toNullableText(row.valuation_updated_at),
    notes: toText(row.notes),
    created_at: toIsoText(row.created_at, new Date().toISOString()),
  };
}

export function mapAssetValuationRow(row: Row): AssetValuation {
  return {
    id: toText(row.id),
    asset_id: toText(row.asset_id),
    value: toNumber(row.value),
    valued_at: toDateText(row.valued_at),
    note: toText(row.note),
  };
}

export function mapSavingGoalRow(row: Row): SavingGoal {
  const status = toText(row.status, "active");
  return {
    id: toText(row.id),
    name: toText(row.name),
    target_amount: toNumber(row.target_amount),
    deadline: toDateText(row.deadline),
    start_date: toDateText(row.start_date),
    status: (status === "achieved" || status === "archived" ? status : "active") as GoalStatus,
    icon: toText(row.icon, "piggy-bank"),
    color: toText(row.color, "#10B981"),
    notes: toText(row.notes),
    created_at: toIsoText(row.created_at, new Date().toISOString()),
  };
}

export function mapGoalContributionRow(row: Row): GoalContribution {
  return {
    id: toText(row.id),
    goal_id: toText(row.goal_id),
    amount: toNumber(row.amount),
    contributed_at: toDateText(row.contributed_at),
    note: toText(row.note),
  };
}

export function mapBudgetRow(row: Row): Budget {
  const warn = Math.trunc(toNumber(row.warn_pct, 80));
  const period = toText(row.period, "monthly");
  return {
    id: toText(row.id),
    category_id: toNullableText(row.category_id),
    amount: toNumber(row.amount),
    warn_pct: Math.min(100, Math.max(1, warn)),
    period: period === "daily" || period === "weekly" ? period : "monthly",
    created_at: toIsoText(row.created_at, new Date().toISOString()),
  };
}

export function mapReminderRow(row: Row): Reminder {
  const repeat = toText(row.repeat, "none");
  const amount = toNullableNumber(row.amount);
  const time = toNullableText(row.remind_time);
  return {
    id: toText(row.id),
    title: toText(row.title),
    amount: amount !== null && amount > 0 ? amount : null,
    due_date: toDateText(row.due_date),
    repeat: repeat === "monthly" || repeat === "weekly" || repeat === "daily" ? repeat : "none",
    remind_time: time && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : null,
    remind_before_days: Math.min(30, Math.max(0, Math.trunc(toNumber(row.remind_before_days, 1)))),
    is_active: row.is_active !== false,
    created_at: toIsoText(row.created_at, new Date().toISOString()),
  };
}

export function mapPortfolioTransactionRow(row: Row): PortfolioTransaction {
  return {
    id: toText(row.id),
    symbol: toText(row.symbol).toUpperCase(),
    type: toText(row.type, "buy") === "sell" ? "sell" : "buy",
    lots: Math.trunc(toNumber(row.lots)),
    price_per_share: toNumber(row.price_per_share),
    fee: toNumber(row.fee),
    transaction_date: toDateText(row.transaction_date),
    note: toText(row.note),
    wallet_id: row.wallet_id ? toText(row.wallet_id) : null,
    created_at: toIsoText(row.created_at, new Date().toISOString()),
  };
}

export function mapWatchlistRow(row: Row): WatchlistItem {
  return {
    id: toText(row.id),
    symbol: toText(row.symbol).toUpperCase(),
    note: toText(row.note),
    created_at: toIsoText(row.created_at, new Date().toISOString()),
  };
}

export function mapDividendRow(row: Row): Dividend {
  return {
    id: toText(row.id),
    symbol: toText(row.symbol).toUpperCase(),
    amount: toNumber(row.amount),
    payment_date: toDateText(row.payment_date),
    note: toText(row.note),
  };
}

export function mapNetWorthSnapshotRow(row: Row): NetWorthSnapshot {
  return {
    snapshot_date: toDateText(row.snapshot_date),
    wallets_total: toNumber(row.wallets_total),
    assets_total: toNumber(row.assets_total),
    investments_total: toNumber(row.investments_total),
    net_worth: toNumber(row.net_worth),
  };
}

export function mapPortfolioSnapshotRow(row: Row): PortfolioSnapshot {
  return {
    snapshot_date: toDateText(row.snapshot_date),
    market_value: toNumber(row.market_value),
    cost_basis: toNumber(row.cost_basis),
    unrealized_pl: toNumber(row.unrealized_pl),
  };
}

export function mapAiMessageRow(row: Row): AiMessage {
  const rawMeta = row.meta;
  let meta: AiMessage["meta"] | undefined;
  if (isRecord(rawMeta)) {
    const mode = rawMeta.mode === "llm" || rawMeta.mode === "fallback" ? rawMeta.mode : undefined;
    const period = typeof rawMeta.period === "string" ? rawMeta.period : undefined;
    const sources = Array.isArray(rawMeta.sources)
      ? rawMeta.sources.filter((item): item is string => typeof item === "string")
      : undefined;
    if (mode || period || sources) meta = { mode, period, sources };
  }
  return {
    id: toText(row.id),
    role: toText(row.role, "assistant") === "user" ? "user" : "assistant",
    content: toText(row.content),
    created_at: toIsoText(row.created_at, new Date().toISOString()),
    meta,
  };
}

export function mapAiConversationRow(row: Row, messages: AiMessage[]): AiConversation {
  return {
    id: toText(row.id),
    title: toText(row.title, "Percakapan baru"),
    created_at: toIsoText(row.created_at, new Date().toISOString()),
    updated_at: toIsoText(row.updated_at, new Date().toISOString()),
    messages,
  };
}

export function mapStockRow(row: Row): Stock {
  const last = toNullableNumber(row.last_price);
  const previous = toNullableNumber(row.previous_close);
  const fallback = MASTER_STOCKS.find((stock) => stock.symbol === toText(row.symbol).toUpperCase());
  // Jangan pakai harga simulasi acak sebagai pengganti harga pasar nyata.
  // Bila harga belum pernah diambil, biarkan 0 agar portofolio memakai harga perolehan
  // sampai kutipan pasar terbaru masuk.
  const price = last ?? previous ?? 0;
  return {
    symbol: toText(row.symbol).toUpperCase(),
    name: toText(row.name, fallback?.name ?? ""),
    exchange: toText(row.exchange, "IDX"),
    sector: toText(row.sector, fallback?.sector ?? ""),
    currency: "IDR",
    last_price: price,
    previous_close: previous ?? price,
    last_price_at: price > 0 ? toIsoText(row.last_price_at, "") : "",
    price_source: toText(row.price_source, "mock") === "provider" ? "provider" : "mock",
  };
}

export function mapStockPriceBarRow(row: Row): StockPriceBar {
  return {
    symbol: toText(row.symbol).toUpperCase(),
    trade_date: toDateText(row.trade_date),
    close: toNumber(row.close),
    source: toText(row.source, "mock") === "provider" ? "provider" : "mock",
  };
}

const ERROR_MESSAGES: Record<string, string> = {
  UNAUTHENTICATED: "Sesi Anda sudah berakhir. Silakan masuk kembali.",
  NOMINAL_TIDAK_VALID: "Nominal harus lebih dari 0.",
  NILAI_TIDAK_VALID: "Nilai tidak valid.",
  TANGGAL_WAJIB_DIISI: "Tanggal wajib diisi.",
  TANGGAL_TIDAK_VALID: "Tanggal tidak valid.",
  TIPE_TRANSAKSI_TIDAK_VALID: "Jenis transaksi tidak valid.",
  TIPE_DOMPET_TIDAK_VALID: "Jenis dompet tidak valid.",
  TIPE_KATEGORI_TIDAK_VALID: "Jenis kategori tidak valid.",
  NAMA_DOMPET_TIDAK_VALID: "Nama dompet tidak valid.",
  NAMA_KATEGORI_TIDAK_VALID: "Nama kategori tidak valid.",
  NAMA_TARGET_TIDAK_VALID: "Nama target tidak valid.",
  SALDO_AWAL_TIDAK_VALID: "Saldo awal tidak boleh negatif.",
  NOMOR_REKENING_TIDAK_VALID: "Nomor rekening hanya boleh 4 digit terakhir.",
  NAMA_DOMPET_SUDAH_DIPAKAI: "Nama dompet sudah dipakai.",
  DOMPET_TIDAK_DITEMUKAN: "Dompet tidak ditemukan.",
  DOMPET_DIARSIPKAN: "Dompet sudah diarsipkan.",
  DOMPET_TUJUAN_TIDAK_VALID: "Dompet tujuan tidak boleh sama dengan dompet asal.",
  DOMPET_TUJUAN_TIDAK_DITEMUKAN: "Dompet tujuan tidak ditemukan.",
  DOMPET_TUJUAN_DIARSIPKAN: "Dompet tujuan sudah diarsipkan.",
  DOMPET_TUJUAN_HANYA_UNTUK_TRANSFER: "Dompet tujuan hanya boleh untuk transaksi transfer.",
  DOMPET_PUNYA_TRANSAKSI: "Dompet punya riwayat transaksi. Arsipkan saja agar riwayat tetap utuh.",
  MINIMAL_SATU_DOMPET_AKTIF: "Minimal harus ada satu dompet aktif.",
  DOMPET_DEFAULT_TIDAK_BISA_DIARSIPKAN: "Pilih dompet default lain sebelum mengarsipkan dompet default.",
  DOMPET_ARSIP_TIDAK_BISA_DEFAULT: "Dompet arsip tidak bisa dijadikan default.",
  KATEGORI_TIDAK_DITEMUKAN: "Kategori tidak ditemukan.",
  KATEGORI_TIDAK_SESUAI_TIPE: "Kategori tidak sesuai dengan jenis transaksi.",
  KATEGORI_DIARSIPKAN: "Kategori sudah diarsipkan.",
  KATEGORI_WAJIB_DIISI: "Pilih kategori.",
  KATEGORI_SUDAH_ADA: "Kategori dengan nama itu sudah ada.",
  KATEGORI_DIPAKAI_TRANSAKSI: "Kategori masih dipakai transaksi. Arsipkan saja.",
  TRANSFER_TANPA_KATEGORI: "Transaksi transfer tidak memakai kategori.",
  TRANSAKSI_TIDAK_DITEMUKAN: "Transaksi tidak ditemukan.",
  TARGET_TIDAK_DITEMUKAN: "Target tidak ditemukan.",
  TARGET_DIARSIPKAN: "Target sudah diarsipkan.",
  KONTRIBUSI_TIDAK_DITEMUKAN: "Kontribusi tidak ditemukan.",
  ASET_TIDAK_DITEMUKAN: "Aset tidak ditemukan.",
  ASET_VALUASI_OTOMATIS:
    "Emas dengan valuasi otomatis mengikuti harga pasar. Matikan valuasi otomatis dulu untuk mengisi manual.",
  SUMBER_VALUASI_TIDAK_VALID: "Sumber valuasi tidak valid.",
  SAHAM_TIDAK_DITEMUKAN: "Kode saham tidak ditemukan.",
  LOTS_TIDAK_VALID: "Lots harus bilangan bulat lebih dari 0.",
  HARGA_TIDAK_VALID: "Harga per lembar harus lebih dari 0.",
  FEE_TIDAK_VALID: "Biaya transaksi tidak boleh negatif.",
  LOTS_TIDAK_CUKUP: "Jual melebihi lots yang tersedia.",
  TRANSAKSI_PORTOFOLIO_TIDAK_DITEMUKAN: "Transaksi portofolio tidak ditemukan.",
  SESSION_EXPIRED: "Sesi Anda sudah berakhir. Silakan masuk kembali.",
  SUPABASE_NOT_CONFIGURED: "Layanan cloud belum dikonfigurasi. Periksa variabel lingkungan Supabase.",
  LAMPIRAN_GAGAL_DIUNGGAH: "Lampiran gagal diunggah. Coba lagi.",
  AVATAR_GAGAL_DIUNGGAH: "Avatar gagal diunggah. Coba lagi.",
  LAMPIRAN_TIDAK_VALID: "Lampiran tidak valid.",
  AVATAR_TIDAK_VALID: "Avatar harus berupa gambar JPG, PNG, atau WebP.",
  IMPORT_GAGAL: "Impor data gagal. Data lokal Anda tidak dihapus.",
  AKSES_DITOLAK: "Anda tidak memiliki izin untuk tindakan ini.",
  RUANG_TIDAK_DITEMUKAN: "Ruang bersama tidak ditemukan.",
  RUANG_DIARSIPKAN: "Ruang bersama sudah diarsipkan.",
  NAMA_RUANG_TIDAK_VALID: "Nama ruang wajib diisi, maksimal 80 karakter.",
  TIPE_RUANG_TIDAK_VALID: "Jenis ruang tidak valid.",
  PERAN_TIDAK_VALID: "Peran anggota tidak valid.",
  UNDANGAN_TIDAK_VALID: "Link undangan tidak valid atau sudah kedaluwarsa.",
  UNDANGAN_TIDAK_DITEMUKAN: "Undangan tidak ditemukan.",
  PAKET_BARENG_DIPERLUKAN: "Ruang Bersama hanya tersedia di paket Bareng. Upgrade paket untuk memakainya.",
  ANGGOTA_PENUH: "Ruang Bersama paket Bareng dibatasi 5 anggota.",
  BATAS_PEMAKAIAN_TIDAK_VALID: "Batas pemakaian harus lebih dari 0.",
  ANGGOTA_TIDAK_DITEMUKAN: "Anggota tidak ditemukan.",
  PEMILIK_TIDAK_BISA_KELUAR: "Pemilik harus memindahkan kepemilikan sebelum keluar dari ruang.",
  TIDAK_BISA_MENGHAPUS_PEMILIK: "Pemilik ruang tidak dapat dikeluarkan.",
  PEMILIK_TIDAK_VALID: "Pemilik baru tidak valid.",
  TRANSAKSI_TIDAK_MENUNGGU: "Transaksi ini tidak sedang menunggu persetujuan.",
  DESKRIPSI_TIDAK_VALID: "Deskripsi transaksi terlalu panjang.",
  METODE_TIDAK_VALID: "Metode pembayaran tidak valid.",
};

export function mapFinanceError(error: unknown): string {
  const err = (error ?? {}) as { code?: string; message?: string; details?: string; hint?: string };
  const raw = `${err.message ?? ""} ${err.details ?? ""} ${err.hint ?? ""}`.toUpperCase();
  const code = (err.code ?? "").toUpperCase();

  if (code === "28000" || raw.includes("UNAUTHENTICATED")) {
    return ERROR_MESSAGES.UNAUTHENTICATED;
  }
  for (const [key, message] of Object.entries(ERROR_MESSAGES)) {
    if (raw.includes(key)) return message;
  }
  if (code === "23505" || raw.includes("DUPLICATE KEY") || raw.includes("UNIQUE CONSTRAINT")) {
    if (raw.includes("WATCHLIST")) return "Saham sudah ada di watchlist.";
    if (raw.includes("CATEGORIES")) return "Kategori dengan nama itu sudah ada.";
    if (raw.includes("TRANSACTIONS") && raw.includes("IDEMPOTENCY")) return "Transaksi sudah tersimpan.";
    return "Data yang sama sudah ada.";
  }
  if (code === "23503" || raw.includes("FOREIGN KEY")) {
    return "Data terkait tidak ditemukan atau masih dipakai.";
  }
  if (code === "42501" || raw.includes("ROW-LEVEL SECURITY")) {
    return "Anda tidak memiliki akses ke data ini.";
  }
  if (code === "PGRST205" || raw.includes("SCHEMA CACHE") || raw.includes("DOES NOT EXIST")) {
    return "Fitur ini memerlukan pembaruan skema database. Jalankan migrasi Supabase terbaru.";
  }
  if (code === "PGRST301" || raw.includes("JWT")) {
    return "Sesi Anda sudah berakhir. Silakan masuk kembali.";
  }
  if (raw.includes("FAILED TO FETCH") || raw.includes("NETWORK") || raw.includes("FETCH FAILED")) {
    return "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.";
  }
  return "Terjadi kendala saat memproses data. Coba lagi beberapa saat.";
}

async function signedUrlMap(
  supabase: SupabaseClient,
  bucket: "receipts" | "avatars",
  paths: string[],
  expiresIn = 300,
): Promise<Map<string, string>> {
  const unique = Array.from(new Set(paths.filter((path) => path.length > 0)));
  const map = new Map<string, string>();
  if (unique.length === 0) return map;
  try {
    const storage = getSupabaseAdminClient() ?? supabase;
    const { data } = await storage.storage.from(bucket).createSignedUrls(unique, expiresIn);
    for (const item of data ?? []) {
      if (item?.path && item?.signedUrl) map.set(item.path, item.signedUrl);
    }
  } catch {
    // Signed URL gagal dibuat; UI tetap menampilkan data tanpa lampiran sementara.
  }
  return map;
}

function isDemoFlag(row: Row): boolean {
  return toBoolean(row.is_demo);
}

import { profileSyncPatch } from "./profile-sync";

function resolveAvatarUrl(value: string | null, signed: Map<string, string>): string | null {
  if (!value) return null;
  if (value.startsWith("http://") || value.startsWith("https://") || value.startsWith("data:")) return value;
  return signed.get(value) ?? null;
}

export interface RemoteStoreResult {
  store: AppStore;
  isDemo: boolean;
  hasNonDemoData: boolean;
}

export async function loadRemoteStore(supabase: SupabaseClient, user: User): Promise<RemoteStoreResult> {
  const email = user.email ?? "";
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const syncPatch = profileSyncPatch(null, metadata);
  const metadataName =
    typeof syncPatch.full_name === "string"
      ? syncPatch.full_name
      : typeof metadata.full_name === "string"
        ? metadata.full_name.trim()
        : typeof metadata.name === "string"
          ? metadata.name.trim()
          : "";

  const [
    profileResult,
    walletsResult,
    categoriesResult,
    transactionsResult,
    assetsResult,
    valuationsResult,
    goalsResult,
    contributionsResult,
    budgetsResult,
    remindersResult,
    telegramLinkResult,
    portfolioResult,
    watchlistResult,
    dividendsResult,
    netWorthResult,
    portfolioSnapshotsResult,
    conversationsResult,
    messagesResult,
    stocksResult,
    workspacesResult,
    workspaceMembersResult,
    workspaceInvitesResult,
    workspaceWalletsResult,
    workspaceCategoriesResult,
    workspaceTransactionsResult,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("wallets").select("*").eq("user_id", user.id).order("created_at", { ascending: true }),
    supabase.from("categories").select("*").eq("user_id", user.id).order("sort_order", { ascending: true }),
    supabase.from("transactions").select("*").eq("user_id", user.id).order("occurred_at", { ascending: false }),
    supabase.from("assets").select("*").eq("user_id", user.id).order("created_at", { ascending: true }),
    supabase.from("asset_valuations").select("*").eq("user_id", user.id).order("valued_at", { ascending: true }),
    supabase.from("saving_goals").select("*").eq("user_id", user.id).order("created_at", { ascending: true }),
    supabase.from("goal_contributions").select("*").eq("user_id", user.id).order("contributed_at", { ascending: true }),
    supabase.from("budgets").select("*").eq("user_id", user.id).order("created_at", { ascending: true }),
    supabase.from("reminders").select("*").eq("user_id", user.id).order("due_date", { ascending: true }),
    supabase
      .from("telegram_links")
      .select("username, linked_at")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("portfolio_transactions").select("*").eq("user_id", user.id).order("transaction_date", { ascending: true }),
    supabase.from("watchlist").select("*").eq("user_id", user.id).order("created_at", { ascending: true }),
    supabase.from("dividends").select("*").eq("user_id", user.id).order("payment_date", { ascending: true }),
    supabase.from("net_worth_snapshots").select("*").eq("user_id", user.id).order("snapshot_date", { ascending: true }),
    supabase.from("portfolio_snapshots").select("*").eq("user_id", user.id).order("snapshot_date", { ascending: true }),
    supabase.from("ai_conversations").select("*").eq("user_id", user.id).order("updated_at", { ascending: false }),
    supabase.from("ai_messages").select("*").eq("user_id", user.id).order("created_at", { ascending: true }),
    supabase.from("stocks").select("*").order("symbol", { ascending: true }),
    supabase.from("workspaces").select("*").order("created_at", { ascending: true }),
    supabase.from("workspace_members").select("*").order("joined_at", { ascending: true }),
    supabase
      .from("workspace_invites")
      .select("id, workspace_id, role, expires_at, max_uses, used_count, created_by, revoked_at, created_at")
      .order("created_at", { ascending: false }),
    supabase.from("workspace_wallets").select("*").order("created_at", { ascending: true }),
    supabase.from("workspace_categories").select("*").order("sort_order", { ascending: true }),
    supabase.from("workspace_transactions").select("*").order("occurred_at", { ascending: false }),
  ]);

  const firstError = [
    profileResult.error,
    walletsResult.error,
    categoriesResult.error,
    transactionsResult.error,
    assetsResult.error,
    valuationsResult.error,
    goalsResult.error,
    contributionsResult.error,
    portfolioResult.error,
    watchlistResult.error,
    dividendsResult.error,
    netWorthResult.error,
    portfolioSnapshotsResult.error,
    conversationsResult.error,
    messagesResult.error,
    stocksResult.error,
    workspacesResult.error,
    workspaceMembersResult.error,
    workspaceInvitesResult.error,
    workspaceWalletsResult.error,
    workspaceCategoriesResult.error,
    workspaceTransactionsResult.error,
  ].find(Boolean);
  if (firstError) throw firstError;

  // Tabel fitur baru (anggaran, pengingat, Telegram) boleh belum ada jika migrasi
  // terbaru belum dijalankan. Jangan gagalkan seluruh pemuatan data keuangan.
  const softFirstError = [budgetsResult.error, remindersResult.error, telegramLinkResult.error].find(
    (error) => error && !isMissingRelationError(error),
  );
  if (softFirstError) throw softFirstError;
  const budgetsData = isMissingRelationError(budgetsResult.error) ? [] : budgetsResult.data ?? [];
  const remindersData = isMissingRelationError(remindersResult.error) ? [] : remindersResult.data ?? [];
  const telegramLinkData = isMissingRelationError(telegramLinkResult.error)
    ? null
    : telegramLinkResult.data ?? null;

  let profileRow = profileResult.data as Row | null;
  if (!profileRow) {
    const { error: upsertError } = await supabase.from("profiles").upsert(
      {
        id: user.id,
        full_name: metadataName || email.split("@")[0] || "Pengguna",
        ...(syncPatch.avatar_url ? { avatar_url: syncPatch.avatar_url } : {}),
      },
      { onConflict: "id" },
    );
    if (upsertError) throw upsertError;
    const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
    if (error) throw error;
    profileRow = data as Row | null;
  } else {
    const patch = profileSyncPatch(profileRow, metadata);
    const provider = typeof user.app_metadata?.provider === "string" ? user.app_metadata.provider : "";
    if (profileRow.email_verified_at == null && provider && provider !== "email" && provider !== "phone") {
      patch.email_verified_at = new Date().toISOString();
    }
    if (Object.keys(patch).length > 0) {
      const { error: syncError } = await supabase.from("profiles").update(patch).eq("id", user.id);
      if (!syncError) profileRow = { ...profileRow, ...patch };
    }
  }

  let categoryRows = (categoriesResult.data ?? []) as Row[];
  if (categoryRows.length === 0) {
    const defaults = createDefaultCategories().map((category) => ({
      user_id: user.id,
      name: category.name,
      type: category.type,
      icon: category.icon,
      color: category.color,
      is_default: category.is_default,
      is_archived: category.is_archived,
      sort_order: category.sort_order,
      is_demo: false,
    }));
    const { data, error } = await supabase.from("categories").insert(defaults).select("*");
    if (error) throw error;
    categoryRows = (data ?? []) as Row[];
  }

  const walletRows = (walletsResult.data ?? []) as Row[];
  const transactionRows = (transactionsResult.data ?? []) as Row[];
  const assetRows = (assetsResult.data ?? []) as Row[];
  const valuationRows = (valuationsResult.data ?? []) as Row[];
  const goalRows = (goalsResult.data ?? []) as Row[];
  const contributionRows = (contributionsResult.data ?? []) as Row[];
  const budgetRows = (budgetsData ?? []) as Row[];
  const reminderRows = (remindersData ?? []) as Row[];
  const telegramLinkRow = (telegramLinkData ?? null) as Row | null;
  const portfolioRows = (portfolioResult.data ?? []) as Row[];
  const watchlistRows = (watchlistResult.data ?? []) as Row[];
  const dividendRows = (dividendsResult.data ?? []) as Row[];
  const netWorthRows = (netWorthResult.data ?? []) as Row[];
  const portfolioSnapshotRows = (portfolioSnapshotsResult.data ?? []) as Row[];
  const conversationRows = (conversationsResult.data ?? []) as Row[];
  const messageRows = (messagesResult.data ?? []) as Row[];
  const stockRows = (stocksResult.data ?? []) as Row[];
  const workspaceRows = (workspacesResult.data ?? []) as Row[];
  const workspaceMemberRows = (workspaceMembersResult.data ?? []) as Row[];
  const workspaceInviteRows = (workspaceInvitesResult.data ?? []) as Row[];
  const workspaceWalletRows = (workspaceWalletsResult.data ?? []) as Row[];
  const workspaceCategoryRows = (workspaceCategoriesResult.data ?? []) as Row[];
  const workspaceTransactionRows = (workspaceTransactionsResult.data ?? []) as Row[];

  const trackedSymbols = Array.from(
    new Set(
      [
        ...portfolioRows.map((row) => toText(row.symbol).toUpperCase()),
        ...watchlistRows.map((row) => toText(row.symbol).toUpperCase()),
      ].filter(Boolean),
    ),
  );
  let historyRows: Row[] = [];
  if (trackedSymbols.length > 0) {
    const { data, error } = await supabase
      .from("stock_price_history")
      .select("*")
      .in("symbol", trackedSymbols)
      .order("trade_date", { ascending: true });
    if (error) throw error;
    historyRows = (data ?? []) as Row[];
  }

  const receiptPaths = transactionRows.map((row) => toText(row.receipt_path)).filter(Boolean);
  const rawAvatar = toNullableText(profileRow?.avatar_url);
  const avatarPaths = rawAvatar && !rawAvatar.startsWith("http") && !rawAvatar.startsWith("data:") ? [rawAvatar] : [];
  const [receiptSigned, avatarSigned] = await Promise.all([
    signedUrlMap(supabase, "receipts", receiptPaths),
    // URL avatar sengaja berumur panjang agar bisa dipakai ulang lintas refresh
    // dan gambar langsung diambil dari cache browser tanpa menunggu unduhan baru.
    signedUrlMap(supabase, "avatars", avatarPaths, 7 * 24 * 60 * 60),
  ]);

  const mappedStocks = stockRows.map(mapStockRow);
  const mappedSymbols = new Set(mappedStocks.map((stock) => stock.symbol));
  const stocks: Stock[] = [
    ...mappedStocks,
    ...MASTER_STOCKS.filter((stock) => !mappedSymbols.has(stock.symbol)).map((stock) => ({
      symbol: stock.symbol,
      name: stock.name,
      exchange: "IDX",
      sector: stock.sector,
      currency: "IDR" as const,
      last_price: 0,
      previous_close: 0,
      last_price_at: "",
      price_source: "mock" as const,
    })),
  ].sort((a, b) => a.symbol.localeCompare(b.symbol));

  const messagesByConversation = new Map<string, AiMessage[]>();
  for (const row of messageRows) {
    const conversationId = toText(row.conversation_id);
    const list = messagesByConversation.get(conversationId) ?? [];
    list.push(mapAiMessageRow(row));
    messagesByConversation.set(conversationId, list);
  }

  const profile = mapProfileRow(
    profileRow ?? { id: user.id, full_name: metadataName || email.split("@")[0] || "Pengguna" },
    email,
  );
  profile.avatar_url = resolveAvatarUrl(rawAvatar, avatarSigned);

  const demoRows: Row[] = [
    ...walletRows,
    ...transactionRows,
    ...assetRows,
    ...valuationRows,
    ...goalRows,
    ...contributionRows,
    ...portfolioRows,
    ...watchlistRows,
    ...dividendRows,
    ...netWorthRows,
    ...portfolioSnapshotRows,
    ...conversationRows,
    ...messageRows,
  ];
  const hasDemo = demoRows.some(isDemoFlag);
  const hasNonDemoData = demoRows.some((row) => !isDemoFlag(row));
  const isDemo = hasDemo && !hasNonDemoData;

  const store: AppStore = {
    is_demo: isDemo,
    profile,
    wallets: walletRows.map(mapWalletRow),
    categories: categoryRows.map(mapCategoryRow),
    transactions: transactionRows.map((row) =>
      mapTransactionRow(row, receiptSigned.get(toText(row.receipt_path)) ?? null),
    ),
    assets: assetRows.map(mapAssetRow),
    asset_valuations: valuationRows.map(mapAssetValuationRow),
    saving_goals: goalRows.map(mapSavingGoalRow),
    goal_contributions: contributionRows.map(mapGoalContributionRow),
    budgets: budgetRows.map(mapBudgetRow),
    reminders: reminderRows.map(mapReminderRow),
    telegram_link: telegramLinkRow
      ? {
          username: toNullableText(telegramLinkRow.username),
          linked_at: toIsoText(telegramLinkRow.linked_at, new Date().toISOString()),
        }
      : null,
    stocks,
    stock_price_history: historyRows.map(mapStockPriceBarRow),
    gold_price: null,
    portfolio_transactions: portfolioRows.map(mapPortfolioTransactionRow),
    watchlist: watchlistRows.map(mapWatchlistRow),
    dividends: dividendRows.map(mapDividendRow),
    net_worth_snapshots: netWorthRows.map(mapNetWorthSnapshotRow),
    portfolio_snapshots: portfolioSnapshotRows.map(mapPortfolioSnapshotRow),
    ai_conversations: conversationRows.map((row) =>
      mapAiConversationRow(row, messagesByConversation.get(toText(row.id)) ?? []),
    ),
    workspaces: workspaceRows.map(mapWorkspaceRow),
    workspace_members: workspaceMemberRows.map(mapWorkspaceMemberRow),
    workspace_invites: workspaceInviteRows.map(mapWorkspaceInviteRow),
    workspace_wallets: workspaceWalletRows.map(mapWorkspaceWalletRow),
    workspace_categories: workspaceCategoryRows.map(mapWorkspaceCategoryRow),
    workspace_transactions: workspaceTransactionRows.map(mapWorkspaceTransactionRow),
  };

  return { store, isDemo, hasNonDemoData };
}
