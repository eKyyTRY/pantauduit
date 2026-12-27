"use server";

import { z } from "zod";
import { checkDuitkuTransactionStatus, getDuitkuConfig } from "@/lib/duitku";
import {
  addBillingPeriod,
  isBillingCycle,
  isRecurringBillingCycle,
  paymentOrderStatusFromTransactionStatusCode,
} from "@/lib/payments";
import { applyPaymentOrderStatus, type PaymentOrderRecord } from "@/lib/payment-orders";
import {
  getAdminContext,
  isMissingAdminSchemaError,
  requireSuperAdmin,
  writeAdminAudit,
} from "@/lib/admin/auth";
import { isValidVoucherCode, normalizeVoucherCode } from "@/lib/vouchers";
import { defaultFeatureFlags, isFeatureFlagKey } from "@/lib/feature-flags";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { loadAuthUsers } from "@/lib/admin/data";

export type AdminActionResult = { ok: true; message?: string } | { ok: false; error: string };
export type AdminPaymentActionResult =
  | { ok: true; message?: string; status?: string }
  | { ok: false; error: string };

export interface VoucherFormInput {
  id?: string | null;
  code: string;
  description?: string | null;
  discountType: "percent" | "fixed";
  discountValue: number;
  appliesToPlan?: "" | "catat" | "pantau" | "bareng";
  appliesToCycle?: "" | "monthly" | "yearly";
  maxUses?: number | null;
  maxUsesPerUser?: number;
  assignedUserId?: string | null;
  validFrom?: string | null;
  validUntil?: string | null;
  isActive?: boolean;
}

