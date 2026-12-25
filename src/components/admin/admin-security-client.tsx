"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldCheck, ShieldOff, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog, Field, StatusBadge } from "@/components/controls";
import {
  adminAddAdminAction,
  adminDisableMfaAction,
  adminEnrollMfaAction,
  adminRemoveAdminAction,
  adminSetAdminActiveAction,
  adminSetAdminMfaRequirementAction,
  adminSetAdminRoleAction,
  adminVerifyMfaAction,
} from "@/app/actions/admin";
import type { AdminTeamRow } from "@/lib/admin/data";
import { formatDateID } from "@/lib/format";

export function AdminSecurityClient({
  team,
  canManage,
  mfaVerified,
  factorId,
  mfaRequired,
  currentUserId,
}: {
  team: AdminTeamRow[];
  canManage: boolean;
  mfaVerified: boolean;
  factorId: string | null;
  mfaRequired: boolean;
  currentUserId: string;
}) {
  const router = useRouter();
  const [enroll, setEnroll] = useState<{ factorId: string; qrCode: string; secret: string } | null>(null);
  const [enrollBusy, setEnrollBusy] = useState(false);
  const [code, setCode] = useState("");
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [mfaBusy, setMfaBusy] = useState(false);
  const [addEmail, setAddEmail] = useState("");
  const [addRole, setAddRole] = useState<"support" | "super_admin">("support");
  const [addBusy, setAddBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<AdminTeamRow | null>(null);

  async function startEnroll() {
    if (enrollBusy) return;
    setEnrollBusy(true);
    const result = await adminEnrollMfaAction();
    setEnrollBusy(false);
    if (result.ok) {
      setEnroll({ factorId: result.factorId, qrCode: result.qrCode, secret: result.secret });
      setCode("");
    } else {
      toast.error(result.error);
    }
  }

  async function verifyEnroll() {
    if (!enroll || verifyBusy) return;
    setVerifyBusy(true);
    const result = await adminVerifyMfaAction({ factorId: enroll.factorId, code });
    setVerifyBusy(false);
    if (result.ok) {
      toast.success(result.message ?? "2FA aktif.");
      setEnroll(null);
      setCode("");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function disableMfa() {
    if (!factorId || mfaBusy) return;
    setMfaBusy(true);
    const result = await adminDisableMfaAction({ factorId });
    setMfaBusy(false);
    if (result.ok) {
      toast.success(result.message ?? "2FA dinonaktifkan.");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function addAdmin() {
    if (addBusy) return;
    if (!addEmail.trim()) {
      toast.error("Email wajib diisi.");
      return;
    }
    setAddBusy(true);
    const result = await adminAddAdminAction({ email: addEmail, role: addRole });
    setAddBusy(false);
    if (result.ok) {
      toast.success(result.message ?? "Admin ditambahkan.");
      setAddEmail("");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function runTeam(key: string, action: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    setBusyId(key);
    const result = await action();
    setBusyId(null);
    if (result.ok) {
      toast.success(result.message ?? "Berhasil.");
      router.refresh();
    } else {
      toast.error(result.error ?? "Gagal memproses permintaan.");
    }
  }

  return (
    <div className="space-y-5">
      <section className="card-panel space-y-3 p-4 sm:p-5" aria-labelledby="self-mfa-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="self-mfa-title" className="flex items-center gap-2 text-sm font-semibold text-ink">
              <KeyRound className="size-4 text-primary" aria-hidden="true" />
              Autentikasi dua faktor (2FA)
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Gunakan aplikasi authenticator berbasis TOTP. Kode 6 digit diminta saat login panel jika 2FA diwajibkan.
            </p>
          </div>
          {mfaVerified ? (
            <StatusBadge tone="success">
              <ShieldCheck className="size-3" aria-hidden="true" />
              {mfaRequired ? "Aktif & wajib" : "Aktif"}
            </StatusBadge>
          ) : (
            <StatusBadge tone="warning">Belum aktif</StatusBadge>
          )}
        </div>

        {mfaVerified ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {mfaRequired
                ? "2FA sedang diwajibkan untuk akun admin ini."
                : "2FA aktif. Kamu dapat menonaktifkannya selama belum diwajibkan."}
            </span>
            {!mfaRequired ? (
              <Button variant="outline" size="sm" onClick={() => void disableMfa()} disabled={mfaBusy}>
                <ShieldOff className="size-3.5" aria-hidden="true" />
                Nonaktifkan 2FA
              </Button>
            ) : null}
          </div>
        ) : enroll ? (
          <div className="space-y-3 rounded-xl border border-line bg-surface-2/50 p-3">
            <p className="text-xs text-muted-foreground">
              Pindai kode QR di aplikasi authenticator, atau masukkan kunci rahasia secara manual.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={enroll.qrCode} alt="Kode QR 2FA" className="size-40 shrink-0 rounded-xl bg-white p-2" />
              <div className="min-w-0 space-y-2">
                <p className="break-all rounded-lg border border-line bg-surface px-2.5 py-2 font-mono text-xs text-ink">
                  {enroll.secret}
                </p>
                <Field label="Kode 6 digit" htmlFor="admin-mfa-enroll-code">
                  <Input
                    id="admin-mfa-enroll-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
                    placeholder="000000"
                    className="tabular h-10 border-line bg-surface text-sm tracking-[0.3em]"
                  />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => void verifyEnroll()} disabled={verifyBusy || code.length !== 6}>
                    {verifyBusy ? "Memverifikasi..." : "Verifikasi & aktifkan"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setEnroll(null)} disabled={verifyBusy}>
                    Batal
                  </Button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <Button size="sm" onClick={() => void startEnroll()} disabled={enrollBusy}>
            {enrollBusy ? "Menyiapkan..." : "Aktifkan 2FA"}
          </Button>
        )}
      </section>

      <section className="card-panel overflow-hidden" aria-labelledby="team-title">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div>
            <h2 id="team-title" className="text-sm font-semibold text-ink">
              Tim admin
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Super admin dapat mengubah data. Support hanya dapat melihat panel.
            </p>
          </div>
          {!canManage ? <StatusBadge tone="warning">Baca saja</StatusBadge> : null}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead className="border-b border-line bg-surface-2/60 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Admin</th>
                <th className="px-4 py-3 font-medium">Peran</th>
                <th className="px-4 py-3 font-medium">2FA</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {team.map((member) => {
                const isSelf = member.userId === currentUserId;
                const busy = busyId === member.userId;
                return (
                  <tr key={member.userId} className="align-top">
                    <td className="px-4 py-3">
                      <p className="max-w-[220px] truncate font-semibold text-ink" title={member.email}>
                        {member.email}
                        {isSelf ? " (kamu)" : ""}
                      </p>
                      <p className="mt-0.5 text-muted-foreground">
                        Ditambahkan {member.createdAt ? formatDateID(member.createdAt) : "—"}
                        {member.lastSignInAt ? ` · terakhir masuk ${formatDateID(member.lastSignInAt)}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {canManage && !isSelf ? (
                        <select
                          value={member.role}
                          disabled={busy}
                          onChange={(event) =>
                            void runTeam(member.userId, () =>
                              adminSetAdminRoleAction({
                                userId: member.userId,
                                role: event.target.value as "super_admin" | "support",
                              }),
                            )
                          }
                          className="h-9 rounded-lg border border-line bg-surface-2 px-2 text-xs text-ink"
                          aria-label={`Peran ${member.email}`}
                        >
                          <option value="super_admin">Super admin</option>
                          <option value="support">Support</option>
                        </select>
                      ) : (
                        <StatusBadge tone={member.role === "super_admin" ? "info" : "neutral"}>
                          {member.role === "super_admin" ? "Super admin" : "Support"}
                        </StatusBadge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge tone={member.mfaVerified ? "success" : "warning"}>
                          {member.mfaVerified ? "Terverifikasi" : "Belum"}
                        </StatusBadge>
                        {member.mfaRequired ? <StatusBadge tone="info">Wajib</StatusBadge> : null}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge tone={member.isActive ? "success" : "neutral"}>
                        {member.isActive ? "Aktif" : "Nonaktif"}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3">
                      {canManage ? (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy || (!member.mfaVerified && !member.mfaRequired)}
                            title={!member.mfaVerified ? "Aktifkan 2FA dulu untuk admin ini" : undefined}
                            onClick={() =>
                              void runTeam(member.userId, () =>
                                adminSetAdminMfaRequirementAction({
                                  userId: member.userId,
                                  required: !member.mfaRequired,
                                }),
                              )
                            }
                          >
                            {member.mfaRequired ? "Cabut wajib 2FA" : "Wajibkan 2FA"}
                          </Button>
                          {!isSelf ? (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={busy}
                                onClick={() =>
                                  void runTeam(member.userId, () =>
                                    adminSetAdminActiveAction({
                                      userId: member.userId,
                                      isActive: !member.isActive,
                                    }),
                                  )
                                }
                              >
                                {member.isActive ? "Nonaktifkan" : "Aktifkan"}
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                disabled={busy}
                                onClick={() => setRemoveTarget(member)}
                              >
                                Hapus
                              </Button>
                            </>
                          ) : null}
                        </div>
                      ) : (
                        <span className="block text-right text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {canManage ? (
        <section className="card-panel space-y-3 p-4 sm:p-5" aria-labelledby="add-admin-title">
          <h2 id="add-admin-title" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <UserPlus className="size-4 text-primary" aria-hidden="true" />
            Tambah admin
          </h2>
          <p className="text-xs text-muted-foreground">
            Pengguna harus sudah terdaftar di PantauDuit. Berikan peran Support untuk akses baca saja.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <Field label="Email pengguna" htmlFor="admin-add-email">
                <Input
                  id="admin-add-email"
                  type="email"
                  value={addEmail}
                  onChange={(event) => setAddEmail(event.target.value)}
                  placeholder="nama@email.com"
                  maxLength={254}
                  disabled={addBusy}
                  className="h-10 border-line bg-surface-2 text-sm"
                />
              </Field>
            </div>
            <label className="space-y-1 text-xs text-muted-foreground">
              <span className="block font-medium">Peran</span>
              <select
                value={addRole}
                onChange={(event) => setAddRole(event.target.value as "support" | "super_admin")}
                disabled={addBusy}
                className="h-10 rounded-xl border border-line bg-surface-2 px-2.5 text-sm text-ink"
                aria-label="Peran admin baru"
              >
                <option value="support">Support (baca saja)</option>
                <option value="super_admin">Super admin</option>
              </select>
            </label>
            <Button size="sm" className="min-h-10" onClick={() => void addAdmin()} disabled={addBusy}>
              {addBusy ? "Menambahkan..." : "Tambah admin"}
            </Button>
          </div>
        </section>
      ) : null}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        title="Hapus akses admin?"
        description={`${removeTarget?.email ?? ""} tidak akan bisa membuka panel admin lagi.`}
        confirmLabel="Hapus admin"
        destructive
        onConfirm={() => {
          const target = removeTarget;
          setRemoveTarget(null);
          if (target) {
            void runTeam(target.userId, () => adminRemoveAdminAction({ userId: target.userId }));
          }
        }}
      />
    </div>
  );
}
