"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  CircleCheck,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { AuthShell, LocalModeNote } from "@/components/auth-shell";
import { GoogleAuthButton } from "@/components/google-auth-button";
import { HCaptchaWidget } from "@/components/hcaptcha-widget";
import { PhoneInput } from "@/components/phone-input";
import { Field } from "@/components/controls";
import { InlineError } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { needsEmailVerification, safeNextPath } from "@/lib/supabase/auth";
import { isHcaptchaEnabled } from "@/lib/hcaptcha";
import { GOOGLE_AUTH_ENABLED } from "@/lib/auth-flags";
import { passwordIssue } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

function passwordStrength(password: string): { score: number; label: string; tone: string } {
  if (!password) return { score: 0, label: "", tone: "" };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Za-z]/.test(password) && /[0-9]/.test(password)) score += 1;
  if (password.length >= 12 || /[^A-Za-z0-9]/.test(password)) score += 1;
  if (score <= 1) return { score: 1, label: "Lemah", tone: "bg-danger" };
  if (score === 2) return { score: 2, label: "Cukup", tone: "bg-warning" };
  return { score: 3, label: "Kuat", tone: "bg-primary" };
}

const inputWrapClass =
  "relative flex items-center rounded-xl border border-line bg-surface-2 transition-colors focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/25";
const inputClass =
  "h-11 w-full rounded-xl border-0 bg-transparent text-sm text-ink outline-none placeholder:text-muted-foreground/65 focus-visible:ring-0";