export interface NotificationFormInput {
  id?: string | null;
  title: string;
  body: string;
  severity: "info" | "success" | "warning";
  targetType: "all" | "plan" | "user";
  targetValue?: string | null;
  href?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  isActive?: boolean;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const notificationSchema = z.object({
  id: z.string().regex(UUID_PATTERN, "ID notifikasi tidak valid.").nullable().optional(),
  title: z.string().trim().min(1, "Judul wajib diisi.").max(120, "Judul maksimal 120 karakter."),
  body: z.string().trim().min(1, "Isi notifikasi wajib diisi.").max(1000, "Isi maksimal 1000 karakter."),
  severity: z.enum(["info", "success", "warning"]),
  targetType: z.enum(["all", "plan", "user"]),
  targetValue: z.string().nullable().optional(),
  href: z.string().trim().max(300, "Tautan maksimal 300 karakter.").nullable().optional(),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

const voucherSchema = z.object({
  id: z.string().regex(UUID_PATTERN, "ID voucher tidak valid.").nullable().optional(),
  code: z.string().trim().min(1, "Kode voucher wajib diisi.").max(32, "Kode voucher maksimal 32 karakter."),
  description: z.string().trim().max(200, "Deskripsi maksimal 200 karakter.").nullable().optional(),
  discountType: z.enum(["percent", "fixed"]),
  discountValue: z.number().int("Nilai potongan harus bilangan bulat.").positive("Nilai potongan harus lebih dari 0."),
  appliesToPlan: z.enum(["", "catat", "pantau", "bareng"]).optional(),
  appliesToCycle: z.enum(["", "monthly", "yearly"]).optional(),
  maxUses: z.number().int("Kuota harus bilangan bulat.").positive("Kuota harus lebih dari 0.").nullable().optional(),
  maxUsesPerUser: z
    .number()
    .int("Batas per pengguna harus bilangan bulat.")
    .positive("Batas per pengguna harus lebih dari 0.")
    .max(1000, "Batas per pengguna maksimal 1000.")
    .optional(),
  assignedUserId: z
    .string()
    .regex(UUID_PATTERN, "Pengguna voucher tidak valid.")
    .nullable()
    .optional(),
  validFrom: z.string().nullable().optional(),
  validUntil: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

const notificationTemplateSchema = z.object({
  id: z.string().regex(UUID_PATTERN, "ID template tidak valid.").nullable().optional(),
  name: z.string().trim().min(1, "Nama template wajib diisi.").max(80, "Nama template maksimal 80 karakter."),
  title: z.string().trim().min(1, "Judul wajib diisi.").max(120, "Judul maksimal 120 karakter."),
  body: z.string().trim().min(1, "Isi notifikasi wajib diisi.").max(1000, "Isi maksimal 1000 karakter."),
  severity: z.enum(["info", "success", "warning"]),
});

function fail(error: unknown): AdminActionResult {
  if (error instanceof Error && error.message === "ADMIN_UNAUTHORIZED") {
    return { ok: false, error: "Akses admin diperlukan." };
  }
  if (error instanceof Error && error.message === "ADMIN_FORBIDDEN") {
    return { ok: false, error: "Hanya super admin yang dapat melakukan perubahan ini." };
  }
  if (error instanceof Error && error.message === "ADMIN_MFA_REQUIRED") {
    return { ok: false, error: "Verifikasi 2FA diperlukan sebelum melakukan perubahan." };
  }
  if (error instanceof Error && error.message === "ADMIN_RATE_LIMITED") {
    return { ok: false, error: "Terlalu banyak aksi dalam waktu singkat. Tunggu sebentar lalu coba lagi." };
  }
  if (isMissingAdminSchemaError(error as { code?: string; message?: string } | null)) {
    return { ok: false, error: "Fitur admin belum aktif. Jalankan migrasi Supabase terbaru." };
  }
  return { ok: false, error: "Terjadi kendala saat memproses permintaan. Coba lagi." };
}

function parseOptionalDate(
  value: string | null | undefined,
  label: string,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (!value || !value.trim()) return { ok: true, value: null };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { ok: false, error: `Tanggal ${label} tidak valid.` };
  return { ok: true, value: date.toISOString() };
}

export async function adminSaveVoucherAction(input: VoucherFormInput): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    const parsed = voucherSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Data voucher tidak valid." };
    }
    const data = parsed.data;
    const code = normalizeVoucherCode(data.code);
    if (!isValidVoucherCode(code)) {
      return { ok: false, error: "Kode 3-32 karakter, hanya huruf, angka, tanda minus, atau garis bawah." };
    }
    if (data.discountType === "percent" && (data.discountValue < 1 || data.discountValue > 100)) {
      return { ok: false, error: "Diskon persen harus antara 1 dan 100." };
    }
    const validFrom = parseOptionalDate(data.validFrom, "mulai");
    if (!validFrom.ok) return { ok: false, error: validFrom.error };
    const validUntil = parseOptionalDate(data.validUntil, "berakhir");
    if (!validUntil.ok) return { ok: false, error: validUntil.error };
    if (validFrom.value && validUntil.value && new Date(validUntil.value).getTime() <= new Date(validFrom.value).getTime()) {
      return { ok: false, error: "Tanggal berakhir harus setelah tanggal mulai." };
    }

    const payload = {
      code,
      description: data.description?.trim() || null,
      discount_type: data.discountType,
      discount_value: data.discountValue,
      applies_to_plan: data.appliesToPlan || null,
      applies_to_cycle: data.appliesToCycle || null,
      max_uses: data.maxUses ?? null,
      max_uses_per_user: data.maxUsesPerUser ?? 1,
      assigned_user_id: data.assignedUserId || null,
      valid_from: validFrom.value,
      valid_until: validUntil.value,
      is_active: data.isActive ?? true,
    };

    if (data.id) {
      const { data: updated, error } = await ctx.admin
        .from("vouchers")
        .update(payload)
        .eq("id", data.id)
        .select("id")
        .maybeSingle();
      if (error) {
        if (error.code === "23505") return { ok: false, error: "Kode voucher sudah dipakai." };
        if (isMissingAdminSchemaError(error)) {
          return { ok: false, error: "Fitur admin belum aktif. Jalankan migrasi Supabase terbaru." };
        }
        return { ok: false, error: "Voucher gagal diperbarui. Coba lagi." };
      }
      if (!updated) return { ok: false, error: "Voucher tidak ditemukan." };
      await writeAdminAudit(ctx.admin, ctx.user, {
        action: "voucher.update",
        targetType: "voucher",
        targetId: data.id,
        details: { code, discount_type: payload.discount_type, discount_value: payload.discount_value },
      });
      return { ok: true, message: "Voucher berhasil diperbarui." };
    }

    const { data: created, error } = await ctx.admin
      .from("vouchers")
      .insert({ ...payload, created_by: ctx.user.id })
      .select("id")
      .single();
    if (error || !created) {
      if (error?.code === "23505") return { ok: false, error: "Kode voucher sudah dipakai." };
      if (isMissingAdminSchemaError(error)) {
        return { ok: false, error: "Fitur admin belum aktif. Jalankan migrasi Supabase terbaru." };
      }
      return { ok: false, error: "Voucher gagal dibuat. Coba lagi." };
    }
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "voucher.create",
      targetType: "voucher",
      targetId: String(created.id),
      details: { code, discount_type: payload.discount_type, discount_value: payload.discount_value },
    });
    return { ok: true, message: "Voucher berhasil dibuat." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminToggleVoucherAction(input: { id: string; isActive: boolean }): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!UUID_PATTERN.test(input.id)) return { ok: false, error: "ID voucher tidak valid." };
    const { data: updated, error } = await ctx.admin
      .from("vouchers")
      .update({ is_active: Boolean(input.isActive) })
      .eq("id", input.id)
      .select("code")
      .maybeSingle();
    if (error || !updated) return { ok: false, error: "Status voucher gagal diubah." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: input.isActive ? "voucher.activate" : "voucher.deactivate",
      targetType: "voucher",
      targetId: input.id,
      details: { code: (updated as { code?: string }).code ?? null },
    });
    return { ok: true, message: input.isActive ? "Voucher diaktifkan." : "Voucher dinonaktifkan." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminSetUserSuspendedAction(input: {
  userId: string;
  suspended: boolean;
}): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!UUID_PATTERN.test(input.userId)) return { ok: false, error: "ID pengguna tidak valid." };
    if (input.userId === ctx.user.id && input.suspended) {
      return { ok: false, error: "Tidak dapat menangguhkan akun sendiri." };
    }
    const { error } = await ctx.admin.auth.admin.updateUserById(input.userId, {
      ban_duration: input.suspended ? "876000h" : "none",
    });
    if (error) return { ok: false, error: "Status akun gagal diubah. Coba lagi." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: input.suspended ? "user.suspend" : "user.unsuspend",
      targetType: "user",
      targetId: input.userId,
      details: { suspended: Boolean(input.suspended) },
    });
    return { ok: true, message: input.suspended ? "Akun ditangguhkan." : "Akun diaktifkan kembali." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminExtendSubscriptionAction(input: { userId: string }): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!UUID_PATTERN.test(input.userId)) return { ok: false, error: "ID pengguna tidak valid." };
    const { data: sub, error } = await ctx.admin
      .from("subscriptions")
      .select("user_id, plan_code, billing_cycle, status, current_period_start, current_period_end")
      .eq("user_id", input.userId)
      .maybeSingle();
    if (error || !sub) return { ok: false, error: "Langganan pengguna tidak ditemukan." };
    const row = sub as {
      plan_code: string;
      billing_cycle: string | null;
      status: string;
      current_period_start: string | null;
      current_period_end: string | null;
    };
    if (row.plan_code === "free") {
      return { ok: false, error: "Pengguna masih di paket Gratis. Ubah paket terlebih dahulu." };
    }
    if (row.plan_code === "catat") {
      return { ok: false, error: "Paket Catat berlaku selamanya dan tidak perlu diperpanjang." };
    }
    const cycle = isRecurringBillingCycle(row.billing_cycle) ? row.billing_cycle : "monthly";
    const now = new Date();
    const existingEnd = row.current_period_end ? new Date(row.current_period_end) : null;
    const periodStart =
      row.status === "active" && existingEnd && existingEnd.getTime() > now.getTime() ? existingEnd : now;
    const periodEnd = addBillingPeriod(periodStart, cycle);
    const { error: updateError } = await ctx.admin
      .from("subscriptions")
      .update({
        status: "active",
        billing_cycle: cycle,
        current_period_start: row.current_period_start ?? now.toISOString(),
        current_period_end: periodEnd.toISOString(),
      })
      .eq("user_id", input.userId);
    if (updateError) return { ok: false, error: "Langganan gagal diperpanjang." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "subscription.extend",
      targetType: "user",
      targetId: input.userId,
      details: { plan_code: row.plan_code, billing_cycle: cycle, current_period_end: periodEnd.toISOString() },
    });
    return { ok: true, message: "Langganan diperpanjang satu periode." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminSetSubscriptionPlanAction(input: {
  userId: string;
  planCode: "catat" | "pantau" | "bareng";
  billingCycle: "monthly" | "yearly";
}): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!UUID_PATTERN.test(input.userId)) return { ok: false, error: "ID pengguna tidak valid." };
    if (!["catat", "pantau", "bareng"].includes(input.planCode)) {
      return { ok: false, error: "Paket tidak valid." };
    }
    if (!isBillingCycle(input.billingCycle)) return { ok: false, error: "Siklus pembayaran tidak valid." };
    const now = new Date();
    const isLifetimeCatat = input.planCode === "catat";
    const billingCycle = isLifetimeCatat ? "yearly" : input.billingCycle;
    const periodEnd = isLifetimeCatat ? null : addBillingPeriod(now, input.billingCycle).toISOString();
    const { error } = await ctx.admin.from("subscriptions").upsert(
      {
        user_id: input.userId,
        plan_code: input.planCode,
        billing_cycle: billingCycle,
        status: "active",
        current_period_start: now.toISOString(),
        current_period_end: periodEnd,
      },
      { onConflict: "user_id" },
    );
    if (error) return { ok: false, error: "Paket langganan gagal diubah." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "subscription.set_plan",
      targetType: "user",
      targetId: input.userId,
      details: { plan_code: input.planCode, billing_cycle: billingCycle, current_period_end: periodEnd },
    });
    return {
      ok: true,
      message: isLifetimeCatat ? "Paket Catat aktif selamanya." : "Paket langganan diperbarui.",
    };
  } catch (error) {
    return fail(error);
  }
}

