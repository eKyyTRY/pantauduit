"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, CheckCircle2, Crown, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/controls";
import {
  adminAddUserNoteAction,
  adminDeleteUserNoteAction,
  adminExtendSubscriptionAction,
  adminRevokeSubscriptionAction,
  adminSetSubscriptionPlanAction,
  adminSetUserSuspendedAction,
} from "@/app/actions/admin";
import type { AdminUserDetailData } from "@/lib/admin/data";
import { formatDateTimeID } from "@/lib/format";

export function AdminUserDetailClient({
  detail,
  canManage,
}: {
  detail: AdminUserDetailData;
  canManage: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [plan, setPlan] = useState<"catat" | "pantau" | "bareng">(
    detail.subscription?.planCode === "catat" || detail.subscription?.planCode === "bareng"
      ? detail.subscription.planCode
      : "pantau",
  );
  const [cycle, setCycle] = useState<"monthly" | "yearly">(
    detail.subscription?.billingCycle === "yearly" ? "yearly" : "monthly",
  );
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [confirmSuspend, setConfirmSuspend] = useState(false);

  async function run(key: string, action: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    setBusy(key);
    const result = await action();
    setBusy(null);
    if (result.ok) {
      toast.success(result.message ?? "Berhasil.");
      router.refresh();
    } else {
      toast.error(result.error ?? "Gagal memproses permintaan.");
    }
  }

  if (!canManage) {
    return (
      <div className="rounded-2xl border border-line bg-surface-2/60 p-4 text-xs text-muted-foreground">
        Mode baca saja. Hanya super admin dengan 2FA terverifikasi yang dapat mengubah akun ini.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <section className="card-panel space-y-3 p-4 sm:p-5" aria-labelledby="user-actions-title">
        <h2 id="user-actions-title" className="text-sm font-semibold text-ink">
          Tindakan akun
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={detail.user.suspended ? "outline" : "destructive"}
            disabled={busy !== null}
            onClick={() => setConfirmSuspend(true)}
          >
            {detail.user.suspended ? (
              <>
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                Aktifkan akun
              </>
            ) : (
              <>
                <Ban className="size-3.5" aria-hidden="true" />
                Tangguhkan akun
              </>
            )}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy !== null || detail.user.planCode === "free" || detail.subscription?.planCode === "catat"}
            onClick={() =>
              void run("extend", () => adminExtendSubscriptionAction({ userId: detail.user.id }))
            }
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Perpanjang 1 periode
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy !== null || detail.user.planCode === "free"}
            onClick={() => setConfirmRevoke(true)}
          >
            <Crown className="size-3.5" aria-hidden="true" />
            Cabut langganan
          </Button>
        </div>
        <div className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
          <label className="space-y-1 text-xs text-muted-foreground">
            <span className="block font-medium">Paket</span>
            <select
              value={plan}
              onChange={(event) => setPlan(event.target.value as "catat" | "pantau" | "bareng")}
              className="h-10 rounded-xl border border-line bg-surface-2 px-2.5 text-sm text-ink"
              aria-label="Paket langganan"
            >
              <option value="catat">Catat</option>
              <option value="pantau">Pantau</option>
              <option value="bareng">Bareng</option>
            </select>
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            <span className="block font-medium">Siklus</span>
            {plan === "catat" ? (
              <input
                value="Sekali bayar (selamanya)"
                readOnly
                disabled
                className="h-10 rounded-xl border border-line bg-surface-2 px-2.5 text-sm text-ink"
                aria-label="Siklus pembayaran"
              />
            ) : (
              <select
                value={cycle}
                onChange={(event) => setCycle(event.target.value as "monthly" | "yearly")}
                className="h-10 rounded-xl border border-line bg-surface-2 px-2.5 text-sm text-ink"
                aria-label="Siklus pembayaran"
              >
                <option value="monthly">Bulanan</option>
                <option value="yearly">Tahunan</option>
              </select>
            )}
          </label>
          <Button
            size="sm"
            disabled={busy !== null}
            onClick={() =>
              void run("plan", () =>
                adminSetSubscriptionPlanAction({ userId: detail.user.id, planCode: plan, billingCycle: cycle }),
              )
            }
          >
            Set paket
          </Button>
        </div>
      </section>

      <section className="card-panel space-y-3 p-4 sm:p-5" aria-labelledby="user-notes-title">
        <h2 id="user-notes-title" className="text-sm font-semibold text-ink">
          Catatan internal
        </h2>
        <div className="space-y-2">
          <Textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Catatan hanya terlihat oleh admin, tidak tampil ke pengguna."
            maxLength={1000}
            rows={3}
            className="border-line bg-surface-2 text-sm"
          />
          <Button
            size="sm"
            disabled={busy !== null || !note.trim()}
            onClick={() =>
              void run("note-add", async () => {
                const result = await adminAddUserNoteAction({ userId: detail.user.id, note });
                if (result.ok) setNote("");
                return result;
              })
            }
          >
            Tambah catatan
          </Button>
        </div>
        {detail.notes.length > 0 ? (
          <ul className="divide-y divide-line border-t border-line">
            {detail.notes.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="whitespace-pre-wrap break-words text-xs text-ink">{item.note}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.createdByEmail ?? "Admin"} · {formatDateTimeID(item.createdAt)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy !== null}
                  onClick={() =>
                    void run(`note-del-${item.id}`, () =>
                      adminDeleteUserNoteAction({ id: item.id, userId: detail.user.id }),
                    )
                  }
                  aria-label="Hapus catatan"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">Belum ada catatan internal.</p>
        )}
      </section>

      <ConfirmDialog
        open={confirmRevoke}
        onOpenChange={setConfirmRevoke}
        title="Cabut langganan?"
        description={`Langganan ${detail.user.email} dikembalikan ke paket Gratis.`}
        confirmLabel="Cabut"
        destructive
        onConfirm={() => {
          setConfirmRevoke(false);
          void run("revoke", () => adminRevokeSubscriptionAction({ userId: detail.user.id }));
        }}
      />
      <ConfirmDialog
        open={confirmSuspend}
        onOpenChange={setConfirmSuspend}
        title={detail.user.suspended ? "Aktifkan akun kembali?" : "Tangguhkan akun?"}
        description={
          detail.user.suspended
            ? `Pengguna ${detail.user.email} akan bisa masuk kembali.`
            : `Pengguna ${detail.user.email} tidak akan bisa masuk sampai diaktifkan kembali.`
        }
        confirmLabel={detail.user.suspended ? "Aktifkan" : "Tangguhkan"}
        destructive={!detail.user.suspended}
        onConfirm={() => {
          setConfirmSuspend(false);
          void run("suspend", () =>
            adminSetUserSuspendedAction({ userId: detail.user.id, suspended: !detail.user.suspended }),
          );
        }}
      />
    </div>
  );
}