export default function RegisterPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { register, loginWithGoogle, loginWithGoogleIdToken, resendVerification, session, authReady, ready, authMode, store, storeError, reloadStore } = useStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [nextPath, setNextPath] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const captchaRequired = isSupabaseConfigured() && isHcaptchaEnabled();
  const nextSuffix = nextPath ? `?next=${encodeURIComponent(nextPath)}` : "";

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
    if (session && ready) {
      if (!store.profile.onboarding_completed) {
        router.replace(`/onboarding${nextSuffix}`);
      } else if (needsEmailVerification(authMode, store.profile.email_verified_at)) {
        router.replace(`/verify-email${nextSuffix}`);
      } else {
        router.replace(nextPath ?? "/dashboard");
      }
    }
  }, [
    authReady,
    ready,
    authMode,
    session,
    store.profile.onboarding_completed,
    store.profile.email_verified_at,
    nextPath,
    nextSuffix,
    router,
  ]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    setError(null);
    if (!name.trim()) {
      setError("Nama wajib diisi.");
      return;
    }
    if (!phone.trim()) {
      setError("Nomor telepon wajib diisi.");
      return;
    }
    const issue = passwordIssue(password);
    if (issue) {
      setError(issue);
      return;
    }
    if (password !== confirm) {
      setError("Konfirmasi kata sandi tidak sama.");
      return;
    }
    if (captchaRequired && !captchaToken) {
      setError("Selesaikan verifikasi keamanan terlebih dahulu.");
      return;
    }
    setLoading(true);
    const result = await register(name, email, password, phone, captchaToken ?? undefined);
    setLoading(false);
    if (!result.ok) {
      setError(result.error ?? "Pendaftaran gagal.");
      if (captchaRequired) resetCaptcha();
      return;
    }
    if (captchaRequired) resetCaptcha();
    if (result.pending) {
      setPendingMessage(result.message ?? "Cek kotak masuk email Anda untuk mengonfirmasi akun.");
      return;
    }
    toast.success(authMode === "supabase" ? "Akun dibuat. Lanjut ke onboarding." : "Akun lokal dibuat. Lanjut ke onboarding.");
    if (authMode !== "supabase") router.replace(`/onboarding${nextSuffix}`);
  };

  const handleGoogle = async () => {
    if (googleLoading) return;
    setError(null);
    setGoogleLoading(true);
    const result = await loginWithGoogle(`/onboarding${nextSuffix}`);
    if (!result.ok) {
      setError(result.error ?? "Gagal mendaftar dengan Google.");
      setGoogleLoading(false);
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    if (googleLoading) return;
    setError(null);
    setGoogleLoading(true);
    const result = await loginWithGoogleIdToken(credential, captchaToken ?? undefined);
    if (!result.ok) {
      setError(result.error ?? "Gagal mendaftar dengan Google.");
      if (captchaRequired) resetCaptcha();
      setGoogleLoading(false);
    }
  };

  const handleResend = async () => {
    if (resending) return;
    if (captchaRequired && !captchaToken) {
      toast.error("Selesaikan verifikasi keamanan terlebih dahulu.");
      return;
    }
    setResending(true);
    const result = await resendVerification(email, captchaToken ?? undefined);
    setResending(false);
    if (captchaRequired) resetCaptcha();
    if (!result.ok) {
      toast.error(result.error ?? "Email verifikasi gagal dikirim ulang.");
      return;
    }
    toast.success(result.message ?? "Email verifikasi telah dikirim ulang.");
  };

  const strength = passwordStrength(password);

  return (
    <AuthShell
      title={t("Buat akun")}
      description={t("Satu akun untuk mencatat, memantau, dan merencanakan keuanganmu.")}
      footer={
        <>
          Sudah punya akun?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Masuk
          </Link>
        </>
      }
    >
      <LocalModeNote />

      {session && !ready && storeError ? (
        <div className="space-y-2">
          <InlineError message={storeError} />
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full rounded-xl border-line"
            onClick={() => void reloadStore()}
          >
            Muat ulang data
          </Button>
        </div>
      ) : null}

      {pendingMessage ? (
        <div className="space-y-4 rounded-3xl border border-line/80 bg-surface/70 p-5 shadow-[0_24px_60px_-32px_rgba(0,0,0,0.8)] backdrop-blur sm:p-6">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <CircleCheck className="size-6" aria-hidden="true" />
          </span>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">{t("Cek email Anda")}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{pendingMessage}</p>
          </div>
          <p className="rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
            Tidak menemukan email? Periksa folder spam atau kirim ulang tautan verifikasi di bawah ini.
          </p>
          {captchaRequired ? <HCaptchaWidget key={captchaKey} onToken={setCaptchaToken} /> : null}
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full rounded-xl border-line"
            disabled={resending || !email.trim()}
            onClick={() => void handleResend()}
          >
            {resending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            {resending ? "Mengirim ulang..." : "Kirim ulang email verifikasi"}
          </Button>
          <Link
            href={`/login${nextSuffix}`}
            className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            Ke halaman masuk
          </Link>
        </div>
      ) : (
        <div className="space-y-5 rounded-3xl border border-line/80 bg-surface/70 p-4 shadow-[0_24px_60px_-32px_rgba(0,0,0,0.8)] backdrop-blur sm:p-6">
          <div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/[0.07] px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span>{t("Dilindungi verifikasi email. Nomor telepon wajib diisi.")}</span>
          </div>

          {isSupabaseConfigured() && GOOGLE_AUTH_ENABLED ? (
            <>
              <GoogleAuthButton
                label={t("Daftar dengan Google")}
                loading={googleLoading}
                onClick={() => void handleGoogle()}
                onCredential={handleGoogleCredential}
              />
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-line" aria-hidden="true" />
                <span>atau daftar dengan email</span>
                <span className="h-px flex-1 bg-line" aria-hidden="true" />
              </div>
            </>
          ) : null}

          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4 sm:space-y-5" noValidate>
            <Field label={t("Nama")} htmlFor="register-name">
              <div className={inputWrapClass}>
                <User className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="register-name"
                  autoComplete="name"
                  placeholder={t("Nama kamu")}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  style={{ paddingLeft: "2.5rem", paddingRight: "0.75rem" }}
                  className={inputClass}
                />
              </div>
            </Field>

            <Field label={t("Email")} htmlFor="register-email">
              <div className={inputWrapClass}>
                <Mail className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="register-email"
                  type="email"
                  autoComplete="email"
                  placeholder={t("nama@email.com")}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  style={{ paddingLeft: "2.5rem", paddingRight: "0.75rem" }}
                  className={inputClass}
                />
              </div>
            </Field>

            <Field label={t("Nomor telepon")} htmlFor="register-phone" hint={t("Pilih kode negara, angka otomatis diformat.")}>
              <PhoneInput
                id="register-phone"
                value={phone}
                onChange={setPhone}
                defaultCurrency="IDR"
                autoComplete="tel"
              />
            </Field>

            <div className="space-y-4">
              <Field label={t("Kata sandi")} htmlFor="register-password">
                <div className={inputWrapClass}>
                  <Lock className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="register-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder={t("Minimal 8 karakter")}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    style={{ paddingLeft: "2.5rem", paddingRight: "2.5rem" }}
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    className="absolute right-2.5 flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                  </button>
                </div>
              </Field>
              <Field label={t("Ulangi kata sandi")} htmlFor="register-confirm">
                <div className={inputWrapClass}>
                  <Lock className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="register-confirm"
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder={t("Ketik ulang")}
                    value={confirm}
                    onChange={(event) => setConfirm(event.target.value)}
                    style={{ paddingLeft: "2.5rem", paddingRight: "2.5rem" }}
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    aria-label={showConfirm ? "Sembunyikan konfirmasi kata sandi" : "Tampilkan konfirmasi kata sandi"}
                    className="absolute right-2.5 flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface hover:text-ink"
                  >
                    {showConfirm ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                  </button>
                </div>
              </Field>
            </div>

            {password ? (
              <div className="space-y-1.5" aria-live="polite">
                <div className="flex gap-1.5">
                  {[1, 2, 3].map((step) => (
                    <span
                      key={step}
                      className={cn(
                        "h-1.5 flex-1 rounded-full transition-colors",
                        step <= strength.score ? strength.tone : "bg-surface-2",
                      )}
                    />
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("Kekuatan kata sandi:")} <span className="font-medium text-ink">{t(strength.label)}</span>
                </p>
              </div>
            ) : null}

            {captchaRequired ? (
              <HCaptchaWidget key={captchaKey} onToken={setCaptchaToken} />
            ) : null}

            {error ? <InlineError message={error} /> : null}

            <Button type="submit" className="h-11 w-full rounded-xl text-sm font-semibold" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  {t("Membuat akun...")}
                </>
              ) : (
                "Daftar"
              )}
            </Button>
          </form>
        </div>
      )}
    </AuthShell>
  );
}
