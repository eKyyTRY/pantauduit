"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, LogOut, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { AuthShell } from "@/components/auth-shell";
import { HCaptchaWidget } from "@/components/hcaptcha-widget";
import { Field } from "@/components/controls";
import { InlineError } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useStore } from "@/lib/store";
import { needsEmailVerification, safeNextPath } from "@/lib/supabase/auth";
import { isHcaptchaEnabled } from "@/lib/hcaptcha";

export default function VerifyEmailPage() {
  const router = useRouter();
  const { session, authReady, ready, authMode, store, sendEmailVerification, verifyEmailOtp, logout } = useStore();
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [nextPath, setNextPath] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const autoSentRef = useRef(false);
  const captchaRequired = authMode === "supabase" && isHcaptchaEnabled();

  const resetCaptcha = () => {
    setCaptchaToken(null);
    setCaptchaKey((value) => value + 1);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNextPath(safeNextPath(params.get("next")));
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!session) {
      router.replace(nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login");
    }
  }, [authReady, session, nextPath, router]);

  useEffect(() => {
    if (!ready || !session) return;
    if (!needsEmailVerification(authMode, store.profile.email_verified_at)) {
      router.replace(nextPath ?? "/dashboard");
    }
  }, [ready, authMode, session, store.profile.email_verified_at, nextPath, router]);

  useEffect(() => {
    if (!ready || !session || !needsEmailVerification(authMode, store.profile.email_verified_at)) return;
    if (captchaRequired) return;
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
          toast.success(result.message ?? "Kode verifikasi telah dikirim.");
        } else {
          setError(result.error ?? "Kode verifikasi gagal dikirim.");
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
  }, [ready, authMode, session, store.profile.email_verified_at, sendEmailVerification, captchaRequired]);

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
    if (captchaRequired && !captchaToken) {
      setError("Selesaikan verifikasi keamanan terlebih dahulu.");
      return;
    }
    setSending(true);
    const result = await sendEmailVerification(captchaToken ?? undefined);
    setSending(false);
    if (captchaRequired) resetCaptcha();
    if (!result.ok) {
      setError(result.error ?? "Kode verifikasi gagal dikirim.");
      return;
    }
    setSent(true);
    setCooldown(60);
    toast.success(result.message ?? "Kode verifikasi telah dikirim.");
  };

  const handleVerify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (verifying) return;
    setError(null);
    if (code.length < 6) {
      setError("Masukkan kode OTP yang lengkap.");
      return;
    }
    setVerifying(true);
    const result = await verifyEmailOtp(code);
    setVerifying(false);
    if (!result.ok) {
      setError(result.error ?? "Kode verifikasi tidak valid.");
      return;
    }
    toast.success(result.message ?? "Email berhasil diverifikasi.");
    router.replace(nextPath ?? "/dashboard");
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
      description="Masukkan kode OTP yang kami kirim ke email kamu."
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
              {sent
                ? "Kode OTP sudah dikirim"
                : captchaRequired
                  ? "Verifikasi keamanan diperlukan"
                  : "Mengirim kode OTP"}
            </p>
            <p className="break-words text-xs leading-relaxed text-muted-foreground">
              Kode verifikasi dikirim ke <span className="font-medium text-ink">{session.email}</span>. Masukkan kode
              tersebut di bawah untuk mengaktifkan akun.
            </p>
          </div>
        </div>

        <form onSubmit={(event) => void handleVerify(event)} className="space-y-3" noValidate>
          <Field label="Kode OTP" htmlFor="verify-otp" hint="Kode berlaku beberapa menit.">
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                <KeyRound className="size-4" aria-hidden="true" />
              </span>
              <Input
                id="verify-otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={10}
                placeholder="000000"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 10))}
                className="tabular h-12 rounded-xl border-line bg-surface-2 pl-10 text-center text-lg font-semibold tracking-[0.25em] text-ink placeholder:tracking-[0.25em] placeholder:text-muted-foreground/40"
              />
            </div>
          </Field>

          {error ? <InlineError message={error} /> : null}

          <Button
            type="submit"
            className="h-11 w-full rounded-xl text-sm font-semibold"
            disabled={verifying || code.length < 6}
          >
            {verifying ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Memverifikasi...
              </>
            ) : (
              "Verifikasi email"
            )}
          </Button>
        </form>

        <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-2/60 p-3">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
          </span>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Tidak menemukan email? Periksa folder spam/promosi, lalu kirim ulang kode OTP.
          </p>
        </div>

        {captchaRequired ? <HCaptchaWidget key={captchaKey} onToken={setCaptchaToken} /> : null}

        <Button
          type="button"
          variant="outline"
          className="h-11 w-full rounded-xl border-line text-sm font-medium"
          disabled={sending || cooldown > 0 || (captchaRequired && !captchaToken)}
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
              {cooldown > 0
                ? `Kirim ulang kode dalam ${cooldown}s`
                : captchaRequired && !sent
                  ? "Kirim kode OTP"
                  : "Kirim ulang kode OTP"}
            </>
          )}
        </Button>
      </div>
    </AuthShell>
  );
}
