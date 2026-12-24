import { addDays, format, parseISO } from "date-fns";
import type {
  AppStore,
  Asset,
  AssetValuation,
  Category,
  GoalContribution,
  PaymentMethod,
  SavingGoal,
  Transaction,
  Wallet,
} from "./types";
import {
  currentYearMonth,
  dateToOccurredAt,
  shiftYearMonth,
  todayISO,
} from "./format";
import { recalcWalletBalances } from "./finance";
import { mockGoldQuote } from "./market-data/gold";
import { MASTER_STOCKS } from "./market-data/types";

const INCOME_CATEGORIES: Array<[string, string, string, string]> = [
  ["cat-income-salary", "Gaji", "wallet", "#10B981"],
  ["cat-income-freelance", "Freelance", "laptop", "#3B82F6"],
  ["cat-income-business", "Bisnis", "store", "#8B5CF6"],
  ["cat-income-sales", "Penjualan", "tag", "#06B6D4"],
  ["cat-income-investment", "Investasi", "trending-up", "#84CC16"],
  ["cat-income-bonus", "Bonus", "gift", "#F59E0B"],
  ["cat-income-other", "Pemasukan Lainnya", "plus-circle", "#94A3B8"],
];

const EXPENSE_CATEGORIES: Array<[string, string, string, string]> = [
  ["cat-exp-food", "Makanan & Minuman", "utensils", "#F59E0B"],
  ["cat-exp-transport", "Transportasi", "bus", "#3B82F6"],
  ["cat-exp-education", "Pendidikan", "graduation-cap", "#8B5CF6"],
  ["cat-exp-household", "Kebutuhan Rumah Tangga", "home", "#10B981"],
  ["cat-exp-bills", "Tagihan", "receipt", "#F43F5E"],
  ["cat-exp-entertainment", "Hiburan", "clapperboard", "#06B6D4"],
  ["cat-exp-health", "Kesehatan", "heart-pulse", "#84CC16"],
  ["cat-exp-shopping", "Belanja", "shopping-bag", "#FB923C"],
  ["cat-exp-other", "Pengeluaran Lainnya", "circle-ellipsis", "#94A3B8"],
];

export function createDefaultCategories(): Category[] {
  const income = INCOME_CATEGORIES.map(([id, name, icon, color], index) => ({
    id,
    name,
    type: "income" as const,
    icon,
    color,
    is_default: true,
    is_archived: false,
    sort_order: index,
  }));
  const expense = EXPENSE_CATEGORIES.map(([id, name, icon, color], index) => ({
    id,
    name,
    type: "expense" as const,
    icon,
    color,
    is_default: true,
    is_archived: false,
    sort_order: index,
  }));
  return [...income, ...expense];
}

export function createEmptyStore(profileName = "Pengguna Baru"): AppStore {
  return {
    is_demo: false,
    profile: {
      id: "user-demo",
      full_name: profileName,
      email: "pengguna@pantauduit.local",
      phone: "",
      currency: "IDR",
      timezone: "Asia/Jakarta",
      locale: "id",
      hide_balances: false,
      onboarding_completed: false,
    },
    wallets: [],
    categories: createDefaultCategories(),
    transactions: [],
    assets: [],
    asset_valuations: [],
    saving_goals: [],
    goal_contributions: [],
    budgets: [],
    reminders: [],
    telegram_link: null,
    stocks: createNeutralStocks(),
    stock_price_history: [],
    gold_price: null,
    portfolio_transactions: [],
    watchlist: [],
    dividends: [],
    net_worth_snapshots: [],
    portfolio_snapshots: [],
    ai_conversations: [],
    workspaces: [],
    workspace_members: [],
    workspace_invites: [],
    workspace_wallets: [],
    workspace_categories: [],
    workspace_transactions: [],
  };
}

function createNeutralStocks(): AppStore["stocks"] {
  // Store kosong/awal tidak boleh membawa harga simulasi. Harga asli baru diisi
  // dari database atau penyedia pasar agar nilai portofolio tidak melonjak palsu.
  return MASTER_STOCKS.map((stock) => ({
    symbol: stock.symbol,
    name: stock.name,
    exchange: "IDX",
    sector: stock.sector,
    currency: "IDR" as const,
    last_price: 0,
    previous_close: 0,
    last_price_at: "",
    price_source: "mock" as const,
  }));
}

