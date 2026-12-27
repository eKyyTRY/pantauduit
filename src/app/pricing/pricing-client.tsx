"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeftRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  CircleCheck,
  Download,
  EyeOff,
  Lock,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { LogoMark } from "@/components/logo";
import { FooterContactColumn } from "@/components/site-contact";
import { REGISTRATION_ENABLED } from "@/lib/auth-flags";
import { formatRupiah } from "@/lib/format";
import {
  annualSavings,
  equivalentMonthly,
  planCheckoutHref,
  PRICING_TIERS,
  priceForTier,
  type BillingCycle,
} from "@/lib/pricing";
import { LandingNav } from "../landing-motion";

const SHARED_GUARANTEES = [
  {
    icon: EyeOff,
    title: "Mode privasi",
    text: "Samarkan semua nominal di layar, grafik, dan bot Telegram saat kamu sedang di tempat umum.",
  },
  {
    icon: Download,
    title: "Export data pribadi",
    text: "Unduh data keuanganmu kapan saja, tanpa perlu menghubungi dukungan atau membayar tambahan.",
  },
  {
    icon: ShieldCheck,
    title: "Isolasi data per akun",
    text: "Setiap tabel dilindungi Row Level Security, jadi hanya kamu yang bisa membaca datamu sendiri.",
  },
  {
    icon: Trash2,
    title: "Hapus akun permanen",
    text: "Hapus akun beserta seluruh datanya dari halaman pengaturan, tanpa proses berbelit.",
  },
  {
    icon: BadgeCheck,
    title: "Tanpa iklan",
    text: "Tidak ada iklan, tidak ada penjualan data, dan tidak ada tawaran produk keuangan pihak ketiga.",
  },
  {
    icon: ArrowLeftRight,
    title: "Bebas pindah paket",
    text: "Upgrade atau downgrade kapan saja. Data lama tetap tersimpan dan bisa dibaca setelahnya.",
  },
];

const PRICING_FAQS = [
  {
    question: "Apakah paket Gratis benar-benar gratis?",
    answer:
      "Ya. Paket Gratis bisa dipakai tanpa biaya bulanan dan tanpa kartu kredit. Kamu bisa mencatat transaksi manual, memakai satu dompet, satu anggaran, dan satu target tabungan.",
  },
  {
    question: "Apa bedanya tagihan bulanan dan tahunan?",
    answer:
      "Paket Catat dibayar sekali untuk akses selamanya. Paket Pantau dan Bareng bisa dibayar bulanan atau tahunan; tagihan tahunan berlaku 12 bulan dengan diskon 12% dibanding harga bulanan.",
  },
  {
    question: "Apakah paket Pantau dan Bareng termasuk paket Catat?",
    answer:
      "Ya. Setiap pembayaran paket Pantau atau Bareng otomatis memberi akses paket Catat selamanya, termasuk setelah masa langganan Pantau atau Bareng berakhir.",
  },
  {
    question: "Apakah bisa upgrade atau downgrade paket?",
    answer:
      "Bisa. Saat upgrade, fitur baru langsung aktif. Saat downgrade atau berhenti berlangganan, data lama tetap bisa dibaca dan diexport, dan pembeli Pantau atau Bareng tetap memiliki paket Catat selamanya.",
  },
  {
    question: "Apakah scan struk tersedia di paket Catat?",
    answer:
      "Tidak. Scan struk tersedia mulai paket Pantau dengan kuota 50 struk per bulan, dan tanpa batas di paket Bareng.",
  },
  {
    question: "Apakah AI Assistant di paket Catat dibatasi?",
    answer:
      "Paket Catat mendapat fitur AI Assistant penuh dengan kuota 20 pesan per bulan. Kuota ini berlaku untuk chat di aplikasi dan chat AI di bot Telegram.",
  },
  {
    question: "Apa yang terjadi pada data saya jika berhenti berlangganan?",
    answer:
      "Data transaksi, dompet, aset, dan portofolio tetap tersimpan dan bisa dibaca serta diexport. Kamu hanya tidak bisa menambah data atau memakai fitur yang berada di atas paket aktif.",
  },
  {
    question: "Apakah paket Bareng benar-benar tanpa batas?",
    answer:
      "Kuota AI Assistant dan scan struk di paket Bareng tidak dibatasi. Penggunaan tetap mengikuti kebijakan penggunaan wajar untuk mencegah penyalahgunaan otomatis.",
  },
];

