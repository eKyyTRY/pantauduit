import type { SupabaseClient } from "@supabase/supabase-js";
import { loadFeatureFlags, type FeatureFlagRow } from "@/lib/feature-flags";

export interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  joinedAt: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  suspended: boolean;
  planCode: string;
  subscriptionStatus: string;
  periodEnd: string | null;
}

export interface AdminSubscriptionRow {
  userId: string;
  email: string;
  fullName: string;
  planCode: string;
  billingCycle: string | null;
  status: string;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  lastOrderId: string | null;
}

export interface AdminPaymentOrderRow {
  id: string;
  userId: string;
  email: string;
  merchantOrderId: string;
  planCode: string;
  billingCycle: string;
  amount: number;
  originalAmount: number | null;
  discountAmount: number;
  voucherCode: string | null;
  status: string;
  duitkuReference: string | null;
  paymentCode: string | null;
  resultCode: string | null;
  paidAt: string | null;
  refundedAt: string | null;
  refundReason: string | null;
  createdAt: string;
}

export interface AdminVoucherRow {
  id: string;
  code: string;
  description: string | null;
  discountType: "percent" | "fixed";
  discountValue: number;
  appliesToPlan: string | null;
  appliesToCycle: string | null;
  maxUses: number | null;
  maxUsesPerUser: number;
  validFrom: string | null;
  validUntil: string | null;
  isActive: boolean;
  createdAt: string;
  reservedCount: number;
  redeemedCount: number;
  assignedUserId: string | null;
  assignedUserEmail: string | null;
  uniqueUsers: number;
  lastRedeemedAt: string | null;
}

export interface AdminRedemptionRow {
  id: string;
  voucherCode: string;
  email: string;
  orderId: string;
  discountAmount: number;
  status: string;
  createdAt: string;
  redeemedAt: string | null;
}

