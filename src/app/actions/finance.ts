"use server";

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { D, roundMoney } from "@/lib/finance";
import { datePart, dateToOccurredAt, formatRupiah, isFutureDate, todayISO } from "@/lib/format";
import { createDemoStore } from "@/lib/seed";
import {
  buildImportPayload,
  sanitizeImportStore,
  type ImportPayload,
} from "@/lib/supabase/finance-import";
import {
  loadRemoteStore,
  mapAssetRow,
  mapFinanceError,
  toNumber,
} from "@/lib/supabase/finance-repository";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getPlanForUser, getPlanInfoForUser } from "@/lib/subscriptions";
import {
  featureMessage,
  hasCapacity,
  isPlanCode,
  limitMessage,
  type PlanCode,
} from "@/lib/entitlements";
import { MASTER_STOCKS } from "@/lib/market-data/types";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type {
  AiMessage,
  RemoteActionResult,
  RemoteLoadResult,
} from "@/lib/types";
import {
  ASSET_CATEGORIES,
  isPositiveAmount,
  isValidCurrency,
  isValidHexColor,
  isValidLanguage,
  isValidPhone,
  transactionSchema,
  validateReceiptDataUrl,
  WALLET_TYPES,
  type AssetFormInput,
  type BudgetFormInput,
  type CategoryFormInput,
  type ContributionFormInput,
  type DividendFormInput,
  type GoalFormInput,
  type PortfolioTransactionFormInput,
  type ReminderFormInput,
  type TransactionFormInput,
  type WalletFormInput,
} from "@/lib/validation";

type Row = Record<string, unknown>;

interface AuthContext {
  supabase: SupabaseClient;
  user: User;
}


async function ensureStockExists(supabase: SupabaseClient, symbol: string): Promise<boolean> {
  const { data, error } = await supabase.from("stocks").select("symbol").eq("symbol", symbol).maybeSingle();
  if (error) throw error;
  if (data) return true;
  const master = MASTER_STOCKS.find((item) => item.symbol === symbol);
  if (!master) return false;
  const admin = getSupabaseAdminClient();
  if (!admin) return false;
  const { error: upsertError } = await admin.from("stocks").upsert(
    {
      symbol: master.symbol,
      name: master.name,
      exchange: "IDX",
      sector: master.sector ?? "",
      currency: "IDR",
      is_active: true,
    },
    { onConflict: "symbol" },
  );
  if (upsertError) throw upsertError;
  return true;
}

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

function storageClient(supabase: SupabaseClient): SupabaseClient {
  return getSupabaseAdminClient() ?? supabase;
}

async function requireUser(): Promise<AuthContext> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  try {
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    const claims = claimsData?.claims;
    if (!claimsError && claims && typeof claims.sub === "string" && claims.sub) {
      const user = {
        id: claims.sub,
        email: typeof claims.email === "string" ? claims.email : undefined,
        user_metadata:
          claims.user_metadata && typeof claims.user_metadata === "object" ? claims.user_metadata : {},
        app_metadata:
          claims.app_metadata && typeof claims.app_metadata === "object" ? claims.app_metadata : {},
      } as unknown as User;
      return { supabase, user };
    }
  } catch {
    // Jatuh ke verifikasi server bila klaim JWT tidak tersedia.
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("UNAUTHENTICATED");
  return { supabase, user: data.user };
}

function errorCode(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

function fail(error: unknown): RemoteActionResult {
  return { ok: false, error: mapFinanceError(error), code: errorCode(error) };
}

function rowOf(value: unknown): Row | null {
  if (Array.isArray(value)) return rowOf(value[0]);
  return value && typeof value === "object" ? (value as Row) : null;
}

async function detectDemoMode(supabase: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_demo_mode");
  if (error) return false;
  return data === true;
}

async function finishMutation(
  ctx: AuthContext,
  extra: { id?: string; message?: string } = {},
  options: { refreshSnapshots?: boolean } = {},
): Promise<RemoteActionResult> {
  if (options.refreshSnapshots !== false) {
    await ctx.supabase.rpc("refresh_user_snapshots");
  }
  const remote = await loadRemoteStore(ctx.supabase, ctx.user);
  return { ok: true, store: remote.store, id: extra.id, message: extra.message };
}

function parseDataUrl(dataUrl: string): { buffer: Buffer; contentType: string; ext: string } | null {
  const match = /^data:([^;,]+);base64,([\s\S]+)$/.exec(dataUrl);
  if (!match) return null;
  const contentType = match[1].toLowerCase();
  const extMap: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "application/pdf": "pdf",
  };
  const ext = extMap[contentType];
  if (!ext) return null;
  return { buffer: Buffer.from(match[2], "base64"), contentType, ext };
}

async function uploadReceipt(
  supabase: SupabaseClient,
  userId: string,
  folderId: string,
  dataUrl: string,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const validationError = validateReceiptDataUrl(dataUrl);
  if (validationError) return { ok: false, error: validationError };
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) return { ok: false, error: "Lampiran tidak valid." };
  const path = `${userId}/${folderId}/${crypto.randomUUID()}.${parsed.ext}`;
  const { error } = await storageClient(supabase).storage.from("receipts").upload(path, parsed.buffer, {
    contentType: parsed.contentType,
    upsert: false,
  });
  if (error) return { ok: false, error: mapFinanceError(new Error("LAMPIRAN_GAGAL_DIUNGGAH")) };
  return { ok: true, path };
}

async function uploadAvatar(
  supabase: SupabaseClient,
  userId: string,
  dataUrl: string,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const parsed = parseDataUrl(dataUrl);
  if (!parsed || !["image/jpeg", "image/png", "image/webp"].includes(parsed.contentType)) {
    return { ok: false, error: mapFinanceError(new Error("AVATAR_TIDAK_VALID")) };
  }
  if (parsed.buffer.byteLength > MAX_AVATAR_BYTES) {
    return { ok: false, error: "Ukuran avatar maksimal 2 MB." };
  }
  const path = `${userId}/${crypto.randomUUID()}.${parsed.ext}`;
  const { error } = await storageClient(supabase).storage.from("avatars").upload(path, parsed.buffer, {
    contentType: parsed.contentType,
    upsert: false,
  });
  if (error) return { ok: false, error: mapFinanceError(new Error("AVATAR_GAGAL_DIUNGGAH")) };
  return { ok: true, path };
}

async function removeStorage(
  supabase: SupabaseClient,
  bucket: "receipts" | "avatars",
  paths: string[],
): Promise<void> {
  const clean = paths.filter((path) => path && !path.startsWith("http") && !path.startsWith("data:"));
  if (clean.length === 0) return;
  try {
    await storageClient(supabase).storage.from(bucket).remove(clean);
  } catch {
    // Pembersihan file lama bersifat best-effort; data database tetap yang utama.
  }
}

async function insertChunks(
  supabase: SupabaseClient,
  table: string,
  rows: Row[],
  chunkSize = 200,
): Promise<void> {
  for (let index = 0; index < rows.length; index += chunkSize) {
    const chunk = rows.slice(index, index + chunkSize);
    const { error } = await supabase.from(table).insert(chunk);
    if (error) throw error;
  }
}

interface ImportApplied {
  ok: boolean;
  error?: string;
}

