"use server";

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { isFutureDate } from "@/lib/format";
import { dateToOccurredAt } from "@/lib/format";
import { loadRemoteStore, mapFinanceError } from "@/lib/supabase/finance-repository";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { featureMessage, type PlanEntitlements } from "@/lib/entitlements";
import { getPlanInfoForUser } from "@/lib/subscriptions";
import type {
  CategoryFormInput,
  WorkspaceFormInput,
  WorkspaceInviteFormInput,
  WorkspaceTransactionFormInput,
  WorkspaceWalletFormInput,
} from "@/lib/validation";
import {
  workspaceSchema,
  workspaceTransactionSchema,
  WORKSPACE_INVITE_ROLES,
} from "@/lib/validation";
import type {
  RemoteActionResult,
  RemoteWorkspaceAcceptResult,
  RemoteWorkspaceInviteResult,
  WorkspaceInviteCreated,
  WorkspaceInvitePreview,
  WorkspaceInviteRole,
} from "@/lib/types";

type Row = Record<string, unknown>;

interface AuthContext {
  supabase: SupabaseClient;
  user: User;
}

async function requireUser(): Promise<AuthContext> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  try {
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    const claims = claimsData?.claims;
    if (!claimsError && typeof claims?.sub === "string" && claims.sub) {
      return { supabase, user: { id: claims.sub, email: claims.email ?? "" } as User };
    }
  } catch {
    // Jatuh ke verifikasi getUser.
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

function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

async function finishWorkspaceMutation(
  ctx: AuthContext,
  extra: { id?: string; message?: string } = {},
): Promise<RemoteActionResult> {
  const remote = await loadRemoteStore(ctx.supabase, ctx.user);
  return { ok: true, store: remote.store, id: extra.id, message: extra.message };
}

function sharedSpaceDenied(entitlements: PlanEntitlements): RemoteActionResult {
  return { ok: false, error: featureMessage(entitlements, "Ruang Bersama") };
}

async function requireOwnSharedSpace(ctx: AuthContext): Promise<RemoteActionResult | null> {
  const { entitlements } = await getPlanInfoForUser(ctx.supabase, ctx.user.id);
  if (!entitlements.sharedSpace) return sharedSpaceDenied(entitlements);
  return null;
}

async function requireWorkspaceSharedSpace(
  ctx: AuthContext,
  workspaceId: string,
): Promise<RemoteActionResult | null> {
  const { data } = await ctx.supabase
    .from("workspaces")
    .select("owner_id")
    .eq("id", workspaceId)
    .maybeSingle();
  const ownerId = data && typeof (data as Row).owner_id === "string"
    ? String((data as Row).owner_id)
    : ctx.user.id;
  const { entitlements } = await getPlanInfoForUser(ctx.supabase, ownerId);
  if (!entitlements.sharedSpace) return sharedSpaceDenied(entitlements);
  return null;
}

async function workspaceIdForChild(
  ctx: AuthContext,
  table: "workspace_wallets" | "workspace_categories" | "workspace_transactions" | "workspace_invites",
  id: string,
): Promise<string | null> {
  const { data } = await ctx.supabase.from(table).select("workspace_id").eq("id", id).maybeSingle();
  const workspaceId = data && typeof (data as Row).workspace_id === "string" ? String((data as Row).workspace_id) : "";
  return workspaceId || null;
}

export async function createWorkspaceAction(input: WorkspaceFormInput): Promise<RemoteActionResult> {
  try {
    const parsed = workspaceSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Data ruang tidak valid." };
    const ctx = await requireUser();
    const denied = await requireOwnSharedSpace(ctx);
    if (denied) return denied;
    const kindLabel = parsed.data.kind === "other" ? parsed.data.kind_label?.trim() || null : null;
    const { data, error } = await ctx.supabase.rpc("create_workspace", {
      p_name: parsed.data.name,
      p_kind: parsed.data.kind,
      p_require_approval: parsed.data.require_approval,
      p_kind_label: kindLabel,
    });
    if (error) return fail(error);
    const id = textOf(rowOf(data)?.id);
    return finishWorkspaceMutation(ctx, { id, message: "Ruang bersama dibuat." });
  } catch (error) {
    return fail(error);
  }
}

export async function updateWorkspaceAction(id: string, input: WorkspaceFormInput): Promise<RemoteActionResult> {
  try {
    const parsed = workspaceSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Data ruang tidak valid." };
    const ctx = await requireUser();
    const denied = await requireWorkspaceSharedSpace(ctx, id);
    if (denied) return denied;
    const kindLabel = parsed.data.kind === "other" ? parsed.data.kind_label?.trim() || null : null;
    const { error } = await ctx.supabase.rpc("update_workspace", {
      p_id: id,
      p_name: parsed.data.name,
      p_kind: parsed.data.kind,
      p_require_approval: parsed.data.require_approval,
      p_kind_label: kindLabel,
    });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, { id, message: "Ruang bersama diperbarui." });
  } catch (error) {
    return fail(error);
  }
}

