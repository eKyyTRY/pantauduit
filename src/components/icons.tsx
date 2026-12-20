import {
  Banknote,
  Bus,
  Car,
  CircleDollarSign,
  CircleEllipsis,
  Clapperboard,
  Coins,
  CreditCard,
  Gem,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  LineChart,
  PiggyBank,
  Plane,
  PlusCircle,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { AssetCategory, WalletType } from "@/lib/types";

export const ICON_MAP: Record<string, LucideIcon> = {
  wallet: Wallet,
  laptop: Laptop,
  store: Store,
  tag: Tag,
  "trending-up": TrendingUp,
  gift: Gift,
  "plus-circle": PlusCircle,
  utensils: Utensils,
  bus: Bus,
  "graduation-cap": GraduationCap,
  home: Home,
  receipt: Receipt,
  clapperboard: Clapperboard,
  "heart-pulse": HeartPulse,
  "shopping-bag": ShoppingBag,
  "circle-ellipsis": CircleEllipsis,
  landmark: Landmark,
  smartphone: Smartphone,
  banknote: Banknote,
  "line-chart": LineChart,
  "credit-card": CreditCard,
  coins: Coins,
  shield: ShieldCheck,
  plane: Plane,
  car: Car,
  "piggy-bank": PiggyBank,
};

export const WALLET_TYPE_ICONS: Record<WalletType, LucideIcon> = {
  bank: Landmark,
  ewallet: Smartphone,
  cash: Banknote,
  marketplace: Store,
  investment: LineChart,
  other: Wallet,
};

export const ASSET_CATEGORY_ICONS: Record<AssetCategory, LucideIcon> = {
  gold: Gem,
  mutual_fund: LineChart,
  bond: Landmark,
  property: Home,
  vehicle: Car,
  other: CircleDollarSign,
};

export function DynamicIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICON_MAP[name] ?? Wallet;
  return <Icon className={className} aria-hidden="true" />;
}
