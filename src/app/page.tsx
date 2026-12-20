"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  ArrowLeftRight,
  ArrowUpRight,
  ChartColumn,
  Check,
  EyeOff,
  Gem,
  Lock,
  MessageSquareText,
  ShieldCheck,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { createDemoStore } from "@/lib/seed";
import {
  getCashflowSeries,
  getAllGoalProgress,
  getCurrentMonthSummary,
  getNetWorthBreakdown,
} from "@/lib/finance";
import { calculatePortfolio } from "@/lib/portfolio";
import { formatMonthYear, formatPercent, formatRupiah } from "@/lib/format";

const MODULES = [
  {
    icon: ArrowLeftRight,
    title: "Pencatatan Keuangan",
    description:
      "Catat pemasukan, pengeluaran, dan transfer antardompet dengan kategori rapi serta lampiran bukti transaksi.",
  },
  {
    icon: ChartColumn,
    title: "Analitik Keuangan",
    description:
      "Lihat tren arus kas, komposisi kategori, perbandingan antarbulan, kalender aktivitas, dan peringatan lonjakan.",
  },
  {
    icon: Wallet,
    title: "Manajemen Dompet",
    description:
      "Kelola rekening bank, dompet digital, tunai, dan RDN. Saldo dihitung ulang dari setiap transaksi.",
  },
  {
    icon: Gem,
    title: "Manajemen Aset",
    description:
      "Catat emas, reksa dana, obligasi, properti, dan kendaraan lengkap dengan riwayat valuasi manual.",
  },
  {
    icon: Target,
    title: "Target Tabungan",
    description:
      "Tetapkan target dan tenggat, catat kontribusi sebagai earmark, lalu lihat kebutuhan per bulan dan proyeksinya.",
  },
  {
    icon: TrendingUp,
    title: "Portofolio Saham",
    description:
      "Pantau lots, average cost, unrealized dan realized P/L, dividen, watchlist, serta pergerakan harga saham IDX.",
  },
];

const STEPS = [
  { number: "01", title: "Buat akun dan dompet pertama", text: "Isi nama, tambahkan dompet utama, atau mulai dengan data contoh." },
  { number: "02", title: "Catat transaksi harian", text: "Pemasukan, pengeluaran, dan transfer dalam satu form cepat." },
  { number: "03", title: "Pantau dashboard dan statistik", text: "Kekayaan bersih, arus kas, saving rate, dan kategori terbesar." },
  { number: "04", title: "Rencanakan target dan investasi", text: "Atur target tabungan dan catat transaksi saham beserta dividennya." },
];

const FAQS = [
  {
    question: "Apakah CatatDuit gratis?",
    answer:
      "MVP ini tidak memungut biaya dan tidak memiliki integrasi pembayaran. Semua fitur yang tampil dapat digunakan tanpa langganan.",
  },
  {
    question: "Di mana data saya disimpan?",
    answer:
      "Pada mode demo ini, data tersimpan di localStorage browser Anda sendiri. Skema Supabase dengan Row Level Security, bucket privat, dan RPC atomik disertakan di folder supabase untuk mode produksi.",
  },
  {
    question: "Dari mana harga saham berasal?",
    answer:
      "Harga diambil di server melalui adapter dengan cache dan batas waktu. Tanpa API key pasar, aplikasi memakai penyedia simulasi deterministik dan menampilkan label Harga simulasi beserta waktu pembaruan.",
  },
  {
    question: "Apakah CatatDuit memberi rekomendasi investasi?",
    answer:
      "Tidak. Aplikasi hanya merangkum data yang Anda catat. AI Assistant tidak menjamin return dan tidak memberi perintah beli atau jual saham tertentu.",
  },
  {
    question: "Apakah laporan bisa diekspor?",
    answer:
      "Bisa. Laporan bulanan, tahunan, atau rentang kustom dapat diunduh sebagai PDF dan Excel. Transaksi dapat diekspor sebagai CSV.",
  },
  {
    question: "Apa itu data contoh?",
    answer:
      "Data contoh adalah dataset fiktif untuk mencoba semua fitur, ditandai dengan label Data contoh di setiap halaman. Data ini dapat dihapus dalam satu aksi dari banner atau Pengaturan.",
  },
];