export async function archiveWorkspaceAction(id: string, archived: boolean): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const denied = await requireWorkspaceSharedSpace(ctx, id);
    if (denied) return denied;
    const { error } = await ctx.supabase.rpc("archive_workspace", { p_id: id, p_archived: archived });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, {
      id,
      message: archived ? "Ruang bersama diarsipkan." : "Ruang bersama diaktifkan kembali.",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function createWorkspaceInviteAction(
  workspaceId: string,
  input: WorkspaceInviteFormInput,
): Promise<RemoteWorkspaceInviteResult> {
  try {
    const role = input.role;
    if (!(WORKSPACE_INVITE_ROLES as readonly string[]).includes(role)) {
      return { ok: false, error: "Peran anggota tidak valid." };
    }
    const days = Number(input.expires_in_days);
    if (!Number.isInteger(days) || days < 1 || days > 30) {
      return { ok: false, error: "Masa berlaku undangan harus 1 sampai 30 hari." };
    }
    const maxUses = input.max_uses === null ? null : Number(input.max_uses);
    if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) {
      return { ok: false, error: "Batas pemakaian harus lebih dari 0." };
    }
    const ctx = await requireUser();
    const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
    if (denied) return { ok: false, error: denied.error };
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await ctx.supabase.rpc("create_workspace_invite", {
      p_workspace_id: workspaceId,
      p_role: role,
      p_expires_at: expiresAt,
      p_max_uses: maxUses,
    });
    if (error) return fail(error);
    const row = rowOf(data);
    if (!row || row.ok === false) return { ok: false, error: "Undangan gagal dibuat." };
    const invite: WorkspaceInviteCreated = {
      ok: true,
      id: textOf(row.id),
      token: textOf(row.token),
      role: (textOf(row.role) as WorkspaceInviteRole) || role,
      expires_at: textOf(row.expires_at) || expiresAt,
      max_uses: typeof row.max_uses === "number" ? row.max_uses : null,
      used_count: typeof row.used_count === "number" ? row.used_count : 0,
      created_at: textOf(row.created_at),
    };
    const remote = await loadRemoteStore(ctx.supabase, ctx.user);
    return { ok: true, store: remote.store, id: invite.id, invite, message: "Link undangan dibuat." };
  } catch (error) {
    return fail(error);
  }
}

export async function revokeWorkspaceInviteAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const workspaceId = await workspaceIdForChild(ctx, "workspace_invites", id);
    if (workspaceId) {
      const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
      if (denied) return denied;
    }
    const { error } = await ctx.supabase.rpc("revoke_workspace_invite", { p_invite_id: id });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, { id, message: "Link undangan dicabut." });
  } catch (error) {
    return fail(error);
  }
}