function createStocks(): AppStore["stocks"] {
  const today = todayISO();
  const lastPriceAt = `${today}T14:05:00+07:00`;
  return MASTER_STOCKS.map((stock) => ({
    symbol: stock.symbol,
    name: stock.name,
    exchange: "IDX",
    sector: stock.sector,
    currency: "IDR" as const,
    last_price: stock.base,
    previous_close: stock.previousClose,
    last_price_at: lastPriceAt,
    price_source: "mock" as const,
  }));
}

function createPriceHistory(stocks: AppStore["stocks"]): AppStore["stock_price_history"] {
  const today = parseISO(todayISO());
  const rows: AppStore["stock_price_history"] = [];
  stocks.forEach((stock, stockIndex) => {
    for (let daysAgo = 89; daysAgo >= 0; daysAgo -= 1) {
      const date = format(addDays(today, -daysAgo), "yyyy-MM-dd");
      const progress = (89 - daysAgo) / 89;
      const trend = stock.last_price * (0.9 + 0.1 * progress);
      const wave = Math.sin((89 - daysAgo) / 7 + stockIndex) * stock.last_price * 0.012;
      const close = daysAgo === 0 ? stock.last_price : Math.round(trend + wave);
      rows.push({ symbol: stock.symbol, trade_date: date, close });
    }
  });
  return rows;
}

function createPortfolioTransactions(): AppStore["portfolio_transactions"] {
  const today = parseISO(todayISO());
  const date = (daysAgo: number) => format(addDays(today, -daysAgo), "yyyy-MM-dd");
  return [
    {
      id: "ptx-bbca-1",
      symbol: "BBCA",
      type: "buy",
      lots: 10,
      price_per_share: 9000,
      fee: 0,
      transaction_date: date(100),
      note: "Pembelian awal BBCA",
      created_at: `${date(100)}T10:00:00+07:00`,
    },
    {
      id: "ptx-bbri-1",
      symbol: "BBRI",
      type: "buy",
      lots: 20,
      price_per_share: 4500,
      fee: 0,
      transaction_date: date(75),
      note: "Pembelian awal BBRI",
      created_at: `${date(75)}T10:00:00+07:00`,
    },
    {
      id: "ptx-tlkm-1",
      symbol: "TLKM",
      type: "buy",
      lots: 15,
      price_per_share: 3000,
      fee: 0,
      transaction_date: date(60),
      note: "Pembelian awal TLKM",
      created_at: `${date(60)}T10:00:00+07:00`,
    },
  ];
}

function createDividends(): AppStore["dividends"] {
  const today = parseISO(todayISO());
  const date = (daysAgo: number) => format(addDays(today, -daysAgo), "yyyy-MM-dd");
  return [
    {
      id: "div-bbca-1",
      symbol: "BBCA",
      amount: 225000,
      payment_date: date(35),
      note: "Dividen interim",
    },
    {
      id: "div-tlkm-1",
      symbol: "TLKM",
      amount: 120000,
      payment_date: date(22),
      note: "Dividen tunai",
    },
  ];
}

function createWatchlist(): AppStore["watchlist"] {
  const today = parseISO(todayISO());
  return ["BMRI", "ASII", "ANTM"].map((symbol, index) => ({
    id: `watch-${symbol.toLowerCase()}`,
    symbol,
    note: index === 0 ? "Pantau setelah rilis laba" : "",
    created_at: `${format(addDays(today, -(10 - index)), "yyyy-MM-dd")}T09:00:00+07:00`,
  }));
}

function createSnapshots(
  portfolioTransactions: AppStore["portfolio_transactions"],
): { netWorth: AppStore["net_worth_snapshots"]; portfolio: AppStore["portfolio_snapshots"] } {
  const today = parseISO(todayISO());
  const netWorth: AppStore["net_worth_snapshots"] = [];
  const portfolio: AppStore["portfolio_snapshots"] = [];
  const costBasis = 22_500_000;
  const finalMarket = 23_075_000;

  for (let daysAgo = 89; daysAgo >= 0; daysAgo -= 1) {
    const date = format(addDays(today, -daysAgo), "yyyy-MM-dd");
    const market =
      daysAgo === 0
        ? finalMarket
        : Math.round(finalMarket - daysAgo * 15_000 + Math.sin(daysAgo / 6) * 100_000);
    const wallets = Math.round(25_500_000 - daysAgo * 2_500);
    const assets = 25_700_000;
    portfolio.push({
      snapshot_date: date,
      market_value: market,
      cost_basis: costBasis,
      unrealized_pl: market - costBasis,
    });
    netWorth.push({
      snapshot_date: date,
      wallets_total: wallets,
      assets_total: assets,
      investments_total: market,
      net_worth: wallets + assets + market,
    });
  }
  void portfolioTransactions;
  return { netWorth, portfolio };
}

