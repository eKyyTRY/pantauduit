import { createEmptyStore } from "../src/lib/seed";
import type { AppStore, Transaction, Wallet } from "../src/lib/types";

export function makeWallet(id: string, overrides: Partial<Wallet> = {}): Wallet {
  const now = "2026-01-01T00:00:00+07:00";
  return {
    id,
    name: id,
    type: "bank",
    institution: "Bank Uji",
    initial_balance: 0,
    current_balance: 0,
    currency: "IDR",
    color: "#10B981",
    icon: "wallet",
    is_default: false,
    is_archived: false,
    created_at: now,
    ...overrides,
  };
}

export function makeStore(): AppStore {
  const store = createEmptyStore("Pengguna Uji");
  store.wallets = [
    makeWallet("w-bank", { name: "Bank", initial_balance: 1_000_000, current_balance: 1_000_000, is_default: true }),
    makeWallet("w-cash", { name: "Tunai", type: "cash", initial_balance: 500_000, current_balance: 500_000 }),
  ];
  return store;
}

let txSeq = 0;

export function addTx(
  store: AppStore,
  input: Partial<Transaction> & Pick<Transaction, "type" | "amount" | "wallet_id">,
): Transaction {
  txSeq += 1;
  const occurredAt = input.occurred_at ?? "2026-01-10T12:00:00+07:00";
  const tx: Transaction = {
    id: input.id ?? `tx-test-${String(txSeq).padStart(4, "0")}`,
    type: input.type,
    amount: input.amount,
    occurred_at: occurredAt,
    category_id:
      input.category_id !== undefined
        ? input.category_id
        : input.type === "income"
          ? "cat-income-salary"
          : input.type === "expense"
            ? "cat-exp-food"
            : null,
    wallet_id: input.wallet_id,
    to_wallet_id: input.to_wallet_id ?? null,
    description: input.description ?? "Transaksi uji",
    payment_method: input.payment_method ?? "bank_transfer",
    receipt_data_url: null,
    receipt_name: null,
    created_at: input.created_at ?? occurredAt,
  };
  store.transactions.push(tx);
  return tx;
}

export function setStockPrice(store: AppStore, symbol: string, lastPrice: number | null, previousClose: number | null = null): void {
  const stock = store.stocks.find((item) => item.symbol === symbol);
  if (!stock) throw new Error(`Simbol ${symbol} tidak ada di master`);
  stock.last_price = lastPrice as unknown as number;
  stock.previous_close = previousClose as unknown as number;
}
