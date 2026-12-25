import { REGISTRATION_ENABLED } from "./auth-flags";

export type PricingTierCode = "free" | "catat" | "pantau" | "bareng";
export type BillingCycle = "monthly" | "yearly";

export interface PricingTier {
  code: PricingTierCode;
  name: string;
  tagline: string;
  focus: string;
  monthlyPrice: number;
  yearlyPrice: number;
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
    monthlyPrice: 9_900,
    yearlyPrice: 104_500,
    cardFeatures: [
      "3 dompet, 5 anggaran, 3 target",
      "10 aset non-kas dan 5 saham",
      "Watchlist hingga 10 saham",
      "AI Assistant penuh 20 pesan/bulan",
      "Download laporan PDF, Excel, CSV",
      "5 pengingat dan Bot Telegram",
    ],
    note: "Scan struk tersedia mulai paket Pantau.",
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
    ],
    note: "Termasuk peran owner, admin, anggota, hanya lihat.",
  },
];

export function priceForTier(tier: PricingTier, cycle: BillingCycle): number {
  return cycle === "yearly" ? tier.yearlyPrice : tier.monthlyPrice;
}

export function annualSavings(tier: PricingTier): number {
  return Math.max(0, tier.monthlyPrice * 12 - tier.yearlyPrice);
}

export function equivalentMonthly(tier: PricingTier): number {
  return Math.round(tier.yearlyPrice / 12);
}

export function planCheckoutHref(tier: PricingTier, cycle: BillingCycle): string {
  if (tier.monthlyPrice === 0) return REGISTRATION_ENABLED ? "/register" : "/login";
  return `/checkout?plan=${tier.code}&billing=${cycle}`;
}
