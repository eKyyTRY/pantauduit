"use client";

import { useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, Field, IconBadge, PageHeader, ProgressLine, StatusBadge } from "@/components/controls";
import { ModernSelect } from "@/components/modern-select";
import { KpiCard } from "@/components/kpi-card";
import { Money, useMoney } from "@/components/money";
import { ChartCard, DonutChart, type DonutDatum } from "@/components/charts";
import { ASSET_CATEGORY_ICONS, DynamicIcon } from "@/components/icons";
import { EmptyState, PageSkeleton } from "@/components/states";
import { useStore } from "@/lib/store";
import { LockedFeaturePage, UpgradeNotice } from "@/components/plan-gate";
import { featureMessage, hasCapacity, limitMessage } from "@/lib/entitlements";
import { D, getNetWorthBreakdown, getWalletTotal, roundMoney, roundPct } from "@/lib/finance";
import { calculatePortfolio } from "@/lib/portfolio";
import { formatDateID, formatMoneyInput, formatPercent, formatRupiah, parseAmount, todayISO } from "@/lib/format";
import type { AssetFormInput } from "@/lib/validation";
import { cn } from "@/lib/utils";
import type { Asset, AssetCategory } from "@/lib/types";
import { useI18n } from "@/lib/i18n";

const CATEGORY_COLORS: Record<AssetCategory, string> = {
  gold: "#F59E0B",
  mutual_fund: "#8B5CF6",
  bond: "#06B6D4",
  property: "#10B981",
  vehicle: "#FB923C",
  other: "#94A3B8",
};

const DERIVED_COLORS = {
  cash: "#3B82F6",
  stock: "#84CC16",
};

type LiquidityBucket = "liquid" | "semi" | "illiquid";

const LIQUIDITY_LABELS: Record<LiquidityBucket, string> = {
  liquid: "Likuid",
  semi: "Semi-likuid",
  illiquid: "Tidak likuid",
};

const LIQUIDITY_HINTS: Record<LiquidityBucket, string> = {
  liquid: "Cepat dicairkan.",
  semi: "Beberapa hari kerja.",
  illiquid: "Properti dan kendaraan.",
};

function parseMoneyInput(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (/^0+([.,]0+)?$/.test(trimmed)) return 0;
  return parseAmount(trimmed);
}

type SortKey = "value_desc" | "change_desc" | "date_desc" | "name_asc";

