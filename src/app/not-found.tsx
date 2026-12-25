import Link from "next/link";
import { ArrowLeft, Compass, LayoutDashboard } from "lucide-react";
import { LogoMark, LogoWordmark } from "@/components/logo";

export default function NotFound() {
  return (
    <main className="nf-page">
      <div className="nf-grid" aria-hidden="true" />
      <div className="nf-shell">
        <Link href="/" className="nf-brand" aria-label="PantauDuit, ke halaman utama">
          <LogoMark className="size-8" />
          <LogoWordmark className="text-base" />
        </Link>

        <div className="nf-code-wrap" aria-hidden="true">
          <span className="nf-code" data-text="404">
            404
          </span>
        </div>

        <p className="nf-badge">
          <Compass className="size-3.5" aria-hidden="true" />
          Halaman tidak ditemukan
        </p>

        <h1 className="nf-title">Sepertinya halaman ini belum tercatat.</h1>
        <p className="nf-desc">
          Alamat yang kamu buka tidak ada, sudah dipindahkan, atau salah ketik. Catatan keuanganmu tetap aman di
          tempatnya.
        </p>

        <div className="nf-ledger" aria-hidden="true">
          <div className="nf-ledger-row">
            <span>Status</span>
            <span className="nf-ledger-strong">Tidak ditemukan</span>
          </div>
          <div className="nf-ledger-row">
            <span>Kode kesalahan</span>
            <span className="tabular nf-ledger-strong">404</span>
          </div>
          <div className="nf-ledger-row">
            <span>Rekomendasi</span>
            <span className="nf-ledger-strong">Kembali ke beranda</span>
          </div>
        </div>

        <div className="nf-actions">
          <Link href="/" className="nf-btn nf-btn-primary">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Kembali ke beranda
          </Link>
          <Link href="/dashboard" className="nf-btn nf-btn-secondary">
            <LayoutDashboard className="size-4" aria-hidden="true" />
            Buka dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