export interface AdminAuditRow {
  id: string;
  adminEmail: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface AdminNotificationRow {
  id: string;
  title: string;
  body: string;
  severity: "info" | "success" | "warning";
  targetType: "all" | "plan" | "user";
  targetValue: string | null;
  href: string | null;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  readCount: number;
}

export interface AdminUserOption {
  id: string;
  email: string;
}

export interface AdminOverviewData {
  totalUsers: number;
  activeSubscriptions: number;
  planCounts: Record<string, number>;
  revenueThisMonth: number;
  paidOrdersThisMonth: number;
  pendingOrders: number;
  activeVouchers: number;
  redeemedVouchers: number;
  recentOrders: AdminPaymentOrderRow[];
}

interface AuthUserLike {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  created_at?: string;
  banned_until?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

interface ProfileRow {
  id: string;
  full_name: string | null;
  onboarding_completed_at: string | null;
}

interface SubscriptionRow {
  user_id: string;
  plan_code: string;
  billing_cycle: string | null;
  status: string;
  current_period_start: string | null;
  current_period_end: string | null;
  last_order_id: string | null;
}

interface PaymentOrderDbRow {
  id: string;
  user_id: string;
  merchant_order_id: string;
  plan_code: string;
  billing_cycle: string;
  amount: number;
  original_amount: number | null;
  discount_amount: number | null;
  voucher_code: string | null;
  status: string;
  duitku_reference: string | null;
  payment_code: string | null;
  result_code: string | null;
  paid_at: string | null;
  refunded_at: string | null;
  refund_reason: string | null;
  created_at: string;
}

interface VoucherDbRow {
  id: string;
  code: string;
  description: string | null;
  discount_type: "percent" | "fixed";
  discount_value: number;
  applies_to_plan: string | null;
  applies_to_cycle: string | null;
  max_uses: number | null;
  max_uses_per_user: number;
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
  created_at: string;
  assigned_user_id: string | null;
}

interface RedemptionDbRow {
  id: string;
  voucher_id: string;
  user_id: string;
  order_id: string;
  discount_amount: number;
  status: string;
  created_at: string;
  redeemed_at: string | null;
}

export async function loadAuthUsers(admin: SupabaseClient): Promise<AuthUserLike[]> {
  const all: AuthUserLike[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const users = (data.users ?? []) as AuthUserLike[];
    all.push(...users);
    if (users.length < 1000) break;
  }
  return all;
}

export async function loadProfiles(admin: SupabaseClient): Promise<ProfileRow[]> {
  const { data, error } = await admin
    .from("profiles")
    .select("id, full_name, onboarding_completed_at");
  if (error) throw error;
  return (data ?? []) as ProfileRow[];
}

export async function loadSubscriptions(admin: SupabaseClient): Promise<SubscriptionRow[]> {
  const { data, error } = await admin
    .from("subscriptions")
    .select("user_id, plan_code, billing_cycle, status, current_period_start, current_period_end, last_order_id");
  if (error) throw error;
  return (data ?? []) as SubscriptionRow[];
}

function effectiveSubscriptionPlan(sub: SubscriptionRow | null | undefined, now: number): string {
  if (!sub || sub.plan_code === "free") return "free";
  if (sub.plan_code === "catat") return "catat";
  const expired = Boolean(sub.current_period_end && new Date(sub.current_period_end).getTime() <= now);
  if (sub.status === "active" && !expired) return sub.plan_code;
  return "catat";
}

export async function loadAdminUsers(admin: SupabaseClient): Promise<AdminUserRow[]> {
  const [users, profiles, subscriptions] = await Promise.all([
    loadAuthUsers(admin),
    loadProfiles(admin),
    loadSubscriptions(admin),
  ]);
  const profileMap = new Map(profiles.map((row) => [row.id, row]));
  const subMap = new Map(subscriptions.map((row) => [row.user_id, row]));
  const now = Date.now();
  return users
    .map((user) => {
      const profile = profileMap.get(user.id);
      const sub = subMap.get(user.id);
      const metadataName =
        typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "";
      const bannedUntil = user.banned_until ? new Date(user.banned_until).getTime() : 0;
      const periodEnd = sub?.current_period_end ?? null;
      const expired = Boolean(periodEnd && new Date(periodEnd).getTime() <= now);
      return {
        id: user.id,
        email: user.email ?? "-",
        fullName: profile?.full_name || metadataName || "Pengguna Baru",
        joinedAt: user.created_at ?? new Date(0).toISOString(),
        emailVerified: Boolean(user.email_confirmed_at),
        onboardingCompleted: Boolean(profile?.onboarding_completed_at),
        suspended: bannedUntil > now,
        planCode: effectiveSubscriptionPlan(sub, now),
        subscriptionStatus: sub ? (expired && sub.status === "active" ? "expired" : sub.status) : "free",
        periodEnd,
      };
    })
    .sort((a, b) => new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime());
}

export async function loadAdminSubscriptions(admin: SupabaseClient): Promise<AdminSubscriptionRow[]> {
  const [users, profiles, subscriptions] = await Promise.all([
    loadAuthUsers(admin),
    loadProfiles(admin),
    loadSubscriptions(admin),
  ]);
  const emailMap = new Map(users.map((user) => [user.id, user.email ?? "-"]));
  const nameMap = new Map(profiles.map((row) => [row.id, row.full_name ?? ""]));
  return subscriptions
    .map((row) => ({
      userId: row.user_id,
      email: emailMap.get(row.user_id) ?? "-",
      fullName: nameMap.get(row.user_id) ?? "Pengguna Baru",
      planCode: row.plan_code,
      billingCycle: row.billing_cycle,
      status: row.status,
      currentPeriodStart: row.current_period_start,
      currentPeriodEnd: row.current_period_end,
      lastOrderId: row.last_order_id,
    }))
    .sort((a, b) => {
      const rank = (status: string) => (status === "active" ? 0 : 1);
      return rank(a.status) - rank(b.status) || a.email.localeCompare(b.email);
    });
}

export async function loadAdminPaymentOrders(admin: SupabaseClient): Promise<AdminPaymentOrderRow[]> {
  const [users, result] = await Promise.all([
    loadAuthUsers(admin),
    admin
      .from("payment_orders")
      .select(
        "id, user_id, merchant_order_id, plan_code, billing_cycle, amount, original_amount, discount_amount, voucher_code, status, duitku_reference, payment_code, result_code, paid_at, refunded_at, refund_reason, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  if (result.error) throw result.error;
  const emailMap = new Map(users.map((user) => [user.id, user.email ?? "-"]));
  return ((result.data ?? []) as PaymentOrderDbRow[]).map((row) => ({
    id: row.id,
    userId: row.user_id,
    email: emailMap.get(row.user_id) ?? "-",
    merchantOrderId: row.merchant_order_id,
    planCode: row.plan_code,
    billingCycle: row.billing_cycle,
    amount: row.amount,
    originalAmount: row.original_amount,
    discountAmount: row.discount_amount ?? 0,
    voucherCode: row.voucher_code,
    status: row.status,
    duitkuReference: row.duitku_reference,
    paymentCode: row.payment_code,
    resultCode: row.result_code,
    paidAt: row.paid_at,
    refundedAt: row.refunded_at ?? null,
    refundReason: row.refund_reason ?? null,
    createdAt: row.created_at,
  }));
}

export async function loadAdminVouchers(admin: SupabaseClient): Promise<AdminVoucherRow[]> {
  const [voucherResult, redemptionResult, users] = await Promise.all([
    admin
      .from("vouchers")
      .select(
        "id, code, description, discount_type, discount_value, applies_to_plan, applies_to_cycle, max_uses, max_uses_per_user, valid_from, valid_until, is_active, created_at, assigned_user_id",
      )
      .order("created_at", { ascending: false }),
    admin.from("voucher_redemptions").select("voucher_id, status, user_id, redeemed_at"),
    loadAuthUsers(admin),
  ]);
  if (voucherResult.error) throw voucherResult.error;
  if (redemptionResult.error) throw redemptionResult.error;
  const emailMap = new Map(users.map((user) => [user.id, user.email ?? "-"]));
  const counts = new Map<
    string,
    { reserved: number; redeemed: number; users: Set<string>; lastRedeemedAt: string | null }
  >();
  for (const row of (redemptionResult.data ?? []) as Array<{
    voucher_id: string;
    status: string;
    user_id: string;
    redeemed_at: string | null;
  }>) {
    const current = counts.get(row.voucher_id) ?? {
      reserved: 0,
      redeemed: 0,
      users: new Set<string>(),
      lastRedeemedAt: null,
    };
    if (row.status === "reserved") current.reserved += 1;
    if (row.status === "redeemed") {
      current.redeemed += 1;
      if (row.redeemed_at && (!current.lastRedeemedAt || row.redeemed_at > current.lastRedeemedAt)) {
        current.lastRedeemedAt = row.redeemed_at;
      }
    }
    if (row.status === "reserved" || row.status === "redeemed") current.users.add(row.user_id);
    counts.set(row.voucher_id, current);
  }
  return ((voucherResult.data ?? []) as VoucherDbRow[]).map((row) => {
    const count = counts.get(row.id) ?? {
      reserved: 0,
      redeemed: 0,
      users: new Set<string>(),
      lastRedeemedAt: null,
    };
    return {
      id: row.id,
      code: row.code,
      description: row.description,
      discountType: row.discount_type,
      discountValue: row.discount_value,
      appliesToPlan: row.applies_to_plan,
      appliesToCycle: row.applies_to_cycle,
      maxUses: row.max_uses,
      maxUsesPerUser: row.max_uses_per_user,
      validFrom: row.valid_from,
      validUntil: row.valid_until,
      isActive: row.is_active,
      createdAt: row.created_at,
      reservedCount: count.reserved,
      redeemedCount: count.redeemed,
      assignedUserId: row.assigned_user_id ?? null,
      assignedUserEmail: row.assigned_user_id ? (emailMap.get(row.assigned_user_id) ?? "-") : null,
      uniqueUsers: count.users.size,
      lastRedeemedAt: count.lastRedeemedAt,
    };
  });
}

export async function loadAdminRedemptions(admin: SupabaseClient): Promise<AdminRedemptionRow[]> {
  const [users, voucherResult, redemptionResult, orderResult] = await Promise.all([
    loadAuthUsers(admin),
    admin.from("vouchers").select("id, code"),
    admin
      .from("voucher_redemptions")
      .select("id, voucher_id, user_id, order_id, discount_amount, status, created_at, redeemed_at")
      .order("created_at", { ascending: false })
      .limit(200),
    admin.from("payment_orders").select("id, merchant_order_id"),
  ]);
  if (voucherResult.error) throw voucherResult.error;
  if (redemptionResult.error) throw redemptionResult.error;
  if (orderResult.error) throw orderResult.error;
  const emailMap = new Map(users.map((user) => [user.id, user.email ?? "-"]));
  const voucherMap = new Map(
    ((voucherResult.data ?? []) as Array<{ id: string; code: string }>).map((row) => [row.id, row.code]),
  );
  const orderMap = new Map(
    ((orderResult.data ?? []) as Array<{ id: string; merchant_order_id: string }>).map((row) => [
      row.id,
      row.merchant_order_id,
    ]),
  );
  return ((redemptionResult.data ?? []) as RedemptionDbRow[]).map((row) => ({
    id: row.id,
    voucherCode: voucherMap.get(row.voucher_id) ?? "-",
    email: emailMap.get(row.user_id) ?? "-",
    orderId: orderMap.get(row.order_id) ?? "-",
    discountAmount: row.discount_amount,
    status: row.status,
    createdAt: row.created_at,
    redeemedAt: row.redeemed_at,
  }));
}

export async function loadAdminUserOptions(admin: SupabaseClient): Promise<AdminUserOption[]> {
  const users = await loadAuthUsers(admin);
  return users
    .map((user) => ({ id: user.id, email: user.email ?? "-" }))
    .sort((a, b) => a.email.localeCompare(b.email));
}

export async function loadAdminNotifications(admin: SupabaseClient): Promise<AdminNotificationRow[]> {
  const [notificationResult, readResult] = await Promise.all([
    admin
      .from("notifications")
      .select("id, title, body, severity, target_type, target_value, href, is_active, starts_at, ends_at, created_at")
      .order("created_at", { ascending: false })
      .limit(100),
    admin.from("notification_reads").select("notification_id"),
  ]);
  if (notificationResult.error) throw notificationResult.error;
  if (readResult.error) throw readResult.error;
  const readCounts = new Map<string, number>();
  for (const row of (readResult.data ?? []) as Array<{ notification_id: string }>) {
    readCounts.set(row.notification_id, (readCounts.get(row.notification_id) ?? 0) + 1);
  }
  return ((notificationResult.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    severity:
      row.severity === "success" || row.severity === "warning" ? (row.severity as "success" | "warning") : "info",
    targetType:
      row.target_type === "plan" || row.target_type === "user" ? (row.target_type as "plan" | "user") : "all",
    targetValue: typeof row.target_value === "string" ? row.target_value : null,
    href: typeof row.href === "string" ? row.href : null,
    isActive: Boolean(row.is_active),
    startsAt: typeof row.starts_at === "string" ? row.starts_at : null,
    endsAt: typeof row.ends_at === "string" ? row.ends_at : null,
    createdAt: String(row.created_at),
    readCount: readCounts.get(String(row.id)) ?? 0,
  }));
}

export interface AdminAuditFilter {
  action?: string;
  adminEmail?: string;
  targetId?: string;
  from?: string;
  to?: string;
  limit?: number;
}

function sanitizeLikeTerm(value: string): string {
  return value.replace(/[%_\\(),]/g, "").trim().slice(0, 120);
}

export async function loadAdminAuditLogs(
  admin: SupabaseClient,
  filters: AdminAuditFilter = {},
): Promise<AdminAuditRow[]> {
  let query = admin
    .from("admin_audit_logs")
    .select("id, admin_email, action, target_type, target_id, details, created_at")
    .order("created_at", { ascending: false })
    .limit(Math.min(filters.limit ?? 150, 1000));
  const action = filters.action?.trim();
  if (action) query = query.eq("action", action);
  const adminEmail = filters.adminEmail ? sanitizeLikeTerm(filters.adminEmail) : "";
  if (adminEmail) query = query.ilike("admin_email", `%${adminEmail}%`);
  const targetId = filters.targetId ? sanitizeLikeTerm(filters.targetId) : "";
  if (targetId) query = query.ilike("target_id", `%${targetId}%`);
  if (filters.from) {
    const from = new Date(filters.from);
    if (!Number.isNaN(from.getTime())) query = query.gte("created_at", from.toISOString());
  }
  if (filters.to) {
    const to = new Date(filters.to);
    if (!Number.isNaN(to.getTime())) query = query.lte("created_at", to.toISOString());
  }
  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    adminEmail: typeof row.admin_email === "string" ? row.admin_email : null,
    action: String(row.action),
    targetType: typeof row.target_type === "string" ? row.target_type : null,
    targetId: typeof row.target_id === "string" ? row.target_id : null,
    details:
      row.details && typeof row.details === "object" && !Array.isArray(row.details)
        ? (row.details as Record<string, unknown>)
        : {},
    createdAt: String(row.created_at),
  }));
}

function startOfJakartaMonth(now: Date): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value ?? "2026";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  return new Date(`${year}-${month}-01T00:00:00+07:00`);
}