export async function adminRevokeSubscriptionAction(input: { userId: string }): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!UUID_PATTERN.test(input.userId)) return { ok: false, error: "ID pengguna tidak valid." };
    const { error } = await ctx.admin
      .from("subscriptions")
      .update({
        plan_code: "free",
        billing_cycle: null,
        status: "active",
        current_period_start: null,
        current_period_end: null,
      })
      .eq("user_id", input.userId);
    if (error) return { ok: false, error: "Langganan gagal dicabut." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "subscription.revoke",
      targetType: "user",
      targetId: input.userId,
      details: { plan_code: "free" },
    });
    return { ok: true, message: "Langganan dikembalikan ke paket Gratis." };
  } catch (error) {
    return fail(error);
  }
}

async function loadOrderForAdmin(
  admin: Awaited<ReturnType<typeof requireSuperAdmin>>["admin"],
  merchantOrderId: string,
): Promise<PaymentOrderRecord | null> {
  const { data, error } = await admin
    .from("payment_orders")
    .select("id, user_id, merchant_order_id, plan_code, billing_cycle, amount, status")
    .eq("merchant_order_id", merchantOrderId)
    .maybeSingle();
  if (error || !data) return null;
  return data as PaymentOrderRecord;
}

export async function adminSyncPaymentOrderAction(input: {
  merchantOrderId: string;
}): Promise<AdminPaymentActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    const merchantOrderId = input.merchantOrderId.trim();
    if (!merchantOrderId) return { ok: false, error: "Nomor pesanan wajib diisi." };
    const order = await loadOrderForAdmin(ctx.admin, merchantOrderId);
    if (!order) return { ok: false, error: "Pesanan tidak ditemukan." };
    if (order.status === "paid") return { ok: true, status: "paid", message: "Pesanan sudah lunas." };
    if (order.status !== "pending") {
      return { ok: false, error: "Hanya pesanan pending yang dapat disinkronkan." };
    }
    const config = getDuitkuConfig();
    if (!config) return { ok: false, error: "Pembayaran Duitku belum dikonfigurasi di server." };
    const result = await checkDuitkuTransactionStatus(order.merchant_order_id, config);
    if (!result.ok) return { ok: false, error: result.error };
    const status = paymentOrderStatusFromTransactionStatusCode(result.statusCode);
    if (status === "pending") {
      return { ok: true, status: "pending", message: "Pesanan masih menunggu pembayaran." };
    }
    if (status === "paid") {
      const paidAmount = Number(result.amount);
      if (!Number.isFinite(paidAmount) || Math.round(paidAmount) !== order.amount) {
        return { ok: false, error: "Nominal pembayaran Duitku tidak cocok dengan pesanan." };
      }
    }
    const applied = await applyPaymentOrderStatus(ctx.admin, order, {
      status,
      resultCode: result.statusCode,
      reference: result.reference || null,
    });
    if (!applied.ok) return { ok: false, error: applied.error };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "payment.sync",
      targetType: "payment_order",
      targetId: order.merchant_order_id,
      details: { status, result_code: result.statusCode },
    });
    return {
      ok: true,
      status,
      message: status === "paid" ? "Pesanan ditandai lunas dari Duitku." : "Status pesanan diperbarui.",
    };
  } catch (error) {
    return fail(error);
  }
}