export function createDemoStore(): AppStore {
  const todayStr = todayISO();
  const today = parseISO(todayStr);
  const { year, month } = currentYearMonth();
  const todayDay = Number(todayStr.slice(8, 10));

  const dateOffset = (daysAgo: number) => format(addDays(today, -daysAgo), "yyyy-MM-dd");
  const dateInMonth = (offset: number, day: number) => {
    const ym = shiftYearMonth(year, month, offset);
    const daysInMonth = new Date(ym.year, ym.month, 0).getDate();
    let actualDay = Math.min(day, daysInMonth);
    if (offset === 0) actualDay = Math.min(actualDay, todayDay);
    return `${ym.year}-${String(ym.month).padStart(2, "0")}-${String(Math.max(actualDay, 1)).padStart(2, "0")}`;
  };

  const categories = createDefaultCategories();

  const walletTargets: Array<{
    id: string;
    name: string;
    type: Wallet["type"];
    institution?: string;
    last4?: string;
    target: number;
    color: string;
    icon: string;
    isDefault?: boolean;
  }> = [
    { id: "wallet-bca", name: "BCA", type: "bank", institution: "Bank Central Asia", last4: "4821", target: 18_500_000, color: "#3B82F6", icon: "landmark", isDefault: true },
    { id: "wallet-dana", name: "DANA", type: "ewallet", institution: "DANA", last4: "7710", target: 1_250_000, color: "#06B6D4", icon: "smartphone" },
    { id: "wallet-cash", name: "Tunai", type: "cash", target: 750_000, color: "#F59E0B", icon: "banknote" },
    { id: "wallet-rdn", name: "RDN", type: "investment", institution: "Rekening Dana Nasabah", last4: "9034", target: 5_000_000, color: "#10B981", icon: "line-chart" },
  ];

  const wallets: Wallet[] = walletTargets.map((item) => ({
    id: item.id,
    name: item.name,
    type: item.type,
    institution: item.institution,
    account_number_last4: item.last4,
    initial_balance: 0,
    current_balance: 0,
    currency: "IDR",
    color: item.color,
    icon: item.icon,
    is_default: item.isDefault ?? false,
    is_archived: false,
    created_at: `${dateOffset(180)}T09:00:00+07:00`,
  }));

  const transactions: Transaction[] = [];
  let counter = 0;
  const pushTx = (input: {
    type: Transaction["type"];
    amount: number;
    date: string;
    wallet_id: string;
    category_id?: string | null;
    to_wallet_id?: string | null;
    description: string;
    payment_method?: PaymentMethod;
  }) => {
    counter += 1;
    transactions.push({
      id: `tx-demo-${String(counter).padStart(3, "0")}`,
      type: input.type,
      amount: input.amount,
      occurred_at: dateToOccurredAt(input.date),
      category_id: input.category_id ?? null,
      wallet_id: input.wallet_id,
      to_wallet_id: input.to_wallet_id ?? null,
      description: input.description,
      payment_method: input.payment_method ?? "bank_transfer",
      receipt_data_url: null,
      receipt_name: null,
      created_at: `${input.date}T12:00:00+07:00`,
    });
  };

  // Current month incomes: total 8.000.000
  pushTx({ type: "income", amount: 7_000_000, date: dateInMonth(0, 1), wallet_id: "wallet-bca", category_id: "cat-income-salary", description: "Gaji bulanan", payment_method: "bank_transfer" });
  pushTx({ type: "income", amount: 1_000_000, date: dateInMonth(0, 5), wallet_id: "wallet-dana", category_id: "cat-income-freelance", description: "Proyek desain landing page", payment_method: "ewallet" });

  // Current month expenses: total 5.000.000
  const currentExpenses: Array<[number, string, string, string, PaymentMethod]> = [
    [650_000, "wallet-bca", "cat-exp-food", "Belanja bulanan", "debit"],
    [250_000, "wallet-dana", "cat-exp-food", "Makan siang kantor", "ewallet"],
    [150_000, "wallet-cash", "cat-exp-food", "Kopi & camilan", "cash"],
    [300_000, "wallet-bca", "cat-exp-food", "Makan malam keluarga", "qris"],
    [250_000, "wallet-dana", "cat-exp-food", "Pesan antar makanan", "ewallet"],
    [400_000, "wallet-bca", "cat-exp-transport", "Bensin", "debit"],
    [200_000, "wallet-dana", "cat-exp-transport", "Ojek online", "ewallet"],
    [150_000, "wallet-cash", "cat-exp-transport", "KRL & MRT", "cash"],
    [150_000, "wallet-bca", "cat-exp-transport", "Parkir & tol", "qris"],
    [650_000, "wallet-bca", "cat-exp-bills", "Listrik & air", "bank_transfer"],
    [350_000, "wallet-bca", "cat-exp-bills", "Internet rumah", "bank_transfer"],
    [100_000, "wallet-dana", "cat-exp-bills", "Pulsa & data", "ewallet"],
    [450_000, "wallet-bca", "cat-exp-household", "Belanja kebutuhan rumah", "debit"],
    [250_000, "wallet-cash", "cat-exp-household", "Alat kebersihan", "cash"],
    [150_000, "wallet-bca", "cat-exp-entertainment", "Langganan streaming", "credit"],
    [250_000, "wallet-cash", "cat-exp-entertainment", "Nonton bioskop", "cash"],
    [180_000, "wallet-dana", "cat-exp-health", "Vitamin", "ewallet"],
    [120_000, "wallet-bca", "cat-exp-health", "Konsultasi dokter", "debit"],
  ];
  const currentDays = [2, 4, 7, 10, 14, 3, 8, 12, 17, 6, 9, 13, 5, 15, 11, 18, 16, 19];
  currentExpenses.forEach(([amount, walletId, categoryId, description, method], index) => {
    pushTx({
      type: "expense",
      amount,
      date: dateInMonth(0, currentDays[index] ?? 1),
      wallet_id: walletId,
      category_id: categoryId,
      description,
      payment_method: method,
    });
  });

  // Previous months (5 months): varied totals and low entertainment for a visible category spike.
  const monthlyExpensePlans: Array<{
    offset: number;
    freelance: number;
    specs: Array<[string, number, string, string]>;
  }> = [
    {
      offset: -1,
      freelance: 1_200_000,
      specs: [
        ["cat-exp-food", 1_800_000, "wallet-bca", "Belanja makan bulanan"],
        ["cat-exp-transport", 950_000, "wallet-bca", "Transportasi bulanan"],
        ["cat-exp-bills", 1_100_000, "wallet-bca", "Tagihan bulanan"],
        ["cat-exp-household", 650_000, "wallet-dana", "Kebutuhan rumah"],
        ["cat-exp-entertainment", 120_000, "wallet-cash", "Hiburan akhir pekan"],
        ["cat-exp-health", 400_000, "wallet-bca", "Kesehatan bulanan"],
      ],
    },
    {
      offset: -2,
      freelance: 900_000,
      specs: [
        ["cat-exp-food", 1_700_000, "wallet-bca", "Belanja makan bulanan"],
        ["cat-exp-transport", 900_000, "wallet-bca", "Transportasi bulanan"],
        ["cat-exp-bills", 1_050_000, "wallet-bca", "Tagihan bulanan"],
        ["cat-exp-household", 700_000, "wallet-dana", "Kebutuhan rumah"],
        ["cat-exp-entertainment", 100_000, "wallet-cash", "Hiburan akhir pekan"],
        ["cat-exp-health", 350_000, "wallet-bca", "Kesehatan bulanan"],
        ["cat-exp-education", 250_000, "wallet-bca", "Kelas online"],
      ],
    },
    {
      offset: -3,
      freelance: 1_100_000,
      specs: [
        ["cat-exp-food", 1_650_000, "wallet-bca", "Belanja makan bulanan"],
        ["cat-exp-transport", 850_000, "wallet-bca", "Transportasi bulanan"],
        ["cat-exp-bills", 1_000_000, "wallet-bca", "Tagihan bulanan"],
        ["cat-exp-household", 600_000, "wallet-dana", "Kebutuhan rumah"],
        ["cat-exp-entertainment", 150_000, "wallet-cash", "Hiburan akhir pekan"],
        ["cat-exp-health", 300_000, "wallet-bca", "Kesehatan bulanan"],
        ["cat-exp-shopping", 450_000, "wallet-bca", "Belanja pakaian"],
      ],
    },
    {
      offset: -4,
      freelance: 800_000,
      specs: [
        ["cat-exp-food", 1_750_000, "wallet-bca", "Belanja makan bulanan"],
        ["cat-exp-transport", 900_000, "wallet-bca", "Transportasi bulanan"],
        ["cat-exp-bills", 1_050_000, "wallet-bca", "Tagihan bulanan"],
        ["cat-exp-household", 650_000, "wallet-dana", "Kebutuhan rumah"],
        ["cat-exp-entertainment", 200_000, "wallet-cash", "Hiburan akhir pekan"],
        ["cat-exp-health", 250_000, "wallet-bca", "Kesehatan bulanan"],
      ],
    },
    {
      offset: -5,
      freelance: 1_000_000,
      specs: [
        ["cat-exp-food", 1_600_000, "wallet-bca", "Belanja makan bulanan"],
        ["cat-exp-transport", 800_000, "wallet-bca", "Transportasi bulanan"],
        ["cat-exp-bills", 1_000_000, "wallet-bca", "Tagihan bulanan"],
        ["cat-exp-household", 600_000, "wallet-dana", "Kebutuhan rumah"],
        ["cat-exp-entertainment", 180_000, "wallet-cash", "Hiburan akhir pekan"],
        ["cat-exp-health", 220_000, "wallet-bca", "Kesehatan bulanan"],
      ],
    },
  ];

  for (const plan of monthlyExpensePlans) {
    pushTx({
      type: "income",
      amount: 7_000_000,
      date: dateInMonth(plan.offset, 1),
      wallet_id: "wallet-bca",
      category_id: "cat-income-salary",
      description: "Gaji bulanan",
      payment_method: "bank_transfer",
    });
    pushTx({
      type: "income",
      amount: plan.freelance,
      date: dateInMonth(plan.offset, 8),
      wallet_id: "wallet-dana",
      category_id: "cat-income-freelance",
      description: "Proyek freelance",
      payment_method: "ewallet",
    });

    for (const [categoryId, total, walletId, description] of plan.specs) {
      const first = Math.round((total * 0.6) / 1000) * 1000;
      const second = total - first;
      pushTx({
        type: "expense",
        amount: first,
        date: dateInMonth(plan.offset, 4),
        wallet_id: walletId,
        category_id: categoryId,
        description: `${description} (1)`,
        payment_method: walletId === "wallet-bca" ? "debit" : "ewallet",
      });
      pushTx({
        type: "expense",
        amount: second,
        date: dateInMonth(plan.offset, 18),
        wallet_id: walletId,
        category_id: categoryId,
        description: `${description} (2)`,
        payment_method: walletId === "wallet-bca" ? "qris" : "ewallet",
      });
    }

    pushTx({
      type: "transfer",
      amount: 500_000,
      date: dateInMonth(plan.offset, 3),
      wallet_id: "wallet-bca",
      to_wallet_id: "wallet-rdn",
      description: "Setoran rutin RDN",
      payment_method: "bank_transfer",
    });
    if (plan.offset >= -3) {
      pushTx({
        type: "transfer",
        amount: 250_000,
        date: dateInMonth(plan.offset, 7),
        wallet_id: "wallet-bca",
        to_wallet_id: "wallet-dana",
        description: "Isi saldo DANA",
        payment_method: "bank_transfer",
      });
    }
  }

  // Larger historical transfer to keep BCA initial balance positive.
  pushTx({
    type: "transfer",
    amount: 2_500_000,
    date: dateInMonth(-3, 10),
    wallet_id: "wallet-bca",
    to_wallet_id: "wallet-rdn",
    description: "Setoran investasi tambahan",
    payment_method: "bank_transfer",
  });

  // Current month transfers
  pushTx({ type: "transfer", amount: 500_000, date: dateInMonth(0, 2), wallet_id: "wallet-bca", to_wallet_id: "wallet-cash", description: "Tarik tunai", payment_method: "bank_transfer" });
  pushTx({ type: "transfer", amount: 300_000, date: dateInMonth(0, 5), wallet_id: "wallet-bca", to_wallet_id: "wallet-dana", description: "Isi saldo DANA", payment_method: "bank_transfer" });
  pushTx({ type: "transfer", amount: 500_000, date: dateInMonth(0, 3), wallet_id: "wallet-bca", to_wallet_id: "wallet-rdn", description: "Setoran rutin RDN", payment_method: "bank_transfer" });

  // Compute initial balances so current balances match the PRD demo exactly.
  const netEffect = new Map<string, number>(wallets.map((w) => [w.id, 0]));
  for (const tx of transactions) {
    if (tx.type === "income") {
      netEffect.set(tx.wallet_id, (netEffect.get(tx.wallet_id) ?? 0) + tx.amount);
    } else if (tx.type === "expense") {
      netEffect.set(tx.wallet_id, (netEffect.get(tx.wallet_id) ?? 0) - tx.amount);
    } else {
      netEffect.set(tx.wallet_id, (netEffect.get(tx.wallet_id) ?? 0) - tx.amount);
      if (tx.to_wallet_id) {
        netEffect.set(tx.to_wallet_id, (netEffect.get(tx.to_wallet_id) ?? 0) + tx.amount);
      }
    }
  }
  wallets.forEach((wallet, index) => {
    const target = walletTargets[index].target;
    wallet.initial_balance = target - (netEffect.get(wallet.id) ?? 0);
    wallet.current_balance = target;
  });

  const assets: Asset[] = [
    {
      id: "asset-gold",
      name: "Emas batangan 10 gram",
      category: "gold",
      purchase_date: dateOffset(300),
      purchase_price: 12_000_000,
      quantity: 10,
      unit: "gram",
      current_value: 14_500_000,
      valuation_source: "api",
      auto_valuation: true,
      valuation_updated_at: `${dateOffset(2)}T10:00:00+07:00`,
      notes: "Emas Antam, disimpan di brankas rumah.",
      created_at: `${dateOffset(300)}T10:00:00+07:00`,
    },
    {
      id: "asset-mutual-fund",
      name: "Reksa Dana Pasar Uang",
      category: "mutual_fund",
      purchase_date: dateOffset(200),
      purchase_price: 10_000_000,
      quantity: 1,
      unit: "portofolio",
      current_value: 11_200_000,
      valuation_source: "manual",
      auto_valuation: false,
      valuation_updated_at: `${dateOffset(5)}T10:00:00+07:00`,
      notes: "Dana darurat jangka pendek.",
      created_at: `${dateOffset(200)}T10:00:00+07:00`,
    },
  ];

  const asset_valuations: AssetValuation[] = [
    { id: "val-gold-1", asset_id: "asset-gold", value: 12_000_000, valued_at: dateOffset(300), note: "Harga perolehan" },
    { id: "val-gold-2", asset_id: "asset-gold", value: 13_200_000, valued_at: dateOffset(120), note: "Update harga emas" },
    { id: "val-gold-3", asset_id: "asset-gold", value: 14_500_000, valued_at: dateOffset(2), note: "Update harga emas" },
    { id: "val-fund-1", asset_id: "asset-mutual-fund", value: 10_000_000, valued_at: dateOffset(200), note: "Harga perolehan" },
    { id: "val-fund-2", asset_id: "asset-mutual-fund", value: 10_800_000, valued_at: dateOffset(60), note: "Update NAB" },
    { id: "val-fund-3", asset_id: "asset-mutual-fund", value: 11_200_000, valued_at: dateOffset(5), note: "Update NAB" },
  ];

  const goals: SavingGoal[] = [
    {
      id: "goal-emergency",
      name: "Dana Darurat",
      target_amount: 30_000_000,
      deadline: dateOffset(-190),
      start_date: dateOffset(120),
      status: "active",
      icon: "shield",
      color: "#10B981",
      notes: "Enam kali pengeluaran bulanan.",
      created_at: `${dateOffset(120)}T09:00:00+07:00`,
    },
    {
      id: "goal-laptop",
      name: "Laptop Baru",
      target_amount: 15_000_000,
      deadline: dateOffset(-100),
      start_date: dateOffset(90),
      status: "active",
      icon: "laptop",
      color: "#3B82F6",
      notes: "Laptop kerja dengan RAM 32 GB.",
      created_at: `${dateOffset(90)}T09:00:00+07:00`,
    },
    {
      id: "goal-holiday",
      name: "Liburan",
      target_amount: 8_000_000,
      deadline: dateOffset(-240),
      start_date: dateOffset(75),
      status: "active",
      icon: "plane",
      color: "#8B5CF6",
      notes: "Liburan akhir tahun bersama keluarga.",
      created_at: `${dateOffset(75)}T09:00:00+07:00`,
    },
  ];

  const contributions: GoalContribution[] = [
    { id: "gc-1", goal_id: "goal-emergency", amount: 8_000_000, contributed_at: dateOffset(80), note: "Sisihan bonus" },
    { id: "gc-2", goal_id: "goal-emergency", amount: 6_000_000, contributed_at: dateOffset(50), note: "Sisihan gaji" },
    { id: "gc-3", goal_id: "goal-emergency", amount: 4_000_000, contributed_at: dateOffset(20), note: "Sisihan freelance" },
    { id: "gc-4", goal_id: "goal-laptop", amount: 5_000_000, contributed_at: dateOffset(70), note: "Dana awal" },
    { id: "gc-5", goal_id: "goal-laptop", amount: 4_000_000, contributed_at: dateOffset(25), note: "Sisihan gaji" },
    { id: "gc-6", goal_id: "goal-holiday", amount: 2_000_000, contributed_at: dateOffset(45), note: "Dana awal" },
    { id: "gc-7", goal_id: "goal-holiday", amount: 1_200_000, contributed_at: dateOffset(15), note: "Sisihan freelance" },
  ];

  const stocks = createStocks();
  const stock_price_history = createPriceHistory(stocks);
  const portfolio_transactions = createPortfolioTransactions();
  const dividends = createDividends();
  const watchlist = createWatchlist();
  const snapshots = createSnapshots(portfolio_transactions);

  const budgets: AppStore["budgets"] = [
    {
      id: "budget-total",
      category_id: null,
      amount: 6_000_000,
      warn_pct: 80,
      period: "monthly",
      created_at: `${dateOffset(60)}T09:00:00+07:00`,
    },
    {
      id: "budget-food",
      category_id: "cat-exp-food",
      amount: 1_500_000,
      warn_pct: 80,
      period: "monthly",
      created_at: `${dateOffset(60)}T09:00:00+07:00`,
    },
    {
      id: "budget-transport",
      category_id: "cat-exp-transport",
      amount: 1_000_000,
      warn_pct: 80,
      period: "monthly",
      created_at: `${dateOffset(60)}T09:00:00+07:00`,
    },
  ];

  const reminders: AppStore["reminders"] = [
    {
      id: "reminder-electricity",
      title: "Bayar listrik & air",
      amount: 650_000,
      due_date: dateOffset(-5),
      repeat: "monthly",
      remind_time: "09:00",
      remind_before_days: 3,
      is_active: true,
      created_at: `${dateOffset(60)}T09:00:00+07:00`,
    },
    {
      id: "reminder-internet",
      title: "Internet rumah",
      amount: 350_000,
      due_date: dateOffset(-12),
      repeat: "monthly",
      remind_time: "09:00",
      remind_before_days: 3,
      is_active: true,
      created_at: `${dateOffset(60)}T09:00:00+07:00`,
    },
  ];

  const store: AppStore = {
    is_demo: true,
    profile: {
      id: "user-demo",
      full_name: "Raka",
      email: "raka@demo.pantauduit.local",
      phone: "",
      currency: "IDR",
      timezone: "Asia/Jakarta",
      locale: "id",
      hide_balances: false,
      onboarding_completed: true,
      avatar_url: null,
    },
    wallets,
    categories,
    transactions,
    assets,
    asset_valuations,
    saving_goals: goals,
    goal_contributions: contributions,
    budgets,
    reminders,
    telegram_link: null,
    stocks,
    stock_price_history,
    gold_price: mockGoldQuote(),
    portfolio_transactions,
    watchlist,
    dividends,
    net_worth_snapshots: snapshots.netWorth,
    portfolio_snapshots: snapshots.portfolio,
    ai_conversations: [],
    workspaces: [],
    workspace_members: [],
    workspace_invites: [],
    workspace_wallets: [],
    workspace_categories: [],
    workspace_transactions: [],
  };

  recalcWalletBalances(store);
  return store;
}
