"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  Check,
  Database,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ConfirmDialog,
  Field,
  IconBadge,
  PageHeader,
  SegmentedControl,
  StatusBadge,
} from "@/components/controls";
import { DynamicIcon } from "@/components/icons";
import { PageSkeleton } from "@/components/states";
import { useStore } from "@/lib/store";
import { formatDateTimeID } from "@/lib/format";
import {
  CATEGORY_ICONS,
  PALETTE,
  passwordIssue,
  type CategoryFormInput,
} from "@/lib/validation";
import { cn } from "@/lib/utils";
import type { Category, CategoryType } from "@/lib/types";

type SettingsTab = "profile" | "categories" | "preferences" | "security" | "integrations";

const TABS: Array<{ value: SettingsTab; label: string }> = [
  { value: "profile", label: "Profil" },
  { value: "categories", label: "Kategori" },
  { value: "preferences", label: "Preferensi" },
  { value: "security", label: "Keamanan" },
  { value: "integrations", label: "Integrasi" },
];

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

function resizeAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file avatar."));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("File gambar tidak dapat dibaca."));
      image.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("Browser tidak mendukung pengolahan gambar."));
          return;
        }
        const side = Math.min(image.width, image.height);
        const sx = (image.width - side) / 2;
        const sy = (image.height - side) / 2;
        context.drawImage(image, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function ProfileTab() {
  const { store, session, updateProfile } = useStore();
  const [name, setName] = useState(store.profile.full_name);
  const [error, setError] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const result = updateProfile({ full_name: name });
    if (!result.ok) {
      setError(result.error ?? "Profil gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Profil diperbarui.");
  };

  const handleAvatar = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setAvatarError(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setAvatarError("Avatar harus berupa gambar JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError("Ukuran avatar maksimal 2 MB.");
      return;
    }
    setAvatarBusy(true);
    try {
      const dataUrl = await resizeAvatar(file);
      const result = updateProfile({ avatar_url: dataUrl });
      if (!result.ok) setAvatarError(result.error ?? "Avatar gagal disimpan.");
      else toast.success("Avatar diperbarui.");
    } catch (uploadError) {
      setAvatarError(uploadError instanceof Error ? uploadError.message : "Avatar gagal diproses.");
    } finally {
      setAvatarBusy(false);
    }
  };

  return (
    <section className="card-panel space-y-5 p-5">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-ink">Profil</h2>
        <p className="text-xs text-muted-foreground">Nama dan avatar tampil di sapaan dashboard dan laporan.</p>
      </div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-surface-2 text-xl font-bold text-ink">
          {store.profile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={store.profile.avatar_url}
              alt="Avatar pengguna"
              className="size-full object-cover"
            />
          ) : (
            initials(store.profile.full_name)
          )}
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <label
              htmlFor="avatar-upload"
              className={cn(
                "inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3.5 text-sm font-medium text-ink transition-colors hover:border-primary/50",
                avatarBusy && "pointer-events-none opacity-60",
              )}
            >
              {avatarBusy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="size-4" aria-hidden="true" />
              )}
              {avatarBusy ? "Memproses..." : "Unggah avatar"}
            </label>
            <input
              id="avatar-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={handleAvatar}
            />
            {store.profile.avatar_url ? (
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-xl border-line"
                onClick={() => {
                  updateProfile({ avatar_url: null });
                  toast.success("Avatar dihapus.");
                }}
              >
                Hapus avatar
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">JPG, PNG, atau WebP maksimal 2 MB. Gambar dipotong persegi 256 px.</p>
          {avatarError ? (
            <p role="alert" className="text-xs text-danger">
              {avatarError}
            </p>
          ) : null}
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nama panggilan" htmlFor="profile-name" error={error}>
            <Input
              id="profile-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={60}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <Field label="Email (read-only)" htmlFor="profile-email" hint="Email dikelola oleh autentikasi dan tidak dapat diubah di sini.">
            <Input
              id="profile-email"
              value={session?.email ?? store.profile.email}
              readOnly
              disabled
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <Field label="Zona waktu" htmlFor="profile-timezone" hint="MVP hanya mendukung Asia/Jakarta (WIB).">
            <select id="profile-timezone" className="field-base h-10" value="Asia/Jakarta" disabled>
              <option value="Asia/Jakarta">Asia/Jakarta (WIB)</option>
            </select>
          </Field>
          <Field label="Mata uang" htmlFor="profile-currency" hint="Mata uang read-only di MVP.">
            <select id="profile-currency" className="field-base h-10" value="IDR" disabled>
              <option value="IDR">IDR — Rupiah Indonesia</option>
            </select>
          </Field>
        </div>
        <div className="flex justify-end">
          <Button type="submit" className="h-10 rounded-xl px-4">
            Simpan profil
          </Button>
        </div>
      </form>
    </section>
  );
}

function CategoryDialog({
  editing,
  defaultType,
  onClose,
}: {
  editing: Category | null;
  defaultType: CategoryType;
  onClose: () => void;
}) {
  const { saveCategory } = useStore();
  const [name, setName] = useState(editing?.name ?? "");
  const [type, setType] = useState<CategoryType>(editing?.type ?? defaultType);
  const [color, setColor] = useState(editing?.color ?? PALETTE[0]);
  const [icon, setIcon] = useState(editing?.icon ?? "tag");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Nama kategori wajib diisi.");
      return;
    }
    const input: CategoryFormInput = { name, type, color, icon };
    const result = saveCategory(input, editing?.id);
    if (!result.ok) {
      setError(result.error ?? "Kategori gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Kategori disimpan.");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">
            {editing ? "Edit Kategori" : "Tambah Kategori"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Nama kategori unik per jenis (tidak membedakan huruf besar-kecil).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field label="Nama kategori" htmlFor="category-name" error={error}>
            <Input
              id="category-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Contoh: Kopi"
              maxLength={40}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <Field label="Jenis kategori" htmlFor="category-type">
            <select
              id="category-type"
              className="field-base h-10"
              value={type}
              disabled={Boolean(editing)}
              onChange={(event) => setType(event.target.value as CategoryType)}
            >
              <option value="expense">Pengeluaran</option>
              <option value="income">Pemasukan</option>
            </select>
          </Field>
          <Field label="Warna" htmlFor="category-color">
            <div id="category-color" className="flex flex-wrap gap-2" role="group" aria-label="Pilih warna kategori">
              {PALETTE.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Warna ${swatch}`}
                  aria-pressed={color === swatch}
                  onClick={() => setColor(swatch)}
                  className={cn(
                    "size-8 rounded-full border-2 transition-transform",
                    color === swatch ? "scale-110 border-ink" : "border-transparent",
                  )}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </Field>
          <Field label="Ikon" htmlFor="category-icon">
            <div id="category-icon" className="flex flex-wrap gap-2" role="group" aria-label="Pilih ikon kategori">
              {CATEGORY_ICONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-label={`Ikon ${item}`}
                  aria-pressed={icon === item}
                  onClick={() => setIcon(item)}
                  className={cn(
                    "inline-flex size-9 items-center justify-center rounded-xl border transition-colors",
                    icon === item
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-line bg-surface-2 text-muted-foreground hover:text-ink",
                  )}
                >
                  <DynamicIcon name={item} className="size-4" />
                </button>
              ))}
            </div>
          </Field>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-10 rounded-xl border-line" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" className="h-10 rounded-xl">
              {editing ? "Simpan perubahan" : "Tambah kategori"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CategoriesTab() {
  const { store, archiveCategory, deleteCategory } = useStore();
  const [type, setType] = useState<CategoryType>("expense");
  const [dialog, setDialog] = useState<{ editing: Category | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);

  const categories = useMemo(
    () =>
      store.categories
        .filter((category) => category.type === type)
        .sort((a, b) => Number(a.is_archived) - Number(b.is_archived) || a.sort_order - b.sort_order),
    [store.categories, type],
  );

  const usageCount = (categoryId: string) =>
    store.transactions.filter((tx) => tx.category_id === categoryId).length;

  const targetUsed = deleteTarget ? usageCount(deleteTarget.id) : 0;

  return (
    <section className="card-panel space-y-4 p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-ink">Kategori transaksi</h2>
          <p className="text-xs text-muted-foreground">
            Kategori arsip tidak muncul di form transaksi baru, tetapi tetap tampil di transaksi lama, filter, dan
            laporan.
          </p>
        </div>
        <Button type="button" size="sm" className="h-10 rounded-xl px-3.5" onClick={() => setDialog({ editing: null })}>
          <Plus className="size-4" aria-hidden="true" />
          Tambah Kategori
        </Button>
      </div>

      <SegmentedControl
        ariaLabel="Jenis kategori yang dikelola"
        value={type}
        onChange={setType}
        options={[
          { value: "expense", label: "Pengeluaran" },
          { value: "income", label: "Pemasukan" },
        ]}
      />

      <ul className="divide-y divide-line">
        {categories.map((category) => {
          const used = usageCount(category.id);
          return (
            <li key={category.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <IconBadge
                  icon={<DynamicIcon name={category.icon} className="size-4" />}
                  color={category.color}
                  className={cn("size-9 rounded-lg", category.is_archived && "opacity-60")}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("truncate text-sm font-medium", category.is_archived ? "text-muted-foreground" : "text-ink")}>
                      {category.name}
                    </span>
                    {category.is_default ? <StatusBadge tone="neutral">Bawaan</StatusBadge> : null}
                    {category.is_archived ? <StatusBadge tone="warning">Arsip</StatusBadge> : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {used > 0 ? `Dipakai ${used} transaksi` : "Belum dipakai transaksi"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 self-end sm:self-auto">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-9 text-muted-foreground hover:text-ink"
                  aria-label={`Edit kategori ${category.name}`}
                  onClick={() => setDialog({ editing: category })}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </Button>
                {category.is_archived ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 text-muted-foreground hover:text-primary"
                    aria-label={`Aktifkan kembali kategori ${category.name}`}
                    onClick={() => {
                      const result = archiveCategory(category.id, false);
                      if (result.ok) toast.success(result.message ?? "Kategori diaktifkan kembali.");
                      else toast.error(result.error ?? "Kategori gagal diperbarui.");
                    }}
                  >
                    <ArchiveRestore className="size-4" aria-hidden="true" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 text-muted-foreground hover:text-ink"
                    aria-label={`Arsipkan kategori ${category.name}`}
                    onClick={() => {
                      const result = archiveCategory(category.id, true);
                      if (result.ok) toast.success(result.message ?? "Kategori diarsipkan.");
                      else toast.error(result.error ?? "Kategori gagal diperbarui.");
                    }}
                  >
                    <Archive className="size-4" aria-hidden="true" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-9 text-muted-foreground hover:text-danger"
                  aria-label={`Hapus kategori ${category.name}`}
                  onClick={() => setDeleteTarget(category)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      {dialog ? (
        <CategoryDialog
          key={dialog.editing?.id ?? `new-${type}`}
          editing={dialog.editing}
          defaultType={type}
          onClose={() => setDialog(null)}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={targetUsed > 0 ? "Kategori sudah dipakai transaksi" : "Hapus kategori?"}
        description={
          deleteTarget
            ? targetUsed > 0
              ? `Kategori "${deleteTarget.name}" dipakai ${targetUsed} transaksi dan tidak dapat dihapus permanen. Arsipkan kategori ini agar tidak muncul di form transaksi baru sementara riwayat tetap utuh.`
              : `Kategori "${deleteTarget.name}" akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`
            : ""
        }
        confirmLabel={targetUsed > 0 ? "Arsipkan kategori" : "Hapus kategori"}
        destructive={targetUsed === 0}
        onConfirm={() => {
          if (!deleteTarget) return;
          if (targetUsed > 0) {
            const result = archiveCategory(deleteTarget.id, true);
            if (result.ok) toast.success(result.message ?? "Kategori diarsipkan.");
            else toast.error(result.error ?? "Kategori gagal diarsipkan.");
          } else {
            const result = deleteCategory(deleteTarget.id);
            if (result.ok) toast.success(result.message ?? "Kategori dihapus.");
            else toast.error(result.error ?? "Kategori gagal dihapus.");
          }
          setDeleteTarget(null);
        }}
      />
    </section>
  );
}

function PreferencesTab() {
  const { store, setHideBalances, loadDemoData, clearDemoData } = useStore();
  const router = useRouter();
  const [confirmDemo, setConfirmDemo] = useState<"load" | "clear" | null>(null);

  return (
    <div className="space-y-4">
      <section className="card-panel space-y-4 p-5">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-ink">Preferensi tampilan</h2>
          <p className="text-xs text-muted-foreground">Perubahan langsung berlaku dan tersimpan di profil.</p>
        </div>
        <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-surface-2/50 p-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-ink">Sembunyikan saldo secara default</p>
            <p className="text-xs text-muted-foreground">
              Semua nominal ditampilkan sebagai Rp•••••• di KPI, dompet, transaksi, target, portofolio, grafik, dan
              notifikasi. Status tersimpan dan langsung berlaku saat halaman dimuat ulang.
            </p>
          </div>
          <Switch
            checked={store.profile.hide_balances}
            onCheckedChange={(checked) => {
              setHideBalances(Boolean(checked));
              toast.success(checked ? "Mode privasi aktif." : "Mode privasi nonaktif.");
            }}
            aria-label="Sembunyikan saldo secara default"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Format tanggal" htmlFor="pref-date-format" hint="Format Indonesia aktif untuk MVP.">
            <select id="pref-date-format" className="field-base h-10" value="id" disabled>
              <option value="id">20 Des 2026 (Indonesia)</option>
            </select>
          </Field>
          <Field label="Bahasa" htmlFor="pref-language" hint="English tersedia di P1.">
            <select id="pref-language" className="field-base h-10" value="id" disabled>
              <option value="id">Bahasa Indonesia</option>
            </select>
          </Field>
        </div>
      </section>

      <section className="card-panel space-y-4 p-5">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-ink">Data contoh</h2>
          <p className="text-xs text-muted-foreground">
            Data contoh berisi angka fiktif berlabel &quot;Data contoh&quot; untuk mencoba semua fitur. Data keuangan
            nyata tidak boleh dimasukkan ke data contoh.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/50 p-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-ink">
              Status: {store.is_demo ? "Sedang memakai data contoh" : "Memakai data sendiri"}
            </p>
            <p className="text-xs text-muted-foreground">
              {store.is_demo
                ? "Menghapus data contoh akan mengosongkan transaksi, dompet, aset, portofolio, target, dan percakapan AI, lalu mempertahankan profil Anda."
                : "Memuat data contoh akan mengganti seluruh data lokal saat ini dengan data fiktif."}
            </p>
          </div>
          {store.is_demo ? (
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl border-danger/40 text-danger hover:border-danger/60 hover:text-danger"
              onClick={() => setConfirmDemo("clear")}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Hapus data contoh
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl border-line"
              onClick={() => setConfirmDemo("load")}
            >
              Muat data contoh
            </Button>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={confirmDemo !== null}
        onOpenChange={(open) => !open && setConfirmDemo(null)}
        title={confirmDemo === "clear" ? "Hapus data contoh?" : "Muat data contoh?"}
        description={
          confirmDemo === "clear"
            ? "Seluruh data contoh (transaksi, dompet, aset, portofolio, target, dan percakapan AI) akan dihapus dan diganti data kosong. Profil Anda tetap tersimpan."
            : "Seluruh data lokal saat ini akan diganti dengan data contoh fiktif. Tindakan ini tidak dapat dibatalkan."
        }
        confirmLabel={confirmDemo === "clear" ? "Hapus data contoh" : "Muat data contoh"}
        destructive={confirmDemo === "clear"}
        onConfirm={() => {
          if (confirmDemo === "clear") {
            const result = clearDemoData();
            if (result.ok) toast.success(result.message ?? "Data contoh dihapus.");
            else toast.error(result.error ?? "Gagal menghapus data contoh.");
            router.push("/dashboard");
          } else if (confirmDemo === "load") {
            const result = loadDemoData();
            if (result.ok) toast.success(result.message ?? "Data contoh dimuat.");
            else toast.error(result.error ?? "Gagal memuat data contoh.");
            router.push("/dashboard");
          }
          setConfirmDemo(null);
        }}
      />
    </div>
  );
}

function SecurityTab() {
  const { resetPassword, logout, deleteAccount, authMode } = useStore();
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);

  const handlePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setPasswordError(null);
    if (!currentPassword) {
      setPasswordError("Kata sandi saat ini wajib diisi.");
      return;
    }
    const issue = passwordIssue(newPassword);
    if (issue) {
      setPasswordError(issue);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Konfirmasi kata sandi baru tidak cocok.");
      return;
    }
    setPasswordBusy(true);
    const result = await resetPassword(newPassword, currentPassword);
    setPasswordBusy(false);
    if (!result.ok) {
      setPasswordError(result.error ?? "Kata sandi gagal diubah.");
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    toast.success(result.message ?? "Kata sandi diperbarui.");
  };

  return (
    <div className="space-y-4">
      <p className="rounded-xl border border-brand-blue/30 bg-brand-blue/10 p-3 text-xs text-brand-blue">
        {authMode === "local"
          ? "Mode lokal aktif: autentikasi disimulasikan di browser ini dan kata sandi tidak disimpan di server. Saat Supabase dikonfigurasi, perubahan kata sandi dan pengakhiran sesi ditangani oleh Supabase Auth."
          : "Autentikasi dikelola Supabase Auth. Kata sandi tidak pernah disimpan di aplikasi; perubahan kata sandi diproses langsung oleh Supabase."}
      </p>

      <section className="card-panel p-5">
        <h2 className="text-base font-semibold text-ink">Ubah kata sandi</h2>
        <p className="mt-1 text-xs text-muted-foreground">Gunakan minimal 8 karakter dengan huruf dan angka.</p>
        <form onSubmit={handlePassword} className="mt-4 space-y-3" noValidate>
          <Field label="Kata sandi saat ini" htmlFor="sec-current">
            <Input
              id="sec-current"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Kata sandi baru" htmlFor="sec-new">
              <Input
                id="sec-new"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field label="Ulangi kata sandi baru" htmlFor="sec-confirm" error={passwordError}>
              <Input
                id="sec-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" className="h-10 rounded-xl px-4" disabled={passwordBusy}>
              {passwordBusy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Simpan kata sandi
            </Button>
          </div>
        </form>
      </section>

      <section className="card-panel p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-ink">Sesi perangkat</h2>
            <p className="text-xs text-muted-foreground">
              {authMode === "supabase"
                ? "Akhiri sesi di browser ini. Sesi di perangkat lain tetap aktif."
                : "Akhiri sesi di browser ini. Di mode lokal hanya ada satu sesi aktif di perangkat ini."}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-xl border-line"
            onClick={() => setLogoutOpen(true)}
          >
            Keluar dari perangkat ini
          </Button>
        </div>
      </section>

      <section className="card-panel border-danger/30 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="flex items-center gap-1.5 text-base font-semibold text-danger">
              <TriangleAlert className="size-4" aria-hidden="true" />
              Hapus akun
            </h2>
            <p className="text-xs text-muted-foreground">
              {authMode === "supabase"
                ? "Menghapus akun akan menghapus permanen akun dan seluruh data Anda: profil, dompet, transaksi, aset, portofolio, target, percakapan AI, dan lampiran. Tindakan ini tidak dapat dibatalkan."
                : "Menghapus akun akan menghapus seluruh data lokal Anda di browser ini: profil, dompet, transaksi, aset, portofolio, target, percakapan AI, dan lampiran. Tindakan ini tidak dapat dibatalkan."}
            </p>
          </div>
          <Button
            type="button"
            variant="destructive"
            className="h-10 shrink-0 rounded-xl px-4"
            onClick={() => {
              setDeleteConfirmText("");
              setDeleteOpen(true);
            }}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Hapus akun
          </Button>
        </div>
      </section>

      <ConfirmDialog
        open={logoutOpen}
        onOpenChange={setLogoutOpen}
        title="Keluar dari perangkat ini?"
        description={
          authMode === "supabase"
            ? "Anda perlu masuk kembali untuk mengakses CatatDuit di browser ini."
            : "Anda perlu masuk kembali untuk mengakses data keuangan di browser ini. Data tetap tersimpan di perangkat."
        }
        confirmLabel="Keluar"
        destructive={false}
        onConfirm={() => {
          void (async () => {
            await logout();
            toast.success("Anda telah keluar.");
            router.replace("/");
          })();
        }}
      />

      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteOpen(false);
            setDeleteConfirmText("");
          }
        }}
      >
        <DialogContent className="w-[calc(100%-1.5rem)] rounded-2xl border border-danger/30 bg-surface p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">Hapus akun permanen?</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {authMode === "supabase"
                ? "Seluruh data akun Anda (profil, dompet, transaksi, aset, portofolio, target, percakapan AI, dan lampiran) akan dihapus permanen dan Anda akan diarahkan ke halaman utama. Ketik "
                : "Seluruh data lokal Anda akan dihapus permanen dan Anda akan diarahkan ke halaman utama. Ketik "}
              <span className="font-semibold text-danger">HAPUS</span> untuk mengonfirmasi.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Konfirmasi" htmlFor="delete-account-confirm">
              <Input
                id="delete-account-confirm"
                value={deleteConfirmText}
                onChange={(event) => setDeleteConfirmText(event.target.value)}
                placeholder="HAPUS"
                autoComplete="off"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-xl border-line"
                onClick={() => {
                  setDeleteOpen(false);
                  setDeleteConfirmText("");
                }}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="h-10 rounded-xl px-4"
                disabled={deleteConfirmText !== "HAPUS" || deleteBusy}
                onClick={() => {
                  if (deleteBusy) return;
                  void (async () => {
                    setDeleteBusy(true);
                    const result = await deleteAccount();
                    setDeleteBusy(false);
                    if (result.ok) {
                      toast.success(result.message ?? "Akun dan seluruh data dihapus.");
                      setDeleteOpen(false);
                      router.replace("/");
                    } else {
                      toast.error(result.error ?? "Akun gagal dihapus.");
                    }
                  })();
                }}
              >
                {deleteBusy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                Hapus akun permanen
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface IntegrationStatus {
  marketData: "mock" | "yahoo" | "provider";
  gold: "mock" | "provider";
  llm: "configured" | "fallback";
  supabase: boolean;
  persistence: string;
}

function IntegrationsTab() {
  const { store } = useStore();
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const response = await fetch("/api/status", { cache: "no-store" });
        if (!response.ok) throw new Error("status gagal dimuat");
        const payload = (await response.json()) as IntegrationStatus;
        if (!cancelled) {
          setStatus(payload);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("Status integrasi gagal dimuat. Coba lagi.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const latestQuote = store.stocks
    .map((stock) => stock.last_price_at)
    .filter(Boolean)
    .sort()
    .pop();

  return (
    <div className="space-y-4">
      <section className="card-panel space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-ink">Status integrasi</h2>
            <p className="text-xs text-muted-foreground">
              Hanya status yang ditampilkan. API key dan rahasia lain tidak pernah ditampilkan di UI.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 rounded-xl border-line"
            disabled={loading}
            onClick={() => {
              setLoading(true);
              setReloadKey((value) => value + 1);
            }}
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-4" aria-hidden="true" />
            )}
            Periksa ulang
          </Button>
        </div>

        {error ? (
          <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
            {error}
          </p>
        ) : null}

        {loading && !status ? (
          <p className="text-xs text-muted-foreground">Memuat status integrasi...</p>
        ) : status ? (
          <ul className="space-y-3">
            <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">Penyedia data saham</p>
                <p className="text-xs text-muted-foreground">
                  {status.marketData === "mock"
                    ? "Mode mock aktif: harga saham deterministik berlabel Harga simulasi, bukan harga pasar nyata."
                    : status.marketData === "yahoo"
                      ? "Yahoo Finance aktif sebagai penyedia data saham IDX. Harga diambil di server, di-cache 30 detik, dan selalu menampilkan waktu pembaruan."
                      : "Adapter penyedia berbayar aktif. Harga diambil di server, di-cache, dan selalu menampilkan waktu pembaruan."}
                </p>
                <p className="text-xs text-muted-foreground">
                  Sinkron terakhir:{" "}
                  <span className="font-medium text-ink">
                    {latestQuote ? formatDateTimeID(latestQuote) : "Belum ada"}
                  </span>
                </p>
              </div>
              <StatusBadge tone={status.marketData === "mock" ? "neutral" : "info"}>
                {status.marketData === "mock" ? "Harga simulasi (mock)" : status.marketData === "yahoo" ? "Yahoo Finance" : "Penyedia aktif"}
              </StatusBadge>
            </li>

            <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">Penyedia harga emas</p>
                <p className="text-xs text-muted-foreground">
                  {status.gold === "mock"
                    ? "Mode mock aktif: harga emas deterministik berlabel simulasi, bukan harga pasar nyata."
                    : "Harga emas spot dunia dari gold-api.com dan Yahoo Finance, dikonversi ke Rupiah per gram memakai kurs USD/IDR."}
                </p>
                {store.gold_price ? (
                  <p className="text-xs text-muted-foreground">
                    Update terakhir:{" "}
                    <span className="font-medium text-ink">{formatDateTimeID(store.gold_price.fetched_at)}</span>
                  </p>
                ) : null}
              </div>
              <StatusBadge tone={status.gold === "mock" ? "neutral" : "info"}>
                {status.gold === "mock" ? "Simulasi (mock)" : "Penyedia aktif"}
              </StatusBadge>
            </li>

            <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">Penyedia AI</p>
                <p className="text-xs text-muted-foreground">
                  {status.llm === "configured"
                    ? "Model AI dikonfigurasi di server. Jawaban tetap dibatasi guardrail dan angka berasal dari tool."
                    : "Belum ada model AI yang dikonfigurasi. Asisten memakai ringkasan deterministik berlabel Mode ringkasan otomatis."}
                </p>
              </div>
              <StatusBadge tone={status.llm === "configured" ? "info" : "neutral"}>
                {status.llm === "configured" ? "Model AI aktif" : "Mode ringkasan otomatis"}
              </StatusBadge>
            </li>

            <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">Database & autentikasi (Supabase)</p>
                <p className="text-xs text-muted-foreground">
                  {status.supabase
                    ? "Kredensial Supabase terdeteksi di server. Data aplikasi saat ini masih dibaca dari penyimpanan lokal browser."
                    : "Supabase belum dikonfigurasi. Data disimpan di localStorage browser ini dan autentikasi disimulasikan."}
                </p>
              </div>
              <StatusBadge tone={status.supabase ? "info" : "warning"}>
                {status.supabase ? "Terkonfigurasi" : "Belum dikonfigurasi"}
              </StatusBadge>
            </li>

            <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                  <Database className="size-4" aria-hidden="true" />
                  Penyimpanan data
                </p>
                <p className="text-xs text-muted-foreground">
                  {status.persistence === "local"
                    ? "Data keuangan saat ini tersimpan di localStorage browser ini. Menghapus data browser akan menghapus data lokal."
                    : "Data tersimpan di database."}
                </p>
              </div>
              <StatusBadge tone="neutral">{status.persistence === "local" ? "Lokal (browser)" : "Database"}</StatusBadge>
            </li>
          </ul>
        ) : null}
      </section>

      <section className="card-panel flex items-start gap-3 p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="space-y-1 text-xs text-muted-foreground">
          <p className="text-sm font-medium text-ink">Rahasia tidak pernah ditampilkan</p>
          <p>
            Kunci API pasar, kunci API LLM, service role key Supabase, dan CRON secret hanya dibaca di server dari
            environment variable. Halaman ini hanya menampilkan apakah fitur aktif atau memakai fallback.
          </p>
        </div>
      </section>
    </div>
  );
}

export default function SettingsPage() {
  const { store, ready } = useStore();
  const [tab, setTab] = useState<SettingsTab>("profile");

  if (!ready) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengaturan"
        description="Kelola profil, kategori, preferensi, keamanan, dan status integrasi CatatDuit."
      />

      <div
        role="tablist"
        aria-label="Bagian pengaturan"
        className="flex gap-1 overflow-x-auto rounded-2xl border border-line bg-surface p-1"
      >
        {TABS.map((item) => {
          const active = tab === item.value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.value)}
              className={cn(
                "inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-xl px-4 text-sm font-medium transition-colors",
                active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-surface-2 hover:text-ink",
              )}
            >
              {item.label}
              {item.value === "preferences" && store.profile.hide_balances ? (
                <Check className="ml-1.5 size-3.5" aria-hidden="true" />
              ) : null}
            </button>
          );
        })}
      </div>

      <div role="tabpanel">
        {tab === "profile" ? <ProfileTab /> : null}
        {tab === "categories" ? <CategoriesTab /> : null}
        {tab === "preferences" ? <PreferencesTab /> : null}
        {tab === "security" ? <SecurityTab /> : null}
        {tab === "integrations" ? <IntegrationsTab /> : null}
      </div>
    </div>
  );
}
