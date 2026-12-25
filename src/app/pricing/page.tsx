import type { Metadata } from "next";
import { PricingClient } from "./pricing-client";
import "../landing.css";
import "./pricing.css";

export const metadata: Metadata = {
  title: "Harga",
  description:
    "Bandingkan paket PantauDuit: Gratis, Catat, Pantau, dan Bareng. Bayar bulanan atau tahunan dengan diskon 12%.",
};

export default function PricingPage() {
  return <PricingClient />;
}