export async function previewWorkspaceInviteAction(token: string): Promise<WorkspaceInvitePreview> {
  try {
    const ctx = await requireUser();
    const { data, error } = await ctx.supabase.rpc("get_workspace_invite_preview", { p_token: token });
    if (error) return { ok: false, error: mapFinanceError(error) };
    const row = rowOf(data);
    if (!row || row.ok === false) {
      return { ok: false, error: "Link undangan tidak valid atau sudah kedaluwarsa." };
    }
    return {
      ok: true,
      workspace_id: textOf(row.workspace_id),
      workspace_name: textOf(row.workspace_name),
      kind: row.kind as WorkspaceInvitePreview["kind"],
      kind_label: textOf(row.kind_label) || null,
      role: row.role as WorkspaceInvitePreview["role"],
      member_count: typeof row.member_count === "number" ? row.member_count : 0,
      inviter_name: textOf(row.inviter_name),
      expires_at: textOf(row.expires_at),
      already_member: row.already_member === true,
    };
  } catch (error) {
    return { ok: false, error: mapFinanceError(error) };
  }
}

export async function acceptWorkspaceInviteAction(token: string): Promise<RemoteWorkspaceAcceptResult> {
  try {
    const ctx = await requireUser();
    const { data, error } = await ctx.supabase.rpc("accept_workspace_invite", { p_token: token });
    if (error) return fail(error);
    const row = rowOf(data);
    if (!row || row.ok === false) {
      return { ok: false, error: "Link undangan tidak valid atau sudah kedaluwarsa." };
    }
    const remote = await loadRemoteStore(ctx.supabase, ctx.user);
    return {
      ok: true,
      store: remote.store,
      workspace_id: textOf(row.workspace_id),
      already_member: row.already_member === true,
      message: row.already_member === true ? "Anda sudah menjadi anggota ruang ini." : "Berhasil bergabung ke ruang bersama.",
    };
  } catch (error) {
    return fail(error);
  }
}

export async function updateWorkspaceMemberRoleAction(
  workspaceId: string,
  userId: string,
  role: string,
): Promise<RemoteActionResult> {
  try {
    if (!["admin", "member", "viewer"].includes(role)) {
      return { ok: false, error: "Peran anggota tidak valid." };
    }
    const ctx = await requireUser();
    const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
    if (denied) return denied;
    const { error } = await ctx.supabase.rpc("update_workspace_member_role", {
      p_workspace_id: workspaceId,
      p_user_id: userId,
      p_role: role,
    });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, { message: "Peran anggota diperbarui." });
  } catch (error) {
    return fail(error);
  }
}

export async function removeWorkspaceMemberAction(
  workspaceId: string,
  userId: string,
): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
    if (denied) return denied;
    const { error } = await ctx.supabase.rpc("remove_workspace_member", {
      p_workspace_id: workspaceId,
      p_user_id: userId,
    });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, { message: "Anggota diperbarui." });
  } catch (error) {
    return fail(error);
  }
}

export async function transferWorkspaceOwnershipAction(
  workspaceId: string,
  newOwnerId: string,
): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
    if (denied) return denied;
    const { error } = await ctx.supabase.rpc("transfer_workspace_ownership", {
      p_workspace_id: workspaceId,
      p_new_owner_id: newOwnerId,
    });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, { message: "Kepemilikan ruang dipindahkan." });
  } catch (error) {
    return fail(error);
  }
}