async function applyImportPayload(
  ctx: AuthContext,
  payload: ImportPayload,
  options: { applyProfile: boolean },
): Promise<ImportApplied> {
  const { supabase, user } = ctx;
  const uploadedReceipts: string[] = [];
  const uploadedAvatar: string[] = [];
  const receiptPathByTx = new Map<string, string>();

  try {
    for (const receipt of payload.receipts) {
      const upload = await uploadReceipt(supabase, user.id, receipt.transactionId, receipt.dataUrl);
      if (!upload.ok) {
        await removeStorage(supabase, "receipts", uploadedReceipts);
        return { ok: false, error: upload.error };
      }
      uploadedReceipts.push(upload.path);
      receiptPathByTx.set(receipt.transactionId, upload.path);
    }

    let avatarPath: string | null = null;
    if (payload.avatarDataUrl) {
      const upload = await uploadAvatar(supabase, user.id, payload.avatarDataUrl);
      if (!upload.ok) {
        await removeStorage(supabase, "receipts", uploadedReceipts);
        return { ok: false, error: upload.error };
      }
      uploadedAvatar.push(upload.path);
      avatarPath = upload.path;
    }

    const transactions = payload.transactions.map((row) => {
      const id = String(row.id);
      const receiptPath = receiptPathByTx.get(id);
      if (!receiptPath) return row;
      return { ...row, receipt_path: receiptPath };
    });

    const cleanup: Array<{ table: string; ids?: string[]; dates?: string[] }> = [];

    try {
      if (payload.categories.length > 0) {
        await insertChunks(supabase, "categories", payload.categories);
        cleanup.push({ table: "categories", ids: payload.categories.map((row) => String(row.id)) });
      }
      if (payload.wallets.length > 0) {
        await insertChunks(supabase, "wallets", payload.wallets);
        cleanup.push({ table: "wallets", ids: payload.wallets.map((row) => String(row.id)) });
      }
      if (transactions.length > 0) {
        await insertChunks(supabase, "transactions", transactions);
        cleanup.push({ table: "transactions", ids: transactions.map((row) => String(row.id)) });
      }
      if (payload.assets.length > 0) {
        await insertChunks(supabase, "assets", payload.assets);
        cleanup.push({ table: "assets", ids: payload.assets.map((row) => String(row.id)) });
      }
      if (payload.asset_valuations.length > 0) {
        await insertChunks(supabase, "asset_valuations", payload.asset_valuations);
        cleanup.push({
          table: "asset_valuations",
          ids: payload.asset_valuations.map((row) => String(row.id)),
        });
      }
      if (payload.saving_goals.length > 0) {
        await insertChunks(supabase, "saving_goals", payload.saving_goals);
        cleanup.push({ table: "saving_goals", ids: payload.saving_goals.map((row) => String(row.id)) });
      }
      if (payload.goal_contributions.length > 0) {
        await insertChunks(supabase, "goal_contributions", payload.goal_contributions);
        cleanup.push({
          table: "goal_contributions",
          ids: payload.goal_contributions.map((row) => String(row.id)),
        });
      }
      if (payload.budgets.length > 0) {
        await insertChunks(supabase, "budgets", payload.budgets);
        cleanup.push({ table: "budgets", ids: payload.budgets.map((row) => String(row.id)) });
      }
      if (payload.reminders.length > 0) {
        await insertChunks(supabase, "reminders", payload.reminders);
        cleanup.push({ table: "reminders", ids: payload.reminders.map((row) => String(row.id)) });
      }
      if (payload.portfolio_transactions.length > 0) {
        await insertChunks(supabase, "portfolio_transactions", payload.portfolio_transactions);
        cleanup.push({
          table: "portfolio_transactions",
          ids: payload.portfolio_transactions.map((row) => String(row.id)),
        });
      }
      if (payload.watchlist.length > 0) {
        await insertChunks(supabase, "watchlist", payload.watchlist);
        cleanup.push({ table: "watchlist", ids: payload.watchlist.map((row) => String(row.id)) });
      }
      if (payload.dividends.length > 0) {
        await insertChunks(supabase, "dividends", payload.dividends);
        cleanup.push({ table: "dividends", ids: payload.dividends.map((row) => String(row.id)) });
      }
      if (payload.net_worth_snapshots.length > 0) {
        await insertChunks(supabase, "net_worth_snapshots", payload.net_worth_snapshots);
        cleanup.push({
          table: "net_worth_snapshots",
          dates: payload.net_worth_snapshots.map((row) => String(row.snapshot_date)),
        });
      }
      if (payload.portfolio_snapshots.length > 0) {
        await insertChunks(supabase, "portfolio_snapshots", payload.portfolio_snapshots);
        cleanup.push({
          table: "portfolio_snapshots",
          dates: payload.portfolio_snapshots.map((row) => String(row.snapshot_date)),
        });
      }
      if (payload.ai_conversations.length > 0) {
        await insertChunks(supabase, "ai_conversations", payload.ai_conversations);
        cleanup.push({
          table: "ai_conversations",
          ids: payload.ai_conversations.map((row) => String(row.id)),
        });
      }
      if (payload.ai_messages.length > 0) {
        await insertChunks(supabase, "ai_messages", payload.ai_messages);
        cleanup.push({ table: "ai_messages", ids: payload.ai_messages.map((row) => String(row.id)) });
      }
      if (options.applyProfile) {
        const profileUpdate: Row = {};
        if (payload.profile.full_name !== undefined) profileUpdate.full_name = payload.profile.full_name;
        if (payload.profile.hide_balances !== undefined) profileUpdate.hide_balances = payload.profile.hide_balances;
        if (payload.profile.onboarding_completed_at !== undefined) {
          profileUpdate.onboarding_completed_at = payload.profile.onboarding_completed_at;
        }
        if (avatarPath) profileUpdate.avatar_url = avatarPath;
        if (Object.keys(profileUpdate).length > 0) {
          const { error } = await supabase.from("profiles").update(profileUpdate).eq("id", user.id);
          if (error) throw error;
        }
      }
    } catch (insertError) {
      for (const step of cleanup.reverse()) {
        if (step.ids && step.ids.length > 0) {
          for (let index = 0; index < step.ids.length; index += 200) {
            await supabase
              .from(step.table)
              .delete()
              .eq("user_id", user.id)
              .in("id", step.ids.slice(index, index + 200));
          }
        } else if (step.dates && step.dates.length > 0) {
          await supabase.from(step.table).delete().eq("user_id", user.id).in("snapshot_date", step.dates);
        }
      }
      await removeStorage(supabase, "receipts", uploadedReceipts);
      await removeStorage(supabase, "avatars", uploadedAvatar);
      throw insertError;
    }

    if (options.applyProfile && payload.profile.full_name) {
      await supabase.auth.updateUser({ data: { full_name: payload.profile.full_name } }).catch(() => undefined);
    }

    return { ok: true };
  } catch (error) {
    return { ok: false, error: mapFinanceError(error) };
  }
}

export async function getPlanAction(): Promise<{ ok: boolean; plan: PlanCode; error?: string }> {
  try {
    const ctx = await requireUser();
    const plan = await getPlanForUser(ctx.supabase, ctx.user.id);
    return { ok: true, plan };
  } catch (error) {
    const result = fail(error);
    return { ok: false, plan: "free", error: result.error };
  }
}

export interface SubscriptionInfo {
  plan: PlanCode;
  storedPlan: PlanCode;
  billingCycle: "monthly" | "yearly" | "lifetime" | null;
  status: "active" | "canceled" | "expired";
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  lastOrderId: string | null;
  lifetimeCatat: boolean;
}

export async function getSubscriptionInfoAction(): Promise<
  { ok: true; info: SubscriptionInfo } | { ok: false; error: string }
> {
  try {
    const ctx = await requireUser();
    const plan = await getPlanForUser(ctx.supabase, ctx.user.id);
    const { data, error } = await ctx.supabase
      .from("subscriptions")
      .select("plan_code, billing_cycle, status, current_period_start, current_period_end, last_order_id")
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (error) throw error;
    const row = (data ?? {}) as {
      plan_code?: unknown;
      billing_cycle?: unknown;
      status?: unknown;
      current_period_start?: unknown;
      current_period_end?: unknown;
      last_order_id?: unknown;
    };
    const storedPlan = isPlanCode(row.plan_code) ? row.plan_code : "free";
    const isLifetimeCatat = storedPlan === "catat";
    const lifetimeCatat = storedPlan !== "free";
    const status: SubscriptionInfo["status"] = isLifetimeCatat
      ? "active"
      : row.status === "canceled" || row.status === "expired"
        ? row.status
        : "active";
    return {
      ok: true,
      info: {
        plan,
        storedPlan,
        billingCycle: isLifetimeCatat
          ? "lifetime"
          : row.billing_cycle === "yearly"
            ? "yearly"
            : row.billing_cycle === "monthly"
              ? "monthly"
              : null,
        status,
        currentPeriodStart: isLifetimeCatat
          ? null
          : typeof row.current_period_start === "string"
            ? row.current_period_start
            : null,
        currentPeriodEnd: isLifetimeCatat
          ? null
          : typeof row.current_period_end === "string"
            ? row.current_period_end
            : null,
        lastOrderId: typeof row.last_order_id === "string" ? row.last_order_id : null,
        lifetimeCatat,
      },
    };
  } catch (error) {
    const result = fail(error);
    return { ok: false, error: result.error ?? "Gagal memuat informasi langganan." };
  }
}

export async function loadRemoteStoreAction(): Promise<RemoteLoadResult> {
  try {
    const ctx = await requireUser();
    const remote = await loadRemoteStore(ctx.supabase, ctx.user);
    return {
      ok: true,
      store: remote.store,
      isDemo: remote.isDemo,
      hasNonDemoData: remote.hasNonDemoData,
    };
  } catch (error) {
    const result = fail(error);
    return { ok: false, error: result.error, code: result.code };
  }
}