function AssetDialog({ editing, onClose }: { editing: Asset | null; onClose: () => void }) {
  const { t } = useI18n();
  const { saveAsset } = useStore();
  const today = todayISO();
  const [name, setName] = useState(editing?.name ?? "");
  const [purchaseDate, setPurchaseDate] = useState(editing?.purchase_date ?? today);
  const [purchaseText, setPurchaseText] = useState(
    editing ? formatMoneyInput(String(editing.purchase_price)) : "",
  );
  const [quantityText, setQuantityText] = useState(editing ? String(editing.quantity) : "");
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const purchaseParsed = parseMoneyInput(purchaseText);
  const quantityParsed = Number(quantityText.replace(",", "."));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    if (!name.trim()) {
      setError("Nama emas wajib diisi.");
      return;
    }
    if (purchaseParsed === null) {
      setError("Harga perolehan tidak valid. Contoh: 5.000.000 atau 5jt.");
      return;
    }
    if (!Number.isFinite(quantityParsed) || quantityParsed <= 0) {
      setError("Berat emas harus angka lebih dari 0 gram.");
      return;
    }
    const input: AssetFormInput = {
      name,
      category: "gold",
      purchase_date: purchaseDate,
      purchase_price: purchaseParsed,
      quantity: quantityParsed,
      unit: "gram",
      current_value: null,
      auto_valuation: true,
      notes,
    };
    setSaving(true);
    const result = await saveAsset(input, editing?.id);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Emas gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Emas disimpan.");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">
            {editing ? "Ubah emas" : "Tambah emas"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Catat kepemilikan emas dalam gram. Nilai saat ini dihitung otomatis dari harga emas per gram.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
          <Field label={t("Nama emas")} htmlFor="asset-name" error={error}>
            <Input
              id="asset-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("Contoh: Emas Antam 10 gram")}
              maxLength={80}
              className="h-11 rounded-xl border-line bg-surface-2 px-3 text-base text-ink sm:h-10 sm:text-sm"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label={t("Harga perolehan total")}
              htmlFor="asset-purchase"
              hint={
                purchaseParsed !== null
                  ? `Terbaca: ${formatRupiah(purchaseParsed)}`
                  : "Total yang dibayar, contoh: 5.000.000 atau 5jt"
              }
            >
              <Input
                id="asset-purchase"
                value={purchaseText}
                onChange={(event) => setPurchaseText(formatMoneyInput(event.target.value))}
                placeholder="0"
                inputMode="decimal"
                className="h-11 rounded-xl border-line bg-surface-2 px-3 text-base text-ink sm:h-10 sm:text-sm"
              />
            </Field>
            <Field label={t("Berat (gram)")} htmlFor="asset-quantity" hint={t("Contoh: 5 atau 10,5")}>
              <Input
                id="asset-quantity"
                value={quantityText}
                onChange={(event) => setQuantityText(event.target.value)}
                placeholder="0"
                inputMode="decimal"
                className="h-11 rounded-xl border-line bg-surface-2 px-3 text-base text-ink sm:h-10 sm:text-sm"
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("Tanggal pembelian")} htmlFor="asset-date">
              <input
                id="asset-date"
                type="date"
                className="field-base h-11 sm:h-10"
                value={purchaseDate}
                max={today}
                onChange={(event) => setPurchaseDate(event.target.value)}
              />
            </Field>
            <Field label={t("Nilai saat ini")} htmlFor="asset-auto">
              <div
                id="asset-auto"
                className="flex h-11 items-center rounded-xl border border-primary/30 bg-primary/10 px-3 text-xs font-medium text-primary sm:h-10"
              >
                Otomatis mengikuti harga emas
              </div>
            </Field>
          </div>
          <Field label={t("Catatan (opsional)")} htmlFor="asset-notes">
            <Textarea
              id="asset-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder={t("Catatan")}
              maxLength={240}
              rows={2}
              className="min-h-16 rounded-xl border-line bg-surface-2 px-3 py-2 text-sm text-ink"
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-11 rounded-xl border-line sm:h-10" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" className="h-11 rounded-xl sm:h-10" disabled={saving}>
              {saving ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah emas"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ValuationDialog({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const { t } = useI18n();
  const { store, addValuation } = useStore();
  const { format } = useMoney();
  const today = todayISO();
  const [valueText, setValueText] = useState(asset.current_value !== null ? formatMoneyInput(String(asset.current_value)) : "");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const valuations = store.asset_valuations
    .filter((item) => item.asset_id === asset.id)
    .sort((a, b) => b.valued_at.localeCompare(a.valued_at));

  const parsed = parseMoneyInput(valueText);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    if (parsed === null) {
      setError("Nilai valuasi tidak valid. Contoh: 5500000 atau 5,5jt.");
      return;
    }
    setSaving(true);
    const result = await addValuation(asset.id, parsed, date, note);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Valuasi gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Valuasi aset ditambahkan.");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">{t("Perbarui Nilai Aset")}</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {asset.name} · Nilai saat ini {asset.current_value !== null ? format(asset.current_value) : "belum divaluasi"}.
            Setiap pembaruan menambah riwayat valuasi dan memperbarui snapshot kekayaan.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label={t("Nilai saat ini total")}
              htmlFor="valuation-value"
              error={error}
              hint={parsed !== null ? `Terbaca: ${format(parsed)}` : "Contoh: 5500000 atau 5,5jt"}
            >
              <Input
                id="valuation-value"
                value={valueText}
                onChange={(event) => setValueText(formatMoneyInput(event.target.value))}
                placeholder="0"
                inputMode="decimal"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field label={t("Tanggal valuasi")} htmlFor="valuation-date">
              <input
                id="valuation-date"
                type="date"
                className="field-base h-10"
                value={date}
                max={today}
                onChange={(event) => setDate(event.target.value)}
              />
            </Field>
          </div>
          <Field label={t("Catatan (opsional)")} htmlFor="valuation-note">
            <Input
              id="valuation-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t("Contoh: Harga emas naik")}
              maxLength={120}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-10 rounded-xl border-line" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" className="h-10 rounded-xl" disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan valuasi"}
            </Button>
          </div>
        </form>
        <div className="space-y-2 border-t border-line pt-4">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <History className="size-3.5" aria-hidden="true" />
            Riwayat valuasi ({valuations.length})
          </h3>
          {valuations.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("Belum ada riwayat valuasi untuk aset ini.")}</p>
          ) : (
            <ul className="max-h-48 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {valuations.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-muted-foreground">{formatDateID(item.valued_at)}</span>
                    <span className="block truncate text-muted-foreground">{item.note}</span>
                  </span>
                  <Money value={item.value} className="font-medium text-ink" />
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function AssetsPage() {
  const { t } = useI18n();
  const { store, ready, deleteAsset, entitlements } = useStore();
  const { format } = useMoney();

  const [dialog, setDialog] = useState<{ open: boolean; editing: Asset | null }>({ open: false, editing: null });
  const [valuationTarget, setValuationTarget] = useState<Asset | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Asset | null>(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("value_desc");

  const goldAssets = useMemo(
    () => store.assets.filter((asset) => asset.category === "gold"),
    [store.assets],
  );

  const summary = useMemo(() => {
    const netWorth = getNetWorthBreakdown(store);
    const walletsTotal = getWalletTotal(store);
    const portfolio = calculatePortfolio(store);
    const unvalued = goldAssets.filter((asset) => asset.current_value === null);
    let goldTotal = D(0);
    for (const asset of goldAssets) {
      if (asset.current_value !== null) goldTotal = goldTotal.plus(D(asset.current_value));
    }

    const liquidity: Record<LiquidityBucket, ReturnType<typeof D>> = {
      liquid: D(walletsTotal).plus(portfolio.market_value),
      semi: goldTotal,
      illiquid: D(0),
    };

    return {
      netWorth,
      walletsTotal,
      portfolio,
      goldTotal: roundMoney(goldTotal),
      unvalued,
      liquidity,
      totalLiquidity: liquidity.liquid.plus(liquidity.semi).plus(liquidity.illiquid),
    };
  }, [store, goldAssets]);

  const filteredAssets = useMemo(() => {
    const query = search.trim().toLowerCase();
    const rows = goldAssets.filter(
      (asset) =>
        !query ||
        asset.name.toLowerCase().includes(query) ||
        asset.notes.toLowerCase().includes(query),
    );
    const changeOf = (asset: Asset) =>
      asset.current_value !== null ? asset.current_value - asset.purchase_price : Number.NEGATIVE_INFINITY;
    return [...rows].sort((a, b) => {
      if (sort === "value_desc") {
        return (b.current_value ?? -1) - (a.current_value ?? -1);
      }
      if (sort === "change_desc") return changeOf(b) - changeOf(a);
      if (sort === "date_desc") return b.purchase_date.localeCompare(a.purchase_date);
      return a.name.localeCompare(b.name, "id");
    });
  }, [goldAssets, search, sort]);

  if (!ready) return <PageSkeleton />;

  if (entitlements.maxAssets <= 0) {
    return (
      <div className="space-y-5">
        <PageHeader title={t("Aset Emas")} description={t("Kelola kepemilikan emas dan nilainya.")} />
        <LockedFeaturePage
          title="Aset terkunci"
          message={featureMessage(entitlements, "aset non-kas")}
          entitlements={entitlements}
        />
      </div>
    );
  }

  const totalAssets = summary.netWorth.total;
  const donutData: DonutDatum[] = [];
  if (summary.walletsTotal > 0) {
    donutData.push({ name: "Kas & Tabungan", value: summary.walletsTotal, color: DERIVED_COLORS.cash });
  }
  if (summary.portfolio.market_value > 0) {
    donutData.push({ name: "Saham", value: summary.portfolio.market_value, color: DERIVED_COLORS.stock });
  }
  if (summary.goldTotal > 0) {
    donutData.push({ name: "Emas", value: summary.goldTotal, color: CATEGORY_COLORS.gold });
  }

  const isEmpty = goldAssets.length === 0 && summary.walletsTotal === 0 && summary.portfolio.market_value === 0;
  const assetAtLimit = !hasCapacity(store.assets.length, entitlements.maxAssets);
  const assetLimitMessage = limitMessage(entitlements, "aset non-kas", entitlements.maxAssets);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("Aset Emas")}
        description={t("Kelola kepemilikan emas dan nilainya.")}
        actions={
          <Button
            type="button"
            size="sm"
            className="h-10 rounded-xl px-3.5"
            disabled={assetAtLimit}
            title={assetAtLimit ? assetLimitMessage : undefined}
            onClick={() => setDialog({ open: true, editing: null })}
          >
            <Plus className="size-4" aria-hidden="true" />
            Tambah emas
          </Button>
        }
      />

      {assetAtLimit ? <UpgradeNotice message={assetLimitMessage} compact /> : null}

      {isEmpty ? (
        <EmptyState
          icon={<DynamicIcon name="wallet" className="size-5" />}
          title={t("Belum ada emas")}
          action={
            <Button
              type="button"
              size="sm"
              className="rounded-xl"
              disabled={assetAtLimit}
              title={assetAtLimit ? assetLimitMessage : undefined}
              onClick={() => setDialog({ open: true, editing: null })}
            >
              <Plus className="size-4" aria-hidden="true" />
              Tambah emas
            </Button>
          }
          className="py-14"
        />
      ) : (
        <>
          <section aria-label={t("Ringkasan aset")} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <KpiCard
              featured
              label={t("Total Nilai Aset")}
              value={<Money value={totalAssets} />}
              sublabel="Kas, saham, emas"
            />
            <KpiCard
              label={t("Kas & Tabungan")}
              value={<Money value={summary.walletsTotal} />}
              sublabel="Dari dompet"
            />
            <KpiCard
              label={t("Saham")}
              value={<Money value={summary.portfolio.market_value} />}
              sublabel="Dari portofolio"
            />
            <KpiCard
              className="col-span-2 sm:col-span-1"
              label={t("Emas")}
              value={<Money value={summary.goldTotal} />}
              sublabel={
                summary.unvalued.length > 0
                  ? `${goldAssets.length} emas · ${summary.unvalued.length} belum divaluasi`
                  : `${goldAssets.length} emas tercatat`
              }
            />
          </section>

          {summary.unvalued.length > 0 ? (
            <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>
                Belum divaluasi: {summary.unvalued.map((asset) => asset.name).join(", ")}.
              </p>
            </div>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              title={t("Distribusi aset")}
              summary={`Total aset ${format(totalAssets)} dengan ${donutData.length} kategori.`}
              table={
                <table className="w-full text-left text-xs">
                  <thead className="text-muted-foreground">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-3 font-medium">{t("Kategori")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("Nilai")}</th>
                      <th className="py-2 text-right font-medium">{t("Porsi")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {donutData.map((item) => (
                      <tr key={item.name} className="border-b border-line/60">
                        <td className="py-2 pr-3 text-ink">{item.name}</td>
                        <td className="py-2 pr-3 text-right">
                          <Money value={item.value} />
                        </td>
                        <td className="tabular py-2 text-right text-muted-foreground">
                          {totalAssets > 0 ? formatPercent((item.value / totalAssets) * 100) : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              }
            >
              {donutData.length === 0 ? (
                <EmptyState title={t("Belum ada nilai aset")} />
              ) : (
                <>
                  <DonutChart data={donutData} />
                  <ul className="mt-3 space-y-2">
                    {donutData.map((item) => (
                      <li key={item.name} className="flex items-center gap-2 text-xs">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">{item.name}</span>
                        <span className="tabular font-medium text-ink">{format(item.value)}</span>
                        <span className="tabular w-12 text-right text-muted-foreground">
                          {totalAssets > 0 ? formatPercent((item.value / totalAssets) * 100) : "-"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </ChartCard>

            <section className="card-panel p-4 lg:col-span-2">
              <h2 className="mb-4 text-sm font-semibold tracking-tight text-ink">{t("Likuiditas")}</h2>
              <div className="space-y-4">
                {(["liquid", "semi", "illiquid"] as LiquidityBucket[]).map((bucket) => {
                  const amount = roundMoney(summary.liquidity[bucket]);
                  const pct = summary.totalLiquidity.gt(0)
                    ? roundPct(summary.liquidity[bucket].div(summary.totalLiquidity).mul(100))
                    : 0;
                  return (
                    <div key={bucket} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <StatusBadge tone={bucket === "liquid" ? "success" : bucket === "semi" ? "info" : "neutral"}>
                            {LIQUIDITY_LABELS[bucket]}
                          </StatusBadge>
                          <span className="text-xs text-muted-foreground">{LIQUIDITY_HINTS[bucket]}</span>
                        </div>
                        <span className="tabular text-sm font-semibold text-ink">
                          <Money value={amount} />{" "}
                          <span className="text-xs font-normal text-muted-foreground">
                            ({summary.totalLiquidity.gt(0) ? formatPercent(pct) : "-"})
                          </span>
                        </span>
                      </div>
                      <ProgressLine
                        value={pct}
                        label={`Porsi ${LIQUIDITY_LABELS[bucket]}`}
                        color={
                          bucket === "liquid" ? "var(--primary)" : bucket === "semi" ? "var(--brand-blue)" : "#64748B"
                        }
                      />
                    </div>
                  );
                })}
              </div>

            </section>
          </div>

          <section className="card-panel p-4 sm:p-5">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Daftar emas")}</h2>
                <p className="tabular text-xs text-muted-foreground">
                  {filteredAssets.length} / {goldAssets.length}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("Cari aset")} htmlFor="asset-search">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id="asset-search"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder={t("Nama atau catatan")}
                      className="h-10 rounded-xl border-line bg-surface-2 pl-9 pr-3 text-sm text-ink"
                    />
                  </div>
                </Field>
                <Field label={t("Urutkan")} htmlFor="asset-sort">
                  <ModernSelect
                    id="asset-sort"
                    className="h-10"
                    value={sort}
                    ariaLabel={t("Urutkan")}
                    onChange={(next) => setSort(next as SortKey)}
                    options={[
                      { value: "value_desc", label: t("Nilai terbesar") },
                      { value: "change_desc", label: t("Perubahan terbesar") },
                      { value: "date_desc", label: t("Tanggal beli terbaru") },
                      { value: "name_asc", label: t("Nama A–Z") },
                    ]}
                  />
                </Field>
              </div>
            </div>

            {goldAssets.length === 0 ? (
              <EmptyState
                title={t("Belum ada emas")}
                action={
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-xl"
                    onClick={() => setDialog({ open: true, editing: null })}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Tambah emas
                  </Button>
                }
              />
            ) : filteredAssets.length === 0 ? (
              <EmptyState
                title={t("Tidak ada hasil")}
                action={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-xl border-line"
                    onClick={() => setSearch("")}
                  >
                    Reset filter
                  </Button>
                }
              />
            ) : (
              <ul className="space-y-3">
                {filteredAssets.map((asset) => {
                  const Icon = ASSET_CATEGORY_ICONS.gold;
                  const valued = asset.current_value !== null;
                  const gain = valued ? roundMoney(D(asset.current_value ?? 0).minus(asset.purchase_price)) : null;
                  const gainPct =
                    gain !== null && asset.purchase_price > 0
                      ? roundPct(D(gain).div(asset.purchase_price).mul(100))
                      : null;
                  const sharePct =
                    valued && totalAssets > 0 ? roundPct(D(asset.current_value ?? 0).div(totalAssets).mul(100)) : null;
                  return (
                    <li key={asset.id} className="rounded-2xl border border-line bg-surface-2/40 p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 items-start gap-3">
                          <IconBadge icon={<Icon className="size-4" />} color={CATEGORY_COLORS.gold} />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="truncate text-sm font-semibold text-ink">{asset.name}</h3>
                              {asset.auto_valuation ? <StatusBadge tone="info">{t("Otomatis")}</StatusBadge> : null}
                              {!valued ? <StatusBadge tone="warning">{t("Belum divaluasi")}</StatusBadge> : null}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {asset.quantity.toLocaleString("id-ID", { maximumFractionDigits: 4 })} {asset.unit} · Beli{" "}
                              {formatDateID(asset.purchase_date)}
                              {asset.valuation_updated_at
                                ? ` · Valuasi ${formatDateID(asset.valuation_updated_at)}`
                                : ""}
                            </p>
                            {asset.notes ? <p className="text-xs text-muted-foreground">{asset.notes}</p> : null}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 self-end sm:self-start">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-9 rounded-xl border-line"
                            onClick={() => setValuationTarget(asset)}
                          >
                            <History className="size-4" aria-hidden="true" />
                            Valuasi
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                            aria-label={`Ubah aset ${asset.name}`}
                            onClick={() => setDialog({ open: true, editing: asset })}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-11 text-muted-foreground hover:text-danger sm:size-9"
                            aria-label={`Hapus aset ${asset.name}`}
                            onClick={() => setDeleteTarget(asset)}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 text-xs sm:grid-cols-4">
                        <div className="min-w-0">
                          <p className="text-muted-foreground">{t("Harga perolehan")}</p>
                          <Money value={asset.purchase_price} className="mt-0.5 block text-sm font-semibold text-ink" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-muted-foreground">{t("Nilai saat ini")}</p>
                          {valued ? (
                            <Money
                              value={asset.current_value ?? 0}
                              className="mt-0.5 block text-sm font-semibold text-ink"
                            />
                          ) : (
                            <span className="mt-0.5 block text-sm font-semibold text-warning">{t("Belum divaluasi")}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-muted-foreground">{t("Perubahan nilai")}</p>
                          {gain !== null ? (
                            <span
                              className={cn(
                                "tabular mt-0.5 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-sm font-semibold",
                                gain >= 0 ? "text-primary" : "text-danger",
                              )}
                            >
                              {gain >= 0 ? (
                                <ArrowUpRight className="size-3.5" aria-hidden="true" />
                              ) : (
                                <ArrowDownRight className="size-3.5" aria-hidden="true" />
                              )}
                              <Money value={gain} signed />
                              <span className="text-xs font-normal">
                                ({gainPct === null ? "-" : `${gainPct >= 0 ? "+" : "−"}${formatPercent(Math.abs(gainPct))}`})
                              </span>
                            </span>
                          ) : (
                            <span className="mt-0.5 block text-sm text-muted-foreground">-</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-muted-foreground">{t("Porsi total aset")}</p>
                          <span className="tabular mt-0.5 block text-sm font-semibold text-ink">
                            {sharePct === null ? "-" : formatPercent(sharePct)}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>


        </>
      )}

      {dialog.open ? (
        <AssetDialog
          key={dialog.editing?.id ?? "new"}
          editing={dialog.editing}
          onClose={() => setDialog({ open: false, editing: null })}
        />
      ) : null}

      {valuationTarget ? (
        <ValuationDialog key={valuationTarget.id} asset={valuationTarget} onClose={() => setValuationTarget(null)} />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t("Hapus aset?")}
        description={
          deleteTarget
            ? `"${deleteTarget.name}" dan riwayat valuasinya akan dihapus.`
            : ""
        }
        confirmLabel={t("Hapus")}
        onConfirm={() => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          setDeleteTarget(null);
          void (async () => {
            const result = await deleteAsset(target.id);
            if (result.ok) toast.success(result.message ?? "Aset dihapus.");
            else toast.error(result.error ?? "Aset gagal dihapus.");
          })();
        }}
      />
    </div>
  );
}