export function PricingClient() {
  const [billing, setBilling] = useState<BillingCycle>("monthly");
  const isYearly = billing === "yearly";

  return (
    <div className="landing pricing-page min-h-screen text-ink">
      <LandingNav />

      <main className="pricing-main">
        <section className="pricing-hero">
          <div className="pricing-wrap">
            <p className="hero-kicker pricing-kicker-center">Harga PantauDuit</p>
            <h1>
              Mulai <span className="hero-title-accent">gratis</span>, upgrade saat butuh.
            </h1>
            <p className="pricing-lead">
              Catat transaksi harian tanpa biaya. Saat butuh AI, scan struk, laporan lanjutan, atau Ruang Bersama,
              pilih paket yang paling pas.
            </p>

            <div className="pricing-toggle" role="group" aria-label="Pilih siklus pembayaran">
              <button
                type="button"
                aria-pressed={!isYearly}
                className={!isYearly ? "is-active" : undefined}
                onClick={() => setBilling("monthly")}
              >
                Bulanan
              </button>
              <button
                type="button"
                aria-pressed={isYearly}
                className={isYearly ? "is-active" : undefined}
                onClick={() => setBilling("yearly")}
              >
                Tahunan
                <span className="pricing-toggle-save">Hemat 12%</span>
              </button>
            </div>
            <p className="pricing-toggle-note" aria-live="polite">
              {isYearly
                ? "Harga tahunan sudah termasuk diskon 12% dibanding bayar bulanan untuk Pantau dan Bareng. Catat tetap sekali bayar selamanya."
                : "Ganti ke tahunan untuk hemat 12% di Pantau dan Bareng. Catat sekali bayar selamanya."}
            </p>
          </div>
        </section>

        <section className="pricing-plans" aria-label="Daftar paket PantauDuit">
          <div className="pricing-wrap">
            <div className="pricing-grid">
              {PRICING_TIERS.map((tier) => {
                const isFree = tier.code === "free";
                const isLifetime = Boolean(tier.lifetime);
                const price = priceForTier(tier, billing);
                return (
                  <article
                    key={tier.code}
                    className={`pricing-card${tier.highlight ? " is-highlight" : ""}${isLifetime ? " is-lifetime" : ""}`}
                  >
                    {tier.highlight ? <span className="pricing-badge">Paling pas</span> : null}

                    <div className="pricing-card-head">
                      <p className="pricing-focus">{tier.focus}</p>
                      <h2>{tier.name}</h2>
                      <p className="pricing-tagline">{tier.tagline}</p>
                    </div>

                    <div className="pricing-price-block">
                      {isLifetime ? <span className="pricing-lifetime-tag">Sekali bayar</span> : null}
                      <p className="pricing-price tabular">
                        {formatRupiah(price)}
                        {!isFree && !isLifetime ? <span>{isYearly ? "/tahun" : "/bulan"}</span> : null}
                      </p>
                      {isFree ? (
                        <p className="pricing-price-note">Selamanya gratis</p>
                      ) : isLifetime ? (
                        <>
                          <p className="pricing-lifetime-duration">Selamanya</p>
                          <p className="pricing-price-note">Tanpa tagihan berulang</p>
                        </>
                      ) : isYearly ? (
                        <>
                          <p className="pricing-price-note">
                            Setara {formatRupiah(equivalentMonthly(tier))}/bulan
                          </p>
                          <p className="pricing-saving">Hemat {formatRupiah(annualSavings(tier))}/tahun</p>
                        </>
                      ) : (
                        <p className="pricing-price-note">Ditagih bulanan, bisa berhenti kapan saja</p>
                      )}
                    </div>

                    <Link
                      href={planCheckoutHref(tier, billing)}
                      className={`pricing-card-cta${tier.highlight ? " is-primary" : ""}`}
                    >
                      {isFree ? (REGISTRATION_ENABLED ? "Mulai gratis" : "Masuk") : `Pilih ${tier.name}`}
                      <ArrowUpRight className="size-4" aria-hidden="true" />
                    </Link>

                    <ul className="pricing-card-features">
                      {tier.cardFeatures.map((feature) => (
                        <li key={feature}>
                          <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>

                    {tier.note ? <p className="pricing-card-note">{tier.note}</p> : null}
                  </article>
                );
              })}
            </div>

            <p className="pricing-disclaimer">
              Pembayaran diproses aman melalui Duitku. Paket berbayar aktif otomatis setelah pembayaran terkonfirmasi.
            </p>
          </div>
        </section>

        <section id="semua-paket" className="landing-section pricing-section">
          <div className="landing-wrap">
            <div className="landing-heading" data-reveal="0">
              <h2>
                Semua paket, <span className="text-primary">tanpa kompromi</span>
              </h2>
              <p>Apa pun pilihanmu, hal-hal ini selalu kamu dapat.</p>
            </div>

            <div className="pricing-shared-grid">
              {SHARED_GUARANTEES.map((item, index) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.title}
                    className="pricing-shared-card"
                    data-reveal={index}
                  >
                    <span className="pricing-shared-icon">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <h3>{item.title}</h3>
                    <p>{item.text}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="faq" className="landing-section pricing-section">
          <div className="landing-wrap">
            <div className="landing-heading">
              <h2>Pertanyaan seputar paket</h2>
              <p>Hal yang paling sering ditanyakan sebelum memilih paket berbayar.</p>
            </div>
            <div className="landing-faq-list pricing-faq-list">
              {PRICING_FAQS.map((faq, index) => (
                <details key={faq.question} className="landing-faq" name="pricing-faq" open={index === 0}>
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

        <section className="landing-section pricing-section">
          <div className="landing-wrap">
            <div className="landing-cta-panel">
              <div className="relative flex flex-col items-center gap-5 text-center">
                <span className="section-eyebrow">Siap mulai?</span>
                <h2 className="max-w-2xl text-3xl font-extrabold tracking-tight sm:text-5xl">
                  Mulai dari <span className="text-primary">paket Gratis</span> hari ini.
                </h2>
                <p className="max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Tidak perlu kartu kredit. Upgrade ke Catat, Pantau, atau Bareng kapan saja saat kamu butuh fitur
                  lebih lengkap.
                </p>
                <div className="flex flex-col justify-center gap-2.5 sm:flex-row">
                  <Link
                    href={REGISTRATION_ENABLED ? "/register" : "/login"}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-7 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                  >
                    {REGISTRATION_ENABLED ? "Daftar gratis" : "Masuk"}
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                  {REGISTRATION_ENABLED ? (
                    <Link
                      href="/login"
                      className="inline-flex h-12 items-center justify-center rounded-full border border-line bg-surface px-7 text-sm font-semibold text-ink transition-colors hover:border-primary/50"
                    >
                      Sudah punya akun? Masuk
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <div className="pricing-trust" aria-label="Jaminan PantauDuit">
        <div className="pricing-wrap pricing-trust-row">
          <span>
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
            Data dilindungi RLS
          </span>
          <span>
            <CircleCheck className="size-4 text-primary" aria-hidden="true" />
            Export data selalu tersedia
          </span>
          <span>
            <Lock className="size-4 text-primary" aria-hidden="true" />
            Mode privasi di semua paket
          </span>
        </div>
      </div>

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
            <Link href="/#manfaat" className="block text-muted-foreground transition-colors hover:text-ink">
              Manfaat
            </Link>
            <Link href="/#fitur" className="block text-muted-foreground transition-colors hover:text-ink">
              Fitur
            </Link>
            <Link href="/#telegram" className="block text-muted-foreground transition-colors hover:text-ink">
              Bot Telegram
            </Link>
            <Link href="/pricing" className="block text-muted-foreground transition-colors hover:text-ink">
              Harga
            </Link>
            <Link href="/#kontak" className="block text-muted-foreground transition-colors hover:text-ink">
              Kontak
            </Link>
          </div>
          <div className="space-y-2.5 text-xs">
            <p className="font-semibold text-ink">Akun</p>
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
          </div>
          <FooterContactColumn />
        </div>
      </footer>
    </div>
  );
}