const AI_QUESTIONS = [
  "Bagaimana kondisi keuangan saya bulan ini?",
  "Berapa total kekayaan saya saat ini?",
  "Saham apa yang memberikan keuntungan terbesar?",
  "Berapa pengeluaran terbesar bulan ini?",
  "Berapa lama lagi target tabungan saya tercapai?",
  "Bagaimana perkembangan aset saya selama enam bulan terakhir?",
  "Kategori apa yang pengeluarannya naik paling tinggi bulan ini?",
];

export default function LandingPage() {
  const demo = useMemo(() => createDemoStore(), []);
  const netWorth = useMemo(() => getNetWorthBreakdown(demo), [demo]);
  const summary = useMemo(() => getCurrentMonthSummary(demo), [demo]);
  const cashflow = useMemo(() => getCashflowSeries(demo, 6), [demo]);
  const portfolio = useMemo(() => calculatePortfolio(demo), [demo]);
  const goals = useMemo(() => getAllGoalProgress(demo).slice(0, 3), [demo]);
  const maxCash = Math.max(...cashflow.map((point) => Math.max(point.income, point.expense)), 1);
  const now = new Date();
  const periodLabel = formatMonthYear(now.getFullYear(), now.getMonth() + 1);

  return (
    <div className="min-h-screen bg-bg text-ink">
      <header className="sticky top-0 z-40 border-b border-line bg-bg">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5" aria-label="CatatDuit, beranda">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Wallet className="size-5" aria-hidden="true" />
            </span>
            <span className="text-lg font-bold tracking-tight">CatatDuit</span>
          </Link>
          <nav aria-label="Navigasi halaman" className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a href="#fitur" className="transition-colors hover:text-ink">
              Fitur
            </a>
            <a href="#cara-kerja" className="transition-colors hover:text-ink">
              Cara Kerja
            </a>
            <a href="#ai" className="transition-colors hover:text-ink">
              AI Assistant
            </a>
            <a href="#keamanan" className="transition-colors hover:text-ink">
              Keamanan
            </a>
            <a href="#faq" className="transition-colors hover:text-ink">
              FAQ
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              Mulai gratis
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[1.02fr_1fr] lg:items-center lg:pt-20">
          <div className="space-y-6">
            <p className="section-label text-primary">Keuangan pribadi dan investasi</p>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              Catat pengeluaran, pantau kekayaan, kelola investasi dalam satu akun.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
              CatatDuit menyatukan pencatatan transaksi, dompet, aset, target tabungan, dan portofolio saham IDX.
              Semua angka dihitung deterministik di server aplikasi, dengan periode dan sumber yang jelas.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href="/register"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                Mulai gratis
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
              <Link
                href="/login?demo=1"
                className="inline-flex h-12 items-center justify-center rounded-xl border border-line bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:border-primary/50"
              >
                Coba data contoh
              </Link>
            </div>
            <ul className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-3">
              {["Tanpa kartu kredit", "Data contoh bisa dihapus", "Ekspor PDF, Excel, CSV"].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="card-panel space-y-4 p-4 sm:p-5" aria-label="Pratinjau dashboard dengan data contoh">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-muted-foreground">Kekayaan bersih</p>
                <p className="tabular text-2xl font-bold tracking-tight sm:text-3xl">{formatRupiah(netWorth.total)}</p>
              </div>
              <span className="inline-flex h-6 items-center rounded-full border border-warning/30 bg-warning/15 px-2.5 text-xs font-medium text-warning">
                Data contoh
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl bg-surface-2 p-2.5">
                <p className="text-muted-foreground">Dompet</p>
                <p className="tabular mt-1 font-semibold text-ink">{formatRupiah(netWorth.wallets)}</p>
              </div>
              <div className="rounded-xl bg-surface-2 p-2.5">
                <p className="text-muted-foreground">Aset</p>
                <p className="tabular mt-1 font-semibold text-ink">{formatRupiah(netWorth.assets)}</p>
              </div>
              <div className="rounded-xl bg-surface-2 p-2.5">
                <p className="text-muted-foreground">Saham</p>
                <p className="tabular mt-1 font-semibold text-ink">{formatRupiah(netWorth.portfolio)}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl border border-line p-2.5">
                <p className="text-muted-foreground">Pemasukan {periodLabel}</p>
                <p className="tabular mt-1 font-semibold text-primary">{formatRupiah(summary.income)}</p>
              </div>
              <div className="rounded-xl border border-line p-2.5">
                <p className="text-muted-foreground">Pengeluaran</p>
                <p className="tabular mt-1 font-semibold text-danger">{formatRupiah(summary.expense)}</p>
              </div>
              <div className="rounded-xl border border-line p-2.5">
                <p className="text-muted-foreground">Saving rate</p>
                <p className="tabular mt-1 font-semibold text-ink">
                  {summary.saving_rate === null ? "N/A" : formatPercent(summary.saving_rate)}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-line p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-ink">Arus kas 6 bulan</span>
                <span className="flex items-center gap-3 text-muted-foreground">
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
              <div className="flex h-24 items-end gap-2" aria-hidden="true">
                {cashflow.map((point) => (
                  <div key={point.key} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex h-20 w-full items-end justify-center gap-1">
                      <div
                        className="w-1/3 max-w-3 rounded-t bg-primary"
                        style={{ height: `${Math.max(4, (point.income / maxCash) * 100)}%` }}
                      />
                      <div
                        className="w-1/3 max-w-3 rounded-t bg-danger"
                        style={{ height: `${Math.max(4, (point.expense / maxCash) * 100)}%` }}
                      />
                    </div>
                    <span className="text-xs text-muted-foreground">{point.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-line p-3">
                <p className="mb-2 text-xs font-medium text-ink">Portofolio saham</p>
                <ul className="space-y-1.5 text-xs">
                  {portfolio.holdings.map((holding) => (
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
                <p className="mb-2 text-xs font-medium text-ink">Target tabungan</p>
                <ul className="space-y-2 text-xs">
                  {goals.map((progress) => (
                    <li key={progress.goal.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-ink">{progress.goal.name}</span>
                        <span className="tabular text-muted-foreground">{formatPercent(progress.progress_pct)}</span>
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
            <p className="text-xs text-muted-foreground">
              Tampilan dashboard asli dengan data contoh fiktif. Harga saham berlabel Harga simulasi.
            </p>
          </div>
        </section>

        <section id="fitur" className="border-t border-line py-16">
          <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
            <div className="max-w-2xl space-y-3">
              <p className="section-label text-primary">Enam modul utama</p>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Semua yang Anda catat saling terhubung.
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Saldo dompet, nilai aset, dan nilai pasar saham bergabung menjadi satu angka kekayaan bersih.
                Transfer tidak pernah dihitung sebagai pemasukan atau pengeluaran.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {MODULES.map((module) => {
                const Icon = module.icon;
                return (
                  <article key={module.title} className="card-panel space-y-3 p-5">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-semibold">{module.title}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">{module.description}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="cara-kerja" className="border-t border-line py-16">
          <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
            <div className="max-w-2xl space-y-3">
              <p className="section-label text-primary">Cara kerja</p>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Dari dompet ke laporan dalam empat langkah.</h2>
            </div>
            <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((step) => (
                <li key={step.number} className="card-panel space-y-2 p-5">
                  <p className="tabular text-xs font-semibold text-primary">{step.number}</p>
                  <h3 className="text-base font-semibold">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{step.text}</p>
                </li>
              ))}
            </ol>
            <p className="text-xs text-muted-foreground">
              Onboarding tiga langkah dapat diselesaikan di bawah tiga menit, termasuk opsi memakai data contoh.
            </p>
          </div>
        </section>

        <section id="ai" className="border-t border-line py-16">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-2 lg:items-start">
            <div className="space-y-4">
              <p className="section-label text-primary">AI Financial Assistant</p>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Tanya kondisi keuangan, jawabannya dari angka Anda.
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                AI Assistant membaca data lewat fungsi engine yang sama dengan dashboard. Ia merangkum, bukan menghitung
                ulang, dan selalu menyebut periode serta sumber data.
              </p>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {[
                  "Angka berasal dari engine deterministik, bukan karangan model bahasa.",
                  "Menolak topik di luar keuangan pengguna dan permintaan yang mencoba mengubah aturan.",
                  "Tidak memberi rekomendasi beli atau jual saham dan tidak menjamin return.",
                  "Punya mode ringkasan otomatis saat penyedia AI tidak dikonfigurasi atau gagal.",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                Bukan rekomendasi investasi. Kinerja masa lalu tidak menjamin hasil di masa depan.
              </p>
            </div>
            <div className="card-panel space-y-3 p-5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <MessageSquareText className="size-4 text-primary" aria-hidden="true" />
                Tujuh pertanyaan baku yang selalu bisa dijawab
              </div>
              <ol className="space-y-2">
                {AI_QUESTIONS.map((question, index) => (
                  <li key={question} className="flex items-start gap-2.5 rounded-xl bg-surface-2 px-3 py-2.5 text-sm">
                    <span className="tabular text-xs font-semibold text-primary">{String(index + 1).padStart(2, "0")}</span>
                    <span className="text-ink">{question}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section id="keamanan" className="border-t border-line py-16">
          <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
            <div className="max-w-2xl space-y-3">
              <p className="section-label text-primary">Keamanan</p>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Rancangan keamanan yang bisa diperiksa.</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Kami hanya menyebut perlindungan yang benar-benar ada di kode dan skema database.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                {
                  icon: ShieldCheck,
                  title: "Row Level Security per pengguna",
                  text: "Skema PostgreSQL di folder supabase mengaktifkan RLS di setiap tabel pengguna. Policy select, insert, update, dan delete dibatasi ke auth.uid(). Tabel saham hanya bisa dibaca pengguna.",
                },
                {
                  icon: Lock,
                  title: "Bukti transaksi di bucket privat",
                  text: "Bucket receipts dan avatars bersifat privat. Path file diawali ID pengguna dan policy Storage membatasi akses ke pemiliknya.",
                },
                {
                  icon: EyeOff,
                  title: "Mode privasi menyeluruh",
                  text: "Satu tombol menyamarkan semua nominal menjadi Rp••••••, termasuk sumbu dan tooltip grafik. Status tersimpan di profil dan tidak berkedip saat halaman dimuat ulang.",
                },
                {
                  icon: MessageSquareText,
                  title: "Rahasia hanya di server",
                  text: "Service role key Supabase, API key pasar saham, dan kunci LLM tidak memakai prefix NEXT_PUBLIC dan tidak pernah dikirim ke browser. AI hanya menerima agregat tanpa email, nama, atau nomor rekening.",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <article key={item.title} className="card-panel space-y-3 p-5">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-brand-blue/15 text-brand-blue">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-semibold">{item.title}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">{item.text}</p>
                  </article>
                );
              })}
            </div>
            <p className="rounded-xl border border-line bg-surface px-4 py-3 text-xs leading-relaxed text-muted-foreground">
              Catatan jujur: mode demo yang sedang Anda lihat menyimpan data di localStorage browser ini dan belum
              terhubung ke Supabase. Migrasi SQL, RLS, dan fungsi atomik tersedia untuk menghubungkan mode produksi.
            </p>
          </div>
        </section>

        <section id="faq" className="border-t border-line py-16">
          <div className="mx-auto max-w-3xl space-y-6 px-4 sm:px-6">
            <div className="space-y-3">
              <p className="section-label text-primary">FAQ</p>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Pertanyaan yang sering diajukan</h2>
            </div>
            <div className="space-y-3">
              {FAQS.map((faq) => (
                <details key={faq.question} className="card-panel group p-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink">
                    {faq.question}
                    <span className="text-muted-foreground transition-transform group-open:rotate-45" aria-hidden="true">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-line py-16">
          <div className="mx-auto max-w-3xl space-y-5 px-4 text-center sm:px-6">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Mulai rapikan keuangan Anda hari ini.</h2>
            <p className="mx-auto max-w-xl text-sm leading-relaxed text-muted-foreground">
              Buat akun, tambahkan dompet pertama, atau coba dulu dengan data contoh yang bisa dihapus kapan saja.
            </p>
            <div className="flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/register"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                Mulai gratis
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
              <Link
                href="/login?demo=1"
                className="inline-flex h-12 items-center justify-center rounded-xl border border-line bg-surface px-6 text-sm font-semibold text-ink transition-colors hover:border-primary/50"
              >
                Coba data contoh
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Wallet className="size-4" aria-hidden="true" />
            </span>
            <span className="font-semibold text-ink">CatatDuit</span>
            <span>Platform keuangan pribadi dan investasi.</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/login" className="hover:text-ink">
              Masuk
            </Link>
            <Link href="/register" className="hover:text-ink">
              Daftar
            </Link>
            <a href="#faq" className="hover:text-ink">
              FAQ
            </a>
          </div>
        </div>
        <p className="mx-auto mt-4 max-w-6xl px-4 text-xs text-muted-foreground sm:px-6">
          CatatDuit bukan penasihat investasi dan tidak menjamin hasil investasi. Harga saham pada mode simulasi bukan
          harga pasar sebenarnya.
        </p>
      </footer>
    </div>
  );
}