export async function adminSaveNotificationAction(input: NotificationFormInput): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    const parsed = notificationSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Data notifikasi tidak valid." };
    }
    const data = parsed.data;
    let targetValue: string | null = null;
    if (data.targetType === "plan") {
      if (!data.targetValue || !["catat", "pantau", "bareng"].includes(data.targetValue)) {
        return { ok: false, error: "Pilih paket target yang valid." };
      }
      targetValue = data.targetValue;
    } else if (data.targetType === "user") {
      if (!data.targetValue || !UUID_PATTERN.test(data.targetValue)) {
        return { ok: false, error: "Pilih pengguna target yang valid." };
      }
      targetValue = data.targetValue;
    }
    const href = data.href?.trim() || null;
    if (href && !href.startsWith("/") && !/^https?:\/\//i.test(href)) {
      return { ok: false, error: "Tautan harus diawali / atau http(s)://." };
    }
    if (href?.startsWith("//")) return { ok: false, error: "Tautan tidak valid." };
    const startsAt = parseOptionalDate(data.startsAt, "mulai");
    if (!startsAt.ok) return { ok: false, error: startsAt.error };
    const endsAt = parseOptionalDate(data.endsAt, "berakhir");
    if (!endsAt.ok) return { ok: false, error: endsAt.error };
    if (startsAt.value && endsAt.value && new Date(endsAt.value).getTime() <= new Date(startsAt.value).getTime()) {
      return { ok: false, error: "Tanggal berakhir harus setelah tanggal mulai." };
    }

    const payload = {
      title: data.title.trim(),
      body: data.body.trim(),
      severity: data.severity,
      target_type: data.targetType,
      target_value: targetValue,
      href,
      starts_at: startsAt.value,
      ends_at: endsAt.value,
      is_active: data.isActive ?? true,
    };

    if (data.id) {
      const { data: updated, error } = await ctx.admin
        .from("notifications")
        .update(payload)
        .eq("id", data.id)
        .select("id")
        .maybeSingle();
      if (error || !updated) {
        if (isMissingAdminSchemaError(error)) {
          return { ok: false, error: "Fitur notifikasi belum aktif. Jalankan migrasi Supabase terbaru." };
        }
        return { ok: false, error: "Notifikasi gagal diperbarui. Coba lagi." };
      }
      await writeAdminAudit(ctx.admin, ctx.user, {
        action: "notification.update",
        targetType: "notification",
        targetId: data.id,
        details: { title: payload.title, target_type: payload.target_type, target_value: payload.target_value },
      });
      return { ok: true, message: "Notifikasi berhasil diperbarui." };
    }

    const { data: created, error } = await ctx.admin
      .from("notifications")
      .insert({ ...payload, created_by: ctx.user.id })
      .select("id")
      .single();
    if (error || !created) {
      if (isMissingAdminSchemaError(error)) {
        return { ok: false, error: "Fitur notifikasi belum aktif. Jalankan migrasi Supabase terbaru." };
      }
      return { ok: false, error: "Notifikasi gagal dibuat. Coba lagi." };
    }
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "notification.create",
      targetType: "notification",
      targetId: String(created.id),
      details: { title: payload.title, target_type: payload.target_type, target_value: payload.target_value },
    });
    return { ok: true, message: "Notifikasi berhasil dibuat." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminToggleNotificationAction(input: {
  id: string;
  isActive: boolean;
}): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!UUID_PATTERN.test(input.id)) return { ok: false, error: "ID notifikasi tidak valid." };
    const { data: updated, error } = await ctx.admin
      .from("notifications")
      .update({ is_active: Boolean(input.isActive) })
      .eq("id", input.id)
      .select("title")
      .maybeSingle();
    if (error || !updated) return { ok: false, error: "Status notifikasi gagal diubah." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: input.isActive ? "notification.activate" : "notification.deactivate",
      targetType: "notification",
      targetId: input.id,
      details: { title: (updated as { title?: string }).title ?? null },
    });
    return { ok: true, message: input.isActive ? "Notifikasi diaktifkan." : "Notifikasi dinonaktifkan." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminMarkPaymentOrderPaidAction(input: {
  merchantOrderId: string;
  reason: string;
}): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    const merchantOrderId = input.merchantOrderId.trim();
    const reason = input.reason.trim();
    if (!merchantOrderId) return { ok: false, error: "Nomor pesanan wajib diisi." };
    if (reason.length < 3) return { ok: false, error: "Alasan minimal 3 karakter." };
    const order = await loadOrderForAdmin(ctx.admin, merchantOrderId);
    if (!order) return { ok: false, error: "Pesanan tidak ditemukan." };
    if (order.status === "paid") return { ok: true, message: "Pesanan sudah lunas." };
    if (order.status === "refunded") {
      return { ok: false, error: "Pesanan sudah di-refund dan tidak dapat ditandai lunas lagi." };
    }
    const applied = await applyPaymentOrderStatus(ctx.admin, order, {
      status: "paid",
      resultCode: "MANUAL",
      reference: null,
    });
    if (!applied.ok) return { ok: false, error: applied.error };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "payment.mark_paid",
      targetType: "payment_order",
      targetId: order.merchant_order_id,
      details: { reason, amount: order.amount, previous_status: order.status },
    });
    return { ok: true, message: "Pesanan ditandai lunas secara manual." };
  } catch (error) {
    return fail(error);
  }
}

// ---------------------------------------------------------------------------
// Catatan internal pengguna
// ---------------------------------------------------------------------------