export async function saveWorkspaceWalletAction(
  workspaceId: string,
  input: WorkspaceWalletFormInput,
  id?: string,
): Promise<RemoteActionResult> {
  try {
    const name = input.name.trim();
    if (!name) return { ok: false, error: "Nama dompet wajib diisi." };
    if (name.length > 80) return { ok: false, error: "Nama dompet maksimal 80 karakter." };
    if (!Number.isFinite(input.initial_balance) || input.initial_balance < 0) {
      return { ok: false, error: "Saldo awal tidak boleh negatif." };
    }
    const ctx = await requireUser();
    const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
    if (denied) return denied;
    const { data, error } = await ctx.supabase.rpc("save_workspace_wallet", {
      p_id: id ?? null,
      p_workspace_id: workspaceId,
      p_name: name,
      p_type: input.type,
      p_institution: input.institution?.trim() || null,
      p_initial_balance: input.initial_balance,
      p_color: input.color,
      p_icon: input.icon,
    });
    if (error) return fail(error);
    const walletId = textOf(rowOf(data)?.id) || id;
    return finishWorkspaceMutation(ctx, {
      id: walletId,
      message: id ? "Dompet bersama diperbarui." : "Dompet bersama ditambahkan.",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function archiveWorkspaceWalletAction(id: string, archived: boolean): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const workspaceId = await workspaceIdForChild(ctx, "workspace_wallets", id);
    if (workspaceId) {
      const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
      if (denied) return denied;
    }
    const { error } = await ctx.supabase.rpc("archive_workspace_wallet", { p_id: id, p_archived: archived });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, {
      id,
      message: archived ? "Dompet bersama diarsipkan." : "Dompet bersama diaktifkan kembali.",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function deleteWorkspaceWalletAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const workspaceId = await workspaceIdForChild(ctx, "workspace_wallets", id);
    if (workspaceId) {
      const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
      if (denied) return denied;
    }
    const { error } = await ctx.supabase.rpc("delete_workspace_wallet", { p_id: id });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, { id, message: "Dompet bersama dihapus." });
  } catch (error) {
    return fail(error);
  }
}

export async function setDefaultWorkspaceWalletAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const workspaceId = await workspaceIdForChild(ctx, "workspace_wallets", id);
    if (workspaceId) {
      const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
      if (denied) return denied;
    }
    const { error } = await ctx.supabase.rpc("set_default_workspace_wallet", { p_id: id });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, { id, message: "Dompet default ruang diperbarui." });
  } catch (error) {
    return fail(error);
  }
}