export async function loadAdminOverview(admin: SupabaseClient): Promise<AdminOverviewData> {
  const now = new Date();
  const monthStart = startOfJakartaMonth(now).toISOString();
  const [users, profiles, subscriptions, paidResult, pendingResult, voucherResult, redemptionResult, recentOrders] =
    await Promise.all([
      loadAuthUsers(admin),
      loadProfiles(admin),
      loadSubscriptions(admin),
      admin.from("payment_orders").select("amount").eq("status", "paid").gte("paid_at", monthStart),
      admin.from("payment_orders").select("id", { count: "exact", head: true }).eq("status", "pending"),
      admin.from("vouchers").select("id", { count: "exact", head: true }).eq("is_active", true),
      admin
        .from("voucher_redemptions")
        .select("id", { count: "exact", head: true })
        .eq("status", "redeemed"),
      loadAdminPaymentOrders(admin),
    ]);
  if (paidResult.error) throw paidResult.error;
  if (pendingResult.error) throw pendingResult.error;
  if (voucherResult.error) throw voucherResult.error;
  if (redemptionResult.error) throw redemptionResult.error;

  const planCounts: Record<string, number> = { free: 0, catat: 0, pantau: 0, bareng: 0 };
  const subMap = new Map(subscriptions.map((row) => [row.user_id, row]));
  let activeSubscriptions = 0;
  for (const user of users) {
    const sub = subMap.get(user.id);
    const periodEnd = sub?.current_period_end ? new Date(sub.current_period_end).getTime() : null;
    const active =
      Boolean(sub) &&
      sub?.status === "active" &&
      (periodEnd === null || periodEnd > now.getTime()) &&
      sub?.plan_code !== "free";
    if (active && sub) {
      activeSubscriptions += 1;
      planCounts[sub.plan_code] = (planCounts[sub.plan_code] ?? 0) + 1;
    } else {
      planCounts.free = (planCounts.free ?? 0) + 1;
    }
  }
  const paidRows = (paidResult.data ?? []) as Array<{ amount: number }>;
  const revenueThisMonth = paidRows.reduce((sum, row) => sum + (row.amount ?? 0), 0);

  return {
    totalUsers: Math.max(users.length, profiles.length),
    activeSubscriptions,
    planCounts,
    revenueThisMonth,
    paidOrdersThisMonth: paidRows.length,
    pendingOrders: pendingResult.count ?? 0,
    activeVouchers: voucherResult.count ?? 0,
    redeemedVouchers: redemptionResult.count ?? 0,
    recentOrders: recentOrders.slice(0, 6),
  };
}

