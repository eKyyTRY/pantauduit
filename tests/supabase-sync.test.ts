import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyStore } from "../src/lib/seed";
import { mergeRemoteStore } from "../src/lib/store-merge";
import { calculatePortfolio } from "../src/lib/portfolio";
import { buildImportPayload, sanitizeImportStore, summarizeLocalStore } from "../src/lib/supabase/finance-import";
import {
  mapAiMessageRow,
  mapAssetRow,
  mapCategoryRow,
  mapFinanceError,
  mapProfileRow,
  mapStockRow,
  mapTransactionRow,
  mapWalletRow,
} from "../src/lib/supabase/finance-repository";
import type { AppStore, Stock, StockPriceBar } from "../src/lib/types";

function baseStore(): AppStore {
  const store = createEmptyStore("Raka");
  store.profile.email = "raka@example.com";
  store.profile.onboarding_completed = true;
  store.wallets = [
    {
      id: "w-bca",
      name: "BCA",
      type: "bank",
      institution: "Bank Central Asia",
      account_number_last4: "1234",
      initial_balance: 1_000_000,
      current_balance: 1_000_000,
      currency: "IDR",
      color: "#3B82F6",
      icon: "landmark",
      is_default: true,
      is_archived: false,
      created_at: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "w-cash",
      name: "Tunai",
      type: "cash",
      initial_balance: 200_000,
      current_balance: 200_000,
      currency: "IDR",
      color: "#F59E0B",
      icon: "banknote",
      is_default: false,
      is_archived: false,
      created_at: "2026-01-01T00:00:00.000Z",
    },
  ];
  store.categories = [
    {
      id: "cat-exp-food",
      name: "Makan",
      type: "expense",
      icon: "utensils",
      color: "#F59E0B",
      is_default: false,
      is_archived: false,
      sort_order: 0,
    },
    {
      id: "cat-exp-custom",
      name: "Kopi",
      type: "expense",
      icon: "coffee",
      color: "#8B5CF6",
      is_default: false,
      is_archived: false,
      sort_order: 1,
    },
  ];
  return store;
}

test("mapper cloud menormalkan tipe, angka, dan url lampiran", () => {
  const wallet = mapWalletRow({
    id: "w1",
    name: "BCA",
    type: "bank",
    initial_balance: "1000000",
    current_balance: "750000.5",
    is_default: true,
    created_at: "2026-01-01T00:00:00.000Z",
  });
  assert.equal(wallet.initial_balance, 1_000_000);
  assert.equal(wallet.current_balance, 750_000.5);
  assert.equal(wallet.currency, "IDR");
  assert.equal(wallet.is_default, true);

  const category = mapCategoryRow({ id: "c1", name: "Gaji", type: "income", sort_order: "3.9" });
  assert.equal(category.type, "income");
  assert.equal(category.sort_order, 3);

  const tx = mapTransactionRow(
    {
      id: "t1",
      type: "transfer",
      amount: 50000,
      wallet_id: "w1",
      to_wallet_id: "w2",
      description: "Pindah dana",
      receipt_path: "receipts/u/r/file.png",
    },
    "https://signed.example/file.png",
  );
  assert.equal(tx.type, "transfer");
  assert.equal(tx.receipt_data_url, "https://signed.example/file.png");
  assert.equal(mapTransactionRow({ id: "t2", type: "aneh" }).type, "expense");

  const asset = mapAssetRow({ id: "a1", name: "Emas", category: "gold", auto_valuation: true, quantity: "2.5" });
  assert.equal(asset.auto_valuation, true);
  assert.equal(asset.quantity, 2.5);

  const message = mapAiMessageRow({
    id: "m1",
    role: "assistant",
    content: "Ringkasan",
    meta: { mode: "fallback", period: "2026-01", sources: ["tool", 1] },
  });
  assert.deepEqual(message.meta, { mode: "fallback", period: "2026-01", sources: ["tool"] });
  assert.equal(mapAiMessageRow({ id: "m2", role: "user", content: "Halo", meta: null }).meta, undefined);
});

