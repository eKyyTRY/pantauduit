"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AuthShell, LocalModeNote } from "@/components/auth-shell";
import { Field } from "@/components/controls";
import { InlineError } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { authCallbackUrl, mapAuthError, safeNextPath } from "@/lib/supabase/auth";

export default function LoginPage() {
  const router = useRouter();
  const { login, loginDemo, session, authReady, authMode, store } = useStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const demoStarted = useRef(false);

  useEffect(() => {
    if (!authReady) return;
    if (session) {
      const params = new URLSearchParams(window.location.search);
      const next = safeNextPath(params.get("next"));
      router.replace(next ?? (store.profile.onboarding_completed ? "/dashboard" : "/onboarding"));
      return;
    }
    if (authMode !== "local" || demoStarted.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") === "1") {
      demoStarted.current = true;
      loginDemo();
      toast.success("Masuk dengan akun demo.");
      router.replace("/dashboard");
    }
  }, [authReady, authMode, session, store.profile.onboarding_completed, loginDemo, router]);

  const nextDestination = () => {
    const params = new URLSearchParams(window.location.search);
    const next = safeNextPath(params.get("next"));
    if (next) return next;
    return store.profile.onboarding_completed ? "/dashboard" : "/onboarding";
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    setError(null);
    setNotice(null);
    setLoading(true);
    const result = await login(email, password);
    setLoading(false);
    if (!result.ok) {
      setError(result.error ?? "Gagal masuk.");
      return;
    }
    toast.success("Berhasil masuk.");
    router.replace(nextDestination());
  };

  const handleDemo = () => {
    loginDemo();
    toast.success("Masuk dengan akun demo.");
    router.replace("/dashboard");
  };

  const handleGoogle = async () => {
    setNotice(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setNotice("Masuk dengan Google memerlukan konfigurasi Supabase.");
      return;
    }
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: authCallbackUrl(nextDestination()) },
    });
    if (oauthError) setNotice(mapAuthError(oauthError));
  };

  return (
    <AuthShell
      title="Masuk ke CatatDuit"
      description="Lanjutkan pencatatan keuangan dan pantau portofolio Anda."
      footer={
        <>
          Belum punya akun?{" "}
          <Link href="/register" className="font-medium text-primary hover:underline">
            Daftar gratis
          </Link>
        </>
      }
    >
      <LocalModeNote />

      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
        <Field label="Email" htmlFor="login-email">
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="nama@email.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
          />
        </Field>
        <Field label="Kata sandi" htmlFor="login-password">
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder="Minimal 8 karakter"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
          />
        </Field>

        {error ? <InlineError message={error} /> : null}
        {notice ? (
          <p role="status" className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2.5 text-xs leading-relaxed text-warning">
            {notice}
          </p>
        ) : null}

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

      {authMode === "supabase" ? (
        <>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-line" />
            atau
            <span className="h-px flex-1 bg-line" />
          </div>
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full rounded-xl border-line bg-surface-2"
            onClick={() => void handleGoogle()}
          >
            Lanjut dengan Google
          </Button>
        </>
      ) : (
        <div className="space-y-2">
          <Button type="button" variant="secondary" className="h-11 w-full rounded-xl" onClick={handleDemo}>
            Masuk dengan akun demo (Raka)
          </Button>
        </div>
      )}
    </AuthShell>
  );
}