export interface AdminUserNoteRow {
  id: string;
  note: string;
  createdByEmail: string | null;
  createdAt: string;
}

export interface AdminUserDetailData {
  user: AdminUserRow;
  phone: string | null;
  currency: string | null;
  locale: string | null;
  subscription: {
    planCode: string;
    billingCycle: string | null;
    status: string;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
  } | null;
  orders: AdminPaymentOrderRow[];
  redemptions: AdminRedemptionRow[];
  notes: AdminUserNoteRow[];
  usage: { aiChat: number; receiptScan: number };
  telegramLinked: boolean;
}

export async function loadAdminUserDetail(
  admin: SupabaseClient,
  userId: string,
): Promise<AdminUserDetailData | null> {
  const { data: authData, error: authError } = await admin.auth.admin.getUserById(userId);
  if (authError || !authData?.user) return null;
  const user = authData.user as AuthUserLike & { last_sign_in_at?: string | null };
  const [profileResult, subResult, orderResult, redemptionResult, noteResult, aiResult, scanResult, telegramResult, voucherResult] =
    await Promise.all([
      admin
        .from("profiles")
        .select("full_name, phone, currency, locale, onboarding_completed_at")
        .eq("id", userId)
        .maybeSingle(),
      admin
        .from("subscriptions")
        .select("plan_code, billing_cycle, status, current_period_start, current_period_end")
        .eq("user_id", userId)
        .maybeSingle(),
      admin
        .from("payment_orders")
        .select(
          "id, user_id, merchant_order_id, plan_code, billing_cycle, amount, original_amount, discount_amount, voucher_code, status, duitku_reference, payment_code, result_code, paid_at, refunded_at, refund_reason, created_at",
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50),
      admin
        .from("voucher_redemptions")
        .select("id, voucher_id, user_id, order_id, discount_amount, status, created_at, redeemed_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50),
      admin
        .from("user_admin_notes")
        .select("id, note, created_by_email, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50),
      admin
        .from("usage_events")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("kind", "ai_chat"),
      admin
        .from("usage_events")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("kind", "receipt_scan"),
      admin.from("telegram_links").select("user_id").eq("user_id", userId).maybeSingle(),
      admin.from("vouchers").select("id, code"),
    ]);

  const profile = (profileResult.data ?? null) as {
    full_name: string | null;
    phone: string | null;
    currency: string | null;
    locale: string | null;
    onboarding_completed_at: string | null;
  } | null;
  const sub = (subResult.data ?? null) as SubscriptionRow | null;
  const now = Date.now();
  const bannedUntil = user.banned_until ? new Date(user.banned_until).getTime() : 0;
  const periodEnd = sub?.current_period_end ?? null;
  const expired = Boolean(periodEnd && new Date(periodEnd).getTime() <= now);
  const metadataName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "";
  const email = user.email ?? "-";
  const userRow: AdminUserRow = {
    id: user.id,
    email,
    fullName: profile?.full_name || metadataName || "Pengguna Baru",
    joinedAt: user.created_at ?? new Date(0).toISOString(),
    emailVerified: Boolean(user.email_confirmed_at),
    onboardingCompleted: Boolean(profile?.onboarding_completed_at),
    suspended: bannedUntil > now,
    planCode: effectiveSubscriptionPlan(sub, now),
    subscriptionStatus: sub ? (expired && sub.status === "active" ? "expired" : sub.status) : "free",
    periodEnd,
  };

  const orders: AdminPaymentOrderRow[] = (
    (orderResult.data ?? []) as Array<Record<string, unknown>>
  ).map((row) => ({
    id: String(row.id),
    userId,
    email,
    merchantOrderId: String(row.merchant_order_id),
    planCode: String(row.plan_code),
    billingCycle: String(row.billing_cycle),
    amount: Number(row.amount ?? 0),
    originalAmount: row.original_amount === null ? null : Number(row.original_amount),
    discountAmount: Number(row.discount_amount ?? 0),
    voucherCode: typeof row.voucher_code === "string" ? row.voucher_code : null,
    status: String(row.status),
    duitkuReference: typeof row.duitku_reference === "string" ? row.duitku_reference : null,
    paymentCode: typeof row.payment_code === "string" ? row.payment_code : null,
    resultCode: typeof row.result_code === "string" ? row.result_code : null,
    paidAt: typeof row.paid_at === "string" ? row.paid_at : null,
    refundedAt: typeof row.refunded_at === "string" ? row.refunded_at : null,
    refundReason: typeof row.refund_reason === "string" ? row.refund_reason : null,
    createdAt: String(row.created_at),
  }));

  const voucherCodeMap = new Map(
    ((voucherResult.data ?? []) as Array<{ id: string; code: string }>).map((row) => [row.id, row.code]),
  );
  const orderIdMap = new Map(orders.map((row) => [row.id, row.merchantOrderId]));
  const redemptions: AdminRedemptionRow[] = (
    (redemptionResult.data ?? []) as RedemptionDbRow[]
  ).map((row) => ({
    id: row.id,
    voucherCode: voucherCodeMap.get(row.voucher_id) ?? "-",
    email,
    orderId: orderIdMap.get(row.order_id) ?? "-",
    discountAmount: row.discount_amount,
    status: row.status,
    createdAt: row.created_at,
    redeemedAt: row.redeemed_at,
  }));

  const notes: AdminUserNoteRow[] = (
    (noteResult.data ?? []) as Array<{ id: string; note: string; created_by_email: string | null; created_at: string }>
  ).map((row) => ({
    id: row.id,
    note: row.note,
    createdByEmail: row.created_by_email,
    createdAt: row.created_at,
  }));

  return {
    user: userRow,
    phone: profile?.phone ?? null,
    currency: profile?.currency ?? null,
    locale: profile?.locale ?? null,
    subscription: sub
      ? {
          planCode: sub.plan_code,
          billingCycle: sub.billing_cycle,
          status: sub.status,
          currentPeriodStart: sub.current_period_start,
          currentPeriodEnd: sub.current_period_end,
        }
      : null,
    orders,
    redemptions,
    notes,
    usage: { aiChat: aiResult.count ?? 0, receiptScan: scanResult.count ?? 0 },
    telegramLinked: Boolean(telegramResult.data),
  };
}

export interface RevenueMonthPoint {
  month: string;
  label: string;
  revenue: number;
  paidOrders: number;
  discount: number;
  refundedAmount: number;
  refundedOrders: number;
}

export interface AdminRevenueReport {
  months: RevenueMonthPoint[];
  totalRevenue: number;
  totalPaidOrders: number;
  totalDiscount: number;
  totalRefunded: number;
  refundedOrders: number;
  failedOrders: number;
  byPlan: Record<string, number>;
  recentOrders: AdminPaymentOrderRow[];
}

function jakartaMonthKey(value: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(value);
  const year = parts.find((part) => part.type === "year")?.value ?? "2026";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

function monthLabel(key: string): string {
  const [year, month] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month ?? 1) - 1, 1));
  return new Intl.DateTimeFormat("id-ID", { month: "short", year: "2-digit", timeZone: "UTC" }).format(date);
}

