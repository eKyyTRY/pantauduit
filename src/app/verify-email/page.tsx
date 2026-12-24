"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { AuthShell } from "@/components/auth-shell";
import { InlineError } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useStore } from "@/lib/store";

export default function VerifyEmailPage() {
  const router = useRouter();
  const { session, authReady, ready, store, sendEmailVerification, logout } = useStore();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const autoSentRef = useRef(false);

  useEffect(() => {
    if (!authReady) return;
    if (!session) router.replace("/login");
  }, [authReady, session, router]);

  useEffect(() => {
    if (!ready || !session) return;
    if (store.profile.email_verified_at !== null) {
      router.replace("/dashboard");
    }
  }, [ready, session, store.profile.email_verified_at, router]);

  useEffect(() => {
    if (!ready || !session || store.profile.email_verified_at !== null) return;
    if (autoSentRef.current) return;
    autoSentRef.current = true;
    let cancelled = false;
    setSending(true);
    void sendEmailVerification()
      .then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setSent(true);
          setCooldown(60);
          toast.success(result.message ?? "Email verifikasi telah dikirim.");
        } else {
          setError(result.error ?? "Email verifikasi gagal dikirim.");
        }
      })
      .catch(() => {
        if (!cancelled) setError("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.");
      })
      .finally(() => {
        if (!cancelled) setSending(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ready, session, store.profile.email_verified_at, sendEmailVerification]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => {
      setCooldown((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const handleResend = async () => {
    if (sending || cooldown > 0) return;
    setError(null);
    setSending(true);
    const result = await sendEmailVerification();
    setSending(false);
    if (!result.ok) {
      setError(result.error ?? "Email verifikasi gagal dikirim.");
      return;
    }
    setSent(true);
    setCooldown(60);
    toast.success(result.message ?? "Email verifikasi telah dikirim.");
  };

  if (!authReady || !session) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg p-6">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <AuthShell
      title="Verifikasi email"
      description="Satu langkah lagi sebelum kamu masuk ke dashboard PantauDuit."
      footer={
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-ink"
        >
          <LogOut className="size-3.5" aria-hidden="true" />
          Keluar dari akun
        </button>
      }
    >
      <div className="card-panel space-y-4 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue/15 text-brand-blue">
            <Mail className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-semibold text-ink">
              {sent ? "Tautan verifikasi sudah dikirim" : "Kirim tautan verifikasi"}
            </p>
            <p className="break-words text-xs leading-relaxed text-muted-foreground">
              Kami mengirim tautan verifikasi ke <span className="font-medium text-ink">{session.email}</span>. Buka
              tautan tersebut untuk mengaktifkan akun, lalu kamu akan diarahkan ke dashboard.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-2/60 p-3">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
          </span>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Tidak menemukan email? Periksa folder spam/promosi, lalu kirim ulang tautan verifikasi.
          </p>
        </div>

        {error ? <InlineError message={error} /> : null}

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            className="h-11 flex-1 rounded-xl text-sm font-semibold"
            disabled={sending || cooldown > 0}
            onClick={() => void handleResend()}
          >
            {sending ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Mengirim...
              </>
            ) : (
              <>
                <RefreshCw className="size-4" aria-hidden="true" />
                {cooldown > 0 ? `Kirim ulang dalam ${cooldown}s` : "Kirim ulang email verifikasi"}
              </>
            )}
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}