export async function saveTransactionAction(
  input: TransactionFormInput,
  options?: { id?: string; idempotencyKey?: string; allowNegative?: boolean },
): Promise<RemoteActionResult> {
  let ctxRef: AuthContext | null = null;
  let uploadedPath: string | null = null;
  try {
    const ctx = await requireUser();
    ctxRef = ctx;
    const parsed = transactionSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Data transaksi tidak valid." };
    }
    const data = parsed.data;
    if (isFutureDate(data.date)) return { ok: false, error: "Tanggal tidak boleh di masa depan." };
    const amount = roundMoney(D(data.amount));
    if (!isPositiveAmount(amount)) return { ok: false, error: "Nominal harus lebih dari 0." };

    const id = options?.id;
    let oldRow: Row | null = null;
    if (id) {
      const { data: existing, error } = await ctx.supabase
        .from("transactions")
        .select("*")
        .eq("id", id)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (error) throw error;
      if (!existing) return { ok: false, error: "Transaksi tidak ditemukan." };
      oldRow = existing as Row;
    }

    if (options?.idempotencyKey && !id) {
      const { data: existing, error } = await ctx.supabase
        .from("transactions")
        .select("id")
        .eq("user_id", ctx.user.id)
        .eq("idempotency_key", options.idempotencyKey)
        .maybeSingle();
      if (error) throw error;
      if (existing) {
        return finishMutation(ctx, { id: String(existing.id), message: "Transaksi sudah tersimpan." });
      }
    }

    const { data: walletRow, error: walletError } = await ctx.supabase
      .from("wallets")
      .select("*")
      .eq("id", data.wallet_id)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (walletError) throw walletError;
    if (!walletRow) return { ok: false, error: "Dompet tidak ditemukan." };
    if (walletRow.is_archived) return { ok: false, error: `Dompet ${String(walletRow.name)} sudah diarsipkan.` };

    let categoryId: string | null = null;
    let toWalletId: string | null = null;
    if (data.type === "transfer") {
      if (!data.to_wallet_id) return { ok: false, error: "Dompet tujuan tidak ditemukan." };
      const { data: target, error } = await ctx.supabase
        .from("wallets")
        .select("*")
        .eq("id", data.to_wallet_id)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (error) throw error;
      if (!target) return { ok: false, error: "Dompet tujuan tidak ditemukan." };
      if (String(target.id) === String(walletRow.id)) {
        return { ok: false, error: "Dompet tujuan tidak boleh sama dengan dompet asal." };
      }
      if (target.is_archived) {
        return { ok: false, error: `Dompet tujuan ${String(target.name)} sudah diarsipkan.` };
      }
      toWalletId = String(target.id);
    } else {
      if (!data.category_id) return { ok: false, error: "Kategori tidak ditemukan." };
      const { data: category, error } = await ctx.supabase
        .from("categories")
        .select("*")
        .eq("id", data.category_id)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (error) throw error;
      if (!category) return { ok: false, error: "Kategori tidak ditemukan." };
      if (String(category.type) !== data.type) {
        return { ok: false, error: "Kategori tidak sesuai dengan jenis transaksi." };
      }
      if (category.is_archived) {
        return { ok: false, error: `Kategori ${String(category.name)} sudah diarsipkan.` };
      }
      categoryId = String(category.id);
    }

    if (data.receipt_data_url && data.receipt_data_url.startsWith("data:")) {
      const receiptError = validateReceiptDataUrl(data.receipt_data_url);
      if (receiptError) return { ok: false, error: receiptError };
    }

    if (data.type !== "income") {
      let available = D(toNumber(walletRow.current_balance));
      if (oldRow && String(oldRow.wallet_id) === String(walletRow.id)) {
        if (oldRow.type === "income") available = available.minus(D(toNumber(oldRow.amount)));
        else available = available.plus(D(toNumber(oldRow.amount)));
      }
      if (available.lt(amount) && !options?.allowNegative) {
        return {
          ok: false,
          code: "insufficient_balance",
          error: `Saldo ${String(walletRow.name)} tidak cukup. Tersedia ${formatRupiah(available.toNumber())}.`,
        };
      }
    }

    const occurredAt = dateToOccurredAt(data.date);
    let receiptPath: string | null = null;
    let receiptName: string | null = data.receipt_name ?? null;
    if (data.receipt_data_url && data.receipt_data_url.startsWith("data:")) {
      const folderId = id ?? crypto.randomUUID();
      const upload = await uploadReceipt(ctx.supabase, ctx.user.id, folderId, data.receipt_data_url);
      if (!upload.ok) return { ok: false, error: upload.error };
      uploadedPath = upload.path;
      receiptPath = upload.path;
    } else if (id) {
      if (data.receipt_data_url) {
        receiptPath = typeof oldRow?.receipt_path === "string" ? oldRow.receipt_path : null;
        receiptName =
          typeof oldRow?.receipt_name === "string" ? oldRow.receipt_name : data.receipt_name ?? null;
      } else {
        receiptPath = null;
        receiptName = null;
      }
    }

    const description = data.description.trim();

    if (id) {
      const { data: updated, error } = await ctx.supabase.rpc("update_transaction", {
        p_id: id,
        p_type: data.type,
        p_amount: amount,
        p_occurred_at: occurredAt,
        p_wallet_id: walletRow.id,
        p_category_id: categoryId,
        p_to_wallet_id: toWalletId,
        p_description: description,
        p_payment_method: data.payment_method,
        p_receipt_path: receiptPath,
      });
      if (error) throw error;
      const updatedRow = rowOf(updated);
      const txId = String(updatedRow?.id ?? id);
      const { error: nameError } = await ctx.supabase
        .from("transactions")
        .update({ receipt_name: receiptName })
        .eq("id", txId)
        .eq("user_id", ctx.user.id);
      if (nameError) throw nameError;
      const oldPath = typeof oldRow?.receipt_path === "string" ? oldRow.receipt_path : null;
      if (uploadedPath) {
        if (oldPath && oldPath !== uploadedPath) await removeStorage(ctx.supabase, "receipts", [oldPath]);
        uploadedPath = null;
      } else if (!receiptPath && oldPath) {
        await removeStorage(ctx.supabase, "receipts", [oldPath]);
      }
      return finishMutation(ctx, { id: txId, message: "Transaksi diperbarui." });
    }

    const demo = await detectDemoMode(ctx.supabase);
    const { data: created, error } = await ctx.supabase.rpc("create_transaction", {
      p_type: data.type,
      p_amount: amount,
      p_occurred_at: occurredAt,
      p_wallet_id: walletRow.id,
      p_category_id: categoryId,
      p_to_wallet_id: toWalletId,
      p_description: description,
      p_payment_method: data.payment_method,
      p_receipt_path: receiptPath,
      p_idempotency_key: options?.idempotencyKey ?? null,
      p_is_demo: demo,
    });
    if (error) throw error;
    const createdRow = rowOf(created);
    const txId = String(createdRow?.id ?? "");
    if (uploadedPath && createdRow && String(createdRow.receipt_path ?? "") !== uploadedPath) {
      await removeStorage(ctx.supabase, "receipts", [uploadedPath]);
      uploadedPath = null;
    }
    if (txId && receiptName !== null) {
      const { error: nameError } = await ctx.supabase
        .from("transactions")
        .update({ receipt_name: receiptName })
        .eq("id", txId)
        .eq("user_id", ctx.user.id);
      if (nameError) throw nameError;
    }
    uploadedPath = null;
    return finishMutation(ctx, { id: txId, message: "Transaksi disimpan." });
  } catch (error) {
    if (uploadedPath && ctxRef) await removeStorage(ctxRef.supabase, "receipts", [uploadedPath]);
    return fail(error);
  }
}

export async function deleteTransactionAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { data: old, error: findError } = await ctx.supabase
      .from("transactions")
      .select("receipt_path")
      .eq("id", id)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (findError) throw findError;
    if (!old) return { ok: false, error: "Transaksi tidak ditemukan." };
    const { error } = await ctx.supabase.rpc("delete_transaction", { p_id: id });
    if (error) throw error;
    if (typeof old.receipt_path === "string" && old.receipt_path) {
      await removeStorage(ctx.supabase, "receipts", [old.receipt_path]);
    }
    return finishMutation(ctx, { message: "Transaksi dihapus." });
  } catch (error) {
    return fail(error);
  }
}