export async function loadAdminRevenueReport(
  admin: SupabaseClient,
  monthCount = 6,
): Promise<AdminRevenueReport> {
  const now = new Date();
  const nowParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const nowYear = Number(nowParts.find((part) => part.type === "year")?.value ?? "2026");
  const nowMonth = Number(nowParts.find((part) => part.type === "month")?.value ?? "1");
  const keys: string[] = [];
  for (let i = monthCount - 1; i >= 0; i -= 1) {
    const date = new Date(Date.UTC(nowYear, nowMonth - 1 - i, 1));
    keys.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  const earliest = keys[0] ?? jakartaMonthKey(now);
  const startDate = new Date(`${earliest}-01T00:00:00+07:00`);
  const [orderResult, failedResult, recentOrders] = await Promise.all([
    admin
      .from("payment_orders")
      .select("amount, original_amount, discount_amount, plan_code, status, paid_at, refunded_at, created_at")
      .in("status", ["paid", "refunded"])
      .gte("created_at", startDate.toISOString())
      .order("created_at", { ascending: false })
      .limit(5000),
    admin
      .from("payment_orders")
      .select("id", { count: "exact", head: true })
      .eq("status", "failed")
      .gte("created_at", startDate.toISOString()),
    loadAdminPaymentOrders(admin),
  ]);
  if (orderResult.error) throw orderResult.error;
  if (failedResult.error) throw failedResult.error;

  const monthMap = new Map<string, RevenueMonthPoint>();
  for (const key of keys) {
    monthMap.set(key, {
      month: key,
      label: monthLabel(key),
      revenue: 0,
      paidOrders: 0,
      discount: 0,
      refundedAmount: 0,
      refundedOrders: 0,
    });
  }
  const byPlan: Record<string, number> = { catat: 0, pantau: 0, bareng: 0 };
  let totalRevenue = 0;
  let totalPaidOrders = 0;
  let totalDiscount = 0;
  let totalRefunded = 0;
  let refundedOrders = 0;

  for (const row of (orderResult.data ?? []) as Array<{
    amount: number;
    discount_amount: number | null;
    plan_code: string;
    status: string;
    paid_at: string | null;
    refunded_at: string | null;
    created_at: string;
  }>) {
    const referenceDate = new Date(row.paid_at ?? row.refunded_at ?? row.created_at);
    const key = jakartaMonthKey(referenceDate);
    const point = monthMap.get(key);
    if (row.status === "refunded") {
      totalRefunded += row.amount ?? 0;
      refundedOrders += 1;
      if (point) {
        point.refundedAmount += row.amount ?? 0;
        point.refundedOrders += 1;
      }
      continue;
    }
    if (row.status !== "paid") continue;
    totalRevenue += row.amount ?? 0;
    totalPaidOrders += 1;
    totalDiscount += row.discount_amount ?? 0;
    byPlan[row.plan_code] = (byPlan[row.plan_code] ?? 0) + (row.amount ?? 0);
    if (point) {
      point.revenue += row.amount ?? 0;
      point.paidOrders += 1;
      point.discount += row.discount_amount ?? 0;
    }
  }

  return {
    months: keys.map((key) => monthMap.get(key)!).filter(Boolean),
    totalRevenue,
    totalPaidOrders,
    totalDiscount,
    totalRefunded,
    refundedOrders,
    failedOrders: failedResult.count ?? 0,
    byPlan,
    recentOrders: recentOrders.slice(0, 10),
  };
}

export interface AdminNotificationTemplateRow {
  id: string;
  name: string;
  title: string;
  body: string;
  severity: "info" | "success" | "warning";
  updatedAt: string;
}

export async function loadNotificationTemplates(admin: SupabaseClient): Promise<AdminNotificationTemplateRow[]> {
  const { data, error } = await admin
    .from("notification_templates")
    .select("id, name, title, body, severity, updated_at")
    .order("name");
  if (error) throw error;
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    name: String(row.name ?? ""),
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    severity: row.severity === "success" || row.severity === "warning" ? (row.severity as "success" | "warning") : "info",
    updatedAt: String(row.updated_at ?? ""),
  }));
}

