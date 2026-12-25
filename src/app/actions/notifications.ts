"use server";

import { getSupabaseServerClient } from "@/lib/supabase/server";

export interface UserNotificationItem {
  id: string;
  title: string;
  body: string;
  severity: "info" | "success" | "warning";
  href: string | null;
  createdAt: string;
  read: boolean;
}

export type UserNotificationsResult =
  | { ok: true; notifications: UserNotificationItem[] }
  | { ok: false; error: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    Boolean(error.message?.toLowerCase().includes("could not find the table"))
  );
}

async function requireUser() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("UNAUTHENTICATED");
  return { supabase, user: data.user };
}

export async function getNotificationsAction(): Promise<UserNotificationsResult> {
  try {
    const { supabase, user } = await requireUser();
    const { data, error } = await supabase
      .from("notifications")
      .select("id, title, body, severity, href, created_at")
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) {
      if (isMissingTableError(error)) return { ok: true, notifications: [] };
      return { ok: false, error: "Notifikasi gagal dimuat." };
    }
    const { data: reads, error: readError } = await supabase
      .from("notification_reads")
      .select("notification_id")
      .eq("user_id", user.id);
    if (readError && !isMissingTableError(readError)) {
      return { ok: false, error: "Status baca notifikasi gagal dimuat." };
    }
    const readIds = new Set(
      ((reads ?? []) as Array<{ notification_id?: unknown }>)
        .map((row) => (typeof row.notification_id === "string" ? row.notification_id : ""))
        .filter(Boolean),
    );
    const notifications = ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
      const id = String(row.id);
      const severity = row.severity === "success" || row.severity === "warning" ? row.severity : "info";
      return {
        id,
        title: String(row.title ?? ""),
        body: String(row.body ?? ""),
        severity: severity as UserNotificationItem["severity"],
        href: typeof row.href === "string" ? row.href : null,
        createdAt: String(row.created_at ?? ""),
        read: readIds.has(id),
      };
    });
    return { ok: true, notifications };
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHENTICATED") {
      return { ok: false, error: "Sesi tidak valid." };
    }
    return { ok: false, error: "Notifikasi gagal dimuat." };
  }
}

export async function markNotificationReadAction(
  notificationId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { supabase, user } = await requireUser();
    if (!UUID_PATTERN.test(notificationId)) return { ok: false, error: "ID notifikasi tidak valid." };
    const { error } = await supabase.from("notification_reads").upsert(
      { notification_id: notificationId, user_id: user.id },
      { onConflict: "notification_id,user_id", ignoreDuplicates: true },
    );
    if (error && !isMissingTableError(error)) {
      return { ok: false, error: "Status baca notifikasi gagal disimpan." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Status baca notifikasi gagal disimpan." };
  }
}

export async function markAllNotificationsReadAction(
  notificationIds: string[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { supabase, user } = await requireUser();
    const ids = Array.from(new Set(notificationIds.filter((id) => UUID_PATTERN.test(id)))).slice(0, 50);
    if (ids.length === 0) return { ok: true };
    const { error } = await supabase.from("notification_reads").upsert(
      ids.map((notificationId) => ({ notification_id: notificationId, user_id: user.id })),
      { onConflict: "notification_id,user_id", ignoreDuplicates: true },
    );
    if (error && !isMissingTableError(error)) {
      return { ok: false, error: "Status baca notifikasi gagal disimpan." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Status baca notifikasi gagal disimpan." };
  }
}
