"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { AuthShell, LocalModeNote } from "@/components/auth-shell";
import { GoogleAuthButton } from "@/components/google-auth-button";
import { HCaptchaWidget } from "@/components/hcaptcha-widget";
import { Field } from "@/components/controls";
import { InlineError } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { needsEmailVerification, safeNextPath } from "@/lib/supabase/auth";
import { isHcaptchaEnabled } from "@/lib/hcaptcha";
import { GOOGLE_AUTH_ENABLED, REGISTRATION_ENABLED } from "@/lib/auth-flags";
import { useI18n } from "@/lib/i18n";

export default function LoginPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { login, loginWithGoogle, loginWithGoogleIdToken, session, authReady, ready, authMode, store, storeError, reloadStore } = useStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [nextPath, setNextPath] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const captchaRequired = isSupabaseConfigured() && isHcaptchaEnabled();

  const resetCaptcha = () => {
    setCaptchaToken(null);
    setCaptchaKey((value) => value + 1);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("next")) return;
    const valid = safeNextPath(params.get("next"));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNextPath(valid);
    if (valid) return;
    params.delete("next");
    const query = params.toString();
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
    );
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!session) return;
    if (!ready) return;
    const params = new URLSearchParams(window.location.search);
    const next = safeNextPath(params.get("next"));
    const suffix = next ? `?next=${encodeURIComponent(next)}` : "";
    if (!store.profile.onboarding_completed) {
      router.replace(`/onboarding${suffix}`);
      return;
    }
    if (needsEmailVerification(authMode, store.profile.email_verified_at)) {
      router.replace(`/verify-email${suffix}`);
      return;
    }
    router.replace(next ?? "/dashboard");
  }, [authReady, ready, authMode, session, store.profile.email_verified_at, store.profile.onboarding_completed, router]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    setError(null);
    if (captchaRequired && !captchaToken) {
      setError("Selesaikan verifikasi keamanan terlebih dahulu.");
      return;
    }
    setLoading(true);
    const result = await login(email, password, captchaToken ?? undefined);
    setLoading(false);
    if (!result.ok) {
      setError(result.error ?? "Gagal masuk.");
      if (captchaRequired) resetCaptcha();
      return;
    }
  };

  const handleGoogle = async () => {
    if (googleLoading) return;
    setError(null);
    setGoogleLoading(true);
    const params = new URLSearchParams(window.location.search);
    const next = safeNextPath(params.get("next")) ?? "/dashboard";
    const result = await loginWithGoogle(next);
    if (!result.ok) {
      setError(result.error ?? "Gagal masuk dengan Google.");
      setGoogleLoading(false);
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    if (googleLoading) return;
    setError(null);
    setGoogleLoading(true);
    const result = await loginWithGoogleIdToken(credential, captchaToken ?? undefined);
    if (!result.ok) {
      setError(result.error ?? "Gagal masuk dengan Google.");
      if (captchaRequired) resetCaptcha();
      setGoogleLoading(false);
    }
  };

  return (
    <AuthShell
      title={t("Masuk")}
      footer={
        REGISTRATION_ENABLED ? (
          <>
            Belum punya akun?{" "}
            <Link
              href={nextPath ? `/register?next=${encodeURIComponent(nextPath)}` : "/register"}
              className="font-semibold text-primary hover:underline"
            >
              Daftar
            </Link>
          </>
        ) : undefined
      }
    >
      <LocalModeNote />

      {isSupabaseConfigured() && GOOGLE_AUTH_ENABLED ? (
        <>
          <GoogleAuthButton
            label={t("Lanjut dengan Google")}
            loading={googleLoading}
            onClick={() => void handleGoogle()}
            onCredential={handleGoogleCredential}
          />
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-line" aria-hidden="true" />
            <span>atau masuk dengan email</span>
            <span className="h-px flex-1 bg-line" aria-hidden="true" />
          </div>
        </>
      ) : null}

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

      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
        <Field label={t("Email")} htmlFor="login-email">
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder={t("nama@email.com")}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
          />
        </Field>
        <Field label={t("Kata sandi")} htmlFor="login-password">
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder={t("Minimal 8 karakter")}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
          />
        </Field>

        {captchaRequired ? (
          <HCaptchaWidget key={captchaKey} onToken={setCaptchaToken} />
        ) : null}

        {error ? <InlineError message={error} /> : null}

        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-xs font-medium text-muted-foreground hover:text-ink">
            Lupa kata sandi?
          </Link>
        </div>

        <Button type="submit" className="h-11 w-full rounded-xl text-sm font-semibold" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Memproses...
            </>
          ) : (
            "Masuk"
          )}
        </Button>
      </form>

    </AuthShell>
  );
}