export interface AdminNotificationReader {
  id: string;
  email: string;
  readAt: string;
}

export async function loadNotificationReaders(
  admin: SupabaseClient,
  notificationId: string,
): Promise<AdminNotificationReader[]> {
  const [readResult, users] = await Promise.all([
    admin
      .from("notification_reads")
      .select("user_id, read_at")
      .eq("notification_id", notificationId)
      .order("read_at", { ascending: false })
      .limit(200),
    loadAuthUsers(admin),
  ]);
  if (readResult.error) throw readResult.error;
  const emailMap = new Map(users.map((user) => [user.id, user.email ?? "-"]));
  return ((readResult.data ?? []) as Array<{ user_id: string; read_at: string }>).map((row) => ({
    id: row.user_id,
    email: emailMap.get(row.user_id) ?? "-",
    readAt: row.read_at,
  }));
}

export interface AdminTeamRow {
  userId: string;
  email: string;
  role: "super_admin" | "support";
  mfaRequired: boolean;
  mfaVerified: boolean;
  isActive: boolean;
  createdAt: string;
  lastSignInAt: string | null;
}

async function adminHasVerifiedMfa(admin: SupabaseClient, userId: string): Promise<boolean> {
  try {
    const api = admin.auth.admin as unknown as {
      mfa?: {
        listFactors?: (input: { userId: string }) => Promise<{
          data?: { factors?: Array<{ status?: string }> } | null;
          error?: unknown;
        }>;
      };
    };
    if (!api.mfa?.listFactors) return false;
    const { data, error } = await api.mfa.listFactors({ userId });
    if (error || !data?.factors) return false;
    return data.factors.some((factor) => factor.status === "verified");
  } catch {
    return false;
  }
}

