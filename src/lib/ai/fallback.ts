import type { AppStore } from "../types";
import { formatDateID, formatDateTimeID, formatPercent, formatRupiah, todayISO } from "../format";
import { evaluateGuardrails, type GuardrailCategory } from "./guardrails";
import { buildToolContext, getTopTransactionsTool, type AiIntent, type ToolEnvelope } from "./tools";

export interface LocalAnswer {
  blocked: boolean;
  category?: GuardrailCategory;
  text: string;
  period: string;
  sources: string[];
  mode: "fallback";
}

interface FinancialSummaryData {
  income: number;
  expense: number;
  net_cashflow: number;
  saving_rate_pct: number | null;
  transaction_count: number;
  wallets_total: number;
  assets_total: number;
  portfolio_market_value: number;
  net_worth: number;
  has_transactions: boolean;
}

interface AllocationData {
  wallets_total: number;
  wallets_pct: number;
  assets_total: number;
  assets_pct: number;
  portfolio_market_value: number;
  portfolio_pct: number;
  net_worth: number;
  non_cash_assets: Array<{ name: string; category: string; current_value: number | null; purchase_price: number }>;
}

interface SpendingData {
  total_expense?: number;
  previous_month?: string;
  categories: Array<{
    name: string;
    amount: number;
    pct: number;
    previous_amount?: number;
    delta_pct: number | null;
    delta_amount?: number;
  }>;
}

interface GoalsData {
  goals: Array<{
    id: string;
    name: string;
    target_amount: number;
    saved: number;
    remaining: number;
    progress_pct: number;
    deadline: string;
    months_left: number;
    monthly_needed: number;
    avg_monthly_contribution: number;
    projected_months: number | null;
    status_label: string;
    is_late: boolean;
  }>;
}

interface HistoryData {
  available: boolean;
  count: number;
  first?: { snapshot_date: string; net_worth: number; wallets_total: number; assets_total: number; investments_total: number };
  last?: { snapshot_date: string; net_worth: number; wallets_total: number; assets_total: number; investments_total: number };
  delta?: number;
  delta_pct?: number | null;
}

interface PortfolioData {
  market_value: number;
  cost_basis: number;
  unrealized_pl: number;
  unrealized_pl_pct: number;
  realized_pl: number;
  dividends_total: number;
  total_return: number;
  has_missing_price: boolean;
  price_sources: string[];
  holdings: Array<{
    symbol: string;
    name: string;
    lots: number;
    avg_cost_per_share: number;
    last_price: number | null;
    market_value: number | null;
    unrealized_pl: number | null;
    unrealized_pl_pct: number | null;
    dividends_total: number;
    last_price_at: string | null;
  }>;
  top_gainer: {
    symbol: string;
    name: string;
    unrealized_pl: number | null;
    unrealized_pl_pct: number | null;
    last_price: number | null;
    last_price_at: string | null;
  } | null;
}

interface WalletData {
  total_balance: number;
  wallets: Array<{ name: string; type: string; balance: number; is_archived: boolean }>;
}

interface CashflowData {
  months: Array<{ label: string; income: number; expense: number; net: number }>;
}

interface DividendsData {
  dividends_total: number;
  dividends: Array<{ symbol: string; amount: number; payment_date: string }>;
}

interface TopTransactionsData {
  transactions: Array<{ date: string; amount: number; category: string; wallet: string }>;
}

interface BudgetsData {
  total_budgets: number;
  exceeded_count: number;
  warning_count: number;
  budgets: Array<{
    category: string;
    limit: number;
    spent: number;
    remaining: number;
    pct: number;
    warn_pct: number;
    status: "safe" | "warning" | "exceeded";
    days_left: number;
    daily_allowance: number;
    projected_spend: number;
  }>;
}

interface RemindersData {
  total_active: number;
  due_count: number;
  due_soon_total?: number;
  projected_balance_after_due?: number;
  monthly?: {
    period: string;
    income: number;
    expense: number;
    net: number;
    saving_rate_pct: number | null;
  };
  reminders: Array<{
    title: string;
    amount: number | null;
    due_date: string;
    days_left: number;
    status_label: string;
    repeat: "none" | "monthly" | "weekly" | "daily";
    is_due: boolean;
  }>;
}

