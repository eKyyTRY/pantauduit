"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/controls";
import { EmptyState } from "@/components/states";
import { useStore } from "@/lib/store";
import { formatDateTimeID } from "@/lib/format";
import { WORKSPACE_INVITE_ROLE_LABELS, WORKSPACE_KIND_LABELS } from "@/lib/validation";
import type { WorkspaceInvitePreview } from "@/lib/types";

export default function JoinWorkspacePage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const router = useRouter();
  const { previewWorkspaceInvite, acceptWorkspaceInvite, authMode } = useStore();
  const [preview, setPreview] = useState<WorkspaceInvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await previewWorkspaceInvite(token);
      if (cancelled) return;
      setPreview(result);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [token, previewWorkspaceInvite]);

  const handleJoin = async () => {
    if (joining) return;
    setJoining(true);
    setJoinError(null);
    const result = await acceptWorkspaceInvite(token);
    setJoining(false);
    if (!result.ok) {
      setJoinError(result.error ?? "Gagal bergabung ke ruang bersama.");
      return;
    }
    toast.success(result.already_member ? "Anda sudah menjadi anggota ruang ini." : "Berhasil bergabung ke ruang bersama.");
    router.replace(result.workspace_id ? `/shared/${result.workspace_id}` : "/shared");
  };

  return (
    <div className="mx-auto w-full max-w-md space-y-4 py-6">
      <div className="card-panel space-y-5 p-5 sm:p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <Users className="size-6" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h1 className="text-lg font-bold tracking-tight text-ink">Undangan</h1>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Memuat undangan">
            <Skeleton className="h-5 w-40 mx-auto" />
            <Skeleton className="h-4 w-56 mx-auto" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        ) : !preview?.ok ? (
          <div className="space-y-4">
            <EmptyState
              icon={<Users className="size-5" aria-hidden="true" />}
              title="Link undangan tidak valid"
              description={
                authMode === "local"
                  ? "Ruang bersama memerlukan sinkronisasi akun lintas perangkat."
                  : preview?.error ?? "Link tidak valid atau kedaluwarsa."
              }
            />
            <div className="flex justify-center">
              <Link
                href="/shared"
                className="inline-flex h-10 items-center justify-center rounded-xl border border-line bg-surface px-4 text-sm font-medium text-ink hover:border-primary/40"
              >
                Ke Ruang Bersama
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-line bg-surface-2/50 p-4 text-center">
              <p className="text-base font-semibold text-ink">{preview.workspace_name}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {preview.kind === "other" && preview.kind_label
                  ? preview.kind_label
                  : preview.kind
                    ? WORKSPACE_KIND_LABELS[preview.kind]
                    : "Ruang bersama"}{" "}
                ·{" "}
                {preview.member_count ?? 0} anggota
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <StatusBadge tone="info">
                  Peran {preview.role ? WORKSPACE_INVITE_ROLE_LABELS[preview.role] : "Anggota"}
                </StatusBadge>
                {preview.already_member ? <StatusBadge tone="success">Sudah bergabung</StatusBadge> : null}
              </div>
            </div>
            <ul className="space-y-1 text-xs text-muted-foreground">
              <li>
                Pengundang: <span className="font-medium text-ink">{preview.inviter_name || "Pengundang"}</span>
              </li>
              <li>
                Berlaku sampai:{" "}
                <span className="font-medium text-ink">{formatDateTimeID(preview.expires_at)}</span>
              </li>

            </ul>
            {joinError ? (
              <p role="alert" className="text-xs text-danger">
                {joinError}
              </p>
            ) : null}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link
                href="/shared"
                className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-line bg-surface px-4 text-sm font-medium text-ink hover:border-primary/40"
              >
                Nanti saja
              </Link>
              {preview.already_member && preview.workspace_id ? (
                <Button
                  type="button"
                  className="h-10 flex-1 rounded-xl"
                  render={<Link href={`/shared/${preview.workspace_id}`} />}
                >
                  Buka ruang
                </Button>
              ) : (
                <Button
                  type="button"
                  className="h-10 flex-1 rounded-xl"
                  disabled={joining}
                  onClick={() => void handleJoin()}
                >
                  {joining ? "Bergabung..." : "Gabung ke ruang"}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
