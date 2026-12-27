"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CircleCheck,
  CircleX,
  Clock,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { LandingNav } from "../../landing-motion";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { PRICING_TIERS } from "@/lib/pricing";
import { formatDateTimeID, formatRupiah } from "@/lib/format";
import { useStore } from "@/lib/store";

interface PaymentOrderRow {
  merchant_order_id: string;
  plan_code: string;
  billing_cycle: string;
  amount: number;
  status: string;
  paid_at: string | null;
}

export function CheckoutStatusClient() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("order") ?? searchParams.get("merchantOrderId") ?? "";
  const { refreshPlan } = useStore();
  const [order, setOrder] = useState<PaymentOrderRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncedOrderRef = useRef<string | null>(null);

  const loadOrder = useCallback(async () => {
    if (!orderId) {
      setLoading(false);
      setError("Nomor pesanan tidak ditemukan pada tautan.");
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setLoading(false);
      setError("Status pembayaran memerlukan koneksi Supabase.");
      return;
    }
    const { data, error: queryError } = await supabase
      .from("payment_orders")
      .select("merchant_order_id, plan_code, billing_cycle, amount, status, paid_at")
      .eq("merchant_order_id", orderId)
      .maybeSingle();
    if (queryError) {
      setError("Status pembayaran belum bisa dibaca. Coba muat ulang halaman.");
    } else {
      setError(null);
      setOrder((data as PaymentOrderRow | null) ?? null);
    }
    setLoading(false);
  }, [orderId]);

  const syncOrder = useCallback(async () => {
    if (!orderId) return;
    setChecking(true);
    setSyncError(null);
    try {
      const response = await fetch("/api/payments/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
        cache: "no-store",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        setSyncError(payload?.error ?? "Status pembayaran belum bisa dicek ke Duitku.");
      }
      await loadOrder();
    } catch {
      setSyncError("Tidak dapat memeriksa status pembayaran ke server.");
    } finally {
      setChecking(false);
    }
  }, [orderId, loadOrder]);

  useEffect(() => {
    // Muat status setelah mount; pembaruan state terjadi dari hasil query async.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    if (order?.status !== "pending") return;
    const timer = window.setInterval(() => {
      void loadOrder();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [order?.status, loadOrder]);

  useEffect(() => {
    if (!orderId || order?.status !== "pending" || syncedOrderRef.current === orderId) return;
    syncedOrderRef.current = orderId;
    void syncOrder();
  }, [orderId, order?.status, syncOrder]);

  useEffect(() => {
    if (order?.status === "paid") void refreshPlan();
  }, [order?.status, refreshPlan]);

  const tier = order ? PRICING_TIERS.find((item) => item.code === order.plan_code) : null;
  const planName = tier?.name ?? order?.plan_code ?? "paket";
  const isLifetime = order?.plan_code === "catat";
  const isYearly = order?.billing_cycle === "yearly";

  return (
    <div className="landing checkout-page min-h-screen text-ink">
      <LandingNav />
      <main className="checkout-main">
        <div className="checkout-wrap">
          <div className="checkout-status-card">
            {loading ? (
              <div className="checkout-message">
                <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
                <p>Memeriksa status pembayaran...</p>
              </div>
            ) : error ? (
              <div className="checkout-message">
                <h1>Status belum tersedia</h1>
                <p>{error}</p>
                <Link href="/pricing" className="checkout-button checkout-button-secondary">
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Kembali ke harga
                </Link>
              </div>
            ) : !order ? (
              <div className="checkout-message">
                <h1>Pesanan tidak ditemukan</h1>
                <p>Pastikan kamu masuk dengan akun yang sama saat membuat pembayaran.</p>
                <Link href="/pricing" className="checkout-button checkout-button-secondary">
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Kembali ke harga
                </Link>
              </div>
            ) : order.status === "paid" ? (
              <div className="checkout-message">
                <span className="checkout-status-icon is-success">
                  <CircleCheck className="size-7" aria-hidden="true" />
                </span>
                <h1>Pembayaran berhasil</h1>
                <p>
                  Paket <strong className="text-ink">{planName}</strong>{" "}
                  {isLifetime ? "(selamanya)" : isYearly ? "(tahunan)" : "(bulanan)"} sudah aktif untuk akunmu.
                </p>
                <dl className="checkout-status-details">
                  <div>
                    <dt>Nomor pesanan</dt>
                    <dd className="tabular break-all">{order.merchant_order_id}</dd>
                  </div>
                  <div>
                    <dt>Total dibayar</dt>
                    <dd className="tabular">{formatRupiah(order.amount)}</dd>
                  </div>
                  {order.paid_at ? (
                    <div>
                      <dt>Waktu pembayaran</dt>
                      <dd>{formatDateTimeID(order.paid_at)}</dd>
                    </div>
                  ) : null}
                </dl>
                <div className="checkout-message-actions">
                  <Link href="/dashboard" className="checkout-button">
                    Ke dashboard
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                  <Link href="/pricing" className="checkout-button checkout-button-secondary">
                    Lihat paket lain
                  </Link>
                </div>
              </div>
            ) : order.status === "pending" ? (
              <div className="checkout-message">
                <span className="checkout-status-icon is-pending">
                  <Clock className="size-7" aria-hidden="true" />
                </span>
                <h1>Menunggu pembayaran</h1>
                <p>
                  Selesaikan pembayaran paket <strong className="text-ink">{planName}</strong> sebesar{" "}
                  <strong className="tabular text-ink">{formatRupiah(order.amount)}</strong>. Halaman ini akan
                  memperbarui status otomatis setelah Duitku mengonfirmasi pembayaran.
                </p>
                <dl className="checkout-status-details">
                  <div>
                    <dt>Nomor pesanan</dt>
                    <dd className="tabular break-all">{order.merchant_order_id}</dd>
                  </div>
                  <div>
                    <dt>Siklus</dt>
                    <dd>{isLifetime ? "Sekali bayar (selamanya)" : isYearly ? "Tahunan (12 bulan)" : "Bulanan (1 bulan)"}</dd>
                  </div>
                </dl>
                {syncError ? (
                  <p role="alert" className="text-xs text-danger">
                    {syncError}
                  </p>
                ) : null}
                <div className="checkout-message-actions">
                  <button
                    type="button"
                    className="checkout-button"
                    onClick={() => {
                      void syncOrder();
                    }}
                    disabled={checking}
                  >
                    <RefreshCw className={`size-4${checking ? " animate-spin" : ""}`} aria-hidden="true" />
                    {checking ? "Memeriksa..." : "Cek status sekarang"}
                  </button>
                  <Link href="/pricing" className="checkout-button checkout-button-secondary">
                    Kembali ke harga
                  </Link>
                </div>
              </div>
            ) : (
              <div className="checkout-message">
                <span className="checkout-status-icon is-failed">
                  <CircleX className="size-7" aria-hidden="true" />
                </span>
                <h1>Pembayaran tidak berhasil</h1>
                <p>
                  Pembayaran paket {planName} gagal atau dibatalkan. Tidak ada dana yang tertarik dari akunmu. Kamu bisa
                  mencoba lagi kapan saja.
                </p>
                <div className="checkout-message-actions">
                  <Link
                    href={`/checkout?plan=${order.plan_code}&billing=${isLifetime ? "lifetime" : order.billing_cycle}`}
                    className="checkout-button"
                  >
                    Coba bayar lagi
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                  <Link href="/pricing" className="checkout-button checkout-button-secondary">
                    Kembali ke harga
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