test("mapFinanceError menerjemahkan kode RPC dan error umum ke pesan Indonesia", () => {
  assert.equal(mapFinanceError({ code: "28000", message: "UNAUTHENTICATED" }), "Sesi Anda sudah berakhir. Silakan masuk kembali.");
  assert.equal(mapFinanceError({ message: "NOMINAL_TIDAK_VALID" }), "Nominal harus lebih dari 0.");
  assert.equal(mapFinanceError({ message: "LOTS_TIDAK_CUKUP: tersedia 2" }), "Jual melebihi lots yang tersedia.");
  assert.equal(mapFinanceError({ message: "LAMPIRAN_GAGAL_DIUNGGAH" }), "Lampiran gagal diunggah. Coba lagi.");
  assert.equal(mapFinanceError({ message: "IMPORT_GAGAL" }), "Impor data gagal. Data lokal Anda tidak dihapus.");
  assert.equal(mapFinanceError({ code: "23505", message: "duplicate key watchlist" }), "Saham sudah ada di watchlist.");
  assert.equal(mapFinanceError({ code: "23505", message: "duplicate key categories" }), "Kategori dengan nama itu sudah ada.");
  assert.equal(mapFinanceError({ code: "23503", message: "foreign key" }), "Data terkait tidak ditemukan atau masih dipakai.");
  assert.equal(mapFinanceError({ code: "42501", message: "row-level security" }), "Anda tidak memiliki akses ke data ini.");
  assert.equal(mapFinanceError({ message: "Failed to fetch" }), "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.");
  assert.equal(mapFinanceError({ message: "sesuatu tak terduga" }), "Terjadi kendala saat memproses data. Coba lagi beberapa saat.");
});

test("sanitizeImportStore membuang baris tidak valid dan menormalkan payload lokal", () => {
  assert.equal(sanitizeImportStore(null), null);
  assert.equal(sanitizeImportStore("bukan objek"), null);

  const raw = {
    is_demo: true,
    profile: {
      full_name: "  Raka  ",
      hide_balances: true,
      onboarding_completed: true,
      avatar_url: "https://evil.example/a.png",
    },
    categories: [
      { id: "c1", name: "Makan", type: "expense" },
      { id: "c2", name: "", type: "expense" },
      { id: "c3", name: "Aneh", type: "transfer" },
    ],
    wallets: [
      { id: "w1", name: "BCA", type: "bank", initial_balance: 1000, current_balance: -50, account_number_last4: "12ab" },
      { id: "w2", name: "", type: "cash" },
    ],
    transactions: [
      { id: "t1", type: "expense", amount: 25000, wallet_id: "w1", description: "Kopi" },
      { id: "t2", type: "expense", amount: -1, wallet_id: "w1" },
      { id: "t3", type: "expense", amount: 1000, wallet_id: "" },
      { id: "t4", type: "transfer", amount: 5000, wallet_id: "w1", to_wallet_id: "w2" },
    ],
    assets: [
      { id: "a1", name: "Emas", category: "gold", quantity: 2, auto_valuation: true },
      { id: "a2", name: "Rumah", category: "property", quantity: 1, auto_valuation: true },
      { id: "a3", name: "Rusak", category: "gold", quantity: 0 },
    ],
    portfolio_transactions: [
      { id: "p1", symbol: "bbca", type: "buy", lots: 2, price_per_share: 9000, transaction_date: "2026-01-05" },
      { id: "p2", symbol: "B", type: "buy", lots: 1, price_per_share: 100, transaction_date: "2026-01-05" },
      { id: "p3", symbol: "BBCA", type: "sell", lots: 0, price_per_share: 9000, transaction_date: "2026-01-05" },
    ],
    watchlist: [
      { id: "wl1", symbol: "bbca" },
      { id: "wl2", symbol: "BBCA" },
      { id: "wl3", symbol: "TLKM" },
      { id: "wl4", symbol: "bad symbol" },
    ],
    dividends: [
      { id: "d1", symbol: "bbca", amount: 10000, payment_date: "2026-02-01" },
      { id: "d2", symbol: "BBCA", amount: 0, payment_date: "2026-02-01" },
    ],
    net_worth_snapshots: [
      { snapshot_date: "2026-01-01", wallets_total: 100, assets_total: 0, investments_total: 0, net_worth: 100 },
      { snapshot_date: "2026-01-01", wallets_total: 999, assets_total: 0, investments_total: 0, net_worth: 999 },
      { snapshot_date: "", net_worth: 5 },
    ],
    ai_conversations: [
      {
        id: "conv1",
        title: "Tanya keuangan",
        messages: [
          { id: "m1", role: "user", content: "Halo" },
          { id: "m2", role: "assistant", content: "   " },
          { id: "m3", role: "system", content: "abaikan" },
          { id: "m4", role: "assistant", content: "Ringkasan", meta: { mode: "llm", period: "2026-01", sources: ["finance"] } },
        ],
      },
    ],
  };

  const store = sanitizeImportStore(raw);
  assert.ok(store);
  assert.equal(store.is_demo, true);
  assert.equal(store.profile.full_name, "Raka");
  assert.equal(store.profile.avatar_url, null);
  assert.equal(store.profile.hide_balances, true);
  assert.deepEqual(store.categories.map((row) => row.id), ["c1"]);
  assert.equal(store.wallets.length, 1);
  assert.equal(store.wallets[0].current_balance, 0);
  assert.equal(store.wallets[0].account_number_last4, undefined);
  assert.deepEqual(store.transactions.map((row) => row.id), ["t1", "t4"]);
  assert.equal(store.assets.length, 2);
  assert.equal(store.assets[0].auto_valuation, true);
  assert.equal(store.assets[1].auto_valuation, false);
  assert.equal(store.portfolio_transactions.length, 1);
  assert.equal(store.portfolio_transactions[0].symbol, "BBCA");
  assert.deepEqual(store.watchlist.map((row) => row.symbol), ["BBCA", "TLKM"]);
  assert.equal(store.dividends.length, 1);
  assert.equal(store.net_worth_snapshots.length, 1);
  assert.equal(store.net_worth_snapshots[0].net_worth, 100);
  assert.equal(store.ai_conversations[0].messages.length, 2);
  assert.deepEqual(store.ai_conversations[0].messages[1].meta, {
    mode: "llm",
    period: "2026-01",
    sources: ["finance"],
  });
  assert.deepEqual(summarizeLocalStore(store), {
    wallets: 1,
    transactions: 2,
    assets: 2,
    goals: 0,
    portfolioTransactions: 1,
  });
});

