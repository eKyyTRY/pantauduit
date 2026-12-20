"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { CircleCheck, Loader2 } from "lucide-react";
import { AuthShell, LocalModeNote } from "@/components/auth-shell";
import { Field } from "@/components/controls";
import { InlineError } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";

export default function ForgotPasswordPage() {
  const { requestPasswordReset, authMode } = useStore();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    setError(null);
    setSuccess(null);
    setLoading(true);
    const result = await requestPasswordReset(email);
    setLoading(false);
    if (!result.ok) {
      setError(result.error ?? "Permintaan gagal diproses.");
      return;
    }
    setSuccess(result.message ?? "Jika email terdaftar, tautan reset kata sandi akan dikirim.");
  };

  return (
    <AuthShell
      title="Lupa kata sandi"
      description="Masukkan email akun Anda untuk menerima tautan reset kata sandi."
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
              <p className="text-xs leading-relaxed text-muted-foreground">
                Di mode lokal, Anda dapat langsung mengatur ulang kata sandi perangkat ini.
              </p>
              <Link
                href="/reset-password"
                className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                Atur ulang kata sandi
              </Link>
            </>
          ) : (
            <p className="text-xs leading-relaxed text-muted-foreground">
              Buka tautan di email Anda untuk membuat kata sandi baru. Tautan hanya berlaku terbatas dan dapat kedaluwarsa
              setelah dipakai.
            </p>
          )}
        </div>
      ) : (
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
          <Field label="Email" htmlFor="forgot-email">
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder="nama@email.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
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
