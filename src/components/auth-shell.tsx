import Link from "next/link";
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="grid min-h-screen bg-bg text-ink lg:grid-cols-[1fr_1.05fr]">
      <aside className="hidden p-5 lg:flex">
        <div className="hero-panel flex w-full flex-col justify-between p-10">
          <Link href="/" className="flex items-center gap-2.5" aria-label="PantauDuit, beranda">
            <LogoMark className="size-9" />
            <span className="text-lg font-extrabold tracking-tight">
              Pantau<span className="text-primary">Duit</span>
            </span>
          </Link>
          <div className="space-y-5">
            <span className="section-eyebrow">Keuangan pribadi</span>
            <p className="max-w-md text-4xl font-extrabold leading-[1.08] tracking-tight">
              Catat, pantau,
              <br />
              <span className="text-primary">rencanakan.</span>
            </p>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              {[
                "Dompet, aset, dan saham dalam satu angka.",
                "Anggaran dan target dengan proyeksi.",
                "Laporan PDF, Excel, dan struk.",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                    <Check className="size-3" aria-hidden="true" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-muted-foreground">Catatan rapi, keputusan lebih tenang.</p>
        </div>
      </aside>
      <div className="flex flex-col justify-center px-4 py-10 sm:px-8">
        <div className="mx-auto w-full max-w-sm">
          <Link href="/" className="mb-8 flex items-center gap-2.5 lg:hidden" aria-label="PantauDuit, beranda">
            <LogoMark className="size-9" />
            <span className="text-lg font-extrabold tracking-tight">
              Pantau<span className="text-primary">Duit</span>
            </span>
          </Link>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
            {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
          </div>
          <div className="mt-6 space-y-4">{children}</div>
          {footer ? <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div> : null}
          <Link
            href="/"
            className="mt-8 inline-flex text-xs text-muted-foreground transition-colors hover:text-ink"
          >
            Kembali ke beranda
          </Link>
        </div>
      </div>
    </div>
  );
}

export function LocalModeNote() {
  if (isSupabaseConfigured()) return null;
  return (
    <p className="rounded-xl border border-line bg-surface px-3 py-2 text-xs text-muted-foreground">
      Mode lokal. Data tersimpan di browser ini.
    </p>
  );
}
