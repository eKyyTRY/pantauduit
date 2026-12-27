import type {
  AppStore,
  BudgetPeriod,
  Category,
  ReminderRepeat,
  Wallet,
  WalletType,
} from "../types";
import type {
  BudgetFormInput,
  CategoryFormInput,
  ContributionFormInput,
  GoalFormInput,
  ReminderFormInput,
  TransactionFormInput,
  WalletFormInput,
} from "../validation";
import {
  BUDGET_PERIOD_LABELS,
  REMINDER_REPEAT_LABELS,
} from "../validation";
import { formatDateID, formatRupiah, todayISO } from "../format";

export type AiCommand =
  | {
      kind: "create_transaction";
      payload: TransactionFormInput;
      target_id?: string;
      summary: string;
      label: string;
      idempotency_key: string;
    }
  | {
      kind: "create_budget";
      payload: BudgetFormInput;
      target_id?: string;
      summary: string;
      label: string;
    }
  | {
      kind: "create_reminder";
      payload: ReminderFormInput;
      target_id?: string;
      summary: string;
      label: string;
    }
  | {
      kind: "create_goal";
      payload: GoalFormInput;
      target_id?: string;
      summary: string;
      label: string;
    }
  | {
      kind: "create_wallet";
      payload: WalletFormInput;
      target_id?: string;
      summary: string;
      label: string;
    }
  | {
      kind: "update_wallet_balance";
      payload: { target_balance: number };
      target_id: string;
      summary: string;
      label: string;
    }
  | {
      kind: "update_all_wallet_balances";
      payload: { target_balance: number };
      target_ids: string[];
      summary: string;
      label: string;
    }
  | {
      kind: "create_category";
      payload: CategoryFormInput;
      target_id?: string;
      summary: string;
      label: string;
    }
  | {
      kind: "add_contribution";
      payload: { goal_id: string; input: ContributionFormInput };
      summary: string;
      label: string;
    };

export type AiCommandParse =
  | { status: "none" }
  | { status: "clarify"; text: string }
  | { status: "command"; command: AiCommand };

interface AmountMatch {
  value: number;
  start: number;
  end: number;
  raw: string;
}

const UNIT_MULTIPLIER: Record<string, number> = {
  rb: 1_000,
  ribu: 1_000,
  k: 1_000,
  jt: 1_000_000,
  juta: 1_000_000,
  m: 1_000_000_000,
  miliar: 1_000_000_000,
  milyar: 1_000_000_000,
};

function toAmount(rawNum: string, unit: string): number | null {
  if (unit) {
    let normalized: string;
    if (/^\d+[.,]\d{1,2}$/.test(rawNum)) {
      normalized = rawNum.replace(",", ".");
    } else {
      normalized = rawNum.replace(/[.,]/g, "");
    }
    const value = Number(normalized) * UNIT_MULTIPLIER[unit];
    return Number.isFinite(value) ? Math.round(value) : null;
  }
  const digits = rawNum.replace(/[.,]/g, "");
  const value = Number(digits);
  return Number.isFinite(value) ? value : null;
}

export function extractAmount(text: string, options?: { allowZero?: boolean }): AmountMatch | null {
  const allowZero = options?.allowZero ?? false;
  const re = /(?:rp\.?\s*)?(\d+(?:[.,]\d+)*)(?:\s*(ribu|rb|k|juta|jt|miliar|milyar|m))?(?=$|[\s.,;!?)])/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const before = text.slice(Math.max(0, match.index - 16), match.index).toLowerCase();
    if (/(tanggal|tgl|jam|pukul|hari|bulan|tahun|ke-|h-|selama|dalam|selama\s*)\s*$/.test(before)) {
      continue;
    }
    const prevChar = text[match.index - 1] ?? "";
    if (prevChar === "-" || prevChar === "/" || prevChar === ":") continue;
    const rawNum = match[1];
    const unit = (match[2] ?? "").toLowerCase();
    const value = toAmount(rawNum, unit);
    if (value !== null && (allowZero ? value >= 0 : value > 0)) {
      return {
        value,
        start: match.index,
        end: match.index + match[0].length,
        raw: match[0],
      };
    }
  }
  return null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00+07:00`);
  d.setUTCDate(d.getUTCDate() + days);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const target = new Date(y, m - 1 + months, 1);
  const ny = target.getFullYear();
  const nm = target.getMonth() + 1;
  const lastDay = new Date(ny, nm, 0).getDate();
  return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(d, lastDay)).padStart(2, "0")}`;
}

