"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, Check, CreditCard, Loader2, Lock, ShieldCheck, Tag } from "lucide-react";
import { LandingNav } from "../landing-motion";
import { useStore } from "@/lib/store";
import { needsEmailVerification } from "@/lib/supabase/auth";
import { annualSavings, equivalentMonthly, priceForTier, resolveBillingCycle } from "@/lib/pricing";
import { findPaidTier } from "@/lib/payments";
import { formatRupiah } from "@/lib/format";

interface AppliedVoucher {
  code: string;
  description: string | null;
  discountLabel: string;
  discountAmount: number;
  finalAmount: number;
}

export function CheckoutClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { session, authReady, ready, authMode, store } = useStore();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voucherInput, setVoucherInput] = useState("");
  const [voucherApplying, setVoucherApplying] = useState(false);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [appliedVoucher, setAppliedVoucher] = useState<AppliedVoucher | null>(null);

  const planParam = searchParams.get("plan");
  const billingParam = searchParams.get("billing");
  const tier = findPaidTier(planParam);
  const billing = resolveBillingCycle(tier, billingParam);

  const nextQuery = `/checkout?plan=${planParam ?? ""}&billing=${billingParam ?? ""}`;

  useEffect(() => {
    if (!authReady || !ready) return;
    if (authMode === "supabase" && !session) {
      router.replace(`/login?next=${encodeURIComponent(nextQuery)}`);
    }
  }, [authReady, ready, authMode, session, router, nextQuery]);

  if (!tier || !billing) {
    return (
      <div className="landing checkout-page min-h-screen text-ink">
        <LandingNav />
        <main className="checkout-main">
          <div className="checkout-wrap">
            <div className="checkout-card checkout-message">
              <h1>Pilihan paket tidak valid</h1>
              <p>Paket atau siklus pembayaran yang kamu pilih tidak dikenali.</p>
              <Link href="/pricing" className="checkout-button checkout-button-secondary">
                <ArrowLeft className="size-4" aria-hidden="true" />
                Kembali ke halaman harga
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!authReady || (authMode === "supabase" && session && !ready)) {
    return (
      <div className="landing checkout-page min-h-screen text-ink">
        <LandingNav />
        <main className="checkout-main">
          <div className="checkout-wrap">
            <div className="checkout-card checkout-message">
              <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
              <p>Memuat data checkout...</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (authMode !== "supabase") {
    return (
      <div className="landing checkout-page min-h-screen text-ink">
        <LandingNav />
        <main className="checkout-main">
          <div className="checkout-wrap">
            <div className="checkout-card checkout-message">
              <h1>Pembayaran memerlukan akun cloud</h1>
              <p>
                Mode lokal tidak terhubung ke server pembayaran. Masuk dengan akun PantauDuit yang terdaftar untuk
                melanjutkan pembayaran paket {tier.name}.
              </p>
              <div className="checkout-message-actions">
                <Link href="/login" className="checkout-button">
                  Masuk ke akun
                </Link>
                <Link href="/pricing" className="checkout-button checkout-button-secondary">
                  Kembali ke harga
                </Link>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="landing checkout-page min-h-screen text-ink">
        <LandingNav />
        <main className="checkout-main">
          <div className="checkout-wrap">
            <div className="checkout-card checkout-message">
              <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
              <p>Mengarahkan ke halaman masuk...</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (needsEmailVerification(authMode, store.profile.email_verified_at)) {
    return (
      <div className="landing checkout-page min-h-screen text-ink">
        <LandingNav />
        <main className="checkout-main">
          <div className="checkout-wrap">
            <div className="checkout-card checkout-message">
              <h1>Verifikasi email dulu</h1>
              <p>Kode verifikasi diperlukan sebelum kamu bisa menyelesaikan pembayaran.</p>
              <div className="checkout-message-actions">
                <Link href="/verify-email" className="checkout-button">
                  Verifikasi email
                </Link>
                <Link href="/pricing" className="checkout-button checkout-button-secondary">
                  Kembali ke harga
                </Link>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const price = priceForTier(tier, billing);
  const finalPrice = appliedVoucher ? appliedVoucher.finalAmount : price;
  const isYearly = billing === "yearly";
  const isLifetime = billing === "lifetime";
  const email = session.email ?? store.profile.email;

  async function handleApplyVoucher() {
    if (voucherApplying || !tier || !billing) return;
    const code = voucherInput.trim();
    if (!code) {
      setVoucherError("Masukkan kode voucher.");
      return;
    }
    setVoucherApplying(true);
    setVoucherError(null);
    try {
      const response = await fetch("/api/payments/voucher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, plan: tier.code, billing }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => null)) as
        | {
            ok?: boolean;
            error?: string;
            code?: string;
            description?: string | null;
            discountLabel?: string;
            discountAmount?: number;
            finalAmount?: number;
          }
        | null;
      if (!response.ok || !data?.ok || !data.code || typeof data.discountAmount !== "number" || typeof data.finalAmount !== "number") {
        setAppliedVoucher(null);
        setVoucherError(data?.error ?? "Kode voucher tidak valid.");
        return;
      }
      setAppliedVoucher({
        code: data.code,
        description: data.description ?? null,
        discountLabel: data.discountLabel ?? "",
        discountAmount: data.discountAmount,
        finalAmount: data.finalAmount,
      });
      setVoucherInput(data.code);
    } catch {
      setVoucherError("Tidak dapat memeriksa voucher. Periksa koneksi lalu coba lagi.");
    } finally {
      setVoucherApplying(false);
    }
  }

  function handleRemoveVoucher() {
    setAppliedVoucher(null);
    setVoucherInput("");
    setVoucherError(null);
  }

  async function handlePay() {
    if (submitting || !tier || !billing) return;
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/payments/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: tier.code,
          billing,
          voucherCode: appliedVoucher?.code ?? undefined,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | { paymentUrl?: string; orderId?: string; paid?: boolean; error?: string }
        | null;
      if (!response.ok || (!data?.paymentUrl && !data?.paid)) {
        setError(data?.error ?? "Gagal membuat pembayaran. Coba lagi.");
        setSubmitting(false);
        return;
      }
      if (data.paid) {
        router.push(`/checkout/status?order=${encodeURIComponent(data.orderId ?? "")}`);
        return;
      }
      window.location.assign(data.paymentUrl as string);
    } catch {
      setError("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.");
      setSubmitting(false);
    }
  }

  return (
    <div className="landing checkout-page min-h-screen text-ink">
      <LandingNav />
      <main className="checkout-main">
        <div className="checkout-wrap">
          <Link href="/pricing" className="checkout-back">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Kembali ke harga
          </Link>

          <div className="checkout-heading">
            <p className="hero-kicker">Checkout</p>
            <h1>
              Selesaikan pembayaran <span className="hero-title-accent">{tier.name}</span>
            </h1>
            <p>Periksa ringkasan paket sebelum melanjutkan ke halaman pembayaran Duitku.</p>
          </div>

          <div className="checkout-grid">
            <section className="checkout-card" aria-labelledby="checkout-order-title">
              <h2 id="checkout-order-title">Ringkasan pesanan</h2>
              <dl className="checkout-detail-list">
                <div>
                  <dt>Paket</dt>
                  <dd>{tier.name}</dd>
                </div>
                <div>
                  <dt>Siklus</dt>
                  <dd>{isLifetime ? "Sekali bayar (selamanya)" : isYearly ? "Tahunan (12 bulan)" : "Bulanan (1 bulan)"}</dd>
                </div>
                <div>
                  <dt>Email akun</dt>
                  <dd className="break-all">{email}</dd>
                </div>
                {appliedVoucher ? (
                  <div>
                    <dt>Voucher ({appliedVoucher.code})</dt>
                    <dd className="tabular">-{formatRupiah(appliedVoucher.discountAmount)}</dd>
                  </div>
                ) : null}
                <div className="checkout-total">
                  <dt>Total bayar</dt>
                  <dd className="tabular">{formatRupiah(finalPrice)}</dd>
                </div>
              </dl>

              <div className="checkout-voucher">
                <label htmlFor="checkout-voucher-code" className="checkout-voucher-label">
                  <Tag className="size-3.5" aria-hidden="true" />
                  Kode voucher
                </label>
                {appliedVoucher ? (
                  <div className="checkout-voucher-applied">
                    <div className="min-w-0">
                      <p className="checkout-voucher-code">{appliedVoucher.code}</p>
                      <p className="checkout-voucher-desc">
                        {appliedVoucher.description || `Potongan ${appliedVoucher.discountLabel} diterapkan.`}
                      </p>
                    </div>
                    <button type="button" className="checkout-voucher-remove" onClick={handleRemoveVoucher}>
                      Hapus
                    </button>
                  </div>
                ) : (
                  <div className="checkout-voucher-row">
                    <input
                      id="checkout-voucher-code"
                      className="checkout-voucher-input"
                      value={voucherInput}
                      onChange={(event) => setVoucherInput(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void handleApplyVoucher();
                        }
                      }}
                      placeholder="Misal HEMAT50"
                      autoComplete="off"
                      maxLength={32}
                      disabled={voucherApplying}
                    />
                    <button
                      type="button"
                      className="checkout-voucher-apply"
                      onClick={() => void handleApplyVoucher()}
                      disabled={voucherApplying || !voucherInput.trim()}
                    >
                      {voucherApplying ? "Memeriksa..." : "Terapkan"}
                    </button>
                  </div>
                )}
                {voucherError ? (
                  <p className="checkout-voucher-error" role="alert">
                    {voucherError}
                  </p>
                ) : null}
              </div>

              {isLifetime ? (
                <p className="checkout-note">Sekali bayar, akses paket {tier.name} selamanya.</p>
              ) : isYearly ? (
                <p className="checkout-saving">
                  Hemat {formatRupiah(annualSavings(tier))}/tahun, setara {formatRupiah(equivalentMonthly(tier))}/bulan.
                </p>
              ) : (
                <p className="checkout-note">Ditagih bulanan, bisa berhenti kapan saja.</p>
              )}

              <ul className="checkout-features">
                {tier.cardFeatures.map((feature) => (
                  <li key={feature}>
                    <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="checkout-card checkout-pay-card" aria-labelledby="checkout-pay-title">
              <h2 id="checkout-pay-title">Metode pembayaran</h2>
              <div className="checkout-duitku-row">
                <span className="checkout-duitku-icon">
                  <CreditCard className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="checkout-duitku-title">Duitku</p>
                  <p className="checkout-duitku-desc">Virtual Account, QRIS, e-wallet, kartu, dan gerai ritel.</p>
                </div>
              </div>

              {error ? (
                <p className="checkout-error" role="alert">
                  {error}
                </p>
              ) : null}

              <button
                type="button"
                className="checkout-button checkout-button-full"
                onClick={() => void handlePay()}
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Menyiapkan pembayaran...
                  </>
                ) : finalPrice === 0 ? (
                  <>
                    Aktifkan paket dengan voucher
                    <Check className="size-4" aria-hidden="true" />
                  </>
                ) : (
                  <>
                    Bayar {formatRupiah(finalPrice)}
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </>
                )}
              </button>

              {finalPrice > 0 ? (
                <p className="checkout-safe-note">
                  <Lock className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  Kamu akan diarahkan ke halaman pembayaran Duitku yang aman.
                </p>
              ) : (
                <p className="checkout-safe-note">
                  <Tag className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  Voucher menutup seluruh biaya. Paket aktif langsung tanpa pembayaran.
                </p>
              )}
              <p className="checkout-safe-note">
                <ShieldCheck className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                Paket aktif otomatis setelah pembayaran terkonfirmasi.
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
