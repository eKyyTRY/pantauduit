import type {
  AiConversation,
  AiMessage,
  AppStore,
  Asset,
  AssetCategory,
  AssetValuation,
  Budget,
  Category,
  Dividend,
  GoalContribution,
  GoalStatus,
  NetWorthSnapshot,
  PaymentMethod,
  PortfolioSnapshot,
  PortfolioTransaction,
  Profile,
  Reminder,
  SavingGoal,
  Transaction,
  TransactionType,
  Wallet,
  WalletType,
  WatchlistItem,
} from "../types";
import { isValidCurrency, isValidLanguage } from "../validation";

type Row = Record<string, unknown>;

export interface ExistingCategory {
  id: string;
  name: string;
  type: string;
  is_archived?: boolean;
}

export interface ImportOptions {
  isDemo: boolean;
}

export interface ImportPayload {
  profile: {
    full_name?: string;
    phone?: string | null;
    currency?: string;
    locale?: string;
    hide_balances?: boolean;
    onboarding_completed_at?: string | null;
  };
  wallets: Row[];
  categories: Row[];
  transactions: Row[];
  assets: Row[];
  asset_valuations: Row[];
  saving_goals: Row[];
  goal_contributions: Row[];
  budgets: Row[];
  reminders: Row[];
  portfolio_transactions: Row[];
  watchlist: Row[];
  dividends: Row[];
  net_worth_snapshots: Row[];
  portfolio_snapshots: Row[];
  ai_conversations: Row[];
  ai_messages: Row[];
  receipts: Array<{ transactionId: string; dataUrl: string; name: string | null }>;
  avatarDataUrl: string | null;
}

function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "00000000-0000-4000-8000-" + Math.random().toString(16).slice(2).padEnd(12, "0").slice(0, 12);
}

function categoryKey(type: string, name: string): string {
  return `${type}:${name.trim().toLowerCase()}`;
}