export async function saveWalletAction(input: WalletFormInput, id?: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    if (!id) {
      const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
      const { count, error: countError } = await ctx.supabase
        .from("wallets")
        .select("id", { count: "exact", head: true })
        .eq("user_id", ctx.user.id)
        .eq("is_archived", false);
      if (countError) throw countError;
      if (!hasCapacity(count ?? 0, entitlements.maxWallets)) {
        return { ok: false, error: limitMessage(entitlements, "dompet aktif", entitlements.maxWallets) };
      }
    }
    const name = input.name.trim();
    if (name.length < 1) return { ok: false, error: "Nama dompet wajib diisi." };
    if (name.length > 60) return { ok: false, error: "Nama dompet maksimal 60 karakter." };
    if (!(WALLET_TYPES as readonly string[]).includes(input.type)) {
      return { ok: false, error: "Jenis dompet tidak valid." };
    }
    if (!Number.isFinite(input.initial_balance) || input.initial_balance < 0) {
      return { ok: false, error: "Saldo awal tidak boleh negatif." };
    }
    if (!isValidHexColor(input.color)) return { ok: false, error: "Warna dompet tidak valid." };
    const demo = id ? false : await detectDemoMode(ctx.supabase);
    const { data, error } = await ctx.supabase.rpc("save_wallet", {
      p_id: id ?? null,
      p_name: name,
      p_type: input.type,
      p_institution: input.institution?.trim() || null,
      p_account_number_last4: null,
      p_initial_balance: roundMoney(D(input.initial_balance)),
      p_color: input.color,
      p_icon: input.icon,
      p_is_demo: demo,
    });
    if (error) throw error;
    const row = rowOf(data);
    const walletId = String(row?.id ?? id ?? "");
    return finishMutation(ctx, {
      id: walletId,
      message: id ? "Dompet diperbarui." : "Dompet ditambahkan.",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function setWalletBalanceAction(walletId: string, targetBalance: number): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    if (!Number.isFinite(targetBalance) || targetBalance < 0) {
      return { ok: false, error: "Saldo dompet tidak valid." };
    }
    const { data: wallet, error: findError } = await ctx.supabase
      .from("wallets")
      .select("id, current_balance, balance_adjustment")
      .eq("id", walletId)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (findError) throw findError;
    if (!wallet) return { ok: false, error: "Dompet tidak ditemukan." };
    const target = roundMoney(D(targetBalance));
    const current = toNumber(wallet.current_balance);
    const adjustment = toNumber(wallet.balance_adjustment);
    const nextAdjustment = roundMoney(D(adjustment).plus(D(target).minus(D(current))));
    const { error } = await ctx.supabase
      .from("wallets")
      .update({ balance_adjustment: nextAdjustment, current_balance: target })
      .eq("id", walletId)
      .eq("user_id", ctx.user.id);
    if (error) throw error;
    return finishMutation(ctx, {
      id: walletId,
      message: "Saldo dompet diperbarui.",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function archiveWalletAction(id: string, archived: boolean): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    if (!archived) {
      const { data: old, error: oldError } = await ctx.supabase
        .from("wallets")
        .select("is_archived")
        .eq("id", id)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (oldError) throw oldError;
      if (old?.is_archived) {
        const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
        const { count, error: countError } = await ctx.supabase
          .from("wallets")
          .select("id", { count: "exact", head: true })
          .eq("user_id", ctx.user.id)
          .eq("is_archived", false);
        if (countError) throw countError;
        if (!hasCapacity(count ?? 0, entitlements.maxWallets)) {
          return { ok: false, error: limitMessage(entitlements, "dompet aktif", entitlements.maxWallets) };
        }
      }
    }
    const { error } = await ctx.supabase.rpc("archive_wallet", { p_id: id, p_archived: archived });
    if (error) throw error;
    return finishMutation(ctx, {
      message: archived ? "Dompet diarsipkan." : "Dompet diaktifkan kembali.",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function deleteWalletAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { error } = await ctx.supabase.rpc("delete_wallet", { p_id: id });
    if (error) throw error;
    return finishMutation(ctx, { message: "Dompet dihapus." });
  } catch (error) {
    return fail(error);
  }
}

export async function setDefaultWalletAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { data, error } = await ctx.supabase.rpc("set_default_wallet", { p_id: id });
    if (error) throw error;
    const row = rowOf(data);
    const name = typeof row?.name === "string" ? row.name : "Dompet";
    return finishMutation(ctx, { message: `${name} jadi dompet default.` });
  } catch (error) {
    return fail(error);
  }
}

export async function saveCategoryAction(
  input: CategoryFormInput,
  id?: string,
): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const name = input.name.trim();
    if (name.length < 1) return { ok: false, error: "Nama kategori wajib diisi." };
    if (name.length > 40) return { ok: false, error: "Nama kategori maksimal 40 karakter." };
    if (!isValidHexColor(input.color)) return { ok: false, error: "Warna kategori tidak valid." };
    const demo = id ? false : await detectDemoMode(ctx.supabase);
    const { data, error } = await ctx.supabase.rpc("save_category", {
      p_id: id ?? null,
      p_name: name,
      p_type: input.type,
      p_color: input.color,
      p_icon: input.icon,
      p_sort_order: null,
      p_is_demo: demo,
    });
    if (error) throw error;
    const row = rowOf(data);
    const categoryId = String(row?.id ?? id ?? "");
    return finishMutation(ctx, {
      id: categoryId,
      message: id ? "Kategori diperbarui." : "Kategori ditambahkan.",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function archiveCategoryAction(
  id: string,
  archived: boolean,
): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { error } = await ctx.supabase.rpc("archive_category", { p_id: id, p_archived: archived });
    if (error) throw error;
    return finishMutation(ctx, {
      message: archived ? "Kategori diarsipkan." : "Kategori diaktifkan kembali.",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function deleteCategoryAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { error } = await ctx.supabase.rpc("delete_category", { p_id: id });
    if (error) throw error;
    return finishMutation(ctx, { message: "Kategori dihapus." });
  } catch (error) {
    return fail(error);
  }
}

export async function saveAssetAction(
  input: AssetFormInput,
  id?: string,
  gold?: { price_per_gram: number; fetched_at: string } | null,
): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    if (!id) {
      const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
      const { count, error: countError } = await ctx.supabase
        .from("assets")
        .select("id", { count: "exact", head: true })
        .eq("user_id", ctx.user.id);
      if (countError) throw countError;
      if (!hasCapacity(count ?? 0, entitlements.maxAssets)) {
        return { ok: false, error: limitMessage(entitlements, "aset non-kas", entitlements.maxAssets) };
      }
    }
    const name = input.name.trim();
    if (name.length < 1) return { ok: false, error: "Nama aset wajib diisi." };
    if (!(ASSET_CATEGORIES as readonly string[]).includes(input.category)) {
      return { ok: false, error: "Kategori aset tidak valid." };
    }
    if (isFutureDate(input.purchase_date)) {
      return { ok: false, error: "Tanggal perolehan tidak boleh di masa depan." };
    }
    if (!Number.isFinite(input.purchase_price) || input.purchase_price < 0) {
      return { ok: false, error: "Harga perolehan tidak boleh negatif." };
    }
    if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
      return { ok: false, error: "Jumlah aset harus lebih dari 0." };
    }
    const autoValuation = input.auto_valuation === true && input.category === "gold";
    const unit = autoValuation ? "gram" : input.unit.trim();
    if (!unit) return { ok: false, error: "Satuan wajib diisi." };
    if (
      !autoValuation &&
      input.current_value !== null &&
      (!Number.isFinite(input.current_value) || input.current_value < 0)
    ) {
      return { ok: false, error: "Nilai saat ini tidak boleh negatif." };
    }

    let oldRow: Row | null = null;
    if (id) {
      const { data: existing, error } = await ctx.supabase
        .from("assets")
        .select("*")
        .eq("id", id)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (error) throw error;
      if (!existing) return { ok: false, error: "Aset tidak ditemukan." };
      oldRow = existing as Row;
    }

    const now = new Date().toISOString();
    const today = todayISO();
    const validGold =
      gold && Number.isFinite(gold.price_per_gram) && gold.price_per_gram > 0 && typeof gold.fetched_at === "string"
        ? gold
        : null;
    const autoValue =
      autoValuation && validGold
        ? roundMoney(D(validGold.price_per_gram).mul(D(input.quantity)))
        : null;
    const manualValue =
      input.current_value !== null && Number.isFinite(input.current_value)
        ? roundMoney(D(input.current_value))
        : null;
    const purchaseDate = datePart(input.purchase_date);
    const purchasePrice = roundMoney(D(input.purchase_price));
    const notes = input.notes.trim();

    if (!id) {
      const demo = await detectDemoMode(ctx.supabase);
      const initialValue = autoValuation ? autoValue : manualValue;
      const { data: inserted, error } = await ctx.supabase
        .from("assets")
        .insert({
          user_id: ctx.user.id,
          name,
          category: input.category,
          purchase_date: purchaseDate,
          purchase_price: purchasePrice,
          quantity: input.quantity,
          unit,
          current_value: initialValue,
          valuation_source: autoValuation && autoValue !== null ? "api" : "manual",
          auto_valuation: autoValuation,
          valuation_updated_at:
            autoValuation && autoValue !== null && validGold
              ? validGold.fetched_at
              : initialValue !== null
                ? now
                : null,
          notes,
          is_demo: demo,
          created_at: now,
        })
        .select("id")
        .single();
      if (error) throw error;
      const assetId = String(inserted.id);
      if (initialValue !== null) {
        const { error: valuationError } = await ctx.supabase.from("asset_valuations").insert({
          user_id: ctx.user.id,
          asset_id: assetId,
          value: initialValue,
          valued_at: today,
          note: autoValuation ? "Harga emas otomatis" : "Nilai awal",
          is_demo: demo,
        });
        if (valuationError) {
          await ctx.supabase.from("assets").delete().eq("id", assetId).eq("user_id", ctx.user.id);
          throw valuationError;
        }
      }
      return finishMutation(ctx, { id: assetId, message: "Aset ditambahkan." });
    }

    const oldAsset = mapAssetRow(oldRow ?? {});
    const { error: updateError } = await ctx.supabase
      .from("assets")
      .update({
        name,
        category: input.category,
        purchase_date: purchaseDate,
        purchase_price: purchasePrice,
        quantity: input.quantity,
        unit,
        auto_valuation: autoValuation,
        notes,
      })
      .eq("id", id)
      .eq("user_id", ctx.user.id);
    if (updateError) throw updateError;

    if (autoValuation) {
      if (autoValue !== null && validGold) {
        const { error: rpcError } = await ctx.supabase.rpc("record_asset_valuation", {
          p_asset_id: id,
          p_value: autoValue,
          p_valued_at: today,
          p_note: "Harga emas otomatis",
          p_source: "api",
          p_is_demo: oldRow?.is_demo === true,
        });
        if (rpcError) throw rpcError;
        await ctx.supabase
          .from("assets")
          .update({ valuation_updated_at: validGold.fetched_at })
          .eq("id", id)
          .eq("user_id", ctx.user.id);
      }
    } else {
      if (oldAsset.auto_valuation) {
        await ctx.supabase
          .from("assets")
          .update({ valuation_source: "manual" })
          .eq("id", id)
          .eq("user_id", ctx.user.id);
      }
      if (manualValue !== null && manualValue !== oldAsset.current_value) {
        await ctx.supabase
          .from("assets")
          .update({
            current_value: manualValue,
            valuation_source: "manual",
            valuation_updated_at: now,
          })
          .eq("id", id)
          .eq("user_id", ctx.user.id);
        const { error: valuationError } = await ctx.supabase.from("asset_valuations").insert({
          user_id: ctx.user.id,
          asset_id: id,
          value: manualValue,
          valued_at: today,
          note: "Pembaruan dari edit aset",
          is_demo: oldRow?.is_demo === true,
        });
        if (valuationError) throw valuationError;
      }
    }

    return finishMutation(ctx, { id, message: "Aset diperbarui." });
  } catch (error) {
    return fail(error);
  }
}

export async function addValuationAction(
  assetId: string,
  value: number,
  valuedAt: string,
  note: string,
): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    if (!Number.isFinite(value) || value < 0) {
      return { ok: false, error: "Nilai valuasi tidak boleh negatif." };
    }
    if (isFutureDate(valuedAt)) {
      return { ok: false, error: "Tanggal valuasi tidak boleh di masa depan." };
    }
    const { data: assetRow, error: assetError } = await ctx.supabase
      .from("assets")
      .select("*")
      .eq("id", assetId)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (assetError) throw assetError;
    if (!assetRow) return { ok: false, error: "Aset tidak ditemukan." };
    const asset = mapAssetRow(assetRow as Row);
    if (asset.category === "gold" && asset.auto_valuation) {
      return {
        ok: false,
        error:
          "Emas dengan valuasi otomatis mengikuti harga pasar. Matikan valuasi otomatis dulu untuk mengisi manual.",
      };
    }
    const rounded = roundMoney(D(value));
    const { error } = await ctx.supabase.rpc("record_asset_valuation", {
      p_asset_id: assetId,
      p_value: rounded,
      p_valued_at: datePart(valuedAt),
      p_note: note.trim() || "Valuasi manual",
      p_source: "manual",
      p_is_demo: assetRow.is_demo === true,
    });
    if (error) throw error;
    await ctx.supabase
      .from("assets")
      .update({ valuation_updated_at: dateToOccurredAt(valuedAt) })
      .eq("id", assetId)
      .eq("user_id", ctx.user.id);
    return finishMutation(ctx, { message: "Valuasi aset ditambahkan." });
  } catch (error) {
    return fail(error);
  }
}