export async function adminAddUserNoteAction(input: {
  userId: string;
  note: string;
}): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!UUID_PATTERN.test(input.userId)) return { ok: false, error: "ID pengguna tidak valid." };
    const note = input.note.trim();
    if (note.length < 1) return { ok: false, error: "Catatan wajib diisi." };
    if (note.length > 1000) return { ok: false, error: "Catatan maksimal 1000 karakter." };
    const { data: created, error } = await ctx.admin
      .from("user_admin_notes")
      .insert({
        user_id: input.userId,
        note,
        created_by: ctx.user.id,
        created_by_email: ctx.user.email ?? null,
      })
      .select("id")
      .single();
    if (error || !created) {
      if (isMissingAdminSchemaError(error)) {
        return { ok: false, error: "Fitur catatan belum aktif. Jalankan migrasi Supabase terbaru." };
      }
      return { ok: false, error: "Catatan gagal disimpan. Coba lagi." };
    }
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "user.note_add",
      targetType: "user",
      targetId: input.userId,
      details: { note_id: created.id, length: note.length },
    });
    return { ok: true, message: "Catatan internal ditambahkan." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminDeleteUserNoteAction(input: { id: string; userId: string }): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!UUID_PATTERN.test(input.id) || !UUID_PATTERN.test(input.userId)) {
      return { ok: false, error: "ID catatan tidak valid." };
    }
    const { data: deleted, error } = await ctx.admin
      .from("user_admin_notes")
      .delete()
      .eq("id", input.id)
      .eq("user_id", input.userId)
      .select("id")
      .maybeSingle();
    if (error || !deleted) return { ok: false, error: "Catatan tidak ditemukan atau gagal dihapus." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "user.note_delete",
      targetType: "user",
      targetId: input.userId,
      details: { note_id: input.id },
    });
    return { ok: true, message: "Catatan dihapus." };
  } catch (error) {
    return fail(error);
  }
}

// ---------------------------------------------------------------------------
// Perpanjangan massal langganan
// ---------------------------------------------------------------------------

export async function adminBulkExtendSubscriptionsAction(input: {
  userIds: string[];
}): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!Array.isArray(input.userIds)) return { ok: false, error: "Daftar pengguna tidak valid." };
    const ids = Array.from(new Set(input.userIds.filter((id) => UUID_PATTERN.test(id)))).slice(0, 200);
    if (ids.length === 0) return { ok: false, error: "Pilih minimal satu langganan aktif." };
    const { data, error } = await ctx.admin
      .from("subscriptions")
      .select("user_id, plan_code, billing_cycle, status, current_period_start, current_period_end")
      .in("user_id", ids);
    if (error) return { ok: false, error: "Langganan gagal dimuat." };
    const now = new Date();
    let extended = 0;
    const skipped: string[] = [];
    for (const row of (data ?? []) as Array<{
      user_id: string;
      plan_code: string;
      billing_cycle: string | null;
      status: string;
      current_period_start: string | null;
      current_period_end: string | null;
    }>) {
      if (row.plan_code === "free" || row.plan_code === "catat") {
        skipped.push(row.user_id);
        continue;
      }
      const cycle = isRecurringBillingCycle(row.billing_cycle) ? row.billing_cycle : "monthly";
      const existingEnd = row.current_period_end ? new Date(row.current_period_end) : null;
      const periodStart =
        row.status === "active" && existingEnd && existingEnd.getTime() > now.getTime() ? existingEnd : now;
      const periodEnd = addBillingPeriod(periodStart, cycle);
      const { error: updateError } = await ctx.admin
        .from("subscriptions")
        .update({
          status: "active",
          billing_cycle: cycle,
          current_period_start: row.current_period_start ?? now.toISOString(),
          current_period_end: periodEnd.toISOString(),
        })
        .eq("user_id", row.user_id);
      if (!updateError) extended += 1;
    }
    if (extended === 0) return { ok: false, error: "Tidak ada langganan berbayar yang bisa diperpanjang." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "subscription.bulk_extend",
      targetType: "subscription",
      targetId: null,
      details: { extended, skipped: skipped.length, requested: ids.length },
    });
    return { ok: true, message: `${extended} langganan diperpanjang satu periode.` };
  } catch (error) {
    return fail(error);
  }
}

// ---------------------------------------------------------------------------
// Refund pesanan
// ---------------------------------------------------------------------------

export async function adminRefundPaymentOrderAction(input: {
  merchantOrderId: string;
  reason: string;
}): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    const merchantOrderId = input.merchantOrderId.trim();
    const reason = input.reason.trim();
    if (!merchantOrderId) return { ok: false, error: "Nomor pesanan wajib diisi." };
    if (reason.length < 5) return { ok: false, error: "Alasan refund minimal 5 karakter." };
    const { data: orderRow, error } = await ctx.admin
      .from("payment_orders")
      .select("id, user_id, merchant_order_id, plan_code, amount, status")
      .eq("merchant_order_id", merchantOrderId)
      .maybeSingle();
    if (error || !orderRow) return { ok: false, error: "Pesanan tidak ditemukan." };
    const order = orderRow as {
      id: string;
      user_id: string;
      merchant_order_id: string;
      plan_code: string;
      amount: number;
      status: string;
    };
    if (order.status !== "paid") return { ok: false, error: "Hanya pesanan lunas yang dapat di-refund." };
    const now = new Date().toISOString();
    const { data: refundedRow, error: refundError } = await ctx.admin
      .from("payment_orders")
      .update({ status: "refunded", refunded_at: now, refund_reason: reason })
      .eq("id", order.id)
      .eq("status", "paid")
      .select("id")
      .maybeSingle();
    if (refundError) return { ok: false, error: "Refund gagal dicatat. Coba lagi." };
    if (!refundedRow) return { ok: false, error: "Status pesanan sudah berubah. Muat ulang lalu coba lagi." };
    const { error: subError } = await ctx.admin
      .from("subscriptions")
      .update({
        plan_code: "free",
        billing_cycle: null,
        status: "active",
        current_period_start: null,
        current_period_end: null,
      })
      .eq("user_id", order.user_id);
    if (subError) {
      await ctx.admin
        .from("payment_orders")
        .update({ status: "paid", refunded_at: null, refund_reason: null })
        .eq("id", order.id)
        .eq("status", "refunded");
      return { ok: false, error: "Langganan gagal diturunkan. Refund dibatalkan." };
    }
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "payment.refund",
      targetType: "payment_order",
      targetId: order.merchant_order_id,
      details: { reason, amount: order.amount, plan_code: order.plan_code, user_id: order.user_id },
    });
    return { ok: true, message: "Pesanan di-refund dan langganan dikembalikan ke paket Gratis." };
  } catch (error) {
    return fail(error);
  }
}