export async function loadAdminTeam(admin: SupabaseClient): Promise<AdminTeamRow[]> {
  const [teamResult, users] = await Promise.all([
    admin.from("admin_users").select("*").order("created_at"),
    loadAuthUsers(admin),
  ]);
  if (teamResult.error) throw teamResult.error;
  const userMap = new Map(
    users.map((user) => [
      user.id,
      { email: user.email ?? "-", lastSignInAt: (user as AuthUserLike & { last_sign_in_at?: string | null }).last_sign_in_at ?? null },
    ]),
  );
  const rows = (teamResult.data ?? []) as Array<Record<string, unknown>>;
  const mfaFlags = await Promise.all(rows.map((row) => adminHasVerifiedMfa(admin, String(row.user_id))));
  return rows.map((row, index) => {
    const info = userMap.get(String(row.user_id));
    return {
      userId: String(row.user_id),
      email: info?.email ?? "-",
      role: row.role === "support" ? "support" : "super_admin",
      mfaRequired: row.mfa_required === true,
      mfaVerified: mfaFlags[index] ?? false,
      isActive: row.is_active !== false,
      createdAt: String(row.created_at ?? ""),
      lastSignInAt: info?.lastSignInAt ?? null,
    };
  });
}

export interface AdminMonitoringData {
  duitkuConfigured: boolean;
  telegramConfigured: boolean;
  pendingOrders: number;
  paidOrders24h: number;
  failedOrders24h: number;
  refundedOrders: number;
  expiringSubscriptions: number;
  telegramLinks: number;
  aiChatThisMonth: number;
  receiptScanThisMonth: number;
  topAiUsers: Array<{ email: string; count: number }>;
  activeNotifications: number;
  activeVouchers: number;
  totalUsers: number;
  activeSubscriptions: number;
  flags: FeatureFlagRow[];
  recentAudit: AdminAuditRow[];
}

