import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutClient } from "./checkout-client";
import "../landing.css";
import "./checkout.css";

export const metadata: Metadata = {
  title: "Checkout",
  description: "Selesaikan pembayaran paket PantauDuit melalui Duitku.",
};

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="checkout-loading">
          <p>Memuat checkout...</p>
        </div>
      }
    >
      <CheckoutClient />
    </Suspense>
  );
}