export async function deleteAssetAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { data: existing, error: findError } = await ctx.supabase
      .from("assets")
      .select("id")
      .eq("id", id)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (findError) throw findError;
    if (!existing) return { ok: false, error: "Aset tidak ditemukan." };
    const { error } = await ctx.supabase.from("assets").delete().eq("id", id).eq("user_id", ctx.user.id);
    if (error) throw error;
    return finishMutation(ctx, { message: "Aset dihapus." });
  } catch (error) {
    return fail(error);
  }
}

export async function saveGoalAction(
  input: GoalFormInput,
  id?: string,
): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    if (!id) {
      const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
      const { count, error: countError } = await ctx.supabase
        .from("saving_goals")
        .select("id", { count: "exact", head: true })
        .eq("user_id", ctx.user.id)
        .neq("status", "archived");
      if (countError) throw countError;
      if (!hasCapacity(count ?? 0, entitlements.maxGoals)) {
        return { ok: false, error: limitMessage(entitlements, "target tabungan", entitlements.maxGoals) };
      }
    }
    const name = input.name.trim();
    if (name.length < 1) return { ok: false, error: "Nama target wajib diisi." };
    if (!isPositiveAmount(input.target_amount)) {
      return { ok: false, error: "Target nominal harus lebih dari 0." };
    }
    if (input.start_date && isFutureDate(input.start_date)) {
      return { ok: false, error: "Tanggal mulai tidak boleh di masa depan." };
    }
    let oldRow: Row | null = null;
    if (id) {
      const { data: existing, error } = await ctx.supabase
        .from("saving_goals")
        .select("*")
        .eq("id", id)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (error) throw error;
      if (!existing) return { ok: false, error: "Target tidak ditemukan." };
      oldRow = existing as Row;
    }
    const deadline = datePart(input.deadline);
    if (!deadline) return { ok: false, error: "Tanggal wajib diisi." };
    const oldDeadline = typeof oldRow?.deadline === "string" ? datePart(oldRow.deadline) : "";
    if ((!oldRow || deadline !== oldDeadline) && deadline < todayISO()) {
      return { ok: false, error: "Tenggat tidak boleh sebelum hari ini." };
    }
    const startDate = input.start_date
      ? datePart(input.start_date)
      : typeof oldRow?.start_date === "string"
        ? datePart(oldRow.start_date)
        : todayISO();
    if (deadline < startDate) {
      return { ok: false, error: "Batas waktu tidak boleh sebelum tanggal mulai." };
    }
    if (!isValidHexColor(input.color)) return { ok: false, error: "Warna target tidak valid." };
    const demo = id ? false : await detectDemoMode(ctx.supabase);
    const { data, error } = await ctx.supabase.rpc("save_goal", {
      p_id: id ?? null,
      p_name: name,
      p_target_amount: roundMoney(D(input.target_amount)),
      p_deadline: deadline,
      p_start_date: startDate,
      p_icon: input.icon,
      p_color: input.color,
      p_notes: input.notes.trim(),
      p_is_demo: demo,
    });
    if (error) throw error;
    const row = rowOf(data);
    const goalId = String(row?.id ?? id ?? "");
    return finishMutation(ctx, {
      id: goalId,
      message: oldRow ? "Target diperbarui." : "Target ditambahkan.",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function archiveGoalAction(id: string, archived: boolean): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    if (!archived) {
      const { data: old, error: oldError } = await ctx.supabase
        .from("saving_goals")
        .select("status")
        .eq("id", id)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (oldError) throw oldError;
      if (old?.status === "archived") {
        const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
        const { count, error: countError } = await ctx.supabase
          .from("saving_goals")
          .select("id", { count: "exact", head: true })
          .eq("user_id", ctx.user.id)
          .neq("status", "archived");
        if (countError) throw countError;
        if (!hasCapacity(count ?? 0, entitlements.maxGoals)) {
          return { ok: false, error: limitMessage(entitlements, "target tabungan", entitlements.maxGoals) };
        }
      }
    }
    const { error } = await ctx.supabase.rpc("set_goal_archived", { p_id: id, p_archived: archived });
    if (error) throw error;
    return finishMutation(ctx, {
      message: archived ? "Target diarsipkan." : "Target diaktifkan kembali.",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function saveBudgetAction(
  input: BudgetFormInput,
  id?: string,
): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    if (!id) {
      const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
      const { count, error: countError } = await ctx.supabase
        .from("budgets")
        .select("id", { count: "exact", head: true })
        .eq("user_id", ctx.user.id);
      if (countError) throw countError;
      if (!hasCapacity(count ?? 0, entitlements.maxBudgets)) {
        return { ok: false, error: limitMessage(entitlements, "anggaran aktif", entitlements.maxBudgets) };
      }
    }
    const amount = roundMoney(D(input.amount));
    if (!isPositiveAmount(amount)) return { ok: false, error: "Batas anggaran harus lebih dari 0." };
    const warnPct = Math.round(input.warn_pct);
    if (!Number.isFinite(warnPct) || warnPct < 1 || warnPct > 100) {
      return { ok: false, error: "Ambang peringatan harus antara 1 dan 100%." };
    }
    const period = input.period ?? "monthly";
    if (period !== "daily" && period !== "weekly" && period !== "monthly") {
      return { ok: false, error: "Periode anggaran tidak valid." };
    }
    let categoryId: string | null = null;
    if (input.category_id) {
      const { data: category, error: categoryError } = await ctx.supabase
        .from("categories")
        .select("id, type, is_archived")
        .eq("id", input.category_id)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (categoryError) throw categoryError;
      if (!category) return { ok: false, error: "Kategori tidak ditemukan." };
      if (category.type !== "expense") return { ok: false, error: "Anggaran hanya untuk kategori pengeluaran." };
      if (category.is_archived) return { ok: false, error: "Kategori sudah diarsipkan." };
      categoryId = String(category.id);
    }

    let query = ctx.supabase
      .from("budgets")
      .select("id")
      .eq("user_id", ctx.user.id)
      .eq("period", period);
    query = categoryId ? query.eq("category_id", categoryId) : query.is("category_id", null);
    const { data: existing, error: existingError } = await query.maybeSingle();
    if (existingError) throw existingError;
    if (existing && String(existing.id) !== (id ?? "")) {
      return { ok: false, error: "Anggaran untuk kategori dan periode ini sudah ada." };
    }

    if (id) {
      const { data: old, error: oldError } = await ctx.supabase
        .from("budgets")
        .select("id")
        .eq("id", id)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (oldError) throw oldError;
      if (!old) return { ok: false, error: "Anggaran tidak ditemukan." };
      const { error } = await ctx.supabase
        .from("budgets")
        .update({ category_id: categoryId, amount, warn_pct: warnPct, period })
        .eq("id", id)
        .eq("user_id", ctx.user.id);
      if (error) throw error;
      return finishMutation(ctx, { id, message: "Anggaran diperbarui." }, { refreshSnapshots: false });
    }

    const demo = await detectDemoMode(ctx.supabase);
    const { data, error } = await ctx.supabase
      .from("budgets")
      .insert({
        user_id: ctx.user.id,
        category_id: categoryId,
        amount,
        warn_pct: warnPct,
        period,
        is_demo: demo,
      })
      .select("id")
      .single();
    if (error) throw error;
    return finishMutation(
      ctx,
      { id: String(data.id), message: "Anggaran ditambahkan." },
      { refreshSnapshots: false },
    );
  } catch (error) {
    return fail(error);
  }
}

export async function deleteBudgetAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { data: existing, error: findError } = await ctx.supabase
      .from("budgets")
      .select("id")
      .eq("id", id)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (findError) throw findError;
    if (!existing) return { ok: false, error: "Anggaran tidak ditemukan." };
    const { error } = await ctx.supabase.from("budgets").delete().eq("id", id).eq("user_id", ctx.user.id);
    if (error) throw error;
    return finishMutation(ctx, { message: "Anggaran dihapus." }, { refreshSnapshots: false });
  } catch (error) {
    return fail(error);
  }
}

export async function saveReminderAction(
  input: ReminderFormInput,
  id?: string,
): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    if (!id) {
      const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
      const { count, error: countError } = await ctx.supabase
        .from("reminders")
        .select("id", { count: "exact", head: true })
        .eq("user_id", ctx.user.id);
      if (countError) throw countError;
      if (!hasCapacity(count ?? 0, entitlements.maxReminders)) {
        return { ok: false, error: limitMessage(entitlements, "pengingat", entitlements.maxReminders) };
      }
    }
    const title = input.title.trim();
    if (title.length < 1) return { ok: false, error: "Nama pengingat wajib diisi." };
    if (title.length > 120) return { ok: false, error: "Nama pengingat maksimal 120 karakter." };
    const dueDate = datePart(input.due_date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return { ok: false, error: "Tanggal jatuh tempo wajib diisi." };
    if (!["none", "monthly", "weekly", "daily"].includes(input.repeat)) {
      return { ok: false, error: "Pola pengulangan tidak valid." };
    }
    const remindTime = input.remind_time?.trim() ? input.remind_time.trim() : null;
    if (remindTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(remindTime)) {
      return { ok: false, error: "Jam pengingat tidak valid." };
    }
    const before = Math.trunc(input.remind_before_days);
    if (!Number.isFinite(before) || before < 0 || before > 30) {
      return { ok: false, error: "Pengingat H- harus antara 0 dan 30 hari." };
    }
    let amount: number | null = null;
    if (input.amount !== null && input.amount !== undefined) {
      if (!isPositiveAmount(input.amount)) return { ok: false, error: "Nominal harus lebih dari 0." };
      amount = roundMoney(D(input.amount));
    }

    if (id) {
      const { data: old, error: oldError } = await ctx.supabase
        .from("reminders")
        .select("id")
        .eq("id", id)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (oldError) throw oldError;
      if (!old) return { ok: false, error: "Pengingat tidak ditemukan." };
      const { error } = await ctx.supabase
        .from("reminders")
        .update({
          title,
          amount,
          due_date: dueDate,
          repeat: input.repeat,
          remind_time: remindTime,
          remind_before_days: before,
        })
        .eq("id", id)
        .eq("user_id", ctx.user.id);
      if (error) throw error;
      return finishMutation(ctx, { id, message: "Pengingat diperbarui." }, { refreshSnapshots: false });
    }

    const demo = await detectDemoMode(ctx.supabase);
    const { data, error } = await ctx.supabase
      .from("reminders")
      .insert({
        user_id: ctx.user.id,
        title,
        amount,
        due_date: dueDate,
        repeat: input.repeat,
        remind_time: remindTime,
        remind_before_days: before,
        is_active: true,
        is_demo: demo,
      })
      .select("id")
      .single();
    if (error) throw error;
    return finishMutation(
      ctx,
      { id: String(data.id), message: "Pengingat ditambahkan." },
      { refreshSnapshots: false },
    );
  } catch (error) {
    return fail(error);
  }
}