test("buildImportPayload memetakan ulang ID, kategori, dan lampiran", () => {
  const store = baseStore();
  store.transactions.push(
    {
      id: "t-food",
      type: "expense",
      amount: 30000,
      occurred_at: "2026-01-10T12:00:00+07:00",
      category_id: "cat-exp-food",
      wallet_id: "w-bca",
      to_wallet_id: null,
      description: "Makan siang",
      payment_method: "qris",
      receipt_data_url: "data:image/png;base64,AAAA",
      receipt_name: "struk.png",
      created_at: "2026-01-10T12:00:00+07:00",
    },
    {
      id: "t-custom",
      type: "expense",
      amount: 15000,
      occurred_at: "2026-01-11T12:00:00+07:00",
      category_id: "cat-exp-custom",
      wallet_id: "w-bca",
      to_wallet_id: null,
      description: "Kopi",
      payment_method: "cash",
      receipt_data_url: null,
      receipt_name: null,
      created_at: "2026-01-11T12:00:00+07:00",
    },
    {
      id: "t-transfer",
      type: "transfer",
      amount: 100000,
      occurred_at: "2026-01-12T12:00:00+07:00",
      category_id: null,
      wallet_id: "w-bca",
      to_wallet_id: "w-cash",
      description: "Tarik tunai",
      payment_method: "other",
      receipt_data_url: null,
      receipt_name: null,
      created_at: "2026-01-12T12:00:00+07:00",
    },
    {
      id: "t-broken-transfer",
      type: "transfer",
      amount: 50000,
      occurred_at: "2026-01-13T12:00:00+07:00",
      category_id: null,
      wallet_id: "w-bca",
      to_wallet_id: "w-missing",
      description: "Transfer rusak",
      payment_method: "other",
      receipt_data_url: null,
      receipt_name: null,
      created_at: "2026-01-13T12:00:00+07:00",
    },
  );
  store.assets.push({
    id: "a-gold",
    name: "Emas Antam",
    category: "gold",
    purchase_date: "2026-01-01",
    purchase_price: 1_000_000,
    quantity: 2,
    unit: "gram",
    current_value: 2_400_000,
    valuation_source: "api",
    auto_valuation: true,
    valuation_updated_at: "2026-01-02T00:00:00.000Z",
    notes: "",
    created_at: "2026-01-01T00:00:00.000Z",
  });
  store.asset_valuations.push({
    id: "v1",
    asset_id: "a-gold",
    value: 2_400_000,
    valued_at: "2026-01-02",
    note: "Harga emas otomatis",
  });
  store.portfolio_transactions.push({
    id: "pt1",
    symbol: "bbca",
    type: "buy",
    lots: 3,
    price_per_share: 9000,
    fee: 1500,
    transaction_date: "2026-01-05",
    note: "",
    created_at: "2026-01-05T00:00:00.000Z",
  });
  store.watchlist = [
    { id: "wl1", symbol: "bbca", note: "", created_at: "2026-01-05T00:00:00.000Z" },
    { id: "wl2", symbol: "BBCA", note: "", created_at: "2026-01-05T00:00:00.000Z" },
  ];
  store.ai_conversations.push({
    id: "conv1",
    title: "Cek bulan ini",
    created_at: "2026-01-05T00:00:00.000Z",
    updated_at: "2026-01-05T00:00:00.000Z",
    messages: [
      {
        id: "msg1",
        role: "user",
        content: "Bagaimana keuangan saya?",
        created_at: "2026-01-05T00:00:00.000Z",
      },
    ],
  });

  const payload = buildImportPayload(
    store,
    "user-1",
    [
      { id: "cat-old-food", name: "makan", type: "expense", is_archived: true },
      { id: "cat-live-food", name: "Makan", type: "expense", is_archived: false },
    ],
    { isDemo: true },
  );

  assert.equal(payload.wallets.length, 2);
  assert.ok(payload.wallets.every((row) => row.user_id === "user-1" && row.is_demo === true));
  const defaultWallets = payload.wallets.filter((row) => row.is_default === true);
  assert.equal(defaultWallets.length, 1);
  assert.equal(defaultWallets[0].name, "BCA");

  // Kategori "Makan" cocok ke kategori existing yang aktif, "Kopi" dibuat baru.
  assert.equal(payload.categories.length, 1);
  assert.equal(payload.categories[0].name, "Kopi");
  const walletIds = new Set(payload.wallets.map((row) => row.id));
  const txByDescription = new Map(payload.transactions.map((row) => [row.description, row]));
  assert.equal(txByDescription.size, 3);
  assert.equal(txByDescription.has("Transfer rusak"), false);
  const food = txByDescription.get("Makan siang");
  assert.ok(food);
  assert.equal(food.category_id, "cat-live-food");
  assert.ok(walletIds.has(food.wallet_id));
  assert.equal(food.receipt_path, null);
  assert.equal(payload.receipts.length, 1);
  assert.equal(payload.receipts[0].transactionId, food.id);
  const transfer = txByDescription.get("Tarik tunai");
  assert.ok(transfer);
  assert.equal(transfer.category_id, null);
  assert.notEqual(transfer.wallet_id, transfer.to_wallet_id);

  assert.equal(payload.assets[0].auto_valuation, true);
  assert.equal(payload.asset_valuations.length, 1);
  assert.equal(payload.asset_valuations[0].asset_id, payload.assets[0].id);

  assert.equal(payload.portfolio_transactions[0].symbol, "BBCA");
  assert.equal(payload.watchlist.length, 1);
  assert.equal(payload.watchlist[0].symbol, "BBCA");
  assert.equal(payload.ai_conversations.length, 1);
  assert.equal(payload.ai_messages.length, 1);
  assert.equal(payload.ai_messages[0].conversation_id, payload.ai_conversations[0].id);
  assert.equal(payload.profile.full_name, "Raka");
  assert.equal(payload.profile.hide_balances, false);
});

