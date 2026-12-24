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

export type BudgetPeriod = "daily" | "weekly" | "monthly";

export interface Budget {
  id: string;
  category_id: string | null;
  amount: number;
  warn_pct: number;
  period: BudgetPeriod;
  created_at: string;
}

export type BudgetStatus = "safe" | "warning" | "exceeded";

export interface BudgetProgress {
  budget: Budget;
  category_name: string;
  category_color: string | null;
  spent: number;
  remaining: number;
  pct: number;
  status: BudgetStatus;
  days_left: number;
  daily_allowance: number;
  projected_spend: number;
}

export type ReminderRepeat = "none" | "monthly" | "weekly" | "daily";

export interface Reminder {
  id: string;
  title: string;
  amount: number | null;
  due_date: string;
  repeat: ReminderRepeat;
  remind_time: string | null;
  remind_before_days: number;
  is_active: boolean;
  created_at: string;
}

export interface TelegramLink {
  username: string | null;
  linked_at: string;
}

export type CurrencyCode = "IDR" | "MYR" | "SGD" | "USD" | "JPY" | "CNY" | "EUR" | "SAR";

export type LanguageCode = "id" | "ms" | "en" | "ja" | "zh" | "de" | "ar";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  currency: CurrencyCode;
  timezone: string;
  locale: LanguageCode;
  hide_balances: boolean;
  onboarding_completed: boolean;
  email_verified_at?: string | null;
  avatar_url?: string | null;
}

export interface Wallet {
  id: string;
  name: string;
  type: WalletType;
  institution?: string;
  account_number_last4?: string;
  initial_balance: number;
  balance_adjustment?: number;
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
  wallet_id?: string | null;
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

export type WorkspaceKind = "family" | "class" | "couple" | "other";
export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";
export type WorkspaceInviteRole = Exclude<WorkspaceRole, "owner">;
export type WorkspaceTransactionStatus = "approved" | "pending" | "rejected";

export interface Workspace {
  id: string;
  name: string;
  kind: WorkspaceKind;
  kind_label: string | null;
  owner_id: string;
  require_approval: boolean;
  is_archived: boolean;
  created_at: string;
}

export interface WorkspaceMember {
  workspace_id: string;
  user_id: string;
  role: WorkspaceRole;
  display_name: string;
  joined_at: string;
}

export interface WorkspaceInvite {
  id: string;
  workspace_id: string;
  role: WorkspaceInviteRole;
  expires_at: string;
  max_uses: number | null;
  used_count: number;
  created_by: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface WorkspaceWallet {
  id: string;
  workspace_id: string;
  name: string;
  type: WalletType;
  institution?: string;
  initial_balance: number;
  current_balance: number;
  currency: "IDR";
  color: string;
  icon: string;
  is_default: boolean;
  is_archived: boolean;
  created_at: string;
}

export interface WorkspaceCategory {
  id: string;
  workspace_id: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  is_default: boolean;
  is_archived: boolean;
  sort_order: number;
}

export interface WorkspaceTransaction {
  id: string;
  workspace_id: string;
  type: TransactionType;
  amount: number;
  occurred_at: string;
  category_id: string | null;
  wallet_id: string;
  to_wallet_id: string | null;
  description: string;
  payment_method: PaymentMethod;
  status: WorkspaceTransactionStatus;
  created_by: string | null;
  created_by_name: string;
  idempotency_key?: string | null;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceInvitePreview {
  ok: boolean;
  error?: string;
  workspace_id?: string;
  workspace_name?: string;
  kind?: WorkspaceKind;
  kind_label?: string | null;
  role?: WorkspaceInviteRole;
  member_count?: number;
  inviter_name?: string;
  expires_at?: string;
  already_member?: boolean;
}

export interface WorkspaceInviteCreated {
  ok: boolean;
  error?: string;
  id?: string;
  token?: string;
  role?: WorkspaceInviteRole;
  expires_at?: string;
  max_uses?: number | null;
  used_count?: number;
  created_at?: string;
}

export interface WorkspaceAcceptResult {
  ok: boolean;
  error?: string;
  workspace_id?: string;
  already_member?: boolean;
  role?: WorkspaceRole;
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
  budgets: Budget[];
  reminders: Reminder[];
  telegram_link: TelegramLink | null;
  stocks: Stock[];
  stock_price_history: StockPriceBar[];
  gold_price: GoldQuote | null;
  portfolio_transactions: PortfolioTransaction[];
  watchlist: WatchlistItem[];
  dividends: Dividend[];
  net_worth_snapshots: NetWorthSnapshot[];
  portfolio_snapshots: PortfolioSnapshot[];
  ai_conversations: AiConversation[];
  workspaces: Workspace[];
  workspace_members: WorkspaceMember[];
  workspace_invites: WorkspaceInvite[];
  workspace_wallets: WorkspaceWallet[];
  workspace_categories: WorkspaceCategory[];
  workspace_transactions: WorkspaceTransaction[];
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

export interface RemoteActionResult extends ActionResult {
  store?: AppStore;
}

export interface RemoteLoadResult {
  ok: boolean;
  store?: AppStore;
  error?: string;
  code?: string;
  hasNonDemoData?: boolean;
  isDemo?: boolean;
}

export interface RemoteConversationResult extends RemoteActionResult {
  id?: string;
}

export interface RemoteGoldSyncResult {
  ok: boolean;
  error?: string;
  updated?: number;
}

export interface RemoteWorkspaceInviteResult extends RemoteActionResult {
  invite?: WorkspaceInviteCreated;
}

export interface RemoteWorkspaceAcceptResult extends RemoteActionResult {
  workspace_id?: string;
  already_member?: boolean;
}