export async function setReminderActiveAction(id: string, active: boolean): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    if (active) {
      const { data: old, error: oldError } = await ctx.supabase
        .from("reminders")
        .select("is_active")
        .eq("id", id)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (oldError) throw oldError;
      if (old && old.is_active === false) {
        const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
        const { count, error: countError } = await ctx.supabase
          .from("reminders")
          .select("id", { count: "exact", head: true })
          .eq("user_id", ctx.user.id)
          .eq("is_active", true);
        if (countError) throw countError;
        if (!hasCapacity(count ?? 0, entitlements.maxReminders)) {
          return { ok: false, error: limitMessage(entitlements, "pengingat aktif", entitlements.maxReminders) };
        }
      }
    }
    const { error } = await ctx.supabase
      .from("reminders")
      .update({ is_active: active })
      .eq("id", id)
      .eq("user_id", ctx.user.id);
    if (error) throw error;
    return finishMutation(
      ctx,
      { message: active ? "Pengingat diaktifkan." : "Pengingat dinonaktifkan." },
      { refreshSnapshots: false },
    );
  } catch (error) {
    return fail(error);
  }
}

export async function deleteReminderAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { data: existing, error: findError } = await ctx.supabase
      .from("reminders")
      .select("id")
      .eq("id", id)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (findError) throw findError;
    if (!existing) return { ok: false, error: "Pengingat tidak ditemukan." };
    const { error } = await ctx.supabase.from("reminders").delete().eq("id", id).eq("user_id", ctx.user.id);
    if (error) throw error;
    return finishMutation(ctx, { message: "Pengingat dihapus." }, { refreshSnapshots: false });
  } catch (error) {
    return fail(error);
  }
}

export interface TelegramLinkCodeResult extends RemoteActionResult {
  code?: string;
  deep_link?: string;
  expires_at?: string;
}

export async function createTelegramLinkCodeAction(): Promise<TelegramLinkCodeResult> {
  try {
    const ctx = await requireUser();
    const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
    if (!entitlements.telegramAccess) {
      return { ok: false, error: featureMessage(entitlements, "Bot Telegram") };
    }
    const botUsername = (process.env.TELEGRAM_BOT_USERNAME ?? "").trim().replace(/^@/, "");
    if (!botUsername) {
      return { ok: false, error: "TELEGRAM_BOT_USERNAME belum dikonfigurasi di server." };
    }
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 8; i += 1) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const { error } = await ctx.supabase.from("telegram_link_codes").upsert(
      {
        user_id: ctx.user.id,
        code,
        expires_at: expiresAt,
        created_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (error) throw error;
    return {
      ok: true,
      code,
      deep_link: `https://t.me/${botUsername}?start=${code}`,
      expires_at: expiresAt,
      message: "Kode penautan dibuat. Berlaku 10 menit.",
    };
  } catch (error) {
    return fail(error);
  }
}

export async function getTelegramLinkCodeAction(): Promise<TelegramLinkCodeResult> {
  try {
    const ctx = await requireUser();
    const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
    if (!entitlements.telegramAccess) {
      return { ok: false, error: featureMessage(entitlements, "Bot Telegram") };
    }
    const botUsername = (process.env.TELEGRAM_BOT_USERNAME ?? "").trim().replace(/^@/, "");
    if (!botUsername) return { ok: true };
    const { data, error } = await ctx.supabase
      .from("telegram_link_codes")
      .select("code, expires_at")
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return { ok: true };
    const code = typeof data.code === "string" ? data.code : "";
    const expiresAt = typeof data.expires_at === "string" ? data.expires_at : "";
    if (!code || !expiresAt || new Date(expiresAt).getTime() <= Date.now()) {
      await ctx.supabase.from("telegram_link_codes").delete().eq("user_id", ctx.user.id);
      return { ok: true };
    }
    return {
      ok: true,
      code,
      deep_link: `https://t.me/${botUsername}?start=${code}`,
      expires_at: expiresAt,
    };
  } catch (error) {
    return fail(error);
  }
}

export async function unlinkTelegramAction(): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { error } = await ctx.supabase
      .from("telegram_links")
      .delete()
      .eq("user_id", ctx.user.id);
    if (error) throw error;
    await ctx.supabase.from("telegram_link_codes").delete().eq("user_id", ctx.user.id);
    return finishMutation(ctx, { message: "Telegram diputuskan." }, { refreshSnapshots: false });
  } catch (error) {
    return fail(error);
  }
}

export async function deleteGoalAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { data: existing, error: findError } = await ctx.supabase
      .from("saving_goals")
      .select("id")
      .eq("id", id)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (findError) throw findError;
    if (!existing) return { ok: false, error: "Target tidak ditemukan." };
    const { error } = await ctx.supabase
      .from("saving_goals")
      .delete()
      .eq("id", id)
      .eq("user_id", ctx.user.id);
    if (error) throw error;
    return finishMutation(ctx, { message: "Target dan riwayat kontribusinya dihapus." });
  } catch (error) {
    return fail(error);
  }
}

export async function addContributionAction(
  goalId: string,
  input: ContributionFormInput,
  id?: string,
): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { data: goal, error: goalError } = await ctx.supabase
      .from("saving_goals")
      .select("id")
      .eq("id", goalId)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (goalError) throw goalError;
    if (!goal) return { ok: false, error: "Target tidak ditemukan." };
    if (!isPositiveAmount(input.amount)) {
      return { ok: false, error: "Nominal kontribusi harus lebih dari 0." };
    }
    if (isFutureDate(input.date)) {
      return { ok: false, error: "Tanggal kontribusi tidak boleh di masa depan." };
    }
    const amount = roundMoney(D(input.amount));
    const contributedAt = datePart(input.date);
    if (id) {
      const { data: existing, error: findError } = await ctx.supabase
        .from("goal_contributions")
        .select("id")
        .eq("id", id)
        .eq("goal_id", goalId)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (findError) throw findError;
      if (!existing) return { ok: false, error: "Kontribusi tidak ditemukan." };
      const { error } = await ctx.supabase.rpc("update_goal_contribution", {
        p_id: id,
        p_amount: amount,
        p_contributed_at: contributedAt,
        p_note: input.note.trim(),
      });
      if (error) throw error;
      return finishMutation(ctx, { message: "Kontribusi diperbarui." });
    }
    const demo = await detectDemoMode(ctx.supabase);
    const { error } = await ctx.supabase.rpc("add_goal_contribution", {
      p_goal_id: goalId,
      p_amount: amount,
      p_contributed_at: contributedAt,
      p_note: input.note.trim(),
      p_is_demo: demo,
    });
    if (error) throw error;
    return finishMutation(ctx, { message: "Kontribusi dicatat sebagai earmark." });
  } catch (error) {
    return fail(error);
  }
}

export async function deleteContributionAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { error } = await ctx.supabase.rpc("delete_goal_contribution", { p_id: id });
    if (error) throw error;
    return finishMutation(ctx, { message: "Kontribusi dihapus." });
  } catch (error) {
    return fail(error);
  }
}

async function availableLots(
  supabase: SupabaseClient,
  userId: string,
  symbol: string,
  excludeId?: string,
): Promise<number> {
  const { data, error } = await supabase
    .from("portfolio_transactions")
    .select("id, type, lots")
    .eq("user_id", userId)
    .eq("symbol", symbol)
    .order("transaction_date", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) return 0;
  let lots = 0;
  for (const row of data ?? []) {
    if (excludeId && String(row.id) === excludeId) continue;
    const count = Math.trunc(toNumber(row.lots));
    lots += row.type === "buy" ? count : -count;
  }
  return Math.max(0, lots);
}

