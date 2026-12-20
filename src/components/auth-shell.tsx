import Link from "next/link";
import type { ReactNode } from "react";
import { Wallet } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-10 text-ink">
      <Link href="/" className="mb-6 flex items-center gap-2.5" aria-label="CatatDuit, beranda">
        <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Wallet className="size-5" aria-hidden="true" />
        </span>
        <span className="text-xl font-bold tracking-tight">CatatDuit</span>
      </Link>
      <div className="card-panel w-full max-w-md space-y-5 p-6">
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>
        {children}
      </div>
      {footer ? <div className="mt-5 text-center text-sm text-muted-foreground">{footer}</div> : null}
      <Link href="/" className="mt-6 text-xs text-muted-foreground transition-colors hover:text-ink">
        Kembali ke beranda
      </Link>
    </div>
  );
}

export function LocalModeNote() {
  if (isSupabaseConfigured()) return null;
  return (
    <p className="rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
      Mode lokal aktif: sesi dan data tersimpan di browser ini. Hubungkan Supabase untuk autentikasi produksi.
    </p>
  );
}
