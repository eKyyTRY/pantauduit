import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutStatusClient } from "./status-client";
import "../../landing.css";
import "../checkout.css";

export const metadata: Metadata = {
  title: "Status Pembayaran",
  description: "Status pembayaran paket PantauDuit.",
};

export default function CheckoutStatusPage() {
  return (
    <Suspense
      fallback={
        <div className="checkout-loading">
          <p>Memeriksa status pembayaran...</p>
        </div>
      }
    >
      <CheckoutStatusClient />
    </Suspense>
  );
}
