"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { CircleCheck, Loader2 } from "lucide-react";
import { AuthShell, LocalModeNote } from "@/components/auth-shell";
import { HCaptchaWidget } from "@/components/hcaptcha-widget";
import { Field } from "@/components/controls";
import { InlineError } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { isHcaptchaEnabled } from "@/lib/hcaptcha";
import { useI18n } from "@/lib/i18n";

export default function ForgotPasswordPage() {
  const { t } = useI18n();
  const { requestPasswordReset, authMode } = useStore();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const captchaRequired = isSupabaseConfigured() && isHcaptchaEnabled();

  const resetCaptcha = () => {
    setCaptchaToken(null);
    setCaptchaKey((value) => value + 1);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") === "expired") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError("Tautan reset sudah kedaluwarsa atau pernah dipakai. Minta tautan baru di bawah.");
    }
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    setError(null);
    setSuccess(null);
    if (captchaRequired && !captchaToken) {
      setError("Selesaikan verifikasi keamanan terlebih dahulu.");
      return;
    }
    setLoading(true);
    const result = await requestPasswordReset(email, captchaToken ?? undefined);
    setLoading(false);
    if (!result.ok) {
      setError(result.error ?? "Permintaan gagal diproses.");
      if (captchaRequired) resetCaptcha();
      return;
    }
    setSuccess(result.message ?? "Jika email terdaftar, tautan reset kata sandi akan dikirim.");
  };

  return (
    <AuthShell
      title={t("Lupa kata sandi")}
      description={authMode === "local" ? undefined : "Masukkan email akun. Kami kirim tautan verifikasi untuk mengatur ulang kata sandi."}
      footer={
        <>
          Ingat kata sandi?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Kembali ke halaman masuk
          </Link>
        </>
      }
    >
      <LocalModeNote />

      {success ? (
        <div className="space-y-4">
          <p className="flex items-start gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3 py-3 text-sm text-ink">
            <CircleCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            {success}
          </p>
          {authMode === "local" ? (
            <>

              <Link
                href={`/reset-password?email=${encodeURIComponent(email.trim().toLowerCase())}`}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                Atur ulang kata sandi
              </Link>
            </>
          ) : null}
        </div>
      ) : (
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
          <Field label={t("Email")} htmlFor="forgot-email">
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder={t("nama@email.com")}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          {captchaRequired ? (
            <HCaptchaWidget key={captchaKey} onToken={setCaptchaToken} />
          ) : null}
          {error ? <InlineError message={error} /> : null}
          <Button type="submit" className="h-11 w-full rounded-xl text-sm font-semibold" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Mengirim...
              </>
            ) : (
              "Kirim tautan reset"
            )}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