export async function savePortfolioTransactionAction(
  input: PortfolioTransactionFormInput,
  id?: string,
): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
    if (!entitlements.portfolioTransactions) {
      return { ok: false, error: featureMessage(entitlements, "transaksi portofolio saham") };
    }
    const symbol = input.symbol.trim().toUpperCase();
    if (!id && input.type === "buy") {
      const { data: txRows, error: txError } = await ctx.supabase
        .from("portfolio_transactions")
        .select("symbol, type, lots")
        .eq("user_id", ctx.user.id);
      if (txError) throw txError;
      const netLots = new Map<string, number>();
      for (const row of txRows ?? []) {
        const code = String(row.symbol ?? "");
        const lots = Math.trunc(toNumber(row.lots));
        netLots.set(code, (netLots.get(code) ?? 0) + (row.type === "buy" ? lots : -lots));
      }
      const held = new Set(
        [...netLots.entries()].filter(([, lots]) => lots > 0).map(([code]) => code),
      );
      if (!held.has(symbol) && !hasCapacity(held.size, entitlements.maxStocks)) {
        return {
          ok: false,
          error: limitMessage(entitlements, "saham di portofolio", entitlements.maxStocks),
        };
      }
    }
    if (!(await ensureStockExists(ctx.supabase, symbol))) {
      return { ok: false, error: "Kode saham tidak ditemukan." };
    }
    if (!Number.isInteger(input.lots) || input.lots <= 0) {
      return { ok: false, error: "Lots harus bilangan bulat lebih dari 0." };
    }
    if (!Number.isFinite(input.price_per_share) || input.price_per_share <= 0) {
      return { ok: false, error: "Harga per lembar harus lebih dari 0." };
    }
    if (!Number.isFinite(input.fee) || input.fee < 0) {
      return { ok: false, error: "Biaya transaksi tidak boleh negatif." };
    }
    if (isFutureDate(input.transaction_date)) {
      return { ok: false, error: "Tanggal transaksi tidak boleh di masa depan." };
    }
    if (id) {
      const { data: existing, error: findError } = await ctx.supabase
        .from("portfolio_transactions")
        .select("id")
        .eq("id", id)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (findError) throw findError;
      if (!existing) return { ok: false, error: "Transaksi portofolio tidak ditemukan." };
    }

    const price = roundMoney(D(input.price_per_share));
    const fee = roundMoney(D(input.fee));
    const date = datePart(input.transaction_date);
    const note = input.note.trim();
    const walletId = input.wallet_id ?? null;
    if (walletId) {
      const { data: wallet, error: walletError } = await ctx.supabase
        .from("wallets")
        .select("id, name, is_archived")
        .eq("id", walletId)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (walletError) throw walletError;
      if (!wallet) return { ok: false, error: "Dompet tidak ditemukan." };
      if (wallet.is_archived) return { ok: false, error: `Dompet ${String(wallet.name)} sudah diarsipkan.` };
    }

    const { data, error } = id
      ? await ctx.supabase.rpc("update_portfolio_transaction", {
          p_id: id,
          p_symbol: symbol,
          p_type: input.type,
          p_lots: input.lots,
          p_price_per_share: price,
          p_fee: fee,
          p_transaction_date: date,
          p_note: note,
          p_wallet_id: walletId,
        })
      : await ctx.supabase.rpc("record_portfolio_transaction", {
          p_symbol: symbol,
          p_type: input.type,
          p_lots: input.lots,
          p_price_per_share: price,
          p_fee: fee,
          p_transaction_date: date,
          p_note: note,
          p_is_demo: await detectDemoMode(ctx.supabase),
          p_wallet_id: walletId,
        });
    if (error) {
      const message = `${error.message ?? ""} ${error.details ?? ""}`.toUpperCase();
      if (message.includes("LOTS_TIDAK_CUKUP")) {
        const lots = await availableLots(ctx.supabase, ctx.user.id, symbol, id);
        return { ok: false, error: `Jual ${symbol} melebihi lots tersedia. Lots tersedia: ${lots}` };
      }
      if (message.includes("SALDO_TIDAK_CUKUP")) {
        return { ok: false, error: "Saldo dompet tidak cukup untuk pembelian ini." };
      }
      throw error;
    }
    const row = rowOf(data);
    return finishMutation(ctx, {
      id: String(row?.id ?? id ?? ""),
      message: id ? "Transaksi portofolio diperbarui." : "Transaksi portofolio disimpan.",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function deletePortfolioTransactionAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { error } = await ctx.supabase.rpc("delete_portfolio_transaction", { p_id: id });
    if (error) {
      if (`${error.message ?? ""} ${error.details ?? ""}`.toUpperCase().includes("LOTS_TIDAK_CUKUP")) {
        return {
          ok: false,
          error: "Tidak bisa dihapus karena ada penjualan setelahnya. Jual melebihi lots tersedia.",
        };
      }
      throw error;
    }
    return finishMutation(ctx, { message: "Transaksi portofolio dihapus." });
  } catch (error) {
    return fail(error);
  }
}

export async function saveDividendAction(
  input: DividendFormInput,
  id?: string,
): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
    if (!entitlements.dividends) {
      return { ok: false, error: featureMessage(entitlements, "dividen dan P/L realisasi") };
    }
    const symbol = input.symbol.trim().toUpperCase();
    if (!(await ensureStockExists(ctx.supabase, symbol))) {
      return { ok: false, error: "Kode saham tidak ditemukan." };
    }
    if (!isPositiveAmount(input.amount)) {
      return { ok: false, error: "Nominal dividen harus lebih dari 0." };
    }
    if (isFutureDate(input.payment_date)) {
      return { ok: false, error: "Tanggal pembayaran tidak boleh di masa depan." };
    }
    if (id) {
      const { data: existing, error: findError } = await ctx.supabase
        .from("dividends")
        .select("id")
        .eq("id", id)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (findError) throw findError;
      if (!existing) return { ok: false, error: "Dividen tidak ditemukan." };
      const { error } = await ctx.supabase
        .from("dividends")
        .update({
          symbol,
          amount: roundMoney(D(input.amount)),
          payment_date: datePart(input.payment_date),
          note: input.note.trim(),
        })
        .eq("id", id)
        .eq("user_id", ctx.user.id);
      if (error) throw error;
      return finishMutation(ctx, { id, message: "Dividen diperbarui." });
    }
    const demo = await detectDemoMode(ctx.supabase);
    const { data, error } = await ctx.supabase
      .from("dividends")
      .insert({
        user_id: ctx.user.id,
        symbol,
        amount: roundMoney(D(input.amount)),
        payment_date: datePart(input.payment_date),
        note: input.note.trim(),
        is_demo: demo,
      })
      .select("id")
      .single();
    if (error) throw error;
    return finishMutation(ctx, { id: String(data.id), message: "Dividen dicatat." });
  } catch (error) {
    return fail(error);
  }
}

export async function deleteDividendAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { data: existing, error: findError } = await ctx.supabase
      .from("dividends")
      .select("id")
      .eq("id", id)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (findError) throw findError;
    if (!existing) return { ok: false, error: "Dividen tidak ditemukan." };
    const { error } = await ctx.supabase.from("dividends").delete().eq("id", id).eq("user_id", ctx.user.id);
    if (error) throw error;
    return finishMutation(ctx, { message: "Dividen dihapus." });
  } catch (error) {
    return fail(error);
  }
}

export async function addWatchlistAction(symbol: string, note: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
    const { count: watchCount, error: watchCountError } = await ctx.supabase
      .from("watchlist")
      .select("id", { count: "exact", head: true })
      .eq("user_id", ctx.user.id);
    if (watchCountError) throw watchCountError;
    if (!hasCapacity(watchCount ?? 0, entitlements.maxWatchlist)) {
      return { ok: false, error: limitMessage(entitlements, "watchlist saham", entitlements.maxWatchlist) };
    }
    const cleanSymbol = symbol.trim().toUpperCase();
    if (!(await ensureStockExists(ctx.supabase, cleanSymbol))) {
      return { ok: false, error: "Kode saham tidak ditemukan." };
    }
    const { data: existing, error: existingError } = await ctx.supabase
      .from("watchlist")
      .select("id")
      .eq("user_id", ctx.user.id)
      .eq("symbol", cleanSymbol)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing) return { ok: false, error: `${cleanSymbol} sudah ada di watchlist.` };
    const demo = await detectDemoMode(ctx.supabase);
    const { error } = await ctx.supabase.from("watchlist").insert({
      user_id: ctx.user.id,
      symbol: cleanSymbol,
      note: note.trim(),
      is_demo: demo,
    });
    if (error) throw error;
    return finishMutation(
      ctx,
      { message: `${cleanSymbol} ditambahkan ke watchlist.` },
      { refreshSnapshots: false },
    );
  } catch (error) {
    return fail(error);
  }
}

export async function removeWatchlistAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { data: existing, error: findError } = await ctx.supabase
      .from("watchlist")
      .select("id")
      .eq("id", id)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (findError) throw findError;
    if (!existing) return { ok: false, error: "Item watchlist tidak ditemukan." };
    const { error } = await ctx.supabase.from("watchlist").delete().eq("id", id).eq("user_id", ctx.user.id);
    if (error) throw error;
    return finishMutation(
      ctx,
      { message: "Saham dihapus dari watchlist." },
      { refreshSnapshots: false },
    );
  } catch (error) {
    return fail(error);
  }
}

