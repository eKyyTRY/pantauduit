"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AuthShell, LocalModeNote } from "@/components/auth-shell";
import { Field } from "@/components/controls";
import { InlineError } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";
import { useI18n } from "@/lib/i18n";

export default function ResetPasswordPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { resetPassword, logout, authMode } = useStore();
  const [accountEmail, setAccountEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (authMode !== "local") return;
    const prefill = new URLSearchParams(window.location.search).get("email");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (prefill) setAccountEmail(prefill);
  }, [authMode]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    setError(null);
    if (password !== confirm) {
      setError("Konfirmasi kata sandi tidak sama.");
      return;
    }
    setLoading(true);
    const result = await resetPassword(password, undefined, accountEmail);
    if (!result.ok) {
      setLoading(false);
      setError(result.error ?? "Kata sandi gagal diperbarui.");
      return;
    }
    await logout();
    setLoading(false);
    toast.success(result.message ?? "Kata sandi berhasil diperbarui.");
    router.push("/login");
  };

  return (
    <AuthShell
      title={t("Atur ulang kata sandi")}
      description={t("Minimal 8 karakter, huruf dan angka.")}
      footer={
        <>
          Sudah ingat?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Masuk
          </Link>
        </>
      }
    >
      <LocalModeNote />
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
        {authMode === "local" ? (
          <Field label={t("Email akun")} htmlFor="reset-email">
            <Input
              id="reset-email"
              type="email"
              autoComplete="email"
              placeholder={t("Email yang terdaftar di perangkat ini")}
              value={accountEmail}
              onChange={(event) => setAccountEmail(event.target.value)}
              className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
        ) : null}
        <Field label={t("Kata sandi baru")} htmlFor="reset-password">
          <Input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            placeholder={t("Minimal 8 karakter")}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
          />
        </Field>
        <Field label={t("Ulangi kata sandi baru")} htmlFor="reset-confirm">
          <Input
            id="reset-confirm"
            type="password"
            autoComplete="new-password"
            placeholder={t("Ketik ulang")}
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
          />
        </Field>
        {error ? <InlineError message={error} /> : null}
        <Button type="submit" className="h-11 w-full rounded-xl text-sm font-semibold" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Menyimpan...
            </>
          ) : (
            "Simpan kata sandi"
          )}
        </Button>
      </form>
    </AuthShell>
  );
}
