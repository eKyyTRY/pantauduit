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
    <div className="grid min-h-dvh overflow-x-hidden bg-bg text-ink lg:h-dvh lg:min-h-0 lg:grid-cols-[1fr_1.05fr] lg:overflow-hidden">
      <aside className="hidden min-h-0 p-5 lg:flex">
        <div className="hero-panel flex w-full flex-col justify-between overflow-y-auto p-10">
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
      <div className="flex min-h-0 flex-col px-4 py-6 sm:px-8 sm:py-10 lg:overflow-y-auto lg:py-8">
        <div className="mx-auto my-auto w-full max-w-md">
          <Link href="/" className="mb-6 flex items-center gap-2.5 sm:mb-8 lg:hidden" aria-label="PantauDuit, beranda">
            <LogoMark className="size-9" />
            <span className="text-lg font-extrabold tracking-tight">
              Pantau<span className="text-primary">Duit</span>
            </span>
          </Link>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
            {description ? <p className="text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
          </div>
          <div className="mt-5 space-y-4 sm:mt-6">{children}</div>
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
