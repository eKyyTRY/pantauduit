"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { CircleCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AuthShell, LocalModeNote } from "@/components/auth-shell";
import { Field } from "@/components/controls";
import { InlineError } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { authCallbackUrl, mapAuthError } from "@/lib/supabase/auth";

export default function RegisterPage() {
  const router = useRouter();
  const { register, session, authReady, authMode, store } = useStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!authReady) return;
    if (session) {
      router.replace(store.profile.onboarding_completed ? "/dashboard" : "/onboarding");
    }
  }, [authReady, session, store.profile.onboarding_completed, router]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    setError(null);
    setNotice(null);
    if (password !== confirm) {
      setError("Konfirmasi kata sandi tidak sama.");
      return;
    }
    setLoading(true);
    const result = await register(name, email, password);
    setLoading(false);
    if (!result.ok) {
      setError(result.error ?? "Pendaftaran gagal.");
      return;
    }
    if (result.pending) {
      setPendingMessage(result.message ?? "Cek kotak masuk email Anda untuk mengonfirmasi akun.");
      return;
    }
    toast.success(authMode === "supabase" ? "Akun dibuat. Lanjut ke onboarding." : "Akun lokal dibuat. Lanjut ke onboarding.");
    router.replace("/onboarding");
  };

  const handleGoogle = async () => {
    setNotice(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setNotice("Pendaftaran dengan Google memerlukan konfigurasi Supabase.");
      return;
    }
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: authCallbackUrl("/onboarding") },
    });
    if (oauthError) setNotice(mapAuthError(oauthError));
  };

  return (
    <AuthShell
      title="Buat akun CatatDuit"
      description="Mulai dari nol atau pilih data contoh pada langkah onboarding."
      footer={
        <>
          Sudah punya akun?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Masuk
          </Link>
        </>
      }
    >
      <LocalModeNote />

      {pendingMessage ? (
        <div className="space-y-4">
          <p className="flex items-start gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3 py-3 text-sm text-ink">
            <CircleCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            {pendingMessage}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Setelah email dikonfirmasi, masuk untuk melanjutkan ke onboarding.
          </p>
          <Link
            href="/login"
            className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            Ke halaman masuk
          </Link>
        </div>
      ) : (
        <>
          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
            <Field label="Nama" htmlFor="register-name">
              <Input
                id="register-name"
                autoComplete="name"
                placeholder="Nama panggilan atau nama lengkap"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field label="Email" htmlFor="register-email">
              <Input
                id="register-email"
                type="email"
                autoComplete="email"
                placeholder="nama@email.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Kata sandi" htmlFor="register-password">
                <Input
                  id="register-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Minimal 8 karakter"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
              <Field label="Ulangi kata sandi" htmlFor="register-confirm">
                <Input
                  id="register-confirm"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Ketik ulang"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
            </div>

            {error ? <InlineError message={error} /> : null}
            {notice ? (
              <p role="status" className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2.5 text-xs leading-relaxed text-warning">
                {notice}
              </p>
            ) : null}

            <Button type="submit" className="h-11 w-full rounded-xl text-sm font-semibold" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Membuat akun...
                </>
              ) : (
                "Daftar"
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
                Daftar dengan Google
              </Button>
            </>
          ) : null}
        </>
      )}
    </AuthShell>
  );
}