// ---------------------------------------------------------------------------
// Template notifikasi, kirim ulang, riwayat baca
// ---------------------------------------------------------------------------

export async function adminSaveNotificationTemplateAction(input: {
  id?: string | null;
  name: string;
  title: string;
  body: string;
  severity: "info" | "success" | "warning";
}): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    const parsed = notificationTemplateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Data template tidak valid." };
    }
    const data = parsed.data;
    const payload = {
      name: data.name.trim(),
      title: data.title.trim(),
      body: data.body.trim(),
      severity: data.severity,
    };
    if (data.id) {
      const { data: updated, error } = await ctx.admin
        .from("notification_templates")
        .update(payload)
        .eq("id", data.id)
        .select("id")
        .maybeSingle();
      if (error || !updated) {
        if (isMissingAdminSchemaError(error)) {
          return { ok: false, error: "Fitur template belum aktif. Jalankan migrasi Supabase terbaru." };
        }
        if (error?.code === "23505") return { ok: false, error: "Nama template sudah dipakai." };
        return { ok: false, error: "Template gagal diperbarui. Coba lagi." };
      }
      await writeAdminAudit(ctx.admin, ctx.user, {
        action: "notification_template.update",
        targetType: "notification_template",
        targetId: data.id,
        details: { name: payload.name },
      });
      return { ok: true, message: "Template diperbarui." };
    }
    const { data: created, error } = await ctx.admin
      .from("notification_templates")
      .insert({ ...payload, created_by: ctx.user.id })
      .select("id")
      .single();
    if (error || !created) {
      if (isMissingAdminSchemaError(error)) {
        return { ok: false, error: "Fitur template belum aktif. Jalankan migrasi Supabase terbaru." };
      }
      if (error?.code === "23505") return { ok: false, error: "Nama template sudah dipakai." };
      return { ok: false, error: "Template gagal dibuat. Coba lagi." };
    }
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "notification_template.create",
      targetType: "notification_template",
      targetId: String(created.id),
      details: { name: payload.name },
    });
    return { ok: true, message: "Template dibuat." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminDeleteNotificationTemplateAction(input: { id: string }): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!UUID_PATTERN.test(input.id)) return { ok: false, error: "ID template tidak valid." };
    const { data: deleted, error } = await ctx.admin
      .from("notification_templates")
      .delete()
      .eq("id", input.id)
      .select("name")
      .maybeSingle();
    if (error || !deleted) return { ok: false, error: "Template tidak ditemukan atau gagal dihapus." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "notification_template.delete",
      targetType: "notification_template",
      targetId: input.id,
      details: { name: (deleted as { name?: string }).name ?? null },
    });
    return { ok: true, message: "Template dihapus." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminResendNotificationAction(input: { id: string }): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!UUID_PATTERN.test(input.id)) return { ok: false, error: "ID notifikasi tidak valid." };
    const { data: notification, error: findError } = await ctx.admin
      .from("notifications")
      .select("id, title")
      .eq("id", input.id)
      .maybeSingle();
    if (findError || !notification) return { ok: false, error: "Notifikasi tidak ditemukan." };
    const { error } = await ctx.admin.from("notification_reads").delete().eq("notification_id", input.id);
    if (error) return { ok: false, error: "Notifikasi gagal dikirim ulang. Coba lagi." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "notification.resend",
      targetType: "notification",
      targetId: input.id,
      details: { title: (notification as { title?: string }).title ?? null },
    });
    return { ok: true, message: "Status baca direset. Notifikasi tampil lagi sebagai belum dibaca." };
  } catch (error) {
    return fail(error);
  }
}

// ---------------------------------------------------------------------------
// Feature flag
// ---------------------------------------------------------------------------

export async function adminToggleFeatureFlagAction(input: {
  key: string;
  isEnabled: boolean;
}): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!isFeatureFlagKey(input.key)) return { ok: false, error: "Feature flag tidak dikenal." };
    const fallback = defaultFeatureFlags().find((flag) => flag.key === input.key);
    const { data: updated, error: updateError } = await ctx.admin
      .from("feature_flags")
      .update({ is_enabled: Boolean(input.isEnabled), updated_by: ctx.user.id })
      .eq("key", input.key)
      .select("key")
      .maybeSingle();
    if (updateError) {
      if (isMissingAdminSchemaError(updateError)) {
        return { ok: false, error: "Fitur feature flag belum aktif. Jalankan migrasi Supabase terbaru." };
      }
      return { ok: false, error: "Feature flag gagal diubah. Coba lagi." };
    }
    let changed = Boolean(updated);
    if (!updated) {
      const { data: inserted, error: insertError } = await ctx.admin
        .from("feature_flags")
        .insert({
          key: input.key,
          name: fallback?.name ?? input.key,
          description: fallback?.description ?? null,
          is_enabled: Boolean(input.isEnabled),
          updated_by: ctx.user.id,
        })
        .select("key")
        .maybeSingle();
      if (insertError || !inserted) {
        if (isMissingAdminSchemaError(insertError)) {
          return { ok: false, error: "Fitur feature flag belum aktif. Jalankan migrasi Supabase terbaru." };
        }
        return { ok: false, error: "Feature flag gagal diubah. Coba lagi." };
      }
      changed = true;
    }
    if (!changed) return { ok: false, error: "Feature flag gagal diubah. Coba lagi." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: input.isEnabled ? "flag.enable" : "flag.disable",
      targetType: "feature_flag",
      targetId: input.key,
      details: { key: input.key, is_enabled: Boolean(input.isEnabled) },
    });
    return { ok: true, message: input.isEnabled ? "Feature flag diaktifkan." : "Feature flag dinonaktifkan." };
  } catch (error) {
    return fail(error);
  }
}

// ---------------------------------------------------------------------------
// Tim admin & peran
// ---------------------------------------------------------------------------