export async function saveWorkspaceCategoryAction(
  workspaceId: string,
  input: CategoryFormInput,
  id?: string,
): Promise<RemoteActionResult> {
  try {
    const name = input.name.trim();
    if (!name) return { ok: false, error: "Nama kategori wajib diisi." };
    if (name.length > 40) return { ok: false, error: "Nama kategori maksimal 40 karakter." };
    const ctx = await requireUser();
    const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
    if (denied) return denied;
    const { data, error } = await ctx.supabase.rpc("save_workspace_category", {
      p_id: id ?? null,
      p_workspace_id: workspaceId,
      p_name: name,
      p_type: input.type,
      p_color: input.color,
      p_icon: input.icon,
      p_sort_order: null,
    });
    if (error) return fail(error);
    const categoryId = textOf(rowOf(data)?.id) || id;
    return finishWorkspaceMutation(ctx, {
      id: categoryId,
      message: id ? "Kategori bersama diperbarui." : "Kategori bersama ditambahkan.",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function archiveWorkspaceCategoryAction(id: string, archived: boolean): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const workspaceId = await workspaceIdForChild(ctx, "workspace_categories", id);
    if (workspaceId) {
      const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
      if (denied) return denied;
    }
    const { error } = await ctx.supabase.rpc("archive_workspace_category", { p_id: id, p_archived: archived });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, {
      id,
      message: archived ? "Kategori bersama diarsipkan." : "Kategori bersama diaktifkan kembali.",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function deleteWorkspaceCategoryAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const workspaceId = await workspaceIdForChild(ctx, "workspace_categories", id);
    if (workspaceId) {
      const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
      if (denied) return denied;
    }
    const { error } = await ctx.supabase.rpc("delete_workspace_category", { p_id: id });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, { id, message: "Kategori bersama dihapus." });
  } catch (error) {
    return fail(error);
  }
}

function validateWorkspaceTransaction(input: WorkspaceTransactionFormInput): string | null {
  const parsed = workspaceTransactionSchema.safeParse(input);
  if (!parsed.success) return parsed.error.issues[0]?.message ?? "Data transaksi tidak valid.";
  if (isFutureDate(parsed.data.date)) return "Tanggal tidak boleh di masa depan.";
  if (!Number.isFinite(parsed.data.amount) || parsed.data.amount <= 0) return "Nominal harus lebih dari 0.";
  return null;
}

export async function createWorkspaceTransactionAction(
  workspaceId: string,
  input: WorkspaceTransactionFormInput,
  options?: { idempotencyKey?: string },
): Promise<RemoteActionResult> {
  try {
    const validationError = validateWorkspaceTransaction(input);
    if (validationError) return { ok: false, error: validationError };
    const ctx = await requireUser();
    const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
    if (denied) return denied;
    const { data, error } = await ctx.supabase.rpc("create_workspace_transaction", {
      p_workspace_id: workspaceId,
      p_type: input.type,
      p_amount: input.amount,
      p_occurred_at: dateToOccurredAt(input.date),
      p_wallet_id: input.wallet_id,
      p_category_id: input.type === "transfer" ? null : input.category_id,
      p_to_wallet_id: input.type === "transfer" ? input.to_wallet_id : null,
      p_description: input.description.trim(),
      p_payment_method: input.payment_method,
      p_idempotency_key: options?.idempotencyKey ?? null,
    });
    if (error) return fail(error);
    const row = rowOf(data);
    const id = textOf(row?.id);
    const pending = textOf(row?.status) === "pending";
    return finishWorkspaceMutation(ctx, {
      id,
      message: pending ? "Transaksi dikirim dan menunggu persetujuan admin." : "Transaksi bersama disimpan.",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function updateWorkspaceTransactionAction(
  id: string,
  input: WorkspaceTransactionFormInput,
): Promise<RemoteActionResult> {
  try {
    const validationError = validateWorkspaceTransaction(input);
    if (validationError) return { ok: false, error: validationError };
    const ctx = await requireUser();
    const workspaceId = await workspaceIdForChild(ctx, "workspace_transactions", id);
    if (workspaceId) {
      const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
      if (denied) return denied;
    }
    const { error } = await ctx.supabase.rpc("update_workspace_transaction", {
      p_id: id,
      p_type: input.type,
      p_amount: input.amount,
      p_occurred_at: dateToOccurredAt(input.date),
      p_wallet_id: input.wallet_id,
      p_category_id: input.type === "transfer" ? null : input.category_id,
      p_to_wallet_id: input.type === "transfer" ? input.to_wallet_id : null,
      p_description: input.description.trim(),
      p_payment_method: input.payment_method,
    });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, { id, message: "Transaksi bersama diperbarui." });
  } catch (error) {
    return fail(error);
  }
}

export async function deleteWorkspaceTransactionAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const workspaceId = await workspaceIdForChild(ctx, "workspace_transactions", id);
    if (workspaceId) {
      const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
      if (denied) return denied;
    }
    const { error } = await ctx.supabase.rpc("delete_workspace_transaction", { p_id: id });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, { id, message: "Transaksi bersama dihapus." });
  } catch (error) {
    return fail(error);
  }
}

export async function approveWorkspaceTransactionAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const workspaceId = await workspaceIdForChild(ctx, "workspace_transactions", id);
    if (workspaceId) {
      const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
      if (denied) return denied;
    }
    const { error } = await ctx.supabase.rpc("approve_workspace_transaction", { p_id: id });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, { id, message: "Transaksi disetujui." });
  } catch (error) {
    return fail(error);
  }
}

export async function rejectWorkspaceTransactionAction(id: string): Promise<RemoteActionResult> {
  try {
    const ctx = await requireUser();
    const workspaceId = await workspaceIdForChild(ctx, "workspace_transactions", id);
    if (workspaceId) {
      const denied = await requireWorkspaceSharedSpace(ctx, workspaceId);
      if (denied) return denied;
    }
    const { error } = await ctx.supabase.rpc("reject_workspace_transaction", { p_id: id });
    if (error) return fail(error);
    return finishWorkspaceMutation(ctx, { id, message: "Transaksi ditolak." });
  } catch (error) {
    return fail(error);
  }
}
