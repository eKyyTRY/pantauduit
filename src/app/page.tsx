"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  ArrowLeftRight,
  ArrowUpRight,
  BellRing,
  ChartColumn,
  Check,
  CircleCheck,
  EyeOff,
  FileText,
  Gem,
  Lock,
  MessageSquareText,
  ScanLine,
  Send,
  ShieldCheck,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { LogoMark } from "@/components/logo";
import { createDemoStore } from "@/lib/seed";
import {
  getAllGoalProgress,
  getCashflowSeries,
  getCurrentMonthSummary,
  getNetWorthBreakdown,
  getWalletTotal,
} from "@/lib/finance";
import { calculatePortfolio } from "@/lib/portfolio";
import { formatPercent, formatRupiah } from "@/lib/format";

const TELEGRAM_BOT = (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? "PantauDuitku_bot").replace(/^@/, "");

const BENEFITS = [
  "Tahu persis ke mana uangmu pergi setiap bulan.",
  "Temukan pos yang bisa dihemat tanpa bikin tersiksa.",
  "Ambil keputusan belanja dengan angka, bukan perasaan.",
  "Pantau progres target dan anggaran secara nyata.",
  "Lihat kekayaan bersih dompet, aset, dan saham dalam satu angka.",
  "Bangun kebiasaan finansial yang lebih tenang.",
];

const STORY_CARDS = [
  {
    kind: "dashboard",
    icon: Wallet,
    tone: "var(--chart-1)",
    title: "Dashboard",
    text: "Kekayaan bersih, arus kas, dan komposisi aset terbaca dalam sekali lihat.",
  },
  {
    kind: "transactions",
    icon: ArrowLeftRight,
    tone: "var(--chart-2)",
    title: "Transaksi",
    text: "Pemasukan, pengeluaran, transfer, dan scan struk tercatat rapi.",
  },
  {
    kind: "statistics",
    icon: ChartColumn,
    tone: "var(--chart-3)",
    title: "Statistik",
    text: "Tren, kategori terbesar, anggaran, dan kebiasaan belanja makin jelas.",
  },
  {
    kind: "portfolio",
    icon: TrendingUp,
    tone: "var(--chart-4)",
    title: "Aset & saham",
    text: "Emas, aset non-kas, dan portofolio IDX dengan P/L yang transparan.",
  },
] as const;

const TOP_FEATURES = [
  {
    icon: ChartColumn,
    tone: "var(--chart-2)",
    title: "Pantau progres",
    text: "Pemasukan, pengeluaran, dan saving rate terhitung otomatis.",
  },
  {
    icon: Target,
    tone: "var(--chart-1)",
    title: "Target & anggaran",
    text: "Proyeksi tabungan dan peringatan saat anggaran mendekati batas.",
  },
  {
    icon: FileText,
    tone: "var(--chart-4)",
    title: "Laporan siap simpan",
    text: "Unduh PDF, Excel, atau CSV dengan angka yang sama seperti di layar.",
  },
];

const INPUT_METHODS = [
  {
    icon: ArrowLeftRight,
    tone: "var(--chart-1)",
    title: "Catat manual",
    text: "Isi pemasukan, pengeluaran, atau transfer dalam beberapa detik. Kategori dan dompet langsung tersimpan.",
  },
  {
    icon: ScanLine,
    tone: "var(--chart-2)",
    title: "Scan struk",
    text: "Foto struk belanja, biarkan aplikasi membaca total dan itemnya, lalu konfirmasi sebelum dicatat.",
  },
  {
    icon: Send,
    tone: "var(--chart-3)",
    title: "Chat Telegram & AI",
    text: "Tanya ringkasan atau saldo lewat bot Telegram, atau ngobrol dengan AI Assistant soal angka keuanganmu.",
  },
];

const FREE_POINTS = [
  {
    icon: CircleCheck,
    title: "Tanpa biaya bulanan",
    text: "Semua fitur pencatatan, statistik, portofolio, dan laporan terbuka.",
  },
  {
    icon: ShieldCheck,
    title: "Data milikmu",
    text: "Data tersimpan di akunmu dengan proteksi RLS dan bisa dihapus kapan saja.",
  },
  {
    icon: Lock,
    title: "Privasi terkendali",
    text: "Mode privasi menyamarkan semua nominal, termasuk di grafik dan bot Telegram.",
  },
];

