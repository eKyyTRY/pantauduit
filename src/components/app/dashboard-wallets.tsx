"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import { Money } from "@/components/money";
import { DynamicIcon } from "@/components/icons";
import { WalletDialog } from "@/components/app/wallet-dialog";
import { WALLET_TYPE_LABELS } from "@/lib/validation";
import type { Wallet } from "@/lib/types";

const WALLET_TONES = [
  "var(--chart-2)",
  "var(--chart-4)",
  "var(--chart-3)",
  "var(--chart-1)",
  "var(--chart-6)",
  "var(--chart-5)",
  "var(--chart-7)",
  "var(--chart-8)",
];

export function DashboardWallets({
  wallets,
  totalBalance,
}: {
  wallets: Wallet[];
  totalBalance: number;
}) {
  const [open, setOpen] = useState(true);
  const [addOpen, setAddOpen] = useState(false);

  return (
    <section aria-labelledby="dashboard-wallets-title" className="card-panel min-w-0 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 space-y-1">
          <p className="section-eyebrow">Saldo dompet</p>
          <h2 id="dashboard-wallets-title" className="text-lg font-bold tracking-tight text-ink sm:text-xl">
            Kantong Anda
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-1 text-right">
            <p className="text-xs text-muted-foreground">Total saldo</p>
            <p className="tabular text-base font-bold leading-tight text-ink sm:text-lg">
              <Money value={totalBalance} />
            </p>
          </div>
          <Link
            href="/wallets"
            className="inline-flex h-9 items-center rounded-full border border-line bg-surface-2 px-3.5 text-xs font-semibold text-ink transition-colors hover:border-primary/50 hover:text-primary"
          >
            Kelola
          </Link>
          <button
            type="button"
            className="flex size-9 items-center justify-center rounded-full border border-line bg-surface-2 text-muted-foreground transition-colors hover:border-primary/40 hover:text-ink"
            aria-expanded={open}
            aria-controls="dashboard-wallets-grid"
            aria-label={open ? "Sembunyikan dompet" : "Tampilkan dompet"}
            onClick={() => setOpen((current) => !current)}
          >
            {open ? (
              <ChevronUp className="size-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {open ? (
        <div id="dashboard-wallets-grid" className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {wallets.map((wallet, index) => {
            const tone = WALLET_TONES[index % WALLET_TONES.length];
            const style = {
              "--tone": tone,
              background:
                "linear-gradient(135deg, color-mix(in srgb, var(--tone) 62%, #060d14) 0%, color-mix(in srgb, var(--tone) 30%, #0f1822) 55%, color-mix(in srgb, var(--tone) 16%, #121c27) 100%)",
              borderColor: "color-mix(in srgb, var(--tone) 52%, var(--line))",
              boxShadow:
                "inset 0 1px 0 rgba(255,255,255,0.09), 0 18px 32px -24px color-mix(in srgb, var(--tone) 70%, transparent)",
            } as CSSProperties;
            return (
              <Link
                key={wallet.id}
                href={`/wallets/${wallet.id}`}
                className="group relative flex min-h-[124px] min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-4 transition-[filter,transform] hover:-translate-y-0.5 hover:brightness-110"
                style={style}
              >
                <span
                  className="pointer-events-none absolute -right-8 -top-12 size-36 rounded-full"
                  style={{ background: "color-mix(in srgb, var(--tone) 34%, transparent)" }}
                  aria-hidden="true"
                />
                <span
                  className="pointer-events-none absolute -bottom-16 -left-10 size-32 rounded-full"
                  style={{ background: "color-mix(in srgb, var(--tone) 22%, transparent)" }}
                  aria-hidden="true"
                />
                <div className="relative flex items-start justify-between gap-2">
                  <span
                    className="flex size-10 items-center justify-center rounded-xl border border-white/15 shadow-[0_8px_18px_-10px_rgba(0,0,0,0.7)]"
                    style={{
                      background:
                        "linear-gradient(135deg, color-mix(in srgb, var(--tone) 92%, white) 0%, var(--tone) 100%)",
                      color: "#071019",
                    }}
                  >
                    <DynamicIcon name={wallet.icon} className="size-[18px]" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-white/15 bg-bg/45 px-2.5 py-0.5 text-xs font-medium text-ink/90 backdrop-blur-sm">
                    {WALLET_TYPE_LABELS[wallet.type]}
                  </span>
                </div>
                <div className="relative mt-4 min-w-0">
                  <p className="truncate text-sm font-semibold text-ink/85">{wallet.name}</p>
                  <p className="tabular mt-0.5 truncate text-lg font-bold tracking-tight text-ink">
                    <Money value={wallet.current_balance} />
                  </p>
                </div>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="flex min-h-[124px] items-center justify-center gap-2 rounded-2xl border border-dashed border-primary/35 bg-primary/5 px-3 py-4 text-xs font-semibold text-primary transition-colors hover:border-primary/60 hover:bg-primary/10"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-primary/15">
              <Plus className="size-4" aria-hidden="true" />
            </span>
            Tambah dompet
          </button>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="mx-auto mt-3 flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink"
        aria-expanded={open}
        aria-controls="dashboard-wallets-grid"
      >
        {open ? "Tutup" : "Lihat semua"}
        {open ? (
          <ChevronUp className="size-4" aria-hidden="true" />
        ) : (
          <ChevronDown className="size-4" aria-hidden="true" />
        )}
      </button>

      {addOpen ? <WalletDialog editing={null} onClose={() => setAddOpen(false)} /> : null}
    </section>
  );
}