async function countActiveSuperAdmins(admin: Awaited<ReturnType<typeof requireSuperAdmin>>["admin"]): Promise<number> {
  const { data, error } = await admin
    .from("admin_users")
    .select("user_id")
    .eq("role", "super_admin")
    .eq("is_active", true);
  if (error) return 0;
  return (data ?? []).length;
}

export async function adminAddAdminAction(input: {
  email: string;
  role: "super_admin" | "support";
}): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    const email = input.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return { ok: false, error: "Email tidak valid." };
    }
    if (input.role !== "super_admin" && input.role !== "support") {
      return { ok: false, error: "Peran tidak valid." };
    }
    const users = await loadAuthUsers(ctx.admin);
    const target = users.find((user) => (user.email ?? "").toLowerCase() === email);
    if (!target) return { ok: false, error: "Pengguna dengan email tersebut tidak ditemukan." };
    const { error } = await ctx.admin
      .from("admin_users")
      .upsert(
        { user_id: target.id, role: input.role, is_active: true, note: `Ditambahkan oleh ${ctx.user.email ?? "admin"}` },
        { onConflict: "user_id" },
      );
    if (error) {
      if (isMissingAdminSchemaError(error)) {
        return { ok: false, error: "Fitur peran admin belum aktif. Jalankan migrasi Supabase terbaru." };
      }
      return { ok: false, error: "Admin gagal ditambahkan. Coba lagi." };
    }
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "admin.add",
      targetType: "admin",
      targetId: target.id,
      details: { email, role: input.role },
    });
    return { ok: true, message: `${email} ditambahkan sebagai ${input.role === "super_admin" ? "super admin" : "support"}.` };
  } catch (error) {
    return fail(error);
  }
}