export async function updateProfileAction(patch: {
  full_name?: string;
  phone?: string | null;
  currency?: string;
  locale?: string;
  avatar_url?: string | null;
}): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const updates: Row = {};
    if (patch.full_name !== undefined) {
      const clean = patch.full_name.trim();
      if (clean.length < 2) return { ok: false, error: "Nama minimal 2 karakter." };
      if (clean.length > 60) return { ok: false, error: "Nama maksimal 60 karakter." };
      updates.full_name = clean;
    }
    if (patch.phone !== undefined) {
      const cleanPhone = (patch.phone ?? "").trim();
      if (!cleanPhone) return { ok: false, error: "Nomor telepon wajib diisi." };
      if (!isValidPhone(cleanPhone, { required: true })) {
        return { ok: false, error: "Nomor telepon tidak valid. Gunakan 8–15 digit angka." };
      }
      updates.phone = cleanPhone;
    }
    if (patch.currency !== undefined) {
      if (!isValidCurrency(patch.currency)) return { ok: false, error: "Mata uang tidak didukung." };
      updates.currency = patch.currency;
    }
    if (patch.locale !== undefined) {
      if (!isValidLanguage(patch.locale)) return { ok: false, error: "Bahasa tidak didukung." };
      updates.locale = patch.locale;
    }
    let avatarChanged = false;
    let oldAvatarPath: string | null = null;
    if (patch.avatar_url !== undefined) {
      const { data: profileRow, error: profileError } = await ctx.supabase
        .from("profiles")
        .select("avatar_url")
        .eq("id", ctx.user.id)
        .maybeSingle();
      if (profileError) throw profileError;
      oldAvatarPath = typeof profileRow?.avatar_url === "string" ? profileRow.avatar_url : null;
      if (patch.avatar_url === null) {
        updates.avatar_url = null;
        avatarChanged = true;
      } else if (patch.avatar_url.startsWith("data:")) {
        const upload = await uploadAvatar(ctx.supabase, ctx.user.id, patch.avatar_url);
        if (!upload.ok) return { ok: false, error: upload.error };
        updates.avatar_url = upload.path;
        avatarChanged = true;
      }
    }
    if (Object.keys(updates).length === 0) {
      return { ok: true, message: "Profil diperbarui." };
    }
    const { error } = await ctx.supabase.from("profiles").update(updates).eq("id", ctx.user.id);
    if (error) throw error;
    if (typeof updates.full_name === "string" || typeof updates.phone === "string" || updates.phone === null) {
      const metadata: Record<string, string> = {};
      if (typeof updates.full_name === "string") metadata.full_name = updates.full_name;
      if (typeof updates.phone === "string") metadata.phone = updates.phone;
      await ctx.supabase.auth.updateUser({ data: metadata }).catch(() => undefined);
    }
    if (
      avatarChanged &&
      oldAvatarPath &&
      oldAvatarPath !== updates.avatar_url &&
      !oldAvatarPath.startsWith("http") &&
      !oldAvatarPath.startsWith("data:")
    ) {
      await removeStorage(ctx.supabase, "avatars", [oldAvatarPath]);
    }
    if (!avatarChanged) {
      return { ok: true, message: "Profil diperbarui." };
    }
    const remote = await loadRemoteStore(ctx.supabase, ctx.user);
    return { ok: true, store: remote.store, message: "Profil diperbarui." };
  } catch (error) {
    return fail(error);
  }
}

export async function setHideBalancesAction(value: boolean): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { error } = await ctx.supabase
      .from("profiles")
      .update({ hide_balances: value })
      .eq("id", ctx.user.id);
    if (error) throw error;
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function completeOnboardingAction(): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { error } = await ctx.supabase
      .from("profiles")
      .update({ onboarding_completed_at: new Date().toISOString() })
      .eq("id", ctx.user.id);
    if (error) throw error;
    const remote = await loadRemoteStore(ctx.supabase, ctx.user);
    return { ok: true, store: remote.store };
  } catch (error) {
    return fail(error);
  }
}

export async function loadDemoDataAction(): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const current = await loadRemoteStore(ctx.supabase, ctx.user);
    if (current.hasNonDemoData) {
      return { ok: false, error: "Data contoh hanya bisa dimuat saat belum ada data nyata." };
    }
    if (current.isDemo) {
      return { ok: true, store: current.store, message: "Data contoh sudah dimuat." };
    }
    const demoStore = createDemoStore();
    const existingCategories = current.store.categories.map((category) => ({
      id: category.id,
      name: category.name,
      type: category.type,
      is_archived: category.is_archived,
    }));
    const payload = buildImportPayload(demoStore, ctx.user.id, existingCategories, { isDemo: true });
    const applied = await applyImportPayload(ctx, payload, { applyProfile: false });
    if (!applied.ok) return { ok: false, error: applied.error ?? mapFinanceError(null) };
    const { data: profileRow } = await ctx.supabase
      .from("profiles")
      .select("onboarding_completed_at")
      .eq("id", ctx.user.id)
      .maybeSingle();
    if (!profileRow?.onboarding_completed_at) {
      await ctx.supabase
        .from("profiles")
        .update({ onboarding_completed_at: new Date().toISOString() })
        .eq("id", ctx.user.id);
    }
    return finishMutation(ctx, { message: "Data contoh dimuat." });
  } catch (error) {
    return fail(error);
  }
}

export async function clearDemoDataAction(): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { error } = await ctx.supabase.rpc("clear_demo_data");
    if (error) throw error;
    return finishMutation(ctx, { message: "Data contoh dihapus." });
  } catch (error) {
    return fail(error);
  }
}

export async function syncGoldAssetValuationsAction(
  pricePerGram: number,
  fetchedAt: string,
): Promise<RemoteActionResult & { updated?: number }> {
  try {
    const ctx = await requireUser();
    if (!Number.isFinite(pricePerGram) || pricePerGram <= 0) {
      return { ok: false, error: "Harga emas tidak valid." };
    }
    const validFetchedAt = Number.isNaN(new Date(fetchedAt).getTime())
      ? new Date().toISOString()
      : fetchedAt;
    const { data, error } = await ctx.supabase.rpc("sync_gold_asset_valuations", {
      p_price_per_gram: pricePerGram,
      p_fetched_at: validFetchedAt,
    });
    if (error) throw error;
    const result = await finishMutation(ctx);
    return { ...result, updated: toNumber(data) };
  } catch (error) {
    return fail(error);
  }
}

export async function createConversationAction(title: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
    if (entitlements.aiMessagesPerMonth <= 0) {
      return { ok: false, error: featureMessage(entitlements, "AI Assistant") };
    }
    const cleanTitle = title.trim().slice(0, 60) || "Percakapan baru";
    const demo = await detectDemoMode(ctx.supabase);
    const { data, error } = await ctx.supabase
      .from("ai_conversations")
      .insert({ user_id: ctx.user.id, title: cleanTitle, is_demo: demo })
      .select("id")
      .single();
    if (error) throw error;
    return { ok: true, id: String(data.id) };
  } catch (error) {
    return fail(error);
  }
}

export async function appendMessageAction(
  conversationId: string,
  message: { role: "user" | "assistant"; content: string; meta?: AiMessage["meta"] },
): Promise<{ ok: boolean; id?: string; created_at?: string; error?: string }> {
  try {
    const ctx = await requireUser();
    const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
    if (entitlements.aiMessagesPerMonth <= 0) {
      return { ok: false, error: featureMessage(entitlements, "AI Assistant") };
    }
    const { data: conversation, error: conversationError } = await ctx.supabase
      .from("ai_conversations")
      .select("id")
      .eq("id", conversationId)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (conversationError) throw conversationError;
    if (!conversation) return { ok: false, error: "Percakapan tidak ditemukan." };
    const role = message.role === "user" ? "user" : "assistant";
    const content = typeof message.content === "string" ? message.content.slice(0, 20000) : "";
    if (!content.trim()) return { ok: false, error: "Pesan kosong." };
    const meta = message.meta
      ? {
          mode: message.meta.mode ?? null,
          period: message.meta.period ?? null,
          sources: message.meta.sources ?? null,
        }
      : null;
    const demo = await detectDemoMode(ctx.supabase);
    const { data, error } = await ctx.supabase
      .from("ai_messages")
      .insert({
        conversation_id: conversationId,
        user_id: ctx.user.id,
        role,
        content,
        meta,
        is_demo: demo,
      })
      .select("id, created_at")
      .single();
    if (error) throw error;
    await ctx.supabase
      .from("ai_conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", conversationId)
      .eq("user_id", ctx.user.id);
    return { ok: true, id: String(data.id), created_at: String(data.created_at) };
  } catch (error) {
    return { ok: false, error: mapFinanceError(error) };
  }
}

export async function deleteConversationAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const { data: existing, error: findError } = await ctx.supabase
      .from("ai_conversations")
      .select("id")
      .eq("id", id)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (findError) throw findError;
    if (!existing) return { ok: false, error: "Percakapan tidak ditemukan." };
    const { error } = await ctx.supabase
      .from("ai_conversations")
      .delete()
      .eq("id", id)
      .eq("user_id", ctx.user.id);
    if (error) throw error;
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function importLocalStoreAction(
  rawStore: unknown,
  options?: { replace?: boolean },
): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const store = sanitizeImportStore(rawStore);
    if (!store) return { ok: false, error: "File backup tidak dapat dibaca." };
    const current = await loadRemoteStore(ctx.supabase, ctx.user);
    const replace = options?.replace === true;
    if (!replace) {
      if (current.hasNonDemoData) {
        return {
          ok: false,
          code: "needs_replace",
          error: "Akun cloud sudah berisi data. Konfirmasi untuk mengganti data dengan isi backup.",
        };
      }
      if (current.isDemo) {
        return { ok: false, error: "Hapus data contoh terlebih dahulu sebelum mengimpor data." };
      }
    }

    if (replace) {
      const tables = [
        "notification_logs",
        "reminders",
        "budgets",
        "goal_contributions",
        "saving_goals",
        "asset_valuations",
        "assets",
        "transactions",
        "dividends",
        "watchlist",
        "portfolio_transactions",
        "portfolio_snapshots",
        "net_worth_snapshots",
        "ai_messages",
        "ai_conversations",
        "categories",
        "wallets",
      ];
      for (const table of tables) {
        const { error } = await ctx.supabase.from(table).delete().eq("user_id", ctx.user.id);
        if (error) throw error;
      }
    }

    const existingCategories = replace
      ? []
      : current.store.categories.map((category) => ({
          id: category.id,
          name: category.name,
          type: category.type,
          is_archived: category.is_archived,
        }));
    const payload = buildImportPayload(store, ctx.user.id, existingCategories, {
      isDemo: store.is_demo === true,
    });
    const applied = await applyImportPayload(ctx, payload, { applyProfile: true });
    if (!applied.ok) return { ok: false, error: applied.error ?? mapFinanceError(null) };
    return finishMutation(ctx, { message: "Data backup berhasil diimpor dan disinkronkan ke akun cloud." });
  } catch (error) {
    return fail(error);
  }
}
