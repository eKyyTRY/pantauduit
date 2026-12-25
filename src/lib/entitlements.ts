import type { PricingTierCode } from "./pricing";

export type PlanCode = PricingTierCode;

export interface PlanEntitlements {
  plan: PlanCode;
  name: string;
  maxWallets: number;
  maxBudgets: number;
  maxGoals: number;
  maxAssets: number;
  maxStocks: number;
  maxWatchlist: number;
  maxReminders: number;
  telegramAccess: boolean;
  portfolioTransactions: boolean;
  dividends: boolean;
  aiMessagesPerMonth: number;
  receiptScansPerMonth: number;
  reportDownloads: boolean;
  advancedAnalytics: boolean;
  advancedReports: boolean;
  sharedSpace: boolean;
  maxSharedMembers: number;
  earlyAccess: boolean;
}

export const PLAN_NAMES: Record<PlanCode, string> = {
  free: "Gratis",
  catat: "Catat",
  pantau: "Pantau",
  bareng: "Bareng",
};

const UNLIMITED = Number.POSITIVE_INFINITY;

const PLAN_ENTITLEMENTS: Record<PlanCode, PlanEntitlements> = {
  free: {
    plan: "free",
    name: PLAN_NAMES.free,
    maxWallets: 1,
    maxBudgets: 1,
    maxGoals: 1,
    maxAssets: 0,
    maxStocks: 0,
    maxWatchlist: 0,
    maxReminders: 0,
    telegramAccess: false,
    portfolioTransactions: false,
    dividends: false,
    aiMessagesPerMonth: 0,
    receiptScansPerMonth: 0,
    reportDownloads: false,
    advancedAnalytics: false,
    advancedReports: false,
    sharedSpace: false,
    maxSharedMembers: 0,
    earlyAccess: false,
  },
  catat: {
    plan: "catat",
    name: PLAN_NAMES.catat,
    maxWallets: 3,
    maxBudgets: 5,
    maxGoals: 3,
    maxAssets: 10,
    maxStocks: 5,
    maxWatchlist: 10,
    maxReminders: 5,
    telegramAccess: true,
    portfolioTransactions: true,
    dividends: false,
    aiMessagesPerMonth: 20,
    receiptScansPerMonth: 0,
    reportDownloads: true,
    advancedAnalytics: false,
    advancedReports: false,
    sharedSpace: false,
    maxSharedMembers: 0,
    earlyAccess: false,
  },
  pantau: {
    plan: "pantau",
    name: PLAN_NAMES.pantau,
    maxWallets: UNLIMITED,
    maxBudgets: UNLIMITED,
    maxGoals: UNLIMITED,
    maxAssets: UNLIMITED,
    maxStocks: UNLIMITED,
    maxWatchlist: UNLIMITED,
    maxReminders: UNLIMITED,
    telegramAccess: true,
    portfolioTransactions: true,
    dividends: true,
    aiMessagesPerMonth: 300,
    receiptScansPerMonth: 50,
    reportDownloads: true,
    advancedAnalytics: true,
    advancedReports: true,
    sharedSpace: false,
    maxSharedMembers: 0,
    earlyAccess: true,
  },
  bareng: {
    plan: "bareng",
    name: PLAN_NAMES.bareng,
    maxWallets: UNLIMITED,
    maxBudgets: UNLIMITED,
    maxGoals: UNLIMITED,
    maxAssets: UNLIMITED,
    maxStocks: UNLIMITED,
    maxWatchlist: UNLIMITED,
    maxReminders: UNLIMITED,
    telegramAccess: true,
    portfolioTransactions: true,
    dividends: true,
    aiMessagesPerMonth: UNLIMITED,
    receiptScansPerMonth: UNLIMITED,
    reportDownloads: true,
    advancedAnalytics: true,
    advancedReports: true,
    sharedSpace: true,
    maxSharedMembers: 5,
    earlyAccess: true,
  },
};

export function isPlanCode(value: unknown): value is PlanCode {
  return value === "free" || value === "catat" || value === "pantau" || value === "bareng";
}

export function getPlanEntitlements(plan: PlanCode | string | null | undefined): PlanEntitlements {
  return isPlanCode(plan) ? PLAN_ENTITLEMENTS[plan] : PLAN_ENTITLEMENTS.free;
}

export function isUnlimited(limit: number): boolean {
  return !Number.isFinite(limit);
}

export function hasCapacity(currentCount: number, max: number): boolean {
  return isUnlimited(max) || currentCount < max;
}

export function limitLabel(limit: number): string {
  return isUnlimited(limit) ? "tanpa batas" : String(limit);
}

export function limitMessage(entitlements: PlanEntitlements, label: string, max: number): string {
  if (max <= 0) {
    return `Fitur ${label} tidak tersedia di paket ${entitlements.name}. Upgrade paket untuk memakainya.`;
  }
  return `Paket ${entitlements.name} dibatasi ${limitLabel(max)} ${label}. Upgrade paket untuk menambah lebih banyak.`;
}

export function featureMessage(entitlements: PlanEntitlements, label: string): string {
  return `Fitur ${label} tidak tersedia di paket ${entitlements.name}. Upgrade paket untuk memakainya.`;
}

export function monthlyQuotaMessage(entitlements: PlanEntitlements, label: string, limit: number): string {
  return `Kuota ${label} paket ${entitlements.name} (${limit} per bulan) sudah habis. Upgrade paket untuk kuota lebih besar.`;
}

export function planRank(plan: PlanCode): number {
  return { free: 0, catat: 1, pantau: 2, bareng: 3 }[plan];
}