function insufficient(checklist: string[]): string {
  return `Data belum cukup buat jawab ini. Lengkapi dulu:\n${checklist.map((item) => `- ${item}`).join("\n")}`;
}

function priceNote(data: Pick<PortfolioData, "price_sources" | "has_missing_price">, lastPriceAt: string | null): string {
  if (data.price_sources.includes("mock")) {
    return `Harga saham yang tampil adalah harga simulasi, diperbarui ${formatDateTimeID(lastPriceAt)}.`;
  }
  if (data.has_missing_price) {
    return "Sebagian harga saham belum tersedia sehingga valuasi memakai harga perolehan.";
  }
  return `Harga diperbarui ${formatDateTimeID(lastPriceAt)}.`;
}

function answerForIntent(
  store: AppStore,
  intent: AiIntent,
  envelope: ToolEnvelope,
): { body: string; sources: string[]; investment?: boolean } {
  const data = envelope.data as Record<string, unknown>;

  switch (intent) {
    case "financial_summary": {
      const d = data as unknown as FinancialSummaryData;
      if (!d.has_transactions && d.income === 0 && d.expense === 0) {
        return {
          body: insufficient([
            "Catat pemasukan bulan ini",
            "Catat pengeluaran bulan ini",
            "Pastikan dompet sudah dibuat",
          ]),
          sources: ["Transaksi", "Dompet"],
        };
      }
      const rate = d.saving_rate_pct === null ? "N/A" : formatPercent(d.saving_rate_pct);
      return {
        body: `Berdasarkan transaksi ${envelope.period}, pemasukan kamu ${formatRupiah(d.income)} dan pengeluaran ${formatRupiah(d.expense)}. Arus kas bersih ${formatRupiah(d.net_cashflow, { signed: true })} dengan saving rate ${rate}.`,
        sources: ["Transaksi bulan berjalan", "Dompet", "Aset", "Portofolio"],
      };
    }

    case "net_worth":
    case "asset_allocation": {
      const d = data as unknown as AllocationData;
      if (d.net_worth === 0 && d.wallets_total === 0 && d.assets_total === 0 && d.portfolio_market_value === 0) {
        return {
          body: insufficient([
            "Tambahkan dompet dengan saldo awal",
            "Tambahkan aset non-kas bila ada",
            "Catat transaksi saham bila ada",
          ]),
          sources: ["Dompet", "Aset", "Portofolio"],
        };
      }
      const lines = [
        `Total kekayaan bersih kamu per ${formatDateID(todayISO())} adalah ${formatRupiah(d.net_worth)}.`,
        `Rinciannya: saldo dompet ${formatRupiah(d.wallets_total)} (${formatPercent(d.wallets_pct)}), aset non-kas ${formatRupiah(d.assets_total)} (${formatPercent(d.assets_pct)}), dan nilai pasar portofolio saham ${formatRupiah(d.portfolio_market_value)} (${formatPercent(d.portfolio_pct)}).`,
      ];
      if (intent === "asset_allocation" && d.non_cash_assets.length > 0) {
        lines.push(
          `Aset non-kas: ${d.non_cash_assets
            .map((asset) => `${asset.name} ${asset.current_value === null ? "(belum divaluasi)" : formatRupiah(asset.current_value)}`)
            .join(", ")}.`,
        );
      }
      return { body: lines.join(" "), sources: ["Dompet", "Aset", "Portofolio", "Snapshot kekayaan"] };
    }

    case "top_gainer": {
      const d = data as unknown as PortfolioData;
      if (d.holdings.length === 0 || !d.top_gainer) {
        return {
          body: insufficient([
            "Catat transaksi beli saham di halaman Investasi",
            "Pastikan harga saham tersedia",
          ]),
          sources: ["Portofolio", "Harga saham"],
          investment: true,
        };
      }
      const top = d.top_gainer;
      const priceText = top.last_price === null ? "belum tersedia" : `${formatRupiah(top.last_price)} per lembar`;
      return {
        body: `Saham dengan unrealized P/L tertinggi saat ini adalah ${top.symbol} (${top.name}) dengan unrealized P/L ${formatRupiah(top.unrealized_pl ?? 0, { signed: true })} (${formatPercent(top.unrealized_pl_pct)}), harga terakhir ${priceText}. Total nilai pasar portofolio ${formatRupiah(d.market_value)} dengan unrealized P/L ${formatRupiah(d.unrealized_pl, { signed: true })} (${formatPercent(d.unrealized_pl_pct)}) dan total dividen ${formatRupiah(d.dividends_total)}. ${priceNote(d, top.last_price_at)}`,
        sources: ["Portofolio", "Transaksi saham", "Dividen", "Harga saham"],
        investment: true,
      };
    }

    case "top_expense": {
      const d = data as unknown as SpendingData;
      if (d.categories.length === 0) {
        return {
          body: insufficient(["Catat pengeluaran bulan ini", "Pastikan kategori pengeluaran terisi"]),
          sources: ["Transaksi", "Kategori"],
        };
      }
      const top = d.categories[0];
      const topTx = (getTopTransactionsTool(store, "expense", 1).data as unknown as TopTransactionsData).transactions[0];
      const txText = topTx
        ? ` Transaksi terbesar: ${formatRupiah(topTx.amount)} dari dompet ${topTx.wallet} pada ${formatDateID(topTx.date)}.`
        : "";
      return {
        body: `Pengeluaran terbesar bulan ini ada di kategori ${top.name} sebesar ${formatRupiah(top.amount)}, yaitu ${formatPercent(top.pct)} dari total pengeluaran ${formatRupiah(d.total_expense ?? top.amount)}.${txText}`,
        sources: ["Transaksi", "Kategori"],
      };
    }

    case "saving_goals": {
      const d = data as unknown as GoalsData;
      if (d.goals.length === 0) {
        return {
          body: insufficient(["Buat target tabungan", "Catat kontribusi pertama"]),
          sources: ["Target tabungan", "Kontribusi"],
        };
      }
      const lines = d.goals.map((goal) => {
        const projection =
          goal.projected_months !== null
            ? ` Dengan rata-rata kontribusi 3 bulan terakhir ${formatRupiah(goal.avg_monthly_contribution)} per bulan, proyeksi tercapai dalam ${goal.projected_months} bulan.`
            : " Belum ada kontribusi dalam 3 bulan terakhir sehingga proyeksi belum tersedia.";
        return `- ${goal.name}: terkumpul ${formatRupiah(goal.saved)} dari ${formatRupiah(goal.target_amount)} (${formatPercent(goal.progress_pct)}), sisa ${formatRupiah(goal.remaining)}. Status: ${goal.status_label}. Kebutuhan ${formatRupiah(goal.monthly_needed)} per bulan untuk ${goal.months_left} bulan tersisa.${projection}`;
      });
      return {
        body: `Status target tabungan per ${formatDateID(todayISO())}:\n${lines.join("\n")}`,
        sources: ["Target tabungan", "Kontribusi"],
      };
    }

    case "net_worth_history": {
      const d = data as unknown as HistoryData;
      if (!d.available || !d.first || !d.last) {
        return {
          body: insufficient([
            "Catat transaksi, aset, atau portofolio agar snapshot harian terbentuk",
            "Buka aplikasi beberapa hari agar riwayat kekayaan tersedia",
          ]),
          sources: ["Snapshot kekayaan"],
        };
      }
      return {
        body: `Perkembangan kekayaan bersih ${envelope.period}: dari ${formatRupiah(d.first.net_worth)} menjadi ${formatRupiah(d.last.net_worth)}, berubah ${formatRupiah(d.delta ?? 0, { signed: true })} (${d.delta_pct === null || d.delta_pct === undefined ? "N/A" : formatPercent(d.delta_pct)}) berdasarkan ${d.count} snapshot harian. Komposisi terakhir: dompet ${formatRupiah(d.last.wallets_total)}, aset non-kas ${formatRupiah(d.last.assets_total)}, portofolio ${formatRupiah(d.last.investments_total)}.`,
        sources: ["Snapshot kekayaan", "Dompet", "Aset", "Portofolio"],
      };
    }

    case "category_spike": {
      const d = data as unknown as SpendingData;
      if (d.categories.length === 0) {
        return {
          body: insufficient([
            "Catat pengeluaran bulan ini",
            "Catat pengeluaran bulan sebelumnya sebagai pembanding",
          ]),
          sources: ["Transaksi", "Kategori"],
        };
      }
      const increased = d.categories
        .filter((item) => item.delta_pct !== null && (item.delta_amount ?? 0) > 0)
        .sort((a, b) => (b.delta_pct ?? 0) - (a.delta_pct ?? 0));
      if (increased.length === 0) {
        const top = d.categories[0];
        return {
          body: `Tidak ada kategori pengeluaran yang naik dibanding ${d.previous_month ?? "bulan sebelumnya"}. Pengeluaran terbesar bulan ini tetap ${top.name} sebesar ${formatRupiah(top.amount)}.`,
          sources: ["Transaksi", "Kategori"],
        };
      }
      const top = increased[0];
      return {
        body: `Kategori yang pengeluarannya naik paling tinggi bulan ini adalah ${top.name}: ${formatRupiah(top.amount)}, naik ${formatPercent(top.delta_pct)} (${formatRupiah(top.delta_amount ?? 0, { signed: true })}) dibanding ${d.previous_month ?? "bulan sebelumnya"} sebesar ${formatRupiah(top.previous_amount ?? 0)}.`,
        sources: ["Transaksi", "Kategori"],
      };
    }

    case "cashflow": {
      const d = data as unknown as CashflowData;
      if (d.months.every((month) => month.income === 0 && month.expense === 0)) {
        return {
          body: insufficient(["Catat pemasukan dan pengeluaran minimal satu bulan"]),
          sources: ["Transaksi"],
        };
      }
      const lines = d.months.map(
        (month) =>
          `- ${month.label}: pemasukan ${formatRupiah(month.income)}, pengeluaran ${formatRupiah(month.expense)}, arus kas bersih ${formatRupiah(month.net, { signed: true })}`,
      );
      return {
        body: `Arus kas ${d.months.length} bulan terakhir (transfer tidak dihitung):\n${lines.join("\n")}`,
        sources: ["Transaksi"],
      };
    }

    case "wallets": {
      const d = data as unknown as WalletData;
      const active = d.wallets.filter((wallet) => !wallet.is_archived);
      if (active.length === 0) {
        return {
          body: insufficient(["Tambahkan dompet pertama di halaman Dompet"]),
          sources: ["Dompet"],
        };
      }
      const lines = active.map((wallet) => `- ${wallet.name}: ${formatRupiah(wallet.balance)}`);
      return {
        body: `Saldo dompet per ${formatDateID(todayISO())} total ${formatRupiah(d.total_balance)}:\n${lines.join("\n")}`,
        sources: ["Dompet"],
      };
    }

    case "budgets": {
      const d = data as unknown as BudgetsData;
      if (d.total_budgets === 0) {
        return {
          body: insufficient(["Atur anggaran per kategori di halaman Statistik"]),
          sources: ["Anggaran", "Transaksi"],
        };
      }
      const statusLabel = (status: string) =>
        status === "exceeded" ? "Terlampaui" : status === "warning" ? "Waspada" : "Aman";
      const lines = d.budgets.map(
        (budget) =>
          `- ${budget.category}: terpakai ${formatRupiah(budget.spent)} dari ${formatRupiah(budget.limit)} (${formatPercent(budget.pct)}) ${statusLabel(budget.status)}, sisa ${formatRupiah(budget.remaining)}, proyeksi akhir bulan ${formatRupiah(budget.projected_spend)}`,
      );
      return {
        body: `Status anggaran ${envelope.period}: ${d.total_budgets} anggaran aktif, ${d.exceeded_count} terlampaui, ${d.warning_count} waspada.\n${lines.join("\n")}`,
        sources: ["Anggaran", "Transaksi", "Kategori"],
      };
    }

    case "reminders": {
      const d = data as unknown as RemindersData;
      if (d.total_active === 0) {
        return {
          body: insufficient(["Tambahkan pengingat di halaman Pengaturan > Pengingat"]),
          sources: ["Pengingat"],
        };
      }
      const lines = d.reminders.map(
        (reminder) =>
          `- ${reminder.title}: jatuh tempo ${formatDateID(reminder.due_date)} (${reminder.status_label})${reminder.amount ? `, nominal ${formatRupiah(reminder.amount)}` : ""}`,
      );
      const prediction =
        d.monthly && typeof d.due_soon_total === "number" && typeof d.projected_balance_after_due === "number"
          ? `\nPrediksi: total tagihan jatuh tempo 7 hari ke depan ${formatRupiah(d.due_soon_total)}, perkiraan saldo dompet setelahnya ${formatRupiah(d.projected_balance_after_due)}. Arus kas bulan ini ${formatRupiah(d.monthly.net, { signed: true })}.`
          : "";
      return {
        body: `Pengingat aktif per ${formatDateID(todayISO())} total ${d.total_active} (${d.due_count} jatuh tempo/terlambat):\n${lines.join("\n")}${prediction}`,
        sources: ["Pengingat", "Dompet", "Transaksi"],
      };
    }

    case "dividends": {
      const d = data as unknown as DividendsData;
      if (d.dividends.length === 0) {
        return {
          body: insufficient(["Catat dividen yang diterima di halaman Investasi"]),
          sources: ["Dividen"],
          investment: true,
        };
      }
      const lines = d.dividends.map(
        (item) => `- ${item.symbol}: ${formatRupiah(item.amount)} pada ${formatDateID(item.payment_date)}`,
      );
      return {
        body: `Total dividen yang tercatat ${formatRupiah(d.dividends_total)}:\n${lines.join("\n")}`,
        sources: ["Dividen"],
        investment: true,
      };
    }

    case "portfolio": {
      const d = data as unknown as PortfolioData;
      if (d.holdings.length === 0) {
        return {
          body: insufficient([
            "Catat transaksi beli saham di halaman Investasi",
            "Pastikan harga saham tersedia",
          ]),
          sources: ["Portofolio", "Harga saham"],
          investment: true,
        };
      }
      const lines = d.holdings.map(
        (holding) =>
          `- ${holding.symbol}: ${holding.lots} lot, avg cost ${formatRupiah(holding.avg_cost_per_share)}, nilai pasar ${holding.market_value === null ? "belum tersedia" : formatRupiah(holding.market_value)}, unrealized P/L ${formatRupiah(holding.unrealized_pl ?? 0, { signed: true })} (${formatPercent(holding.unrealized_pl_pct)})`,
      );
      const latest = d.holdings
        .map((holding) => holding.last_price_at)
        .filter((value): value is string => Boolean(value))
        .sort()
        .pop() ?? null;
      return {
        body: `Ringkasan portofolio per ${formatDateID(todayISO())}: nilai pasar ${formatRupiah(d.market_value)}, biaya perolehan ${formatRupiah(d.cost_basis)}, unrealized P/L ${formatRupiah(d.unrealized_pl, { signed: true })} (${formatPercent(d.unrealized_pl_pct)}), realized P/L ${formatRupiah(d.realized_pl, { signed: true })}, dividen ${formatRupiah(d.dividends_total)}.\n${lines.join("\n")}\n${priceNote(d, latest)}`,
        sources: ["Portofolio", "Transaksi saham", "Dividen", "Harga saham"],
        investment: true,
      };
    }

    default:
      return {
        body: "Aku bisa bantu rangkum keuangan kamu di PantauDuit: pemasukan dan pengeluaran bulan ini, kekayaan bersih, saldo dompet, alokasi aset, target tabungan, anggaran, pengingat, serta portofolio saham. Aku juga bisa langsung mencatat transaksi, mengubah saldo dompet, bikin anggaran, pengingat, target tabungan, dan dompet lewat chat. Contoh: \"catat pengeluaran 25rb makan siang pakai BCA\" atau \"tambah saldo 100rb ke dompet BCA\".",
        sources: ["Data PantauDuit"],
      };
  }
}

export function answerLocally(store: AppStore, message: string): LocalAnswer {
  const guard = evaluateGuardrails(message);
  if (guard.blocked) {
    return {
      blocked: true,
      category: guard.category,
      text: guard.reply ?? "Pertanyaan tidak dapat diproses.",
      period: "-",
      sources: [],
      mode: "fallback",
    };
  }

  const context = buildToolContext(store, message);
  const { body, sources, investment } = answerForIntent(store, context.intent, context.result);
  const parts = [body];
  if (investment && !body.startsWith("Data belum cukup")) {
    parts.push("Bukan rekomendasi investasi. Kinerja masa lalu tidak menjamin hasil di masa depan.");
  }
  return {
    blocked: false,
    text: parts.join("\n\n"),
    period: context.result.period,
    sources,
    mode: "fallback",
  };
}