test("mergeRemoteStore mempertahankan kutipan pasar yang lebih baru dari klien", () => {
  const remote = baseStore();
  const current = baseStore();
  const stock = (last_price_at: string, last_price: number): Stock => ({
    symbol: "BBCA",
    name: "Bank Central Asia",
    exchange: "IDX",
    sector: "Keuangan",
    currency: "IDR",
    last_price,
    previous_close: 9000,
    last_price_at,
    price_source: "provider",
  });
  const bar = (trade_date: string, close: number): StockPriceBar => ({
    symbol: "BBCA",
    trade_date,
    close,
    source: "provider",
  });
  remote.stocks = [stock("2026-01-01T09:00:00.000Z", 9000)];
  current.stocks = [stock("2026-01-01T10:00:00.000Z", 9500)];
  remote.stock_price_history = [bar("2026-01-01", 9000)];
  current.stock_price_history = [bar("2026-01-01", 9500), bar("2026-01-02", 9600)];
  remote.gold_price = {
    price_per_gram: 1_000_000,
    price_per_ounce_usd: 0,
    usd_idr: 0,
    previous_close_per_gram: null,
    source: "mock",
    fetched_at: "2026-01-01T09:00:00.000Z",
    delayed: false,
    provider: "mock",
  };
  current.gold_price = {
    price_per_gram: 1_050_000,
    price_per_ounce_usd: 0,
    usd_idr: 0,
    previous_close_per_gram: null,
    source: "provider",
    fetched_at: "2026-01-01T10:00:00.000Z",
    delayed: false,
    provider: "gold-api",
  };

  const merged = mergeRemoteStore(remote, current);
  assert.equal(merged.stocks[0].last_price, 9500);
  assert.equal(merged.gold_price?.price_per_gram, 1_050_000);
  assert.equal(merged.stock_price_history.length, 2);
  assert.equal(merged.stock_price_history.find((item) => item.trade_date === "2026-01-01")?.close, 9500);
  assert.equal(merged.profile.full_name, "Raka");

  const staleCurrent = baseStore();
  staleCurrent.stocks = [stock("2026-01-01T08:00:00.000Z", 8000)];
  staleCurrent.gold_price = null;
  const mergedStale = mergeRemoteStore(remote, staleCurrent);
  assert.equal(mergedStale.stocks[0].last_price, 9000);
  assert.equal(mergedStale.gold_price?.price_per_gram, 1_000_000);
});

