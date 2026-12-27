import { REGISTRATION_ENABLED } from "./auth-flags";

export type PricingTierCode = "free" | "catat" | "pantau" | "bareng";
export type BillingCycle = "monthly" | "yearly" | "lifetime";

export interface PricingTier {
  code: PricingTierCode;
  name: string;
  tagline: string;
  focus: string;
  monthlyPrice: number;
  yearlyPrice: number;
  lifetimePrice?: number;
  lifetime?: boolean;
  highlight?: boolean;
  cardFeatures: string[];
  note?: string;
}

export const ANNUAL_DISCOUNT_PERCENT = 12;

export const PRICING_TIERS: PricingTier[] = [
  {
    code: "free",
    name: "Gratis",
    tagline: "Mulai dari satu dompet",
    focus: "Coba-coba",
    monthlyPrice: 0,
    yearlyPrice: 0,
    cardFeatures: [
      "1 dompet aktif",
      "Transaksi manual tanpa batas",
      "1 anggaran dan 1 target",
      "Dashboard dan mode privasi",
      "Export data pribadi",
    ],
    note: "Tanpa AI, scan struk, pengingat, Bot Telegram, dan download laporan.",
  },
  {
    code: "catat",
    name: "Catat",
    tagline: "Rutin mencatat, lebih rapi",
    focus: "Pengguna harian",
    monthlyPrice: 0,
    yearlyPrice: 0,
    lifetimePrice: 99_000,
    lifetime: true,
    cardFeatures: [
      "3 dompet, 5 anggaran, 3 target",
      "10 aset non-kas dan 5 saham",
      "Watchlist hingga 10 saham",
      "AI Assistant penuh 20 pesan/bulan",
      "Download laporan PDF, Excel, CSV",
      "5 pengingat dan Bot Telegram",
    ],
    note: "Sekali bayar untuk akses selamanya. Scan struk tersedia mulai paket Pantau.",
  },
  {
    code: "pantau",
    name: "Pantau",
    tagline: "Keuangan menyeluruh dengan AI",
    focus: "Pengguna aktif",
    monthlyPrice: 24_900,
    yearlyPrice: 262_900,
    highlight: true,
    cardFeatures: [
      "Dompet, anggaran, target, aset tanpa batas",
      "AI Assistant 300 pesan/bulan",
      "Scan struk 50 per bulan",
      "Analitik dan laporan lanjutan",
      "Portofolio lengkap dengan dividen",
      "Termasuk paket Catat selamanya",
    ],
  },
  {
    code: "bareng",
    name: "Bareng",
    tagline: "Kelola keuangan bersama",
    focus: "Keluarga / tim",
    monthlyPrice: 49_900,
    yearlyPrice: 526_900,
    cardFeatures: [
      "Semua fitur Pantau",
      "Ruang Bersama hingga 5 anggota",
      "AI Assistant tanpa batas",
      "Scan struk tanpa batas",
      "Dashboard dan laporan gabungan",
      "Termasuk paket Catat selamanya",
    ],
    note: "Termasuk peran owner, admin, anggota, hanya lihat.",
  },
];

export function priceForTier(tier: PricingTier, cycle: BillingCycle): number {
  if (tier.lifetime) return tier.lifetimePrice ?? 0;
  if (cycle === "lifetime") return 0;
  return cycle === "yearly" ? tier.yearlyPrice : tier.monthlyPrice;
}

export function annualSavings(tier: PricingTier): number {
  if (tier.lifetime || tier.monthlyPrice <= 0) return 0;
  return Math.max(0, tier.monthlyPrice * 12 - tier.yearlyPrice);
}

export function equivalentMonthly(tier: PricingTier): number {
  if (tier.lifetime || tier.yearlyPrice <= 0) return 0;
  return Math.round(tier.yearlyPrice / 12);
}

export function resolveBillingCycle(
  tier: PricingTier | null | undefined,
  value: string | null | undefined,
): BillingCycle | null {
  if (!tier || (tier.monthlyPrice <= 0 && !tier.lifetime)) return null;
  if (tier.lifetime) {
    if (!value || value === "lifetime" || value === "monthly" || value === "yearly") return "lifetime";
    return null;
  }
  return value === "monthly" || value === "yearly" ? value : null;
}

export function storedBillingCycle(cycle: BillingCycle): "monthly" | "yearly" {
  return cycle === "lifetime" ? "yearly" : cycle;
}

export function billingCycleLabel(planCode: string | null | undefined, cycle: string | null | undefined): string {
  if (planCode === "catat") return "Sekali bayar (selamanya)";
  if (cycle === "yearly") return "Tahunan (12 bulan)";
  if (cycle === "monthly") return "Bulanan (1 bulan)";
  return "—";
}

export function planCheckoutHref(tier: PricingTier, cycle: BillingCycle): string {
  if (tier.monthlyPrice === 0 && !tier.lifetime) return REGISTRATION_ENABLED ? "/register" : "/login";
  if (tier.lifetime) return `/checkout?plan=${tier.code}&billing=lifetime`;
  return `/checkout?plan=${tier.code}&billing=${cycle === "lifetime" ? "yearly" : cycle}`;
}