const FAQS = [
  {
    question: "Apa itu PantauDuit?",
    answer:
      "PantauDuit adalah platform manajemen keuangan dan investasi pribadi. Catat pemasukan, pengeluaran, dan transfer; pantau dompet, aset, target tabungan, serta portofolio saham IDX dalam satu akun.",
  },
  {
    question: "Bagaimana cara menggunakan PantauDuit?",
    answer:
      "Buat akun, lengkapi profil dan dompet pertama, lalu mulai catat transaksi. Dashboard, statistik, dan laporan akan terisi otomatis dari data yang kamu masukkan.",
  },
  {
    question: "Apa saja yang bisa diinput?",
    answer:
      "Pemasukan, pengeluaran, transfer antar dompet, struk belanja, aset non-kas seperti emas atau properti, transaksi saham IDX, dividen, target tabungan, anggaran, dan pengingat.",
  },
  {
    question: "Apakah data saya aman?",
    answer:
      "Data keuangan disimpan terenkripsi dengan isolasi akses per pengguna. Kredensial sensitif hanya dibaca di server, dan mode privasi menyamarkan nominal di tampilan.",
  },
  {
    question: "Apakah PantauDuit harus langganan bulanan?",
    answer: "Tidak. PantauDuit gratis dipakai tanpa biaya bulanan dan tanpa kartu kredit.",
  },
  {
    question: "Apakah bisa digunakan di perangkat lain?",
    answer:
      "Bisa. Dengan akun cloud, data tersinkron lintas perangkat. Bot Telegram juga bisa membaca ringkasan akun yang sudah tertaut.",
  },
];