function capitalize(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function activeWallets(store: AppStore): Wallet[] {
  return store.wallets.filter((wallet) => !wallet.is_archived);
}

function defaultWallet(store: AppStore): Wallet | null {
  const wallets = activeWallets(store);
  return wallets.find((wallet) => wallet.is_default) ?? wallets[0] ?? null;
}

function findWalletByText(store: AppStore, text: string): Wallet | null {
  const lower = text.toLowerCase();
  const matches = activeWallets(store).filter((wallet) => {
    const name = wallet.name.trim().toLowerCase();
    return name.length >= 2 && lower.includes(name);
  });
  matches.sort((a, b) => b.name.length - a.name.length);
  if (matches[0]) return matches[0];
  if (/\b(tunai|cash)\b/.test(lower)) {
    return activeWallets(store).find((wallet) => wallet.type === "cash") ?? null;
  }
  if (/\b(investasi|saham|portofolio|reksa(?: dana)?)\b/.test(lower)) {
    return activeWallets(store).find((wallet) => wallet.type === "investment") ?? null;
  }
  if (/\b(e-?wallet|dompet digital)\b/.test(lower)) {
    return activeWallets(store).find((wallet) => wallet.type === "ewallet") ?? null;
  }
  if (/\b(marketplace|toko online)\b/.test(lower)) {
    return activeWallets(store).find((wallet) => wallet.type === "marketplace") ?? null;
  }
  return null;
}

function segmentAfter(text: string, keyword: string, stopAt?: string): string {
  const index = text.search(new RegExp(`\\b${keyword}\\b`));
  if (index < 0) return "";
  const rest = text.slice(index + keyword.length);
  if (!stopAt) return rest;
  const stop = rest.search(new RegExp(`\\b${stopAt}\\b`));
  return stop >= 0 ? rest.slice(0, stop) : rest;
}

function resolveTransferWallets(store: AppStore, text: string): { from: Wallet | null; to: Wallet | null } {
  const lower = text.toLowerCase();
  const fromSegment = segmentAfter(lower, "dari", "ke");
  const toSegment = segmentAfter(lower, "ke");
  let from = fromSegment ? findWalletByText(store, fromSegment) : null;
  let to = toSegment ? findWalletByText(store, toSegment) : null;

  if (!from || !to) {
    const wallets = activeWallets(store);
    const mentions: Array<{ wallet: Wallet; index: number }> = [];
    for (const wallet of wallets) {
      const name = wallet.name.trim().toLowerCase();
      if (name.length < 2) continue;
      const index = lower.indexOf(name);
      if (index >= 0) mentions.push({ wallet, index });
    }
    mentions.sort((a, b) => a.index - b.index);
    const ordered = mentions.filter(
      (item, index, arr) => arr.findIndex((other) => other.wallet.id === item.wallet.id) === index,
    );
    if (!from) from = ordered.find((item) => item.wallet.id !== to?.id)?.wallet ?? null;
    if (!to) to = ordered.find((item) => item.wallet.id !== from?.id)?.wallet ?? null;
  }

  if (from && !to) {
    const source = from;
    const fallback = defaultWallet(store);
    if (fallback && fallback.id !== source.id) to = fallback;
    else to = activeWallets(store).find((wallet) => wallet.id !== source.id) ?? null;
  }
  if (!from && to) {
    const target = to;
    const fallback = defaultWallet(store);
    if (fallback && fallback.id !== target.id) from = fallback;
    else from = activeWallets(store).find((wallet) => wallet.id !== target.id) ?? null;
  }
  return { from, to };
}

const EXPENSE_RULES: Array<[RegExp, string]> = [
  [/makan|minum|kopi|sarapan|siang|malam|jajan|gofood|grabfood|resto|bakso|nasi|kafe|cafe|snack|boba|warteg|food/, "Makanan"],
  [/bensin|ojek|gojek|grab|taksi|bus|kereta|parkir|tol|bbm|ongkos|transport|angkot|krl|mrt|pesawat|tiket/, "Transportasi"],
  [/listrik|internet|wifi|pulsa|tagihan|token|bpjs|cicilan|langganan|netflix|spotify|air|kos|sewa|paket data/, "Tagihan"],
  [/rumah|sabun|deterjen|galon|beras|sayur|perabot|kebutuhan rumah|furnitur/, "Rumah Tangga"],
  [/obat|dokter|kesehatan|rumah sakit|apotek|vitamin|klinik|cek up|lab/, "Kesehatan"],
  [/nonton|bioskop|game|hiburan|konser|liburan|wisata|hobi|karaoke|streaming/, "Hiburan"],
  [/belanja|baju|sepatu|tas|pakaian|elektronik|gadget|shopee|tokopedia|lazada|blibli|skincare|kosmetik/, "Belanja"],
  [/kursus|buku|sekolah|kuliah|pendidikan|seminar|pelatihan|spp|ukt|les/, "Pendidikan"],
];

const INCOME_RULES: Array<[RegExp, string]> = [
  [/gaji|gajian|salary/, "Gaji"],
  [/freelance|proyek|project|klien/, "Freelance"],
  [/bisnis|usaha|dagang|jualan/, "Bisnis"],
  [/penjualan|jual/, "Penjualan"],
  [/dividen|bunga|investasi|return|profit/, "Investasi"],
  [/bonus|thr|tunjangan|hadiah/, "Bonus"],
];

function resolveCategory(
  store: AppStore,
  type: "income" | "expense",
  text: string,
  fallbackToOther: boolean,
): Category | null {
  const lower = text.toLowerCase();
  const categories = store.categories.filter((category) => !category.is_archived && category.type === type);
  const direct = categories
    .filter((category) => lower.includes(category.name.toLowerCase()))
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (direct) return direct;

  const rules = type === "expense" ? EXPENSE_RULES : INCOME_RULES;
  for (const [pattern, fragment] of rules) {
    if (!pattern.test(lower)) continue;
    const found = categories.find((category) => category.name.toLowerCase().includes(fragment.toLowerCase()));
    if (found) return found;
  }
  if (!fallbackToOther) return null;
  return categories.find((category) => /lainnya/i.test(category.name)) ?? null;
}

function inferPaymentMethod(text: string, wallet: Wallet): TransactionFormInput["payment_method"] {
  const lower = text.toLowerCase();
  if (/\bqris\b/.test(lower)) return "qris";
  if (/\b(kartu\s+)?kredit\b/.test(lower)) return "credit";
  if (/\b(kartu\s+)?debit\b/.test(lower)) return "debit";
  if (/\btunai\b|\bcash\b/.test(lower)) return "cash";
  if (/\bgopay\b|\bovo\b|\bdana\b|\bshopeepay\b|\blinkaja\b|\bewallet\b/.test(lower)) return "ewallet";
  if (wallet.type === "cash") return "cash";
  if (wallet.type === "ewallet") return "ewallet";
  if (wallet.type === "bank") return "bank_transfer";
  return "other";
}

function cleanTitle(text: string, amount: AmountMatch | null, removeTerms: string[]): string {
  let result = text;
  if (amount) {
    result = `${result.slice(0, amount.start)} ${result.slice(amount.end)}`;
  }
  for (const term of removeTerms) {
    const trimmed = term.trim();
    if (trimmed.length < 2) continue;
    result = result.replace(new RegExp(`\\b${escapeRegExp(trimmed)}\\b`, "gi"), " ");
  }
  result = result
    .replace(/[,.!?]+$/g, "")
    .replace(/\s+/g, " ")
    .replace(/^(?:pakai|pake|dari|ke|di|lewat|via|untuk|buat)\s+/i, "")
    .replace(/\s+(?:pakai|pake|dari|lewat|via)$/i, "")
    .trim();
  return result.slice(0, 120);
}

function parseDueDate(text: string): string | null {
  const lower = text.toLowerCase();
  const today = todayISO();
  if (/\bhari ini\b/.test(lower)) return today;
  if (/\bbesok\b/.test(lower)) return shiftDate(today, 1);
  const explicit = lower.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (explicit) return explicit[0];
  const dayMatch = lower.match(/\b(?:tanggal|tgl)\s+(\d{1,2})\b/);
  if (!dayMatch) return null;
  const day = Math.max(1, Math.min(31, Number(dayMatch[1])));
  const [year, month] = today.split("-").map(Number);
  const lastDayThisMonth = new Date(year, month, 0).getDate();
  let candidate = `${year}-${String(month).padStart(2, "0")}-${String(Math.min(day, lastDayThisMonth)).padStart(2, "0")}`;
  if (candidate < today) {
    const next = new Date(year, month, 1);
    const ny = next.getFullYear();
    const nm = next.getMonth() + 1;
    const lastDayNextMonth = new Date(ny, nm, 0).getDate();
    candidate = `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(day, lastDayNextMonth)).padStart(2, "0")}`;
  }
  return candidate;
}

function parseCategoryCommand(message: string): AiCommandParse {
  const match = message.match(/\b(?:tambah|tambahkan|buat|bikin)\s+kategori\s+(.+)$/i);
  if (!match) return { status: "none" };
  const raw = match[1].trim();
  const type: "income" | "expense" = /\b(pemasukan|income|masuk)\b/i.test(raw) ? "income" : "expense";
  const name = raw
    .replace(/\b(pengeluaran|pemasukan|expense|income|masuk|keluar)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
  if (!name) {
    return { status: "clarify", text: 'Nama kategorinya apa? Contoh: "tambah kategori Jajan".' };
  }
  const title = capitalize(name);
  return {
    status: "command",
    command: {
      kind: "create_category",
      payload: { name: title, type, color: "#94A3B8", icon: "circle-ellipsis" },
      summary: `Siap, kategori ${type === "income" ? "pemasukan" : "pengeluaran"} "${title}" sudah aku tambahkan.`,
      label: "Kategori ditambahkan.",
    },
  };
}

function inferWalletType(name: string, text: string): WalletType {
  const lower = `${name} ${text}`.toLowerCase();
  if (/\b(tunai|cash)\b/.test(lower)) return "cash";
  if (/\b(gopay|ovo|dana|shopeepay|linkaja|ewallet|dompet digital)\b/.test(lower)) return "ewallet";
  if (/\b(shopee|tokopedia|lazada|blibli|marketplace)\b/.test(lower)) return "marketplace";
  if (/\b(reksa|saham|investasi|bibit|ajaib|pluang)\b/.test(lower)) return "investment";
  return "bank";
}

function walletIcon(type: WalletType): string {
  switch (type) {
    case "cash":
      return "banknote";
    case "ewallet":
      return "smartphone";
    case "marketplace":
      return "store";
    case "investment":
      return "line-chart";
    case "bank":
      return "landmark";
    default:
      return "wallet";
  }
}

function parseWalletBalanceCommand(store: AppStore, message: string): AiCommandParse {
  const lower = message.toLowerCase();
  if (/^\s*(tolong\s+)?(tambah|tambahkan|buat|bikin)\s+(dompet|rekening|akun)\b/.test(lower)) {
    return { status: "none" };
  }
  if (/\b(pengeluaran|pemasukan|transfer|beli|bayar|catat|jajan|keluar|masuk)\b/.test(lower)) {
    return { status: "none" };
  }

  const hasSaldoWord = /\bsaldo\b/.test(lower);
  const hasWalletWord = /\b(dompet|rekening|akun)\b/.test(lower);
  const allIntent = /\b(semua|semuanya|seluruh|seluruhnya|tiap|setiap)\b/.test(lower);
  const resetVerb = /\b(reset|nolkan|kosongkan)\b/.test(lower);
  const subtract = /\b(kurangi|kurangin|potong|tarik|ambil)\b/.test(lower);
  const addVerb = /\b(tambah|tambahkan|tambahin|top ?up|isi)\b/.test(lower);
  const updateVerbBeforeSaldo =
    /\b(?:tambah|tambahkan|tambahin|top ?up|isi|isi ulang|kurangi|kurangin|potong|ubah|atur|set|setel|ganti|reset|nolkan|kosongkan|jadikan)\b[^.!?]{0,24}\bsaldo\b/.test(
      lower,
    );
  const saldoToValue = /\bsaldo\b[^.!?]{0,24}\b(?:jadi|menjadi|ke|sampai)\b/.test(lower);
  const addToWallet =
    /\b(?:tambah|tambahkan|tambahin|top ?up|isi)\b[^.!?]{0,24}\b(?:dompet|rekening|akun)\b/.test(lower);
  const bareAllSet =
    allIntent &&
    hasWalletWord &&
    !hasSaldoWord &&
    !subtract &&
    !addVerb &&
    extractAmount(message, { allowZero: true }) !== null;
  if (!hasSaldoWord && !addToWallet && !bareAllSet) return { status: "none" };
  if (!updateVerbBeforeSaldo && !saldoToValue && !addToWallet && !resetVerb && !bareAllSet) {
    return { status: "none" };
  }

  const setBalance =
    !subtract &&
    !addVerb &&
    (/\b(jadi|menjadi|set|setel|atur|ubah|ganti|jadikan)\b/.test(lower) ||
      saldoToValue ||
      resetVerb ||
      bareAllSet);
  const amount = extractAmount(message, { allowZero: setBalance || resetVerb });
  const targetValue = amount?.value ?? (resetVerb && setBalance ? 0 : null);
  if (targetValue === null) {
    return {
      status: "clarify",
      text: 'Mau ubah saldo dompet jadi berapa? Contoh: "tambah saldo 100rb ke dompet BCA".',
    };
  }

  if (allIntent) {
    if (!setBalance) return { status: "none" };
    const wallets = activeWallets(store);
    if (wallets.length === 0) {
      return {
        status: "clarify",
        text: 'Belum ada dompet aktif. Tambah dompet dulu, misalnya "tambah dompet BCA saldo 1jt".',
      };
    }
    return {
      status: "command",
      command: {
        kind: "update_all_wallet_balances",
        target_ids: wallets.map((item) => item.id),
        payload: { target_balance: targetValue },
        summary: `Saldo ${wallets.length} dompet sudah diatur jadi ${formatRupiah(targetValue)}.`,
        label: "Saldo semua dompet diperbarui.",
      },
    };
  }

  let wallet = findWalletByText(store, message);
  if (!wallet) {
    const explicit = message.match(/\b(?:dompet|rekening|akun)\s+([A-Za-z0-9][A-Za-z0-9 _-]{0,40})/i);
    if (explicit) {
      const active = activeWallets(store);
      if (active.length === 0) {
        return {
          status: "clarify",
          text: 'Belum ada dompet aktif. Tambah dompet dulu, misalnya "tambah dompet BCA saldo 1jt".',
        };
      }
      return {
        status: "clarify",
        text: `Dompet "${explicit[1].trim()}" belum ketemu. Pilih salah satu: ${active.map((item) => item.name).join(", ")}.`,
      };
    }
    wallet = defaultWallet(store);
  }
  if (!wallet) {
    return {
      status: "clarify",
      text: 'Belum ada dompet aktif. Tambah dompet dulu, misalnya "tambah dompet BCA saldo 1jt".',
    };
  }

  const deltaValue = amount?.value ?? 0;
  const targetBalance = setBalance
    ? targetValue
    : subtract
      ? wallet.current_balance - deltaValue
      : wallet.current_balance + deltaValue;

  if (targetBalance < 0) {
    return {
      status: "clarify",
      text: `Saldo dompet ${wallet.name} tidak cukup. Saldo sekarang ${formatRupiah(wallet.current_balance)}.`,
    };
  }

  const actionText = setBalance
    ? `Saldo dompet ${wallet.name} sudah diatur jadi ${formatRupiah(targetBalance)}.`
    : subtract
      ? `Saldo dompet ${wallet.name} sudah dikurangi ${formatRupiah(deltaValue)}. Saldo sekarang ${formatRupiah(targetBalance)}.`
      : `Saldo dompet ${wallet.name} sudah ditambah ${formatRupiah(deltaValue)}. Saldo sekarang ${formatRupiah(targetBalance)}.`;

  return {
    status: "command",
    command: {
      kind: "update_wallet_balance",
      target_id: wallet.id,
      payload: { target_balance: targetBalance },
      summary: actionText,
      label: "Saldo dompet diperbarui.",
    },
  };
}

function parseWalletCommand(store: AppStore, message: string): AiCommandParse {
  const lower = message.toLowerCase();
  if (
    !/\b(?:tambah|tambahkan|buat|bikin)\s+(?:dompet|rekening|akun)\b/.test(lower) &&
    !/\b(?:dompet|rekening|akun)\s+baru\b/.test(lower)
  ) {
    return { status: "none" };
  }
  if (/\b(transfer|pindah)\b/.test(lower)) return { status: "none" };
  const amount = extractAmount(message);
  const name = cleanTitle(message, amount, [
    "tolong",
    "tambah",
    "tambahkan",
    "buat",
    "bikin",
    "baru",
    "dompet",
    "rekening",
    "akun",
    "saldo",
    "awal",
    "dengan",
    "isi",
    "rp",
  ]);
  if (!name) {
    return { status: "clarify", text: 'Nama dompetnya apa? Contoh: "tambah dompet BCA saldo 1jt".' };
  }
  const title = capitalize(name);
  if (activeWallets(store).some((wallet) => wallet.name.toLowerCase() === title.toLowerCase())) {
    return { status: "clarify", text: `Dompet "${title}" sudah ada. Pakai nama lain ya.` };
  }
  const type = inferWalletType(title, message);
  return {
    status: "command",
    command: {
      kind: "create_wallet",
      payload: {
        name: title,
        type,
        initial_balance: amount?.value ?? 0,
        color: "#34D9A3",
        icon: walletIcon(type),
      },
      summary: `Siap, dompet ${title}${amount ? ` dengan saldo ${formatRupiah(amount.value)}` : ""} sudah aku tambahkan.`,
      label: "Dompet ditambahkan.",
    },
  };
}

function parseReminderCommand(store: AppStore, message: string): AiCommandParse {
  const lower = message.toLowerCase();
  const hasVerb =
    /\bingatkan\b/.test(lower) ||
    /\bjangan lupa\b/.test(lower) ||
    /\b(buat|tambah|bikin|set|pasang)\s+(pengingat|reminder)\b/.test(lower);
  if (!hasVerb) return { status: "none" };
  void store;

  const amount = extractAmount(message);
  const timeMatch = lower.match(/\b(?:jam|pukul)\s*(\d{1,2})(?:[:.](\d{2}))?/);
  let remindTime: string | null = null;
  if (timeMatch) {
    const hh = Math.min(23, Math.max(0, Number(timeMatch[1])));
    const mm = Math.min(59, Math.max(0, Number(timeMatch[2] ?? "0")));
    remindTime = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  }

  let repeat: ReminderRepeat = "none";
  if (/\b(harian|tiap hari|setiap hari|per hari)\b/.test(lower)) repeat = "daily";
  else if (/\b(mingguan|tiap minggu|setiap minggu|per minggu)\b/.test(lower)) repeat = "weekly";
  else if (/\b(bulanan|tiap bulan|setiap bulan|per bulan)\b/.test(lower)) repeat = "monthly";

  const dueDate = parseDueDate(message) ?? todayISO();

  let title = message;
  if (amount) {
    title = `${title.slice(0, amount.start)} ${title.slice(amount.end)}`;
  }
  title = title
    .replace(/\b(?:jam|pukul)\s*\d{1,2}(?:[:.]\d{2})?\b/gi, " ")
    .replace(/\b(?:tanggal|tgl)\s+\d{1,2}\b/gi, " ")
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ")
    .replace(
      /\b(harian|mingguan|bulanan|tiap hari|setiap hari|per hari|tiap minggu|setiap minggu|per minggu|tiap bulan|setiap bulan|per bulan|hari ini|besok)\b/gi,
      " ",
    )
    .replace(/\b(tolong|jangan lupa|ingatkan aku|ingatkan|buat pengingat|tambah pengingat|bikin pengingat|pengingat|reminder|untuk|buat)\b/gi, " ")
    .replace(/[,.!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const finalTitle = capitalize(title.slice(0, 120)) || "Pengingat";

  return {
    status: "command",
    command: {
      kind: "create_reminder",
      payload: {
        title: finalTitle,
        amount: amount?.value ?? null,
        due_date: dueDate,
        repeat,
        remind_time: remindTime,
        remind_before_days: 0,
      },
      summary: `Siap, aku ingatkan "${finalTitle}"${amount ? ` (${formatRupiah(amount.value)})` : ""} tanggal ${formatDateID(dueDate)}${remindTime ? ` jam ${remindTime} WIB` : ""}${repeat !== "none" ? `, ${REMINDER_REPEAT_LABELS[repeat].toLowerCase()}` : ""}.`,
      label: "Pengingat ditambahkan.",
    },
  };
}

function parseBudgetCommand(store: AppStore, message: string): AiCommandParse {
  const lower = message.toLowerCase();
  if (!/\b(anggaran|budget)\b/.test(lower)) return { status: "none" };
  const amount = extractAmount(message);
  const hasCreateVerb = /\b(atur|buat|bikin|set|setel|tambah|tambahkan|pasang|tetapkan|kasih|beri)\b/.test(lower);
  if (!amount) {
    if (hasCreateVerb) {
      return { status: "clarify", text: 'Berapa batas anggarannya? Contoh: "atur anggaran makan 1jt bulanan".' };
    }
    return { status: "none" };
  }
  if (!hasCreateVerb) return { status: "none" };

  let period: BudgetPeriod = "monthly";
  if (/\b(harian|per hari|sehari)\b/.test(lower)) period = "daily";
  else if (/\b(mingguan|per minggu|seminggu)\b/.test(lower)) period = "weekly";
  else if (/\b(bulanan|per bulan|sebulan)\b/.test(lower)) period = "monthly";

  const isTotal = /\b(total|semua|keseluruhan)\b/.test(lower);
  const category = isTotal ? null : resolveCategory(store, "expense", message, false);
  const categoryId = category?.id ?? null;
  const existing = store.budgets.find(
    (budget) => (budget.category_id ?? null) === categoryId && (budget.period ?? "monthly") === period,
  );

  const label = BUDGET_PERIOD_LABELS[period].toLowerCase();
  return {
    status: "command",
    command: {
      kind: "create_budget",
      payload: {
        category_id: categoryId,
        amount: amount.value,
        warn_pct: 80,
        period,
      },
      target_id: existing?.id,
      summary: `Siap, anggaran ${category ? category.name : "total"} ${formatRupiah(amount.value)} ${label} sudah aku ${existing ? "perbarui" : "atur"}.`,
      label: existing ? "Anggaran diperbarui." : "Anggaran ditambahkan.",
    },
  };
}

function parseContributionCommand(store: AppStore, message: string): AiCommandParse {
  const lower = message.toLowerCase();
  if (!/\b(tabung|nabung|setor|kontribusi)\b/.test(lower)) return { status: "none" };
  if (/\b(buat|bikin|tambah|tambahkan)\s+(target|tabungan|goal)\b/.test(lower) && !/\bke\b/.test(lower)) {
    return { status: "none" };
  }
  const amount = extractAmount(message);
  if (!amount) {
    if (/\b(tabung|nabung|setor)\b/.test(lower)) {
      return { status: "clarify", text: 'Mau nabung berapa? Contoh: "nabung 500rb ke target Laptop".' };
    }
    return { status: "none" };
  }
  const goals = store.saving_goals.filter((goal) => goal.status === "active");
  if (goals.length === 0) {
    return {
      status: "clarify",
      text: 'Belum ada target tabungan aktif. Buat dulu, misalnya "buat target tabungan laptop 15jt".',
    };
  }
  const mentioned = goals
    .filter((goal) => lower.includes(goal.name.toLowerCase()))
    .sort((a, b) => b.name.length - a.name.length)[0];
  const goal = mentioned ?? (goals.length === 1 ? goals[0] : null);
  if (!goal) {
    return {
      status: "clarify",
      text: `Targetnya yang mana? Pilih salah satu: ${goals.map((item) => item.name).join(", ")}.`,
    };
  }
  return {
    status: "command",
    command: {
      kind: "add_contribution",
      payload: {
        goal_id: goal.id,
        input: { amount: amount.value, date: todayISO(), note: "Dicatat lewat AI Assistant" },
      },
      summary: `Siap, ${formatRupiah(amount.value)} sudah aku tabung ke target "${goal.name}".`,
      label: "Kontribusi target dicatat.",
    },
  };
}

function parseGoalCommand(store: AppStore, message: string): AiCommandParse {
  void store;
  const lower = message.toLowerCase();
  const hasGoalWord = /\b(target|tabungan|menabung|goal)\b/.test(lower);
  const hasCreate = /\b(buat|bikin|tambah|tambahkan|set|pasang|punya)\b/.test(lower);
  if (!hasGoalWord || !hasCreate) return { status: "none" };
  if (/\b(tabung|nabung|setor)\b/.test(lower)) return { status: "none" };

  const amount = extractAmount(message);
  if (!amount) {
    return { status: "clarify", text: 'Target tabungannya berapa? Contoh: "buat target tabungan laptop 15jt".' };
  }

  const durationMatch = lower.match(/\b(?:selama|dalam)\s+(\d{1,3})\s*(bulan|tahun)\b/) ?? lower.match(/\b(\d{1,3})\s*(bulan|tahun)\b/);
  let months = 6;
  if (durationMatch) {
    const value = Math.max(1, Number(durationMatch[1]));
    months = durationMatch[2] === "tahun" ? value * 12 : value;
  }
  const deadline = addMonths(todayISO(), months);

  let title = message;
  title = `${title.slice(0, amount.start)} ${title.slice(amount.end)}`;
  title = title
    .replace(/\b(?:selama|dalam)\s+\d{1,3}\s*(bulan|tahun)\b/gi, " ")
    .replace(/\b\d{1,3}\s*(bulan|tahun)\b/gi, " ")
    .replace(
      /\b(tolong|buat|bikin|tambah|tambahkan|set|pasang|target|tabungan|menabung|goal|baru|untuk|dengan|sebesar|senilai|punya)\b/gi,
      " ",
    )
    .replace(/[,.!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const name = capitalize(title.slice(0, 80)) || "Target Tabungan";

  return {
    status: "command",
    command: {
      kind: "create_goal",
      payload: {
        name,
        target_amount: amount.value,
        deadline,
        start_date: todayISO(),
        icon: "piggy-bank",
        color: "#34D9A3",
        notes: "",
      },
      summary: `Siap, target tabungan "${name}" ${formatRupiah(amount.value)} dengan tenggat ${formatDateID(deadline)} sudah aku buat.`,
      label: "Target tabungan ditambahkan.",
    },
  };
}

function resolveTransactionDate(message: string): string {
  const lower = message.toLowerCase();
  const today = todayISO();
  if (/\bkemarin\b/.test(lower)) return shiftDate(today, -1);
  if (/\blusa\b/.test(lower)) return shiftDate(today, 2);
  if (/\bbesok\b/.test(lower)) return shiftDate(today, 1);
  return today;
}

function parseTransactionCommand(store: AppStore, message: string): AiCommandParse {
  const lower = message.toLowerCase();
  const amount = extractAmount(message);
  const isTransfer = /\btransfer\b|\bpindah(?:kan)?\s+(?:saldo|uang|dana)\b/.test(lower);
  const isIncome =
    /\bpemasukan\b|\bpenerimaan\b|\bmasuk\b|\bterima\b|\bgaji(?:an)?\b|\bincome\b/.test(lower) &&
    !isTransfer;
  const isExpense =
    /\bpengeluaran\b|\bkeluar\b|\bbeli\b|\bbayar\b|\bjajan\b|\bhabis\b|\bexpense\b|\bspend\b/.test(lower);
  const hasCommandVerb = /\b(catat|tambah|tambahkan|input|simpan|tulis)\b/.test(lower);
  if (!isTransfer && !isIncome && !isExpense && !hasCommandVerb) return { status: "none" };

  if (!amount) {
    if (isTransfer || hasCommandVerb || /\b(pengeluaran|pemasukan)\s+\d/.test(lower)) {
      return {
        status: "clarify",
        text: 'Nominalnya berapa? Contoh: "catat pengeluaran 25rb makan siang pakai BCA".',
      };
    }
    return { status: "none" };
  }

  const type: TransactionFormInput["type"] = isTransfer ? "transfer" : isIncome && !isExpense ? "income" : "expense";
  const date = resolveTransactionDate(message);

  if (type === "transfer") {
    const { from, to } = resolveTransferWallets(store, message);
    if (!from || !to || from.id === to.id) {
      return {
        status: "clarify",
        text: 'Sebutkan dompet asal dan tujuan, contoh: "transfer 100rb dari BCA ke Tunai".',
      };
    }
    const removeTerms = ["transfer", "pindahkan", "pindah", "dari", "ke", "tolong", from.name, to.name];
    const description = cleanTitle(message, amount, removeTerms) || "Transfer";
    return {
      status: "command",
      command: {
        kind: "create_transaction",
        idempotency_key: crypto.randomUUID(),
        payload: {
          type: "transfer",
          amount: amount.value,
          date,
          wallet_id: from.id,
          category_id: null,
          to_wallet_id: to.id,
          description,
          payment_method: inferPaymentMethod(message, from),
          receipt_data_url: null,
          receipt_name: null,
        },
        summary: `Siap, transfer ${formatRupiah(amount.value)} dari ${from.name} ke ${to.name} sudah aku catat.`,
        label: "Transfer dicatat.",
      },
    };
  }

  const wallet = findWalletByText(store, message) ?? defaultWallet(store);
  if (!wallet) {
    return {
      status: "clarify",
      text: 'Belum ada dompet aktif. Tambah dompet dulu, misalnya "tambah dompet BCA saldo 1jt".',
    };
  }
  const category = resolveCategory(store, type === "income" ? "income" : "expense", message, true);
  if (!category) {
    return {
      status: "clarify",
      text: `Kategori ${type === "income" ? "pemasukan" : "pengeluaran"} belum tersedia. Tambah kategori dulu, misalnya "tambah kategori Jajan".`,
    };
  }
  const removeTerms = [
    "tolong",
    "catat",
    "tambah",
    "tambahkan",
    "input",
    "simpan",
    "tulis",
    "pengeluaran",
    "pemasukan",
    "keluar",
    "masuk",
    "beli",
    "bayar",
    "jajan",
    "habis",
    "pakai",
    "pake",
    "via",
    "lewat",
    "dari",
    "ke",
    "di",
    "dompet",
    "rekening",
    "akun",
    wallet.name,
    category.name,
  ];
  const description = cleanTitle(message, amount, removeTerms) || category.name;
  return {
    status: "command",
    command: {
      kind: "create_transaction",
      idempotency_key: crypto.randomUUID(),
      payload: {
        type,
        amount: amount.value,
        date,
        wallet_id: wallet.id,
        category_id: category.id,
        to_wallet_id: null,
        description,
        payment_method: inferPaymentMethod(message, wallet),
        receipt_data_url: null,
        receipt_name: null,
      },
      summary:
        type === "income"
          ? `Siap, pemasukan ${formatRupiah(amount.value)} ke ${category.name} di ${wallet.name} sudah aku catat.`
          : `Siap, pengeluaran ${formatRupiah(amount.value)} buat ${category.name} dari ${wallet.name} sudah aku catat.`,
      label: type === "income" ? "Pemasukan dicatat." : "Pengeluaran dicatat.",
    },
  };
}

export function parseAiCommand(store: AppStore, message: string): AiCommandParse {
  const trimmed = message.trim();
  if (!trimmed) return { status: "none" };
  const startsWithCommand =
    /^(tolong\s+)?(catat|tambah|tambahkan|input|simpan|buat|bikin|atur|set|setel|ubah|ganti|reset|nolkan|kosongkan|jadikan|ingatkan|transfer|pindah|nabung|tabung|setor|beli|bayar|jajan|keluar|masuk|terima)\b/i.test(
      trimmed,
    );
  const isQuestion =
    /\?\s*$/.test(trimmed) ||
    /^(berapa|bagaimana|gimana|apa|apakah|kapan|mana|kenapa|mengapa|siapa)\b/i.test(trimmed);
  if (isQuestion && !startsWithCommand) return { status: "none" };

  const parsers = [
    () => parseCategoryCommand(trimmed),
    () => parseWalletBalanceCommand(store, trimmed),
    () => parseWalletCommand(store, trimmed),
    () => parseReminderCommand(store, trimmed),
    () => parseBudgetCommand(store, trimmed),
    () => parseContributionCommand(store, trimmed),
    () => parseGoalCommand(store, trimmed),
    () => parseTransactionCommand(store, trimmed),
  ];
  for (const parse of parsers) {
    const result = parse();
    if (result.status !== "none") return result;
  }
  return { status: "none" };
}