export function buildImportPayload(
  store: AppStore,
  userId: string,
  existingCategories: ExistingCategory[],
  options: ImportOptions,
): ImportPayload {
  const isDemo = options.isDemo;
  const categoryIdMap = new Map<string, string>();
  const categoryKeyToId = new Map<string, string>();
  const orderedExisting = [...existingCategories].sort(
    (a, b) => Number(a.is_archived === true) - Number(b.is_archived === true),
  );
  for (const category of orderedExisting) {
    const key = categoryKey(category.type, category.name);
    if (!categoryKeyToId.has(key)) categoryKeyToId.set(key, category.id);
  }

  const categories: Row[] = [];
  store.categories.forEach((category, index) => {
    const key = categoryKey(category.type, category.name);
    let targetId = categoryKeyToId.get(key);
    if (!targetId) {
      targetId = newId();
      categoryKeyToId.set(key, targetId);
      categories.push({
        id: targetId,
        user_id: userId,
        name: category.name,
        type: category.type,
        icon: category.icon,
        color: category.color,
        is_default: category.is_default,
        is_archived: category.is_archived,
        sort_order: index,
        is_demo: isDemo,
      });
    }
    categoryIdMap.set(category.id, targetId);
  });

  const fallbackCategory = (type: "income" | "expense"): string | null => {
    for (const category of store.categories) {
      if (category.type === type) {
        const mapped = categoryIdMap.get(category.id);
        if (mapped) return mapped;
      }
    }
    for (const category of existingCategories) {
      if (category.type === type) return category.id;
    }
    return null;
  };

  const walletIdMap = new Map<string, string>();
  let defaultAssigned = false;
  const wallets: Row[] = store.wallets.map((wallet) => {
    const id = newId();
    walletIdMap.set(wallet.id, id);
    const activeDefault = wallet.is_default && !wallet.is_archived && !defaultAssigned;
    if (activeDefault) defaultAssigned = true;
    return {
      id,
      user_id: userId,
      name: wallet.name,
      type: wallet.type,
      institution: wallet.institution ?? null,
      account_number_last4: wallet.account_number_last4 ?? null,
      initial_balance: wallet.initial_balance,
      current_balance: wallet.current_balance,
      currency: "IDR",
      color: wallet.color,
      icon: wallet.icon,
      is_default: activeDefault,
      is_archived: wallet.is_archived,
      is_demo: isDemo,
      created_at: wallet.created_at,
    };
  });
  if (!defaultAssigned && wallets.length > 0) {
    const firstActive = wallets.find((wallet) => !wallet.is_archived) ?? wallets[0];
    firstActive.is_default = true;
  }

  const receipts: ImportPayload["receipts"] = [];
  const transactions: Row[] = [];
  for (const tx of store.transactions) {
    const walletId = walletIdMap.get(tx.wallet_id);
    if (!walletId) continue;
    const toWalletId = tx.to_wallet_id ? walletIdMap.get(tx.to_wallet_id) ?? null : null;
    if (tx.type === "transfer" && (!toWalletId || toWalletId === walletId)) continue;
    let categoryId: string | null = null;
    if (tx.type !== "transfer") {
      categoryId = tx.category_id ? categoryIdMap.get(tx.category_id) ?? null : null;
      if (!categoryId) categoryId = fallbackCategory(tx.type);
      if (!categoryId) continue;
    }
    const id = newId();
    let receiptPath: string | null = null;
    if (tx.receipt_data_url && tx.receipt_data_url.startsWith("data:")) {
      receipts.push({ transactionId: id, dataUrl: tx.receipt_data_url, name: tx.receipt_name ?? null });
    } else if (tx.receipt_data_url && !tx.receipt_data_url.startsWith("http")) {
      receiptPath = tx.receipt_data_url;
    }
    transactions.push({
      id,
      user_id: userId,
      type: tx.type,
      amount: tx.amount,
      occurred_at: tx.occurred_at,
      category_id: categoryId,
      wallet_id: walletId,
      to_wallet_id: tx.type === "transfer" ? toWalletId : null,
      description: tx.description,
      payment_method: tx.payment_method,
      receipt_path: receiptPath,
      receipt_name: tx.receipt_name ?? null,
      idempotency_key: tx.idempotency_key ?? null,
      is_demo: isDemo,
      created_at: tx.created_at,
    });
  }

  const assetIdMap = new Map<string, string>();
  const assets: Row[] = store.assets.map((asset) => {
    const id = newId();
    assetIdMap.set(asset.id, id);
    return {
      id,
      user_id: userId,
      name: asset.name,
      category: asset.category,
      purchase_date: asset.purchase_date,
      purchase_price: asset.purchase_price,
      quantity: asset.quantity,
      unit: asset.unit,
      current_value: asset.current_value,
      valuation_source: asset.valuation_source,
      auto_valuation: asset.auto_valuation === true,
      valuation_updated_at: asset.valuation_updated_at,
      notes: asset.notes,
      is_demo: isDemo,
      created_at: asset.created_at,
    };
  });
  const assetValuations: Row[] = store.asset_valuations
    .filter((valuation) => assetIdMap.has(valuation.asset_id))
    .map((valuation) => ({
      id: newId(),
      user_id: userId,
      asset_id: assetIdMap.get(valuation.asset_id),
      value: valuation.value,
      valued_at: valuation.valued_at,
      note: valuation.note,
      is_demo: isDemo,
    }));

  const goalIdMap = new Map<string, string>();
  const savingGoals: Row[] = store.saving_goals.map((goal) => {
    const id = newId();
    goalIdMap.set(goal.id, id);
    return {
      id,
      user_id: userId,
      name: goal.name,
      target_amount: goal.target_amount,
      deadline: goal.deadline,
      start_date: goal.start_date,
      status: goal.status,
      icon: goal.icon,
      color: goal.color,
      notes: goal.notes,
      is_demo: isDemo,
      created_at: goal.created_at,
    };
  });
  const goalContributions: Row[] = store.goal_contributions
    .filter((contribution) => goalIdMap.has(contribution.goal_id))
    .map((contribution) => ({
      id: newId(),
      user_id: userId,
      goal_id: goalIdMap.get(contribution.goal_id),
      amount: contribution.amount,
      contributed_at: contribution.contributed_at,
      note: contribution.note,
      is_demo: isDemo,
    }));

  const budgets: Row[] = store.budgets.map((budget) => ({
    id: newId(),
    user_id: userId,
    category_id: budget.category_id ? categoryIdMap.get(budget.category_id) ?? null : null,
    amount: budget.amount,
    warn_pct: budget.warn_pct,
    period: budget.period ?? "monthly",
    is_demo: isDemo,
    created_at: budget.created_at,
  }));

  const reminders: Row[] = store.reminders.map((reminder) => ({
    id: newId(),
    user_id: userId,
    title: reminder.title,
    amount: reminder.amount,
    due_date: reminder.due_date,
    repeat: reminder.repeat,
    remind_time: reminder.remind_time ?? null,
    remind_before_days: reminder.remind_before_days,
    is_active: reminder.is_active,
    is_demo: isDemo,
    created_at: reminder.created_at,
  }));

  const portfolioTransactions: Row[] = store.portfolio_transactions.map((tx) => ({
    id: newId(),
    user_id: userId,
    symbol: tx.symbol.toUpperCase(),
    type: tx.type,
    lots: tx.lots,
    price_per_share: tx.price_per_share,
    fee: tx.fee,
    transaction_date: tx.transaction_date,
    note: tx.note,
    wallet_id: tx.wallet_id ? walletIdMap.get(tx.wallet_id) ?? null : null,
    is_demo: isDemo,
    created_at: tx.created_at,
  }));

  const seenWatchlist = new Set<string>();
  const watchlist: Row[] = [];
  for (const item of store.watchlist) {
    const symbol = item.symbol.toUpperCase();
    if (seenWatchlist.has(symbol)) continue;
    seenWatchlist.add(symbol);
    watchlist.push({
      id: newId(),
      user_id: userId,
      symbol,
      note: item.note,
      is_demo: isDemo,
      created_at: item.created_at,
    });
  }

  const dividends: Row[] = store.dividends.map((dividend) => ({
    id: newId(),
    user_id: userId,
    symbol: dividend.symbol.toUpperCase(),
    amount: dividend.amount,
    payment_date: dividend.payment_date,
    note: dividend.note,
    is_demo: isDemo,
  }));

  const seenNetWorth = new Set<string>();
  const netWorthSnapshots: Row[] = [];
  for (const row of store.net_worth_snapshots) {
    if (seenNetWorth.has(row.snapshot_date)) continue;
    seenNetWorth.add(row.snapshot_date);
    netWorthSnapshots.push({
      user_id: userId,
      snapshot_date: row.snapshot_date,
      wallets_total: row.wallets_total,
      assets_total: row.assets_total,
      investments_total: row.investments_total,
      net_worth: row.net_worth,
      is_demo: isDemo,
    });
  }
  const seenPortfolioSnapshots = new Set<string>();
  const portfolioSnapshots: Row[] = [];
  for (const row of store.portfolio_snapshots) {
    if (seenPortfolioSnapshots.has(row.snapshot_date)) continue;
    seenPortfolioSnapshots.add(row.snapshot_date);
    portfolioSnapshots.push({
      user_id: userId,
      snapshot_date: row.snapshot_date,
      market_value: row.market_value,
      cost_basis: row.cost_basis,
      unrealized_pl: row.unrealized_pl,
      is_demo: isDemo,
    });
  }

  const conversationIdMap = new Map<string, string>();
  const aiConversations: Row[] = store.ai_conversations.map((conversation) => {
    const id = newId();
    conversationIdMap.set(conversation.id, id);
    return {
      id,
      user_id: userId,
      title: conversation.title.slice(0, 120) || "Percakapan baru",
      is_demo: isDemo,
      created_at: conversation.created_at,
      updated_at: conversation.updated_at,
    };
  });
  const aiMessages: Row[] = [];
  for (const conversation of store.ai_conversations) {
    const conversationId = conversationIdMap.get(conversation.id);
    if (!conversationId) continue;
    for (const message of conversation.messages) {
      aiMessages.push({
        id: newId(),
        conversation_id: conversationId,
        user_id: userId,
        role: message.role,
        content: message.content,
        meta: message.meta ?? null,
        is_demo: isDemo,
        created_at: message.created_at,
      });
    }
  }

  const profile: ImportPayload["profile"] = {};
  const fullName = store.profile.full_name.trim();
  if (fullName && fullName !== "Pengguna Baru") profile.full_name = fullName;
  if (store.profile.phone.trim()) profile.phone = store.profile.phone.trim();
  profile.currency = store.profile.currency;
  profile.locale = store.profile.locale;
  profile.hide_balances = store.profile.hide_balances;
  profile.onboarding_completed_at = store.profile.onboarding_completed ? new Date().toISOString() : null;

  const avatarDataUrl =
    store.profile.avatar_url && store.profile.avatar_url.startsWith("data:") ? store.profile.avatar_url : null;

  return {
    profile,
    wallets,
    categories,
    transactions,
    assets,
    asset_valuations: assetValuations,
    saving_goals: savingGoals,
    goal_contributions: goalContributions,
    budgets,
    reminders,
    portfolio_transactions: portfolioTransactions,
    watchlist,
    dividends,
    net_worth_snapshots: netWorthSnapshots,
    portfolio_snapshots: portfolioSnapshots,
    ai_conversations: aiConversations,
    ai_messages: aiMessages,
    receipts,
    avatarDataUrl,
  };
}

