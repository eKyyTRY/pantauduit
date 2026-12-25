"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineError } from "@/components/states";
import { adminVerifyMfaAction } from "@/app/actions/admin";

export function AdminMfaGate({
  factorId,
  adminEmail,
}: {
  factorId: string;
  adminEmail: string;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    const result = await adminVerifyMfaAction({ factorId, code });
    setLoading(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg px-4 py-10 text-ink">
      <div className="card-panel w-full max-w-sm space-y-4 p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="text-base font-semibold text-ink">Verifikasi 2FA</h1>
            <p className="truncate text-xs text-muted-foreground">{adminEmail}</p>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Panel admin mewajibkan verifikasi authenticator. Masukkan 6 digit kode dari aplikasi authenticator kamu.
        </p>
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3">
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
            placeholder="000000"
            aria-label="Kode 2FA"
            className="tabular h-11 border-line bg-surface-2 text-center text-lg tracking-[0.4em]"
          />
          {error ? <InlineError message={error} /> : null}
          <Button type="submit" className="h-11 w-full rounded-xl text-sm font-semibold" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Memverifikasi...
              </>
            ) : (
              "Verifikasi"
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