function StoryVisual({ kind }: { kind: (typeof STORY_CARDS)[number]["kind"] }) {
  if (kind === "dashboard") {
    return (
      <div className="space-y-2.5 rounded-2xl border border-line bg-bg/50 p-3" aria-hidden="true">
        <p className="text-xs text-muted-foreground">Kekayaan bersih</p>
        <p className="tabular text-base font-bold text-ink">Rp73.592.634</p>
        <div className="flex h-2 overflow-hidden rounded-full">
          <span className="w-[35%] bg-chart-1" />
          <span className="w-[43%] bg-chart-4" />
          <span className="w-[22%] bg-chart-2" />
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-xs">
          {[
            { label: "Dompet", tone: "text-chart-1" },
            { label: "Aset", tone: "text-chart-4" },
            { label: "Saham", tone: "text-chart-2" },
          ].map((item) => (
            <span key={item.label} className={`flex items-center gap-1 ${item.tone}`}>
              <span className="size-1.5 rounded-full bg-current" />
              {item.label}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (kind === "transactions") {
    const rows = [
      { name: "Gaji", meta: "Pemasukan", value: "+Rp8.000.000", tone: "text-primary" },
      { name: "Makan siang", meta: "Makanan & Minuman", value: "-Rp45.000", tone: "text-danger" },
      { name: "Transfer ke RDN", meta: "Transfer", value: "Rp1.000.000", tone: "text-chart-2" },
    ];
    return (
      <div className="space-y-2 rounded-2xl border border-line bg-bg/50 p-3" aria-hidden="true">
        {rows.map((row) => (
          <div key={row.name} className="flex items-center justify-between gap-2 rounded-xl bg-surface-2/50 px-2.5 py-2">
            <span className="min-w-0">
              <span className="block truncate text-xs font-medium text-ink">{row.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{row.meta}</span>
            </span>
            <span className={`tabular shrink-0 text-xs font-semibold ${row.tone}`}>{row.value}</span>
          </div>
        ))}
      </div>
    );
  }

  if (kind === "statistics") {
    const bars = [42, 68, 54, 80, 62, 90];
    return (
      <div className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-line bg-bg/50 p-3" aria-hidden="true">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Pengeluaran 6 bulan</span>
          <span className="tabular font-medium text-primary">-12,4%</span>
        </div>
        <div className="flex h-20 items-end gap-2">
          {bars.map((height, index) => (
            <span
              key={index}
              className={`flex-1 rounded-t-md ${index === bars.length - 1 ? "bg-primary" : "bg-chart-2/60"}`}
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-2xl border border-line bg-bg/50 p-3" aria-hidden="true">
      {[
        { symbol: "BBCA", name: "Bank Central Asia", value: "+Rp1.250.000", up: true },
        { symbol: "TLKM", name: "Telkom Indonesia", value: "-Rp320.000", up: false },
        { symbol: "GOLD", name: "Emas Antam", value: "+Rp840.000", up: true },
      ].map((row) => (
        <div key={row.symbol} className="flex items-center justify-between gap-2 rounded-xl bg-surface-2/50 px-2.5 py-2">
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-ink">{row.symbol}</span>
            <span className="block truncate text-xs text-muted-foreground">{row.name}</span>
          </span>
          <span className={`tabular shrink-0 text-xs font-semibold ${row.up ? "text-primary" : "text-danger"}`}>
            {row.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function LandingPage() {
  const demo = useMemo(() => createDemoStore(), []);
  const netWorth = useMemo(() => getNetWorthBreakdown(demo), [demo]);
  const summary = useMemo(() => getCurrentMonthSummary(demo), [demo]);
  const cashflow = useMemo(() => getCashflowSeries(demo, 6), [demo]);
  const portfolio = useMemo(() => calculatePortfolio(demo), [demo]);
  const goals = useMemo(() => getAllGoalProgress(demo).slice(0, 2), [demo]);
  const walletTotal = useMemo(() => getWalletTotal(demo), [demo]);
  const maxCash = Math.max(...cashflow.map((point) => Math.max(point.income, point.expense)), 1);
  const savingRate = summary.saving_rate === null ? "-" : formatPercent(summary.saving_rate);
  const totalShare = Math.max(netWorth.total, 1);

  return (
    <div className="min-h-screen overflow-x-hidden bg-bg text-ink">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5" aria-label="PantauDuit, beranda">
            <LogoMark className="size-9 drop-shadow-[0_8px_16px_rgba(34,197,139,0.22)]" />
            <span className="text-lg font-extrabold tracking-tight">
              Pantau<span className="text-primary">Duit</span>
            </span>
          </Link>
          <nav aria-label="Navigasi" className="hidden items-center gap-7 text-sm text-muted-foreground md:flex">
            <button type="button" onClick={() => document.getElementById("manfaat")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="transition-colors hover:text-ink">
              Manfaat
            </button>
            <button type="button" onClick={() => document.getElementById("fitur")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="transition-colors hover:text-ink">
              Fitur
            </button>
            <button type="button" onClick={() => document.getElementById("telegram")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="transition-colors hover:text-ink">
              Telegram
            </button>
            <button type="button" onClick={() => document.getElementById("faq")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="transition-colors hover:text-ink">
              FAQ
            </button>
          </nav>
          <div className="flex items-center gap-1.5">
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-full px-3.5 text-sm font-medium text-muted-foreground transition-colors hover:text-ink"
            >
              Masuk
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div
            className="pointer-events-none absolute -left-32 top-0 size-[420px] rounded-full opacity-60 blur-3xl"
            style={{ background: "radial-gradient(circle, color-mix(in srgb, var(--primary) 22%, transparent) 0%, transparent 70%)" }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -right-24 top-24 size-[380px] rounded-full opacity-50 blur-3xl"
            style={{ background: "radial-gradient(circle, color-mix(in srgb, var(--brand-blue) 22%, transparent) 0%, transparent 70%)" }}
            aria-hidden="true"
          />
          <div className="relative mx-auto grid max-w-7xl gap-10 px-4 pb-14 pt-10 sm:px-6 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-12 lg:pb-20 lg:pt-16">
            <div className="min-w-0 space-y-6">
              <span className="pill border-primary/25 bg-primary/10 text-primary">
                <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                Keuangan pribadi dan investasi
              </span>
              <h1 className="text-[2.6rem] font-extrabold leading-[1.02] tracking-[-0.04em] sm:text-6xl lg:text-[4.25rem]">
                Simpel &amp; Sat-Set
                <br />
                dengan <span className="text-primary">PantauDuit!</span>
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                Pantau pengeluaran pribadi dan keluarga langsung dari dashboard. Lebih ringan dari spreadsheet,
                lebih jelas dari sekadar catatan.
              </p>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <Link
                  href="/login"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  Masuk sekarang
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => document.getElementById("fitur")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-primary/30 bg-surface px-6 text-sm font-semibold text-ink transition-colors hover:border-primary/60"
                >
                  Lihat fitur
                </button>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
                {["Gratis, tanpa kartu", "Laporan PDF, Excel, CSV", "Bot Telegram & AI"].map((item) => (
                  <span key={item} className="flex items-center gap-1.5">
                    <Check className="size-3.5 text-primary" aria-hidden="true" />
                    {item}
                  </span>
                ))}
              </div>
            </div>

            <div className="relative min-w-0">
              <div className="hero-panel relative p-4 sm:p-5" aria-label="Pratinjau dashboard PantauDuit">
                <div className="card-panel space-y-3 p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="section-label">Kekayaan bersih</p>
                      <p className="tabular mt-1 text-2xl font-bold tracking-tight sm:text-[1.85rem]">
                        {formatRupiah(netWorth.total)}
                      </p>
                    </div>
                    <span className="rounded-full border border-warning/30 bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning">
                      Ilustrasi
                    </span>
                  </div>

                  <div className="flex h-2 overflow-hidden rounded-full bg-surface-2">
                    <span style={{ width: `${(netWorth.wallets / totalShare) * 100}%` }} className="bg-chart-1" />
                    <span style={{ width: `${(netWorth.assets / totalShare) * 100}%` }} className="bg-chart-4" />
                    <span style={{ width: `${(netWorth.portfolio / totalShare) * 100}%` }} className="bg-chart-2" />
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-line rounded-xl bg-surface-2/60">
                    {[
                      { label: "Dompet", value: netWorth.wallets, tone: "bg-chart-1" },
                      { label: "Aset", value: netWorth.assets, tone: "bg-chart-4" },
                      { label: "Saham", value: netWorth.portfolio, tone: "bg-chart-2" },
                    ].map((item) => (
                      <div key={item.label} className="min-w-0 px-2 py-2.5 sm:px-3">
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <span className={`size-1.5 rounded-full ${item.tone}`} aria-hidden="true" />
                          {item.label}
                        </p>
                        <p className="tabular mt-1 text-xs font-semibold tracking-tight sm:text-sm">
                          {formatRupiah(item.value)}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-line rounded-xl border border-line">
                    {[
                      { label: "Masuk", value: formatRupiah(summary.income), tone: "text-primary" },
                      { label: "Keluar", value: formatRupiah(summary.expense), tone: "text-danger" },
                      { label: "Saving rate", value: savingRate, tone: "text-ink" },
                    ].map((item) => (
                      <div key={item.label} className="min-w-0 px-2 py-2.5 sm:px-3">
                        <p className="text-xs text-muted-foreground">{item.label}</p>
                        <p className={`tabular mt-1 text-xs font-semibold tracking-tight sm:text-sm ${item.tone}`}>
                          {item.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-line p-3">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">Arus kas 6 bulan</span>
                      <span className="flex items-center gap-2.5 text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
                          Masuk
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="size-2 rounded-full bg-danger" aria-hidden="true" />
                          Keluar
                        </span>
                      </span>
                    </div>
                    <div className="flex h-20 items-end gap-1.5 sm:gap-2" aria-hidden="true">
                      {cashflow.map((point) => (
                        <div key={point.key} className="flex flex-1 flex-col items-center gap-1">
                          <div className="flex h-16 w-full items-end justify-center gap-1">
                            <div
                              className="w-1/3 max-w-3 rounded-t bg-primary"
                              style={{ height: `${Math.max(4, (point.income / maxCash) * 100)}%` }}
                            />
                            <div
                              className="w-1/3 max-w-3 rounded-t bg-danger"
                              style={{ height: `${Math.max(4, (point.expense / maxCash) * 100)}%` }}
                            />
                          </div>
                          <span className="whitespace-nowrap text-xs text-muted-foreground">{point.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-xl border border-line p-3">
                      <p className="mb-2 text-xs font-medium text-ink">Saham</p>
                      <ul className="space-y-1.5 text-xs">
                        {portfolio.holdings.slice(0, 3).map((holding) => (
                          <li key={holding.symbol} className="flex items-center justify-between gap-2">
                            <span className="font-medium text-ink">{holding.symbol}</span>
                            <span
                              className={
                                (holding.unrealized_pl ?? 0) >= 0
                                  ? "tabular font-medium text-primary"
                                  : "tabular font-medium text-danger"
                              }
                            >
                              {formatRupiah(holding.unrealized_pl ?? 0, { signed: true })}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-xl border border-line p-3">
                      <p className="mb-2 text-xs font-medium text-ink">Target</p>
                      <ul className="space-y-2 text-xs">
                        {goals.map((progress) => (
                          <li key={progress.goal.id} className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-ink">{progress.goal.name}</span>
                              <span className="tabular text-muted-foreground">
                                {formatPercent(progress.progress_pct)}
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${Math.min(100, progress.progress_pct)}%` }}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">Data fiktif. Harga saham simulasi.</p>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                <div className="card-panel flex items-center gap-2.5 p-2.5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-chart-2/15 text-chart-2">
                    <Send className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 text-xs">
                    <span className="block font-semibold text-ink">Bot Telegram</span>
                    <span className="hidden text-muted-foreground sm:block">Ringkasan dari chat</span>
                  </span>
                </div>
                <div className="card-panel flex items-center gap-2.5 p-2.5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-chart-1/15 text-chart-1">
                    <ScanLine className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 text-xs">
                    <span className="block font-semibold text-ink">Scan struk</span>
                    <span className="hidden text-muted-foreground sm:block">Langsung rapi</span>
                  </span>
                </div>
                <div className="card-panel flex items-center gap-2.5 p-2.5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-chart-3/15 text-chart-3">
                    <FileText className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 text-xs">
                    <span className="block font-semibold text-ink">Laporan</span>
                    <span className="hidden text-muted-foreground sm:block">PDF, Excel, CSV</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mx-auto grid max-w-7xl gap-2 px-4 pb-6 sm:grid-cols-3 sm:px-6">
            {[
              { icon: Wallet, title: "Semua dompet", text: "Bank, e-wallet, tunai, RDN", tone: "var(--chart-1)" },
              { icon: Gem, title: "Aset & saham", text: "Emas, properti, portofolio IDX", tone: "var(--chart-3)" },
              { icon: Target, title: "Target & anggaran", text: "Progres dan proyeksi jelas", tone: "var(--chart-4)" },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="card-panel flex items-center gap-3 p-3.5">
                  <span
                    className="icon-tile size-10"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${item.tone} 16%, var(--surface-2))`,
                      color: item.tone,
                    }}
                  >
                    <Icon className="size-[18px]" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 text-xs">
                    <span className="block font-semibold text-ink">{item.title}</span>
                    <span className="block truncate text-muted-foreground">{item.text}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section id="manfaat" className="border-t border-line/60 py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mx-auto max-w-3xl space-y-3 text-center">
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-[2.75rem]">
                Kenapa sih kamu harus <span className="text-primary">rajin pantau pengeluaran?</span>
              </h2>
              <p className="mx-auto max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Angka yang terlihat mudah dikendalikan. Begitu tahu ke mana uang pergi, keputusan berikutnya jadi
                jauh lebih tenang.
              </p>
            </div>
            <div className="mt-10 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="card-panel grid gap-x-6 gap-y-5 p-6 sm:grid-cols-2 sm:p-8">
                {BENEFITS.map((benefit) => (
                  <div key={benefit} className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                      <Check className="size-3.5" aria-hidden="true" />
                    </span>
                    <p className="text-sm leading-relaxed text-ink/90">{benefit}</p>
                  </div>
                ))}
              </div>
              <div
                className="relative overflow-hidden rounded-3xl border border-primary/25 p-7 sm:p-8"
                style={{
                  background: "linear-gradient(150deg, color-mix(in srgb, var(--primary) 32%, var(--surface)) 0%, #0b1f1b 100%)",
                }}
              >
                <span
                  className="pointer-events-none absolute -bottom-16 -right-10 size-48 rounded-full bg-primary/20 blur-2xl"
                  aria-hidden="true"
                />
                <div className="relative space-y-4">
                  <span className="flex size-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-primary-foreground">
                    <ChartColumn className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-xl font-bold tracking-tight">The Power of Awareness</h3>
                  <p className="text-sm leading-relaxed text-ink/80">
                    Catat pengeluaran bukan soal menahan diri terus-menerus. Dengan melihat angka yang nyata, kamu
                    bisa memilih mana yang benar-benar layak dibeli dan mana yang bisa ditunda.
                  </p>
                  <div className="rounded-2xl border border-white/10 bg-bg/30 p-3.5">
                    <p className="text-xs text-muted-foreground">Saving rate bulan ini</p>
                    <p className="tabular mt-1 text-2xl font-bold text-primary">{savingRate}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Dihitung otomatis dari catatanmu.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="telegram" className="border-t border-line/60 py-16 sm:py-24">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:gap-14">
            <div className="min-w-0 space-y-5">
              <span className="section-eyebrow">Bot Telegram &amp; AI</span>
              <h2 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]">
                Cukup kirim pesan, <span className="text-primary">sisanya dirapikan.</span>
              </h2>
              <p className="max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
                Hubungkan bot Telegram PantauDuit ke akunmu, lalu cek ringkasan atau saldo kapan saja tanpa membuka
                aplikasi. Semua angka dihitung dari data akun yang tertaut.
              </p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {[
                  { command: "/ringkasan", text: "Pemasukan, pengeluaran, saving rate" },
                  { command: "/saldo", text: "Total dan rincian dompet" },
                  { command: "/anggaran", text: "Status anggaran bulan ini" },
                  { command: "/pengingat", text: "Daftar pengingat aktif" },
                ].map((item) => (
                  <li
                    key={item.command}
                    className="flex items-start gap-2.5 rounded-xl border border-line/70 bg-surface-2/40 px-3 py-2.5"
                  >
                    <code className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-semibold text-primary">
                      {item.command}
                    </code>
                    <span className="text-xs leading-relaxed text-muted-foreground">{item.text}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <Link
                  href="/login"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  Masuk &amp; hubungkan Telegram
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
                <a
                  href={`https://t.me/${TELEGRAM_BOT}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-line bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:border-primary/50"
                >
                  <Send className="size-4" aria-hidden="true" />
                  @{TELEGRAM_BOT}
                </a>
              </div>
              <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                Bot hanya membaca akun yang tertaut. Mode privasi menyamarkan nominal di aplikasi dan bot. Fitur bot
                aktif untuk akun cloud.
              </p>
            </div>

            <div className="relative min-w-0">
              <div className="hero-panel p-4 sm:p-6">
                <div className="rounded-2xl border border-line bg-surface p-4">
                  <div className="flex items-center gap-2.5 border-b border-line pb-3">
                    <span className="flex size-9 items-center justify-center rounded-full bg-surface-2">
                      <LogoMark className="size-6" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">PantauDuit</p>
                      <p className="text-xs text-primary">bot</p>
                    </div>
                    <span className="ml-auto flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                      <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                      Tertaut
                    </span>
                  </div>
                  <div className="space-y-3 pt-4">
                    <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-chart-2/20 px-3.5 py-2.5 text-sm text-ink">
                      /ringkasan
                      <span className="mt-1 block text-right text-xs text-muted-foreground">09:41</span>
                    </div>
                    <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-line bg-surface-2/70 px-3.5 py-2.5 text-xs leading-relaxed text-ink">
                      <p className="mb-1.5 font-semibold text-primary">Ringkasan Desember 2026</p>
                      <p>Pemasukan: {formatRupiah(summary.income)}</p>
                      <p>Pengeluaran: {formatRupiah(summary.expense)}</p>
                      <p>Arus kas bersih: {formatRupiah(summary.net)}</p>
                      <p>Saving rate: {savingRate}</p>
                      <p className="mt-1.5 text-muted-foreground">
                        Transfer tidak dihitung sebagai pemasukan atau pengeluaran.
                      </p>
                    </div>
                    <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-chart-2/20 px-3.5 py-2.5 text-sm text-ink">
                      /saldo
                      <span className="mt-1 block text-right text-xs text-muted-foreground">09:42</span>
                    </div>
                    <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-line bg-surface-2/70 px-3.5 py-2.5 text-xs leading-relaxed text-ink">
                      <p className="mb-1.5 font-semibold text-primary">Saldo dompet</p>
                      <p>Total: {formatRupiah(walletTotal)}</p>
                      <p className="mt-1.5 text-muted-foreground">
                        {demo.wallets.filter((wallet) => !wallet.is_archived).length} dompet aktif tercatat.
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-2 rounded-full border border-line bg-bg/50 px-3.5 py-2.5">
                    <span className="flex-1 text-xs text-muted-foreground">Tulis perintah...</span>
                    <span className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Send className="size-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </div>
                <p className="mt-3 text-center text-xs text-muted-foreground">Ilustrasi chat · data fiktif</p>
              </div>
            </div>
          </div>

          <div className="mx-auto mt-10 grid max-w-7xl gap-3 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
            {[
              { icon: BellRing, title: "Pengingat jatuh tempo", text: "Notifikasi tagihan lewat Telegram." },
              { icon: MessageSquareText, title: "AI Assistant", text: "Tanya angka, dijawab dari engine." },
              { icon: EyeOff, title: "Mode privasi", text: "Nominal disamarkan di semua layar." },
              { icon: Users, title: "Ruang bersama", text: "Kelola dompet keluarga atau tim." },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3 rounded-2xl border border-line bg-surface-2/35 p-3.5">
                  <Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{item.title}</p>
                    <p className="text-xs leading-relaxed text-muted-foreground">{item.text}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="border-t border-line/60 py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl space-y-3 text-center">
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                Cerita keuanganmu, <span className="text-primary">jadi lebih sederhana.</span>
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Pantau pemasukan, pengeluaran, aset, dan progres finansial dengan cara yang lebih jernih.
              </p>
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {STORY_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <article
                    key={card.title}
                    className="card-panel flex flex-col gap-4 p-4 transition-colors hover:border-primary/40"
                  >
                    <StoryVisual kind={card.kind} />
                    <div className="space-y-1.5 px-1 pb-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="flex size-7 items-center justify-center rounded-lg"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${card.tone} 16%, var(--surface-2))`,
                            color: card.tone,
                          }}
                        >
                          <Icon className="size-3.5" aria-hidden="true" />
                        </span>
                        <h3 className="text-sm font-semibold text-ink">{card.title}</h3>
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">{card.text}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="fitur" className="border-t border-line/60 py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl space-y-3 text-center">
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                Fitur unggulan <span className="text-primary">PantauDuit</span>
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Bukan cuma mencatat, tapi membantu mengambil keputusan keuangan yang lebih tepat.
              </p>
            </div>
            <div className="mt-10 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="hero-panel flex flex-col items-center justify-center gap-4 p-7 text-center sm:p-10">
                <span className="rounded-full border border-warning/30 bg-warning/15 px-3 py-1 text-xs font-semibold text-warning">
                  Asisten keuangan
                </span>
                <span className="flex size-16 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-primary">
                  <MessageSquareText className="size-7" aria-hidden="true" />
                </span>
                <h3 className="text-2xl font-bold tracking-tight sm:text-3xl">AI Financial Assistant</h3>
                <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                  Tanya kondisi keuangan bulan ini, pengeluaran terbesar, atau progres target. Semua jawaban memakai
                  angka dari mesin finansial PantauDuit, bukan karangan model.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {["Kondisi bulan ini?", "Total kekayaan?", "Saham untung terbesar?", "Pengeluaran terbesar?"].map(
                    (question) => (
                      <span
                        key={question}
                        className="rounded-full border border-line/70 bg-bg/40 px-3 py-1.5 text-xs text-ink/90"
                      >
                        {question}
                      </span>
                    ),
                  )}
                </div>
                <Link
                  href="/login"
                  className="mt-1 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  Coba sekarang
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
                <p className="text-xs text-muted-foreground">Bukan rekomendasi investasi.</p>
              </div>
              <div className="grid gap-4">
                {TOP_FEATURES.map((feature) => {
                  const Icon = feature.icon;
                  return (
                    <article
                      key={feature.title}
                      className="card-panel flex items-start gap-4 p-5 transition-colors hover:border-primary/40"
                    >
                      <span
                        className="icon-tile size-11"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${feature.tone} 16%, var(--surface-2))`,
                          color: feature.tone,
                        }}
                      >
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 space-y-1">
                        <h3 className="text-sm font-semibold text-ink">{feature.title}</h3>
                        <p className="text-xs leading-relaxed text-muted-foreground">{feature.text}</p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-line/60 py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl space-y-3 text-center">
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                Pilih gaya nyatet <span className="text-primary">sat-set ala kamu</span>
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Mau ketik, foto struk, atau langsung ngobrol lewat Telegram dan AI — PantauDuit siap menampung
                semuanya.
              </p>
            </div>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {INPUT_METHODS.map((method) => {
                const Icon = method.icon;
                return (
                  <article
                    key={method.title}
                    className="card-panel flex flex-col items-center gap-3 p-6 text-center transition-colors hover:border-primary/40"
                  >
                    <span
                      className="flex size-14 items-center justify-center rounded-2xl"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${method.tone} 16%, var(--surface-2))`,
                        color: method.tone,
                      }}
                    >
                      <Icon className="size-6" aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-bold text-ink">{method.title}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">{method.text}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="border-t border-line/60 py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="hero-panel relative overflow-hidden px-6 py-12 sm:px-10 sm:py-16">
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-64 opacity-70"
                style={{
                  background:
                    "radial-gradient(60% 100% at 50% 0%, color-mix(in srgb, var(--primary) 16%, transparent) 0%, transparent 100%)",
                }}
                aria-hidden="true"
              />
              <div className="relative mx-auto max-w-2xl space-y-3 text-center">
                <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  Gratis, <span className="text-primary">tanpa langganan!</span>
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Semua fitur inti terbuka untukmu. Tidak ada biaya bulanan, tidak ada fitur yang dikunci diam-diam.
                </p>
              </div>
              <div className="relative mt-10 grid items-center gap-4 lg:grid-cols-[0.75fr_1.25fr]">
                <div className="card-panel mx-auto flex w-full max-w-[240px] flex-col items-center gap-3 p-6 text-center">
                  <LogoMark className="size-12" />
                  <p className="text-lg font-extrabold tracking-tight">
                    Pantau<span className="text-primary">Duit</span>
                  </p>
                  <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                    Gratis dipakai
                  </span>
                  <p className="text-xs leading-relaxed text-muted-foreground">Tanpa kartu kredit, tanpa masa trial.</p>
                </div>
                <ul className="grid gap-3">
                  {FREE_POINTS.map((point) => {
                    const Icon = point.icon;
                    return (
                      <li
                        key={point.title}
                        className="flex items-start gap-3.5 rounded-2xl border border-line bg-surface/70 p-4 sm:p-5"
                      >
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                          <Icon className="size-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-semibold text-ink">{point.title}</p>
                          <p className="text-xs leading-relaxed text-muted-foreground">{point.text}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="relative mt-8 flex justify-center">
                <Link
                  href="/login"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-7 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  Masuk sekarang
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section id="faq" className="border-t border-line/60 py-16 sm:py-24">
          <div className="mx-auto max-w-3xl space-y-8 px-4 sm:px-6">
            <div className="space-y-3 text-center">
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Pertanyaan yang sering muncul</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Masih ada yang ingin ditanyakan? Lihat ringkasan jawabannya di bawah.
              </p>
            </div>
            <div className="space-y-2.5">
              {FAQS.map((faq) => (
                <details
                  key={faq.question}
                  className="group rounded-2xl border border-line bg-surface/80 px-5 transition-colors open:border-primary/35"
                >
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3.5 text-sm font-semibold text-ink">
                    {faq.question}
                    <span
                      className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line text-muted-foreground transition-transform group-open:rotate-45"
                      aria-hidden="true"
                    >
                      +
                    </span>
                  </summary>
                  <p className="pb-4 pr-8 text-sm leading-relaxed text-muted-foreground">{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-line/60 py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="hero-panel flex flex-col items-center gap-5 px-6 py-12 text-center sm:px-10 sm:py-16">
              <span className="section-eyebrow">Mulai sekarang</span>
              <h2 className="max-w-2xl text-3xl font-extrabold tracking-tight sm:text-5xl">
                Ambil alih kendali <span className="text-primary">keuanganmu.</span>
              </h2>
              <p className="max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
                Catat, pantau, dan rencanakan semuanya di satu tempat. Mulai dari transaksi pertama hari ini.
              </p>
              <div className="flex flex-col justify-center gap-2.5 sm:flex-row">
                <Link
                  href="/login"
                  className="inline-flex h-12 items-center justify-center rounded-full border border-line bg-surface px-7 text-sm font-semibold text-ink transition-colors hover:border-primary/50"
                >
                  Sudah punya akun? Masuk
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line/70 py-10">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-[1.4fr_0.8fr_0.8fr]">
          <div className="space-y-3">
            <Link href="/" className="flex items-center gap-2.5" aria-label="PantauDuit, beranda">
              <LogoMark className="size-8" />
              <span className="text-base font-extrabold tracking-tight">
                Pantau<span className="text-primary">Duit</span>
              </span>
            </Link>
            <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
              Platform manajemen keuangan dan investasi pribadi untuk pengguna Indonesia. Catat rapi, pantau jelas,
              putuskan dengan tenang.
            </p>
            <p className="text-xs text-muted-foreground">© 2026 PantauDuit. Bukan penasihat investasi.</p>
          </div>
          <div className="space-y-2.5 text-xs">
            <p className="font-semibold text-ink">Produk</p>
            <button type="button" onClick={() => document.getElementById("manfaat")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="block text-muted-foreground transition-colors hover:text-ink">
              Manfaat
            </button>
            <button type="button" onClick={() => document.getElementById("fitur")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="block text-muted-foreground transition-colors hover:text-ink">
              Fitur
            </button>
            <button type="button" onClick={() => document.getElementById("telegram")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="block text-muted-foreground transition-colors hover:text-ink">
              Bot Telegram
            </button>
            <button type="button" onClick={() => document.getElementById("faq")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="block text-muted-foreground transition-colors hover:text-ink">
              FAQ
            </button>
          </div>
          <div className="space-y-2.5 text-xs">
            <p className="font-semibold text-ink">Akun</p>
            <Link href="/login" className="block text-muted-foreground transition-colors hover:text-ink">
              Masuk
            </Link>
            <Link href="/forgot-password" className="block text-muted-foreground transition-colors hover:text-ink">
              Lupa kata sandi
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
