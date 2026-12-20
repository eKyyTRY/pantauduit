export type WalletType =
  | "bank"
  | "ewallet"
  | "cash"
  | "marketplace"
  | "investment"
  | "other";

export type TransactionType = "income" | "expense" | "transfer";
export type CategoryType = "income" | "expense";

export type PaymentMethod =
  | "cash"
  | "debit"
  | "credit"
  | "bank_transfer"
  | "ewallet"
  | "qris"
  | "other";

export type AssetCategory =
  | "gold"
  | "mutual_fund"
  | "bond"
  | "property"
  | "vehicle"
  | "other";

export type GoalStatus = "active" | "achieved" | "archived";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  currency: "IDR";
  timezone: string;
  locale: "id";
  hide_balances: boolean;
  onboarding_completed: boolean;
  avatar_url?: string | null;
}

export interface Wallet {
  id: string;
  name: string;
  type: WalletType;
  institution?: string;
  account_number_last4?: string;
  initial_balance: number;
  current_balance: number;
  currency: "IDR";
  color: string;
  icon: string;
  is_default: boolean;
  is_archived: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  is_default: boolean;
  is_archived: boolean;
  sort_order: number;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  occurred_at: string;
  category_id: string | null;
  wallet_id: string;
  to_wallet_id: string | null;
  description: string;
  payment_method: PaymentMethod;
  receipt_data_url?: string | null;
  receipt_name?: string | null;
  idempotency_key?: string | null;
  created_at: string;
}

export interface Asset {
  id: string;
  name: string;
  category: AssetCategory;
  purchase_date: string;
  purchase_price: number;
  quantity: number;
  unit: string;
  current_value: number | null;
  valuation_source: "manual" | "api";
  auto_valuation?: boolean;
  valuation_updated_at: string | null;
  notes: string;
  created_at: string;
}

export interface AssetValuation {
  id: string;
  asset_id: string;
  value: number;
  valued_at: string;
  note: string;
}

export interface SavingGoal {
  id: string;
  name: string;
  target_amount: number;
  deadline: string;
  start_date: string;
  status: GoalStatus;
  icon: string;
  color: string;
  notes: string;
  created_at: string;
}

export interface GoalContribution {
  id: string;
  goal_id: string;
  amount: number;
  contributed_at: string;
  note: string;
}

export interface Stock {
  symbol: string;
  name: string;
  exchange: string;
  sector: string;
  currency: "IDR";
  last_price: number;
  previous_close: number;
  last_price_at: string;
  price_source: "mock" | "provider";
}

export interface StockPriceBar {
  symbol: string;
  trade_date: string;
  close: number;
  source?: "mock" | "provider";
}

export interface GoldQuote {
  price_per_gram: number;
  price_per_ounce_usd: number;
  usd_idr: number;
  previous_close_per_gram: number | null;
  fetched_at: string;
  source: "mock" | "provider";
  delayed: boolean;
  provider: string;
}

export interface PortfolioTransaction {
  id: string;
  symbol: string;
  type: "buy" | "sell";
  lots: number;
  price_per_share: number;
  fee: number;
  transaction_date: string;
  note: string;
  created_at: string;
}

export interface WatchlistItem {
  id: string;
  symbol: string;
  note: string;
  created_at: string;
}

export interface Dividend {
  id: string;
  symbol: string;
  amount: number;
  payment_date: string;
  note: string;
}

export interface NetWorthSnapshot {
  snapshot_date: string;
  wallets_total: number;
  assets_total: number;
  investments_total: number;
  net_worth: number;
}

export interface PortfolioSnapshot {
  snapshot_date: string;
  market_value: number;
  cost_basis: number;
  unrealized_pl: number;
}

export interface AiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
  meta?: {
    mode?: "fallback" | "llm";
    period?: string;
    sources?: string[];
  };
}

export interface AiConversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  messages: AiMessage[];
}

export interface AppStore {
  is_demo: boolean;
  profile: Profile;
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  assets: Asset[];
  asset_valuations: AssetValuation[];
  saving_goals: SavingGoal[];
  goal_contributions: GoalContribution[];
  stocks: Stock[];
  stock_price_history: StockPriceBar[];
  gold_price: GoldQuote | null;
  portfolio_transactions: PortfolioTransaction[];
  watchlist: WatchlistItem[];
  dividends: Dividend[];
  net_worth_snapshots: NetWorthSnapshot[];
  portfolio_snapshots: PortfolioSnapshot[];
  ai_conversations: AiConversation[];
}

export interface Holding {
  symbol: string;
  name: string;
  lots: number;
  avg_cost_per_share: number;
  cost_basis: number;
  last_price: number | null;
  market_value: number | null;
  unrealized_pl: number | null;
  unrealized_pl_pct: number | null;
  realized_pl: number;
  dividends_total: number;
  weight_pct: number;
  price_stale: boolean;
  price_source: "mock" | "provider" | "previous_close" | "cost_basis";
}

export interface PortfolioSummary {
  holdings: Holding[];
  market_value: number;
  cost_basis: number;
  unrealized_pl: number;
  unrealized_pl_pct: number;
  realized_pl: number;
  dividends_total: number;
  total_return: number;
  daily_change: number;
  daily_change_pct: number;
  has_missing_price: boolean;
}

export interface GoalProgress {
  goal: SavingGoal;
  saved: number;
  remaining: number;
  progress_pct: number;
  months_left: number;
  monthly_needed: number;
  avg_monthly_contribution: number;
  projected_months: number | null;
  status_label: "Tercapai" | "On-track" | "Terlambat" | "Belum ada data" | "Aktif";
  is_late: boolean;
}

export interface AlertItem {
  id: string;
  severity: "warning" | "danger" | "info";
  title: string;
  description: string;
  href: string;
}

export interface MonthlySummary {
  year: number;
  month: number;
  label: string;
  income: number;
  expense: number;
  net: number;
  saving_rate: number | null;
  transaction_count: number;
}

export interface CategoryBreakdownItem {
  category_id: string;
  name: string;
  color: string;
  amount: number;
  pct: number;
  previous_amount: number;
  delta_pct: number | null;
  is_archived: boolean;
}

export interface CashflowPoint {
  key: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

export interface YearMonth {
  year: number;
  month: number;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  code?: string;
  message?: string;
  id?: string;
  pending?: boolean;
}