export async function adminSetAdminRoleAction(input: {
  userId: string;
  role: "super_admin" | "support";
}): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!UUID_PATTERN.test(input.userId)) return { ok: false, error: "ID admin tidak valid." };
    if (input.role !== "super_admin" && input.role !== "support") {
      return { ok: false, error: "Peran tidak valid." };
    }
    if (input.userId === ctx.user.id && input.role === "support") {
      const superCount = await countActiveSuperAdmins(ctx.admin);
      if (superCount <= 1) return { ok: false, error: "Tidak dapat menurunkan super admin terakhir." };
    }
    const { data: updated, error } = await ctx.admin
      .from("admin_users")
      .update({ role: input.role })
      .eq("user_id", input.userId)
      .select("user_id")
      .maybeSingle();
    if (error || !updated) return { ok: false, error: "Peran admin gagal diubah." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "admin.set_role",
      targetType: "admin",
      targetId: input.userId,
      details: { role: input.role },
    });
    return { ok: true, message: "Peran admin diperbarui." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminSetAdminActiveAction(input: {
  userId: string;
  isActive: boolean;
}): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!UUID_PATTERN.test(input.userId)) return { ok: false, error: "ID admin tidak valid." };
    if (input.userId === ctx.user.id && !input.isActive) {
      return { ok: false, error: "Tidak dapat menonaktifkan akun admin sendiri." };
    }
    if (!input.isActive) {
      const { data: target } = await ctx.admin
        .from("admin_users")
        .select("role")
        .eq("user_id", input.userId)
        .maybeSingle();
      if ((target as { role?: string } | null)?.role === "super_admin") {
        const superCount = await countActiveSuperAdmins(ctx.admin);
        if (superCount <= 1) return { ok: false, error: "Tidak dapat menonaktifkan super admin aktif terakhir." };
      }
    }
    const { data: updated, error } = await ctx.admin
      .from("admin_users")
      .update({ is_active: Boolean(input.isActive) })
      .eq("user_id", input.userId)
      .select("user_id")
      .maybeSingle();
    if (error || !updated) return { ok: false, error: "Status admin gagal diubah." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: input.isActive ? "admin.activate" : "admin.deactivate",
      targetType: "admin",
      targetId: input.userId,
      details: { is_active: Boolean(input.isActive) },
    });
    return { ok: true, message: input.isActive ? "Admin diaktifkan." : "Admin dinonaktifkan." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminRemoveAdminAction(input: { userId: string }): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!UUID_PATTERN.test(input.userId)) return { ok: false, error: "ID admin tidak valid." };
    if (input.userId === ctx.user.id) return { ok: false, error: "Tidak dapat menghapus diri sendiri dari admin." };
    const { data: target } = await ctx.admin
      .from("admin_users")
      .select("role, is_active")
      .eq("user_id", input.userId)
      .maybeSingle();
    const row = target as { role?: string; is_active?: boolean } | null;
    if (!row) return { ok: false, error: "Admin tidak ditemukan." };
    if (row.role === "super_admin" && row.is_active !== false) {
      const superCount = await countActiveSuperAdmins(ctx.admin);
      if (superCount <= 1) return { ok: false, error: "Tidak dapat menghapus super admin aktif terakhir." };
    }
    const { error } = await ctx.admin.from("admin_users").delete().eq("user_id", input.userId);
    if (error) return { ok: false, error: "Admin gagal dihapus." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: "admin.remove",
      targetType: "admin",
      targetId: input.userId,
      details: {},
    });
    return { ok: true, message: "Akses admin dihapus." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminSetAdminMfaRequirementAction(input: {
  userId: string;
  required: boolean;
}): Promise<AdminActionResult> {
  try {
    const ctx = await requireSuperAdmin();
    if (!UUID_PATTERN.test(input.userId)) return { ok: false, error: "ID admin tidak valid." };
    if (input.required) {
      const api = ctx.admin.auth.admin as unknown as {
        mfa?: {
          listFactors?: (params: { userId: string }) => Promise<{
            data?: { factors?: Array<{ status?: string }> } | null;
            error?: unknown;
          }>;
        };
      };
      let verified = false;
      if (api.mfa?.listFactors) {
        const { data, error } = await api.mfa.listFactors({ userId: input.userId });
        if (!error) verified = Boolean(data?.factors?.some((factor) => factor.status === "verified"));
      }
      if (!verified) {
        return { ok: false, error: "Admin harus mengaktifkan 2FA terlebih dahulu sebelum diwajibkan." };
      }
    }
    const { data: updated, error } = await ctx.admin
      .from("admin_users")
      .update({ mfa_required: Boolean(input.required) })
      .eq("user_id", input.userId)
      .select("user_id")
      .maybeSingle();
    if (error || !updated) return { ok: false, error: "Kewajiban 2FA gagal diubah." };
    await writeAdminAudit(ctx.admin, ctx.user, {
      action: input.required ? "admin.mfa_require" : "admin.mfa_unrequire",
      targetType: "admin",
      targetId: input.userId,
      details: { mfa_required: Boolean(input.required) },
    });
    return { ok: true, message: input.required ? "2FA diwajibkan untuk admin ini." : "Kewajiban 2FA dicabut." };
  } catch (error) {
    return fail(error);
  }
}

// ---------------------------------------------------------------------------
// 2FA (TOTP) untuk admin: pendaftaran dan verifikasi sesi
// ---------------------------------------------------------------------------

export type AdminMfaEnrollResult =
  | { ok: true; factorId: string; qrCode: string; secret: string }
  | { ok: false; error: string };

export async function adminEnrollMfaAction(): Promise<AdminMfaEnrollResult> {
  try {
    const context = await getAdminContext();
    if (!context) return { ok: false, error: "Akses admin diperlukan." };
    const supabase = await getSupabaseServerClient();
    if (!supabase) return { ok: false, error: "Sesi Supabase tidak tersedia." };
    const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
    if (listError) return { ok: false, error: "Faktor 2FA gagal diperiksa." };
    const verified = (factors?.totp ?? []).find((factor) => factor.status === "verified");
    if (verified) return { ok: false, error: "2FA sudah aktif di akun ini." };
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Panel PantauDuit" });
    if (error || !data) return { ok: false, error: "2FA gagal dimulai. Coba lagi." };
    await writeAdminAudit(context.admin, context.user, {
      action: "admin.mfa_enroll_started",
      targetType: "admin",
      targetId: context.user.id,
      details: { factor_id: data.id },
    });
    return { ok: true, factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
  } catch (error) {
    if (error instanceof Error && error.message === "ADMIN_UNAUTHORIZED") {
      return { ok: false, error: "Akses admin diperlukan." };
    }
    return { ok: false, error: "2FA gagal dimulai. Coba lagi." };
  }
}

export async function adminVerifyMfaAction(input: {
  factorId: string;
  code: string;
}): Promise<AdminActionResult> {
  try {
    const context = await getAdminContext();
    if (!context) return { ok: false, error: "Akses admin diperlukan." };
    if (!UUID_PATTERN.test(input.factorId)) return { ok: false, error: "Faktor 2FA tidak valid." };
    const code = input.code.replace(/\D/g, "");
    if (code.length !== 6) return { ok: false, error: "Masukkan 6 digit kode authenticator." };
    const supabase = await getSupabaseServerClient();
    if (!supabase) return { ok: false, error: "Sesi Supabase tidak tersedia." };
    const { data, error } = await supabase.auth.mfa.challengeAndVerify({ factorId: input.factorId, code });
    if (error || !data) return { ok: false, error: "Kode 2FA salah atau sudah kedaluwarsa." };
    await writeAdminAudit(context.admin, context.user, {
      action: "admin.mfa_verified",
      targetType: "admin",
      targetId: context.user.id,
      details: { factor_id: input.factorId },
    });
    return { ok: true, message: "2FA berhasil diverifikasi." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminDisableMfaAction(input: { factorId: string }): Promise<AdminActionResult> {
  try {
    const context = await getAdminContext();
    if (!context) return { ok: false, error: "Akses admin diperlukan." };
    if (!UUID_PATTERN.test(input.factorId)) return { ok: false, error: "Faktor 2FA tidak valid." };
    if (context.mfaRequired) {
      return { ok: false, error: "2FA sedang diwajibkan. Cabut kewajiban 2FA terlebih dahulu." };
    }
    const supabase = await getSupabaseServerClient();
    if (!supabase) return { ok: false, error: "Sesi Supabase tidak tersedia." };
    const { error } = await supabase.auth.mfa.unenroll({ factorId: input.factorId });
    if (error) return { ok: false, error: "2FA gagal dinonaktifkan." };
    await writeAdminAudit(context.admin, context.user, {
      action: "admin.mfa_unenroll",
      targetType: "admin",
      targetId: context.user.id,
      details: { factor_id: input.factorId },
    });
    return { ok: true, message: "2FA dinonaktifkan." };
  } catch (error) {
    return fail(error);
  }
}

export type AdminNotificationReadersResult =
  | { ok: true; readers: Array<{ email: string; readAt: string }> }
  | { ok: false; error: string };

export async function adminGetNotificationReadersAction(input: {
  id: string;
}): Promise<AdminNotificationReadersResult> {
  try {
    const context = await getAdminContext();
    if (!context) return { ok: false, error: "Akses admin diperlukan." };
    if (!UUID_PATTERN.test(input.id)) return { ok: false, error: "ID notifikasi tidak valid." };
    const [readResult, users] = await Promise.all([
      context.admin
        .from("notification_reads")
        .select("user_id, read_at")
        .eq("notification_id", input.id)
        .order("read_at", { ascending: false })
        .limit(200),
      loadAuthUsers(context.admin),
    ]);
    if (readResult.error) return { ok: false, error: "Riwayat baca gagal dimuat." };
    const emailMap = new Map(users.map((user) => [user.id, user.email ?? "-"]));
    return {
      ok: true,
      readers: ((readResult.data ?? []) as Array<{ user_id: string; read_at: string }>).map((row) => ({
        email: emailMap.get(row.user_id) ?? "-",
        readAt: row.read_at,
      })),
    };
  } catch (error) {
    return fail(error) as AdminNotificationReadersResult;
  }
}
