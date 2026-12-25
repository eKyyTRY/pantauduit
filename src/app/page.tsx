"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowLeftRight,
  ArrowUpRight,
  BellRing,
  ChartColumn,
  Check,
  CheckCheck,
  ChevronsUpDown,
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
import { ContactSection, FooterContactColumn } from "@/components/site-contact";
import { createDemoStore } from "@/lib/seed";
import {
  getAllGoalProgress,
  getCashflowSeries,
  getCurrentMonthSummary,
  getNetWorthBreakdown,
  getWalletTotal,
} from "@/lib/finance";
import { calculatePortfolio } from "@/lib/portfolio";
import { formatPercent, formatRupiah, formatRupiahShort } from "@/lib/format";
import { REGISTRATION_ENABLED } from "@/lib/auth-flags";
import { useStore } from "@/lib/store";
import { CountNumber, HeroEnter, HeroScene, LandingMain, LandingNav } from "./landing-motion";
import "./landing.css";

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
    title: "Mulai gratis",
    text: "Paket Gratis bisa dipakai tanpa biaya dan tanpa kartu kredit. Upgrade saat butuh fitur lebih lengkap.",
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
    answer:
      "Tidak. Ada paket Gratis yang bisa dipakai tanpa biaya dan tanpa kartu kredit. Paket Catat, Pantau, dan Bareng opsional untuk fitur lebih lengkap.",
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
  const { session, authReady } = useStore();
  const loggedIn = authReady && Boolean(session);
  const demo = useMemo(() => createDemoStore(), []);
  const netWorth = useMemo(() => getNetWorthBreakdown(demo), [demo]);
  const summary = useMemo(() => getCurrentMonthSummary(demo), [demo]);
  const cashflow = useMemo(() => getCashflowSeries(demo, 6), [demo]);
  const portfolio = useMemo(() => calculatePortfolio(demo), [demo]);
  const allGoals = useMemo(() => getAllGoalProgress(demo), [demo]);
  const goals = allGoals.slice(0, 2);
  const walletTotal = useMemo(() => getWalletTotal(demo), [demo]);
  const maxCash = Math.max(...cashflow.map((point) => Math.max(point.income, point.expense)), 1);
  const savingRate = summary.saving_rate === null ? "-" : formatPercent(summary.saving_rate);
  const totalShare = Math.max(netWorth.total, 1);
  const primaryGoal = goals[0];
  const activeWallets = demo.wallets.filter((wallet) => !wallet.is_archived).slice(0, 3);
  const [activeCommand, setActiveCommand] = useState("ringkasan");
  const chatScrollRef = useRef<HTMLDivElement>(null);

  function scrollChatTo(id: string) {
    setActiveCommand(id);
    const scroller = chatScrollRef.current;
    if (!scroller) return;
    const target = scroller.querySelector<HTMLElement>(`[data-chat="${id}"]`);
    if (!target) return;
    scroller.scrollTo({ top: Math.max(0, target.offsetTop - 12), behavior: "smooth" });
  }

  return (
    <div className="landing min-h-screen text-ink">
      <LandingNav />

      <LandingMain>
        <section id="beranda" className="landing-hero">
          <div className="landing-hero-grid">
            <div className="landing-hero-copy">
              <HeroEnter delay={40}>
                <p className="hero-kicker">Keuangan pribadi dan investasi</p>
              </HeroEnter>

              <HeroEnter delay={120}>
                <h1>
                  Simpel &amp; Sat-Set
                  <br />
                  dengan <span className="hero-title-accent">PantauDuit!</span>
                </h1>
              </HeroEnter>

              <HeroEnter delay={200}>
                <p className="landing-hero-lead">
                  Pantau pengeluaran pribadi dan keluarga langsung dari dashboard. Lebih ringan dari spreadsheet,
                  lebih jelas dari sekadar catatan.
                </p>
              </HeroEnter>

              <HeroEnter delay={280}>
                <div className="hero-actions">
                  <Link href={loggedIn ? "/dashboard" : REGISTRATION_ENABLED ? "/register" : "/login"} className="hero-primary">
                    {loggedIn ? "Buka dashboard" : REGISTRATION_ENABLED ? "Daftar gratis" : "Masuk"}
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                  <a href="#fitur" className="hero-secondary">
                    Lihat fitur
                  </a>
                </div>
              </HeroEnter>

              <HeroEnter delay={360}>
                <div className="hero-points">
                  {["Gratis, tanpa kartu", "Laporan PDF, Excel, CSV", "Bot Telegram mulai paket Catat"].map((item) => (
                    <span key={item}>
                      <Check className="size-3.5" aria-hidden="true" />
                      {item}
                    </span>
                  ))}
                </div>
              </HeroEnter>
            </div>

            <HeroScene>
              <div className="hero-stage">
                <span className="hero-ring hero-ring-a" aria-hidden="true" />
                <span className="hero-ring hero-ring-b" aria-hidden="true" />

                <div className="hero-dashboard" aria-label="Pratinjau dashboard PantauDuit dengan data contoh">
                  <div className="hero-dashboard-inner space-y-3">
                    <div className="hero-dash-top">
                      <div className="min-w-0">
                        <p className="section-label">Kekayaan bersih</p>
                        <p className="tabular mt-1 text-2xl font-bold tracking-tight sm:text-[1.7rem]">
                          {formatRupiah(netWorth.total)}
                        </p>
                      </div>
                      <span className="hero-dash-badge">Ilustrasi</span>
                    </div>

                    <div className="hero-allocation" aria-hidden="true">
                      <span style={{ width: `${(netWorth.wallets / totalShare) * 100}%` }} className="bg-chart-1" />
                      <span style={{ width: `${(netWorth.assets / totalShare) * 100}%` }} className="bg-chart-4" />
                      <span style={{ width: `${(netWorth.portfolio / totalShare) * 100}%` }} className="bg-chart-2" />
                    </div>

                    <div className="hero-kpi-grid">
                      {[
                        { label: "Dompet", value: netWorth.wallets, tone: "bg-chart-1" },
                        { label: "Aset", value: netWorth.assets, tone: "bg-chart-4" },
                        { label: "Saham", value: netWorth.portfolio, tone: "bg-chart-2" },
                      ].map((item) => (
                        <div key={item.label}>
                          <p className="hero-kpi-label">
                            <i className={item.tone} aria-hidden="true" />
                            {item.label}
                          </p>
                          <p className="hero-kpi-value tabular" title={formatRupiah(item.value)}>
                            {formatRupiahShort(item.value)}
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

                    <div className="hero-chart">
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
                      <div className="hero-bars" aria-hidden="true">
                        {cashflow.map((point, index) => (
                          <div key={point.key}>
                            <div className="hero-bars-pair">
                              <span
                                className="is-income"
                                style={
                                  {
                                    height: `${Math.max(4, (point.income / maxCash) * 100)}%`,
                                    "--bar-index": index,
                                  } as CSSProperties
                                }
                              />
                              <span
                                className="is-expense"
                                style={
                                  {
                                    height: `${Math.max(4, (point.expense / maxCash) * 100)}%`,
                                    "--bar-index": index,
                                  } as CSSProperties
                                }
                              />
                            </div>
                            <span className="whitespace-nowrap text-xs text-muted-foreground">{point.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="hero-mini-grid">
                      <div className="hero-mini-card">
                        <p className="text-xs font-medium text-ink">Saham</p>
                        <ul>
                          {portfolio.holdings.slice(0, 3).map((holding) => (
                            <li key={holding.symbol}>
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
                      <div className="hero-mini-card">
                        <p className="text-xs font-medium text-ink">Target</p>
                        <ul>
                          {goals.map((progress) => (
                            <li key={progress.goal.id} className="block space-y-1">
                              <span className="flex items-center justify-between gap-2">
                                <span className="truncate text-ink">{progress.goal.name}</span>
                                <span className="tabular shrink-0 text-muted-foreground">
                                  {formatPercent(progress.progress_pct)}
                                </span>
                              </span>
                              <span className="hero-mini-progress block">
                                <span
                                  className="block"
                                  style={{ width: `${Math.min(100, progress.progress_pct)}%` }}
                                />
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <p className="text-xs text-muted-foreground">Data fiktif. Harga saham simulasi.</p>
                  </div>
                </div>

                <div className="hero-float hero-float-a">
                  <span className="hero-float-icon">
                    <TrendingUp className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p>Saving rate</p>
                    <p className="tabular">{savingRate}</p>
                  </div>
                </div>

                <div className="hero-float hero-float-b">
                  <span className="hero-float-icon is-blue">
                    <Target className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p>Target tabungan</p>
                    <p className="tabular">{formatPercent(primaryGoal?.progress_pct ?? 0)}</p>
                  </div>
                </div>

                <div className="hero-float hero-float-c">
                  <span className="hero-float-icon is-amber">
                    <Gem className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p>Portofolio</p>
                    <p className="tabular">{formatRupiah(netWorth.portfolio)}</p>
                  </div>
                </div>

                <div className="hero-coins" aria-hidden="true">
                  <span className="hero-coin" />
                  <span className="hero-coin" />
                  <span className="hero-coin" />
                  <span className="hero-coin" />
                </div>
              </div>
            </HeroScene>
          </div>
        </section>

        <section className="landing-stats" aria-label="Ilustrasi angka dari data contoh">
          <div className="landing-stats-grid">
            <div className="landing-stat" data-reveal="0">
              <p className="landing-stat-label">Kekayaan bersih</p>
              <p className="landing-stat-value tabular">
                <CountNumber value={netWorth.total} format="rupiah" />
              </p>
              <p className="landing-stat-note">Ilustrasi data contoh: dompet, aset, dan saham.</p>
            </div>
            <div className="landing-stat" data-reveal="1">
              <p className="landing-stat-label">Saving rate bulan ini</p>
              <p className="landing-stat-value tabular">
                {summary.saving_rate === null ? (
                  "-"
                ) : (
                  <CountNumber value={summary.saving_rate} format="percent" />
                )}
              </p>
              <p className="landing-stat-note">Dihitung otomatis dari pemasukan dan pengeluaran.</p>
            </div>
            <div className="landing-stat" data-reveal="2">
              <p className="landing-stat-label">Progres target</p>
              <p className="landing-stat-value tabular">
                <CountNumber value={primaryGoal?.progress_pct ?? 0} format="percent" />
              </p>
              <p className="landing-stat-note">Contoh target tabungan yang dipantau berkala.</p>
            </div>
          </div>
        </section>

        <section id="manfaat" className="landing-section">
          <div className="landing-wrap">
            <div className="landing-heading" data-reveal="0">
              <h2>
                Kenapa sih kamu harus <span className="text-primary">rajin pantau pengeluaran?</span>
              </h2>
              <p>
                Angka yang terlihat mudah dikendalikan. Begitu tahu ke mana uang pergi, keputusan berikutnya jadi
                jauh lebih tenang.
              </p>
            </div>

            <div className="landing-benefits-grid">
              <div className="card-panel grid gap-x-6 gap-y-5 p-6 sm:grid-cols-2 sm:p-8" data-reveal="1">
                {BENEFITS.map((benefit, index) => (
                  <div key={benefit} className="landing-benefit-item" data-reveal={index}>
                    <span className="landing-benefit-check">
                      <Check className="size-3.5" aria-hidden="true" />
                    </span>
                    <p className="text-sm leading-relaxed text-ink/90">{benefit}</p>
                  </div>
                ))}
              </div>

              <div className="landing-awareness" data-reveal="2">
                <div className="relative space-y-4">
                  <span className="flex size-12 items-center justify-center rounded-2xl border border-white/10 bg-white/10 text-primary">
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

        <section className="landing-section">
          <div className="landing-wrap">
            <div className="landing-heading" data-reveal="0">
              <h2>
                Cerita keuanganmu, <span className="text-primary">jadi lebih sederhana.</span>
              </h2>
              <p>
                Pantau pemasukan, pengeluaran, aset, dan progres finansial dengan cara yang lebih jernih.
              </p>
            </div>

            <div className="landing-story-grid">
              {STORY_CARDS.map((card, index) => {
                const Icon = card.icon;
                return (
                  <article
                    key={card.title}
                    className="card-panel landing-tile flex flex-col gap-4 p-4"
                    data-reveal={index}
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

        <section id="telegram" className="landing-section">
          <div className="landing-wrap">
            <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
              <div className="min-w-0 space-y-5" data-reveal="0">
                <span className="section-eyebrow">Bot Telegram &amp; AI</span>
                <h2 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]">
                  Cukup kirim pesan, <span className="text-primary">sisanya dirapikan.</span>
                </h2>
                <p className="max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Hubungkan bot Telegram PantauDuit ke akunmu, lalu tanya apa saja dengan bahasa sehari-hari. Tidak
                  perlu hafal perintah. Semua angka dihitung dari data akun yang tertaut. Bot Telegram tersedia mulai
                  paket Catat.
                </p>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {[
                    { id: "ringkasan", prompt: "Pengeluaran bulan ini gimana?", text: "Ringkasan arus kas dan saving rate" },
                    { id: "saldo", prompt: "Saldo dompetku berapa ya?", text: "Total dan rincian dompet" },
                    { id: "target", prompt: "Target tabunganku sampai mana?", text: "Progres tiap target" },
                    { id: "saham", prompt: "Sahamku untung berapa?", text: "Nilai portofolio dan P/L" },
                  ].map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => scrollChatTo(item.id)}
                        aria-pressed={activeCommand === item.id}
                        className={`chat-prompt${activeCommand === item.id ? " is-active" : ""}`}
                      >
                        <MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                        <span className="min-w-0 text-left">
                          <span className="block text-xs font-medium leading-snug text-ink">{item.prompt}</span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{item.text}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <Link
                    href={REGISTRATION_ENABLED ? "/register" : "/login"}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                  >
                    {REGISTRATION_ENABLED ? "Daftar & hubungkan Telegram" : "Masuk & hubungkan Telegram"}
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

              <div className="min-w-0" data-reveal="1">
                <HeroScene className="chat-scene">
                  <div className="chat-stage">
                    <div className="chat-float chat-float-plane" aria-hidden="true">
                      <Send className="size-6" />
                    </div>
                    <div className="chat-float chat-float-shield">
                      <ShieldCheck className="size-4" aria-hidden="true" />
                      <span>Data akun tertaut</span>
                    </div>

                    <div className="chat-frame">
                      <div className="chat-header">
                        <span className="flex size-9 items-center justify-center rounded-full border border-primary/20 bg-surface-2">
                          <LogoMark className="size-6" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">PantauDuit</p>
                          <p className="text-xs text-primary">bot</p>
                        </div>
                        <span className="ml-auto flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                          <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                          Tertaut
                        </span>
                      </div>

                      <div className="chat-scroll-meta">
                        <span>Percakapan contoh</span>
                        <span className="inline-flex items-center gap-1">
                          <ChevronsUpDown className="size-3.5" aria-hidden="true" />
                          Bisa digulir
                        </span>
                      </div>

                      <div className="chat-scroll-wrap">
                        <div
                          ref={chatScrollRef}
                          className="chat-scroll"
                          tabIndex={0}
                          aria-label="Contoh percakapan bot Telegram, gulir untuk melihat pesan lain"
                        >
                          <div className="chat-messages">
                            <div className="chat-msg chat-msg-user" data-chat="ringkasan">
                              <p>Halo, pengeluaran bulan ini gimana?</p>
                              <span className="chat-time">
                                <CheckCheck className="size-3.5" aria-hidden="true" />
                                09:41
                              </span>
                            </div>
                            <div className="chat-msg chat-msg-bot" data-chat="ringkasan">
                              <p className="chat-msg-title">Ringkasan bulan ini</p>
                              <dl className="chat-lines">
                                <div>
                                  <dt>Pemasukan</dt>
                                  <dd>{formatRupiah(summary.income)}</dd>
                                </div>
                                <div>
                                  <dt>Pengeluaran</dt>
                                  <dd>{formatRupiah(summary.expense)}</dd>
                                </div>
                                <div>
                                  <dt>Arus kas bersih</dt>
                                  <dd>{formatRupiah(summary.net)}</dd>
                                </div>
                                <div>
                                  <dt>Saving rate</dt>
                                  <dd>{savingRate}</dd>
                                </div>
                              </dl>
                              <p className="chat-note">Transfer tidak dihitung sebagai pemasukan atau pengeluaran.</p>
                            </div>

                            <div className="chat-msg chat-msg-user" data-chat="saldo">
                              <p>Saldo dompetku berapa ya?</p>
                              <span className="chat-time">
                                <CheckCheck className="size-3.5" aria-hidden="true" />
                                09:42
                              </span>
                            </div>
                            <div className="chat-msg chat-msg-bot" data-chat="saldo">
                              <p className="chat-msg-title">Saldo dompet</p>
                              <dl className="chat-lines">
                                {activeWallets.map((wallet) => (
                                  <div key={wallet.id}>
                                    <dt>{wallet.name}</dt>
                                    <dd>{formatRupiah(wallet.current_balance)}</dd>
                                  </div>
                                ))}
                              </dl>
                              <p className="chat-total">
                                <span>Total</span>
                                <strong className="tabular">{formatRupiah(walletTotal)}</strong>
                              </p>
                              <p className="chat-note">
                                {demo.wallets.filter((wallet) => !wallet.is_archived).length} dompet aktif tercatat.
                              </p>
                            </div>

                            <div className="chat-msg chat-msg-user" data-chat="target">
                              <p>Target tabunganku udah sampai mana?</p>
                              <span className="chat-time">
                                <CheckCheck className="size-3.5" aria-hidden="true" />
                                09:43
                              </span>
                            </div>
                            <div className="chat-msg chat-msg-bot" data-chat="target">
                              <p className="chat-msg-title">Target tabungan</p>
                              <div className="chat-goals">
                                {allGoals.slice(0, 3).map((progress) => (
                                  <div key={progress.goal.id} className="chat-goal">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="truncate text-xs font-medium text-ink">{progress.goal.name}</span>
                                      <span className="tabular shrink-0 text-xs font-semibold text-primary">
                                        {formatPercent(progress.progress_pct)}
                                      </span>
                                    </div>
                                    <div className="chat-goal-bar" aria-hidden="true">
                                      <span style={{ width: `${Math.min(100, progress.progress_pct)}%` }} />
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                      Terkumpul {formatRupiah(progress.saved)} dari {formatRupiah(progress.goal.target_amount)}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div className="chat-msg chat-msg-user" data-chat="saham">
                              <p>Sahamku untung berapa?</p>
                              <span className="chat-time">
                                <CheckCheck className="size-3.5" aria-hidden="true" />
                                09:44
                              </span>
                            </div>
                            <div className="chat-msg chat-msg-bot" data-chat="saham">
                              <p className="chat-msg-title">Portofolio saham</p>
                              <dl className="chat-lines">
                                <div>
                                  <dt>Nilai pasar</dt>
                                  <dd>{formatRupiah(portfolio.market_value)}</dd>
                                </div>
                                <div>
                                  <dt>Unrealized P/L</dt>
                                  <dd>{formatRupiah(portfolio.unrealized_pl, { signed: true })}</dd>
                                </div>
                                {portfolio.holdings.slice(0, 3).map((holding) => (
                                  <div key={holding.symbol}>
                                    <dt>{holding.symbol}</dt>
                                    <dd>{formatRupiah(holding.market_value ?? 0)}</dd>
                                  </div>
                                ))}
                              </dl>
                              <p className="chat-note">Harga saham simulasi. Bukan rekomendasi investasi.</p>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="chat-input">
                        <span className="flex-1 text-xs text-muted-foreground">Tulis pesan...</span>
                        <span className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Send className="size-3.5" aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                  </div>
                </HeroScene>
                <p className="mt-3 text-center text-xs text-muted-foreground">Ilustrasi chat, data fiktif</p>
              </div>
            </div>

            <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { icon: BellRing, title: "Pengingat jatuh tempo", text: "Notifikasi tagihan lewat Telegram." },
                { icon: MessageSquareText, title: "AI Assistant", text: "Tanya angka, dijawab dari engine." },
                { icon: EyeOff, title: "Mode privasi", text: "Nominal disamarkan di semua layar." },
                { icon: Users, title: "Ruang bersama", text: "Kelola dompet keluarga atau tim." },
              ].map((item, index) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3 rounded-2xl border border-line bg-surface-2/35 p-3.5"
                    data-reveal={index}
                  >
                    <Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{item.title}</p>
                      <p className="text-xs leading-relaxed text-muted-foreground">{item.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section id="fitur" className="landing-section">
          <div className="landing-wrap">
            <div className="landing-heading" data-reveal="0">
              <h2>
                Fitur unggulan <span className="text-primary">PantauDuit</span>
              </h2>
              <p>Bukan cuma mencatat, tapi membantu mengambil keputusan keuangan yang lebih tepat.</p>
            </div>

            <div className="landing-feature-grid">
              <div
                className="landing-awareness flex flex-col items-center justify-center gap-4 text-center sm:p-10"
                data-reveal="1"
              >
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
                  href={REGISTRATION_ENABLED ? "/register" : "/login"}
                  className="mt-1 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  {REGISTRATION_ENABLED ? "Coba sekarang" : "Masuk"}
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
                <p className="text-xs text-muted-foreground">Bukan rekomendasi investasi.</p>
              </div>

              <div className="grid gap-4">
                {TOP_FEATURES.map((feature, index) => {
                  const Icon = feature.icon;
                  return (
                    <article
                      key={feature.title}
                      className="card-panel landing-tile flex items-start gap-4 p-5"
                      data-reveal={index}
                    >
                      <span
                        className="landing-icon-tile size-11"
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

        <section className="landing-section">
          <div className="landing-wrap">
            <div className="landing-heading" data-reveal="0">
              <h2>
                Pilih gaya nyatet <span className="text-primary">sat-set ala kamu</span>
              </h2>
              <p>
                Mau ketik, foto struk, atau langsung ngobrol lewat Telegram dan AI. PantauDuit siap menampung
                semuanya.
              </p>
            </div>

            <div className="landing-input-grid">
              {INPUT_METHODS.map((method, index) => {
                const Icon = method.icon;
                return (
                  <article
                    key={method.title}
                    className="card-panel landing-tile flex flex-col items-center gap-3 p-6 text-center"
                    data-reveal={index}
                  >
                    <span
                      className="landing-icon-tile size-14"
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

        <section className="landing-section">
          <div className="landing-wrap">
            <div className="landing-cta-panel" data-reveal="0">
              <div className="relative mx-auto max-w-2xl space-y-3 text-center">
                <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  Mulai gratis, <span className="text-primary">upgrade saat butuh!</span>
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Paket Gratis terbuka untukmu. Saat butuh AI, scan struk, laporan, atau Ruang Bersama, pilih paket yang
                  paling pas.
                </p>
              </div>

              <div className="relative mt-10 grid items-center gap-4 lg:grid-cols-[0.75fr_1.25fr]">
                <div className="card-panel mx-auto flex w-full max-w-[240px] flex-col items-center gap-3 p-6 text-center">
                  <LogoMark className="size-12" />
                  <p className="text-lg font-extrabold tracking-tight">
                    Pantau<span className="text-primary">Duit</span>
                  </p>
                  <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                    Mulai dari Gratis
                  </span>
                  <p className="text-xs leading-relaxed text-muted-foreground">Tanpa kartu kredit, tanpa masa trial.</p>
                </div>
                <ul className="grid gap-3">
                  {FREE_POINTS.map((point, index) => {
                    const Icon = point.icon;
                    return (
                      <li
                        key={point.title}
                        className="flex items-start gap-3.5 rounded-2xl border border-line bg-surface/70 p-4 sm:p-5"
                        data-reveal={index + 1}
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

              <div className="relative mt-8 flex flex-col justify-center gap-2.5 sm:flex-row">
                <Link
                  href={loggedIn ? "/dashboard" : REGISTRATION_ENABLED ? "/register" : "/login"}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-7 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  {loggedIn ? "Buka dashboard" : REGISTRATION_ENABLED ? "Daftar gratis" : "Masuk"}
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/pricing"
                  className="inline-flex h-12 items-center justify-center rounded-full border border-line bg-surface px-7 text-sm font-semibold text-ink transition-colors hover:border-primary/50"
                >
                  Lihat harga paket
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section id="faq" className="landing-section">
          <div className="landing-wrap">
            <div className="landing-heading" data-reveal="0">
              <h2>Pertanyaan yang sering muncul</h2>
              <p>Masih ada yang ingin ditanyakan? Lihat ringkasan jawabannya di bawah.</p>
            </div>

            <div className="landing-faq-list mx-auto max-w-3xl">
              {FAQS.map((faq, index) => (
                <details
                  key={faq.question}
                  className="landing-faq"
                  name="pantauduit-faq"
                  open={index === 0}
                  data-reveal={index}
                >
                  <summary>
                    {faq.question}
                    <span aria-hidden="true">+</span>
                  </summary>
                  <p>{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <ContactSection />

        <section className="landing-section">
          <div className="landing-wrap">
            <div className="landing-cta-panel" data-reveal="0">
              <div className="relative flex flex-col items-center gap-5 text-center">
                <span className="section-eyebrow">Mulai sekarang</span>
                <h2 className="max-w-2xl text-3xl font-extrabold tracking-tight sm:text-5xl">
                  Ambil alih kendali <span className="text-primary">keuanganmu.</span>
                </h2>
                <p className="max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Catat, pantau, dan rencanakan semuanya di satu tempat. Mulai dari transaksi pertama hari ini.
                </p>
                <div className="flex flex-col justify-center gap-2.5 sm:flex-row">
                  <Link
                    href={loggedIn ? "/dashboard" : REGISTRATION_ENABLED ? "/register" : "/login"}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-7 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                  >
                    {loggedIn ? "Buka dashboard" : REGISTRATION_ENABLED ? "Daftar gratis" : "Masuk"}
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                  {loggedIn || REGISTRATION_ENABLED ? (
                    <Link
                      href={loggedIn ? "/settings?tab=subscription" : "/login"}
                      className="inline-flex h-12 items-center justify-center rounded-full border border-line bg-surface px-7 text-sm font-semibold text-ink transition-colors hover:border-primary/50"
                    >
                      {loggedIn ? "Kelola langganan" : "Sudah punya akun? Masuk"}
                    </Link>
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">
                  Butuh bantuan?{" "}
                  <a href="#kontak" className="font-semibold text-primary underline-offset-4 hover:underline">
                    Hubungi tim PantauDuit
                  </a>
                </p>
              </div>
            </div>
          </div>
        </section>
      </LandingMain>

      <footer className="landing-footer">
        <div className="landing-footer-grid landing-wrap">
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
            <a href="#manfaat" className="block text-muted-foreground transition-colors hover:text-ink">
              Manfaat
            </a>
            <a href="#fitur" className="block text-muted-foreground transition-colors hover:text-ink">
              Fitur
            </a>
            <a href="#telegram" className="block text-muted-foreground transition-colors hover:text-ink">
              Bot Telegram
            </a>
            <a href="#faq" className="block text-muted-foreground transition-colors hover:text-ink">
              FAQ
            </a>
            <Link href="/pricing" className="block text-muted-foreground transition-colors hover:text-ink">
              Harga
            </Link>
            <a href="#kontak" className="block text-muted-foreground transition-colors hover:text-ink">
              Kontak
            </a>
          </div>
          <div className="space-y-2.5 text-xs">
            <p className="font-semibold text-ink">Akun</p>
            {loggedIn ? (
              <>
                <Link href="/dashboard" className="block text-muted-foreground transition-colors hover:text-ink">
                  Dashboard
                </Link>
                <Link
                  href="/settings?tab=subscription"
                  className="block text-muted-foreground transition-colors hover:text-ink"
                >
                  Kelola langganan
                </Link>
                <Link
                  href="/settings"
                  className="block text-muted-foreground transition-colors hover:text-ink"
                >
                  Pengaturan
                </Link>
              </>
            ) : (
              <>
                <Link href="/login" className="block text-muted-foreground transition-colors hover:text-ink">
                  Masuk
                </Link>
                {REGISTRATION_ENABLED ? (
                  <Link href="/register" className="block text-muted-foreground transition-colors hover:text-ink">
                    Daftar gratis
                  </Link>
                ) : null}
                <Link href="/forgot-password" className="block text-muted-foreground transition-colors hover:text-ink">
                  Lupa kata sandi
                </Link>
              </>
            )}
          </div>
          <FooterContactColumn />
        </div>
      </footer>
    </div>
  );
}