export function summarizeLocalStore(store: AppStore): {
  wallets: number;
  transactions: number;
  assets: number;
  goals: number;
  portfolioTransactions: number;
} {
  return {
    wallets: store.wallets.length,
    transactions: store.transactions.length,
    assets: store.assets.length,
    goals: store.saving_goals.length,
    portfolioTransactions: store.portfolio_transactions.length,
  };
}

const WALLET_TYPE_SET = new Set(["bank", "ewallet", "cash", "marketplace", "investment", "other"]);
const PAYMENT_METHOD_SET = new Set(["cash", "debit", "credit", "bank_transfer", "ewallet", "qris", "other"]);
const ASSET_CATEGORY_SET = new Set(["gold", "mutual_fund", "bond", "property", "vehicle", "other"]);

function recordOf(value: unknown): Row | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Row) : null;
}

function textOf(value: unknown, fallback = "", maxLength?: number): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return maxLength ? trimmed.slice(0, maxLength) : trimmed;
}

function numOf(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function nullableNumOf(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = numOf(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : null;
}

function boolOf(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function dateOf(value: unknown, fallback = ""): string {
  if (typeof value === "string" && value.trim().length >= 10) return value.trim().slice(0, 10);
  return fallback;
}

function isoOf(value: unknown): string {
  if (typeof value === "string" && value.trim()) return value.trim();
  return new Date().toISOString();
}

function nullableTextOf(value: unknown, maxLength = 500): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  return value.trim().slice(0, maxLength);
}

function rowsOf(value: unknown): Row[] {
  if (!Array.isArray(value)) return [];
  return value.map(recordOf).filter((row): row is Row => row !== null);
}

/**
 * Membersihkan store lokal yang dikirim browser sebelum diimpor ke cloud.
 * Baris yang tidak valid dibuang agar impor tidak gagal di tengah jalan.
 */
export function sanitizeImportStore(raw: unknown): AppStore | null {
  const root = recordOf(raw);
  if (!root) return null;
  const profileRaw = recordOf(root.profile) ?? {};
  const avatarRaw = typeof profileRaw.avatar_url === "string" ? profileRaw.avatar_url : null;
  const avatarUrl = avatarRaw && avatarRaw.startsWith("data:") ? avatarRaw : null;

  const categories: Category[] = rowsOf(root.categories)
    .map((row): Category | null => {
      const name = textOf(row.name, "", 40);
      const type = row.type === "income" ? "income" : row.type === "expense" ? "expense" : null;
      if (!name || !type) return null;
      const id = textOf(row.id, "");
      if (!id) return null;
      return {
        id,
        name,
        type,
        icon: textOf(row.icon, "circle-ellipsis", 40),
        color: textOf(row.color, "#94A3B8", 16),
        is_default: boolOf(row.is_default),
        is_archived: boolOf(row.is_archived),
        sort_order: Math.trunc(numOf(row.sort_order)),
      } satisfies Category;
    })
    .filter((row): row is Category => row !== null);

  const wallets: Wallet[] = rowsOf(root.wallets)
    .map((row): Wallet | null => {
      const id = textOf(row.id, "");
      const name = textOf(row.name, "", 60);
      const type = typeof row.type === "string" && WALLET_TYPE_SET.has(row.type) ? (row.type as WalletType) : "other";
      if (!id || !name) return null;
      const initial = Math.max(0, numOf(row.initial_balance));
      return {
        id,
        name,
        type,
        institution: nullableTextOf(row.institution, 40) ?? undefined,
        account_number_last4:
          typeof row.account_number_last4 === "string" && /^\d{4}$/.test(row.account_number_last4.trim())
            ? row.account_number_last4.trim()
            : undefined,
        initial_balance: initial,
        current_balance: Math.max(0, numOf(row.current_balance, initial)),
        currency: "IDR",
        color: textOf(row.color, "#10B981", 16),
        icon: textOf(row.icon, "wallet", 40),
        is_default: boolOf(row.is_default),
        is_archived: boolOf(row.is_archived),
        created_at: isoOf(row.created_at),
      } satisfies Wallet;
    })
    .filter((row): row is Wallet => row !== null);

  const transactions: Transaction[] = rowsOf(root.transactions)
    .map((row): Transaction | null => {
      const id = textOf(row.id, "");
      const walletId = textOf(row.wallet_id, "");
      const type: TransactionType | null =
        row.type === "income" || row.type === "expense" || row.type === "transfer" ? row.type : null;
      const amount = numOf(row.amount);
      if (!id || !walletId || !type || amount <= 0) return null;
      const method =
        typeof row.payment_method === "string" && PAYMENT_METHOD_SET.has(row.payment_method)
          ? (row.payment_method as PaymentMethod)
          : "other";
      const receipt = typeof row.receipt_data_url === "string" ? row.receipt_data_url : null;
      return {
        id,
        type,
        amount,
        occurred_at: isoOf(row.occurred_at),
        category_id: nullableTextOf(row.category_id, 80),
        wallet_id: walletId,
        to_wallet_id: nullableTextOf(row.to_wallet_id, 80),
        description: textOf(row.description, "", 500),
        payment_method: method,
        receipt_data_url: receipt,
        receipt_name: nullableTextOf(row.receipt_name, 160),
        idempotency_key: nullableTextOf(row.idempotency_key, 120),
        created_at: isoOf(row.created_at),
      } satisfies Transaction;
    })
    .filter((row): row is Transaction => row !== null);

  const assets: Asset[] = rowsOf(root.assets)
    .map((row): Asset | null => {
      const id = textOf(row.id, "");
      const name = textOf(row.name, "", 80);
      const category =
        typeof row.category === "string" && ASSET_CATEGORY_SET.has(row.category)
          ? (row.category as AssetCategory)
          : "other";
      const quantity = numOf(row.quantity, 1);
      if (!id || !name || quantity <= 0) return null;
      const currentValue = nullableNumOf(row.current_value);
      const autoValuation = boolOf(row.auto_valuation) && category === "gold";
      return {
        id,
        name,
        category,
        purchase_date: dateOf(row.purchase_date, new Date().toISOString().slice(0, 10)),
        purchase_price: Math.max(0, numOf(row.purchase_price)),
        quantity,
        unit: textOf(row.unit, autoValuation ? "gram" : "unit", 24),
        current_value: currentValue !== null && currentValue >= 0 ? currentValue : null,
        valuation_source: row.valuation_source === "api" ? "api" : "manual",
        auto_valuation: autoValuation,
        valuation_updated_at: nullableTextOf(row.valuation_updated_at, 64),
        notes: textOf(row.notes, "", 500),
        created_at: isoOf(row.created_at),
      } satisfies Asset;
    })
    .filter((row): row is Asset => row !== null);

  const assetValuations: AssetValuation[] = rowsOf(root.asset_valuations)
    .map((row): AssetValuation | null => {
      const id = textOf(row.id, "");
      const assetId = textOf(row.asset_id, "");
      const value = numOf(row.value, Number.NaN);
      const valuedAt = dateOf(row.valued_at);
      if (!id || !assetId || !Number.isFinite(value) || value < 0 || !valuedAt) return null;
      return {
        id,
        asset_id: assetId,
        value,
        valued_at: valuedAt,
        note: textOf(row.note, "", 200),
      } satisfies AssetValuation;
    })
    .filter((row): row is AssetValuation => row !== null);

  const savingGoals: SavingGoal[] = rowsOf(root.saving_goals)
    .map((row): SavingGoal | null => {
      const id = textOf(row.id, "");
      const name = textOf(row.name, "", 80);
      const target = numOf(row.target_amount);
      const deadline = dateOf(row.deadline);
      const startDate = dateOf(row.start_date, deadline);
      if (!id || !name || target <= 0 || !deadline) return null;
      const status: GoalStatus =
        row.status === "achieved" || row.status === "archived" ? row.status : "active";
      return {
        id,
        name,
        target_amount: target,
        deadline,
        start_date: startDate > deadline ? deadline : startDate,
        status,
        icon: textOf(row.icon, "piggy-bank", 40),
        color: textOf(row.color, "#10B981", 16),
        notes: textOf(row.notes, "", 500),
        created_at: isoOf(row.created_at),
      } satisfies SavingGoal;
    })
    .filter((row): row is SavingGoal => row !== null);

  const goalContributions: GoalContribution[] = rowsOf(root.goal_contributions)
    .map((row): GoalContribution | null => {
      const id = textOf(row.id, "");
      const goalId = textOf(row.goal_id, "");
      const amount = numOf(row.amount);
      const date = dateOf(row.contributed_at);
      if (!id || !goalId || amount <= 0 || !date) return null;
      return {
        id,
        goal_id: goalId,
        amount,
        contributed_at: date,
        note: textOf(row.note, "", 200),
      } satisfies GoalContribution;
    })
    .filter((row): row is GoalContribution => row !== null);

  const budgets: Budget[] = rowsOf(root.budgets)
    .map((row): Budget | null => {
      const id = textOf(row.id, "");
      const amount = numOf(row.amount);
      if (!id || amount <= 0) return null;
      const warn = Math.trunc(numOf(row.warn_pct, 80));
      return {
        id,
        category_id: nullableTextOf(row.category_id, 80),
        amount,
        warn_pct: Math.min(100, Math.max(1, warn)),
        period: row.period === "daily" || row.period === "weekly" ? row.period : "monthly",
        created_at: isoOf(row.created_at),
      } satisfies Budget;
    })
    .filter((row): row is Budget => row !== null);

  const reminders: Reminder[] = rowsOf(root.reminders)
    .map((row): Reminder | null => {
      const id = textOf(row.id, "");
      const title = textOf(row.title, "", 120);
      const dueDate = dateOf(row.due_date);
      if (!id || !title || !dueDate) return null;
      const repeat: Reminder["repeat"] =
        row.repeat === "monthly" || row.repeat === "weekly" || row.repeat === "daily"
          ? row.repeat
          : "none";
      const remindTime = typeof row.remind_time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(row.remind_time)
        ? row.remind_time
        : null;
      const amountRaw = nullableNumOf(row.amount);
      return {
        id,
        title,
        amount: amountRaw !== null && amountRaw > 0 ? amountRaw : null,
        due_date: dueDate,
        repeat,
        remind_time: remindTime,
        remind_before_days: Math.min(30, Math.max(0, Math.trunc(numOf(row.remind_before_days, 1)))),
        is_active: boolOf(row.is_active, true),
        created_at: isoOf(row.created_at),
      } satisfies Reminder;
    })
    .filter((row): row is Reminder => row !== null);

  const portfolioTransactions: PortfolioTransaction[] = rowsOf(root.portfolio_transactions)
    .map((row): PortfolioTransaction | null => {
      const id = textOf(row.id, "");
      const symbol = textOf(row.symbol, "", 12).toUpperCase();
      const type = row.type === "sell" ? "sell" : row.type === "buy" ? "buy" : null;
      const lots = Math.trunc(numOf(row.lots));
      const price = numOf(row.price_per_share);
      const fee = numOf(row.fee);
      const date = dateOf(row.transaction_date);
      if (!id || !/^[A-Z]{2,6}$/.test(symbol) || !type || lots <= 0 || price < 0 || fee < 0 || !date) return null;
      return {
        id,
        symbol,
        type,
        lots,
        price_per_share: price,
        fee,
        transaction_date: date,
        note: textOf(row.note, "", 200),
        wallet_id: nullableTextOf(row.wallet_id, 64),
        created_at: isoOf(row.created_at),
      } satisfies PortfolioTransaction;
    })
    .filter((row): row is PortfolioTransaction => row !== null);

  const seenWatchlist = new Set<string>();
  const watchlist: WatchlistItem[] = [];
  for (const row of rowsOf(root.watchlist)) {
    const symbol = textOf(row.symbol, "", 12).toUpperCase();
    const id = textOf(row.id, "");
    if (!id || !/^[A-Z]{2,6}$/.test(symbol) || seenWatchlist.has(symbol)) continue;
    seenWatchlist.add(symbol);
    watchlist.push({
      id,
      symbol,
      note: textOf(row.note, "", 200),
      created_at: isoOf(row.created_at),
    });
  }

  const dividends: Dividend[] = rowsOf(root.dividends)
    .map((row): Dividend | null => {
      const symbol = textOf(row.symbol, "", 12).toUpperCase();
      const amount = numOf(row.amount);
      const date = dateOf(row.payment_date);
      if (!/^[A-Z]{2,6}$/.test(symbol) || amount <= 0 || !date) return null;
      return {
        id: textOf(row.id, "") || newId(),
        symbol,
        amount,
        payment_date: date,
        note: textOf(row.note, "", 200),
      } satisfies Dividend;
    })
    .filter((row): row is Dividend => row !== null);

  const seenNetWorth = new Set<string>();
  const netWorthSnapshots: NetWorthSnapshot[] = [];
  for (const row of rowsOf(root.net_worth_snapshots)) {
    const date = dateOf(row.snapshot_date);
    if (!date || seenNetWorth.has(date)) continue;
    seenNetWorth.add(date);
    netWorthSnapshots.push({
      snapshot_date: date,
      wallets_total: numOf(row.wallets_total),
      assets_total: numOf(row.assets_total),
      investments_total: numOf(row.investments_total),
      net_worth: numOf(row.net_worth),
    });
  }

  const seenPortfolioSnapshots = new Set<string>();
  const portfolioSnapshots: PortfolioSnapshot[] = [];
  for (const row of rowsOf(root.portfolio_snapshots)) {
    const date = dateOf(row.snapshot_date);
    if (!date || seenPortfolioSnapshots.has(date)) continue;
    seenPortfolioSnapshots.add(date);
    portfolioSnapshots.push({
      snapshot_date: date,
      market_value: numOf(row.market_value),
      cost_basis: numOf(row.cost_basis),
      unrealized_pl: numOf(row.unrealized_pl),
    });
  }

  const aiConversations: AiConversation[] = rowsOf(root.ai_conversations)
    .map((row): AiConversation | null => {
      const id = textOf(row.id, "");
      if (!id) return null;
      const messages: AiMessage[] = rowsOf(row.messages)
        .map((message): AiMessage | null => {
          const role = message.role === "user" ? "user" : message.role === "assistant" ? "assistant" : null;
          const content = typeof message.content === "string" ? message.content : "";
          if (!role || !content.trim()) return null;
          const metaRaw = recordOf(message.meta);
          let meta: AiMessage["meta"] | undefined;
          if (metaRaw) {
            const mode = metaRaw.mode === "llm" || metaRaw.mode === "fallback" ? metaRaw.mode : undefined;
            const period = typeof metaRaw.period === "string" ? metaRaw.period.slice(0, 40) : undefined;
            const sources = Array.isArray(metaRaw.sources)
              ? metaRaw.sources.filter((item): item is string => typeof item === "string").slice(0, 20)
              : undefined;
            if (mode || period || sources) meta = { mode, period, sources };
          }
          return {
            id: textOf(message.id, "") || newId(),
            role,
            content: content.slice(0, 20000),
            created_at: isoOf(message.created_at),
            meta,
          } satisfies AiMessage;
        })
        .filter((message): message is AiMessage => message !== null);
      return {
        id,
        title: textOf(row.title, "Percakapan baru", 120),
        created_at: isoOf(row.created_at),
        updated_at: isoOf(row.updated_at),
        messages,
      } satisfies AiConversation;
    })
    .filter((row): row is AiConversation => row !== null);

  return {
    is_demo: boolOf(root.is_demo),
    profile: {
      id: textOf(profileRaw.id, "local-import"),
      full_name: textOf(profileRaw.full_name, "Pengguna Baru", 60),
      email: textOf(profileRaw.email, ""),
      phone: textOf(profileRaw.phone, "", 20),
      currency: isValidCurrency(textOf(profileRaw.currency, "IDR"))
        ? (textOf(profileRaw.currency, "IDR") as Profile["currency"])
        : "IDR",
      timezone: "Asia/Jakarta",
      locale: isValidLanguage(textOf(profileRaw.locale, "id"))
        ? (textOf(profileRaw.locale, "id") as Profile["locale"])
        : "id",
      hide_balances: boolOf(profileRaw.hide_balances),
      onboarding_completed: boolOf(profileRaw.onboarding_completed),
      avatar_url: avatarUrl,
    },
    wallets,
    categories,
    transactions,
    assets,
    asset_valuations: assetValuations,
    saving_goals: savingGoals,
    goal_contributions: goalContributions,
    budgets,
    reminders,
    telegram_link: null,
    stocks: [],
    stock_price_history: [],
    gold_price: null,
    portfolio_transactions: portfolioTransactions,
    watchlist,
    dividends,
    net_worth_snapshots: netWorthSnapshots,
    portfolio_snapshots: portfolioSnapshots,
    ai_conversations: aiConversations,
    workspaces: [],
    workspace_members: [],
    workspace_invites: [],
    workspace_wallets: [],
    workspace_categories: [],
    workspace_transactions: [],
  };
}