export async function loadMonitoringData(admin: SupabaseClient): Promise<AdminMonitoringData> {
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const weekAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const monthStart = startOfJakartaMonth(now).toISOString();
  const [
    pending,
    paid24,
    failed24,
    refunded,
    expiringResult,
    telegramLinks,
    aiChat,
    receiptScan,
    activeNotifications,
    activeVouchers,
    users,
    subscriptions,
    aiEvents,
    flags,
    recentAudit,
  ] = await Promise.all([
    admin.from("payment_orders").select("id", { count: "exact", head: true }).eq("status", "pending"),
    admin
      .from("payment_orders")
      .select("id", { count: "exact", head: true })
      .eq("status", "paid")
      .gte("paid_at", dayAgo),
    admin
      .from("payment_orders")
      .select("id", { count: "exact", head: true })
      .eq("status", "failed")
      .gte("created_at", dayAgo),
    admin.from("payment_orders").select("id", { count: "exact", head: true }).eq("status", "refunded"),
    admin
      .from("subscriptions")
      .select("user_id, current_period_end")
      .eq("status", "active")
      .neq("plan_code", "free")
      .gte("current_period_end", now.toISOString())
      .lte("current_period_end", weekAhead),
    admin.from("telegram_links").select("user_id", { count: "exact", head: true }),
    admin
      .from("usage_events")
      .select("id", { count: "exact", head: true })
      .eq("kind", "ai_chat")
      .gte("created_at", monthStart),
    admin
      .from("usage_events")
      .select("id", { count: "exact", head: true })
      .eq("kind", "receipt_scan")
      .gte("created_at", monthStart),
    admin.from("notifications").select("id", { count: "exact", head: true }).eq("is_active", true),
    admin.from("vouchers").select("id", { count: "exact", head: true }).eq("is_active", true),
    loadAuthUsers(admin),
    loadSubscriptions(admin),
    admin
      .from("usage_events")
      .select("user_id")
      .eq("kind", "ai_chat")
      .gte("created_at", monthStart)
      .limit(5000),
    loadFeatureFlags(),
    loadAdminAuditLogs(admin, { limit: 8 }),
  ]);

  const counts = new Map<string, number>();
  for (const row of (aiEvents.data ?? []) as Array<{ user_id: string }>) {
    counts.set(row.user_id, (counts.get(row.user_id) ?? 0) + 1);
  }
  const emailMap = new Map(users.map((user) => [user.id, user.email ?? "-"]));
  const topAiUsers = Array.from(counts.entries())
    .map(([userId, count]) => ({ email: emailMap.get(userId) ?? "-", count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  let activeSubscriptions = 0;
  for (const sub of subscriptions) {
    if (sub.status !== "active" || sub.plan_code === "free") continue;
    const end = sub.current_period_end ? new Date(sub.current_period_end).getTime() : null;
    if (end === null || end > now.getTime()) activeSubscriptions += 1;
  }

  return {
    duitkuConfigured: Boolean(process.env.DUITKU_API_KEY && process.env.DUITKU_MERCHANT_CODE),
    telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
    pendingOrders: pending.count ?? 0,
    paidOrders24h: paid24.count ?? 0,
    failedOrders24h: failed24.count ?? 0,
    refundedOrders: refunded.count ?? 0,
    expiringSubscriptions: (expiringResult.data ?? []).length,
    telegramLinks: telegramLinks.count ?? 0,
    aiChatThisMonth: aiChat.count ?? 0,
    receiptScanThisMonth: receiptScan.count ?? 0,
    topAiUsers,
    activeNotifications: activeNotifications.count ?? 0,
    activeVouchers: activeVouchers.count ?? 0,
    totalUsers: users.length,
    activeSubscriptions,
    flags,
    recentAudit,
  };
}