test("mapStockRow tidak memakai harga simulasi acak saat harga pasar kosong", () => {
  const mapped = mapStockRow({
    symbol: "MINA",
    name: "PT Sanurhasta Mitra Tbk.",
    exchange: "IDX",
    sector: "Jasa Konsumen",
    currency: "IDR",
    last_price: null,
    previous_close: null,
    last_price_at: null,
    price_source: "mock",
  });
  assert.equal(mapped.last_price, 0);
  assert.equal(mapped.previous_close, 0);
  assert.equal(mapped.last_price_at, "");
});

test("store kosong tidak membawa harga saham simulasi ke portofolio", () => {
  const store = createEmptyStore("Eky");
  const mina = store.stocks.find((stock) => stock.symbol === "MINA");
  assert.ok(mina);
  assert.equal(mina.last_price, 0);
  assert.equal(mina.previous_close, 0);
  assert.equal(mina.last_price_at, "");
  assert.ok(store.stocks.every((stock) => stock.last_price === 0 && stock.previous_close === 0));

  store.portfolio_transactions = [
    {
      id: "ptx-mina",
      symbol: "MINA",
      type: "buy",
      lots: 12,
      price_per_share: 157,
      fee: 0,
      transaction_date: "2026-12-24",
      note: "",
      created_at: "2026-12-24T00:00:00.000Z",
    },
  ];
  const portfolio = calculatePortfolio(store);
  assert.equal(portfolio.market_value, 188_400);
  assert.equal(portfolio.unrealized_pl, 0);
});

test("mergeRemoteStore tidak membiarkan harga nol menimpa kutipan pasar positif", () => {
  const remote = baseStore();
  const current = baseStore();
  const stock = (last_price_at: string, last_price: number): Stock => ({
    symbol: "BBCA",
    name: "Bank Central Asia",
    exchange: "IDX",
    sector: "Keuangan",
    currency: "IDR",
    last_price,
    previous_close: 9000,
    last_price_at,
    price_source: last_price > 0 ? "provider" : "mock",
  });
  remote.stocks = [stock("2026-01-01T09:00:00.000Z", 9000)];
  current.stocks = [stock("2026-01-02T09:00:00.000Z", 0)];
  const merged = mergeRemoteStore(remote, current);
  assert.equal(merged.stocks[0].last_price, 9000);
});

test("mapProfileRow membedakan kolom verifikasi email lama dan baru", () => {
  const legacy = mapProfileRow({ id: "u-1", full_name: "Lama" }, "lama@example.com");
  assert.equal(legacy.email_verified_at, undefined);
  const unverified = mapProfileRow(
    { id: "u-2", full_name: "Baru", email_verified_at: null },
    "baru@example.com",
  );
  assert.equal(unverified.email_verified_at, null);
  const verified = mapProfileRow(
    { id: "u-3", full_name: "Terverifikasi", email_verified_at: "2026-12-24T12:00:00.000Z" },
    "ok@example.com",
  );
  assert.equal(verified.email_verified_at, "2026-12-24T12:00:00.000Z");
});
