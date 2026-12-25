"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/controls";
import { adminToggleFeatureFlagAction } from "@/app/actions/admin";
import type { FeatureFlagRow } from "@/lib/feature-flags";

export function AdminFeatureFlagsClient({
  flags,
  canManage,
}: {
  flags: FeatureFlagRow[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [busyKey, setBusyKey] = useState<string | null>(null);

  async function toggle(flag: FeatureFlagRow) {
    if (busyKey) return;
    setBusyKey(flag.key);
    const result = await adminToggleFeatureFlagAction({ key: flag.key, isEnabled: !flag.isEnabled });
    setBusyKey(null);
    if (result.ok) {
      toast.success(result.message ?? "Feature flag diperbarui.");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  return (
    <ul className="divide-y divide-line">
      {flags.map((flag) => (
        <li key={flag.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-ink">
              {flag.name}
              <StatusBadge tone={flag.isEnabled ? "success" : "neutral"}>
                {flag.isEnabled ? "Aktif" : "Nonaktif"}
              </StatusBadge>
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">{flag.description ?? flag.key}</p>
            <p className="mt-0.5 font-mono text-xs text-muted-foreground/80">{flag.key}</p>
          </div>
          {canManage ? (
            <Button
              variant={flag.isEnabled ? "destructive" : "outline"}
              size="sm"
              disabled={busyKey === flag.key}
              onClick={() => void toggle(flag)}
            >
              {busyKey === flag.key ? "Memproses..." : flag.isEnabled ? "Nonaktifkan" : "Aktifkan"}
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
