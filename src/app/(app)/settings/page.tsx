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
import { RemindersSettings } from "@/components/app/reminders-settings";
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

type SettingsTab = "profile" | "categories" | "reminders" | "preferences" | "security" | "integrations";

const TABS: Array<{ value: SettingsTab; label: string }> = [
  { value: "profile", label: "Profil" },
  { value: "categories", label: "Kategori" },
  { value: "reminders", label: "Pengingat" },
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
  const [saving, setSaving] = useState(false);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    setSaving(true);
    const result = await updateProfile({ full_name: name });
    setSaving(false);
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
      const result = await updateProfile({ avatar_url: dataUrl });
      if (!result.ok) setAvatarError(result.error ?? "Avatar gagal disimpan.");
      else toast.success("Avatar diperbarui.");
    } catch (uploadError) {
      setAvatarError(uploadError instanceof Error ? uploadError.message : "Avatar gagal diproses.");
    } finally {
      setAvatarBusy(false);
    }
  };

  return (
    <section className="card-panel space-y-4 p-4 sm:p-5">
      <h2 className="text-sm font-semibold tracking-tight text-ink">Profil</h2>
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
                  void (async () => {
                    const result = await updateProfile({ avatar_url: null });
                    if (result.ok) toast.success("Avatar dihapus.");
                    else setAvatarError(result.error ?? "Avatar gagal dihapus.");
                  })();
                }}
              >
                Hapus avatar
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">JPG, PNG, WebP. Maks 2 MB.</p>
          {avatarError ? (
            <p role="alert" className="text-xs text-danger">
              {avatarError}
            </p>
          ) : null}
        </div>
      </div>

      <form onSubmit={(event) => void handleSave(event)} className="space-y-4" noValidate>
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
          <Field label="Email" htmlFor="profile-email">
            <Input
              id="profile-email"
              value={session?.email ?? store.profile.email}
              readOnly
              disabled
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <Field label="Zona waktu" htmlFor="profile-timezone" hint="Hanya Asia/Jakarta (WIB).">
            <select id="profile-timezone" className="field-base h-10" value="Asia/Jakarta" disabled>
              <option value="Asia/Jakarta">Asia/Jakarta (WIB)</option>
            </select>
          </Field>
          <Field label="Mata uang" htmlFor="profile-currency" hint="Tetap IDR di MVP.">
            <select id="profile-currency" className="field-base h-10" value="IDR" disabled>
              <option value="IDR">IDR (Rupiah Indonesia)</option>
            </select>
          </Field>
        </div>
        <div className="flex justify-end">
          <Button type="submit" className="h-10 rounded-xl px-4" disabled={saving}>
            {saving ? "Menyimpan..." : "Simpan profil"}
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
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    if (!name.trim()) {
      setError("Nama kategori wajib diisi.");
      return;
    }
    const input: CategoryFormInput = { name, type, color, icon };
    setSaving(true);
    const result = await saveCategory(input, editing?.id);
    setSaving(false);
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
            {editing ? "Ubah kategori" : "Tambah kategori"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Nama kategori unik per jenis (tidak membedakan huruf besar-kecil).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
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
            <Button type="submit" className="h-10 rounded-xl" disabled={saving}>
              {saving ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah kategori"}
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
    <section className="card-panel space-y-4 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-tight text-ink">Kategori</h2>
        <Button type="button" size="sm" className="h-9 rounded-lg px-3" onClick={() => setDialog({ editing: null })}>
          <Plus className="size-4" aria-hidden="true" />
          Tambah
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
                    {used} transaksi
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 self-end sm:self-auto">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                  aria-label={`Ubah kategori ${category.name}`}
                  onClick={() => setDialog({ editing: category })}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </Button>
                {category.is_archived ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 text-muted-foreground hover:text-primary sm:size-9"
                    aria-label={`Aktifkan kembali kategori ${category.name}`}
                    onClick={() => {
                      void (async () => {
                        const result = await archiveCategory(category.id, false);
                        if (result.ok) toast.success(result.message ?? "Kategori diaktifkan kembali.");
                        else toast.error(result.error ?? "Kategori gagal diperbarui.");
                      })();
                    }}
                  >
                    <ArchiveRestore className="size-4" aria-hidden="true" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                    aria-label={`Arsipkan kategori ${category.name}`}
                    onClick={() => {
                      void (async () => {
                        const result = await archiveCategory(category.id, true);
                        if (result.ok) toast.success(result.message ?? "Kategori diarsipkan.");
                        else toast.error(result.error ?? "Kategori gagal diperbarui.");
                      })();
                    }}
                  >
                    <Archive className="size-4" aria-hidden="true" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 text-muted-foreground hover:text-danger sm:size-9"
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
              ? `Dipakai ${targetUsed} transaksi. Arsipkan agar tidak muncul di form baru.`
              : `"${deleteTarget.name}" akan dihapus permanen.`
            : ""
        }
        confirmLabel={targetUsed > 0 ? "Arsipkan" : "Hapus"}
        destructive={targetUsed === 0}
        onConfirm={() => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          setDeleteTarget(null);
          void (async () => {
            if (targetUsed > 0) {
              const result = await archiveCategory(target.id, true);
              if (result.ok) toast.success(result.message ?? "Kategori diarsipkan.");
              else toast.error(result.error ?? "Kategori gagal diarsipkan.");
            } else {
              const result = await deleteCategory(target.id);
              if (result.ok) toast.success(result.message ?? "Kategori dihapus.");
              else toast.error(result.error ?? "Kategori gagal dihapus.");
            }
          })();
        }}
      />
    </section>
  );
}

function PreferencesTab() {
  const { store, setHideBalances } = useStore();

  return (
    <div className="space-y-4">
      <section className="card-panel space-y-4 p-4 sm:p-5">
        <h2 className="text-sm font-semibold tracking-tight text-ink">Preferensi</h2>
        <div className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface-2/50 p-3.5">
          <p className="text-sm font-medium text-ink">Mode privasi</p>
          <Switch
            checked={store.profile.hide_balances}
            onCheckedChange={(checked) => {
              void (async () => {
                const result = await setHideBalances(Boolean(checked));
                if (result.ok) toast.success(checked ? "Mode privasi aktif." : "Mode privasi nonaktif.");
                else toast.error(result.error ?? "Preferensi gagal disimpan.");
              })();
            }}
            aria-label="Sembunyikan saldo secara default"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Format tanggal" htmlFor="pref-date-format">
            <select id="pref-date-format" className="field-base h-10" value="id" disabled>
              <option value="id">20 Des 2026 (Indonesia)</option>
            </select>
          </Field>
          <Field label="Bahasa" htmlFor="pref-language">
            <select id="pref-language" className="field-base h-10" value="id" disabled>
              <option value="id">Bahasa Indonesia</option>
            </select>
          </Field>
        </div>
      </section>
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
      <p className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-muted-foreground">
        {authMode === "local" ? "Mode lokal. Data tersimpan di browser ini." : "Autentikasi via Supabase."}
      </p>

      <section className="card-panel p-4 sm:p-5">
        <h2 className="text-sm font-semibold tracking-tight text-ink">Ubah kata sandi</h2>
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

      <section className="card-panel p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-ink">Sesi perangkat</h2>
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-xl border-line"
            onClick={() => setLogoutOpen(true)}
          >
            Keluar
          </Button>
        </div>
      </section>

      <section className="card-panel border-danger/30 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-danger">
              <TriangleAlert className="size-4" aria-hidden="true" />
              Hapus akun
            </h2>
            <p className="text-xs text-muted-foreground">
              {authMode === "supabase"
                ? "Akun dan semua data dihapus permanen."
                : "Data akun ini di browser dihapus permanen."}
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
        description="Masuk kembali untuk mengakses data."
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
              Semua data akan dihapus permanen. Ketik{" "}
              <span className="font-semibold text-danger">HAPUS</span> untuk konfirmasi.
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
  telegram: boolean;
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
      <section className="card-panel space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-ink">Integrasi</h2>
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
                    ? "Harga simulasi."
                    : status.marketData === "yahoo"
                      ? "Yahoo Finance, cache 30 detik."
                      : "Penyedia berbayar aktif."}
                </p>
                <p className="text-xs text-muted-foreground">
                  Update:{" "}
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
                    ? "Harga simulasi."
                    : "Spot dunia dikonversi ke Rupiah/gram."}
                </p>
                {store.gold_price ? (
                  <p className="text-xs text-muted-foreground">
                    Update:{" "}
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
                    ? "Model AI aktif, dibatasi guardrail."
                    : "Mode ringkasan otomatis."}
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
                    ? status.persistence === "supabase"
                      ? "Tersambung, tersinkron lintas perangkat."
                      : "Kredensial ada, database belum aktif."
                    : "Belum dikonfigurasi, data di browser."}
                </p>
              </div>
              <StatusBadge tone={status.supabase ? "info" : "warning"}>
                {status.supabase ? "Terkonfigurasi" : "Belum dikonfigurasi"}
              </StatusBadge>
            </li>

            <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">Bot Telegram</p>
                <p className="text-xs text-muted-foreground">
                  {status.telegram
                    ? "Aktif. Tautkan dari Pengingat."
                    : "Belum dikonfigurasi."}
                </p>
              </div>
              <StatusBadge tone={status.telegram ? "info" : "neutral"}>
                {status.telegram ? "Aktif" : "Belum dikonfigurasi"}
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
                    ? "localStorage browser ini."
                    : "Supabase dengan RLS dan Storage."}
                </p>
              </div>
              <StatusBadge tone={status.persistence === "local" ? "neutral" : "info"}>
                {status.persistence === "local" ? "Lokal (browser)" : "Supabase"}
              </StatusBadge>
            </li>
          </ul>
        ) : null}
      </section>

      <p className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
        <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
        API key dan rahasia hanya dibaca di server.
      </p>
    </div>
  );
}

export default function SettingsPage() {
  const { store, ready } = useStore();
  const [tab, setTab] = useState<SettingsTab>("profile");

  useEffect(() => {
    const queryTab = new URLSearchParams(window.location.search).get("tab");
    if (queryTab && TABS.some((item) => item.value === queryTab)) {
      // Tab awal dibaca dari query string setelah mount karena window tidak tersedia saat SSR.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTab(queryTab as SettingsTab);
    }
  }, []);

  if (!ready) return <PageSkeleton />;

  return (
    <div className="space-y-5">
      <PageHeader title="Pengaturan" description="Profil, kategori, dan preferensi aplikasi." />

      <div
        role="tablist"
        aria-label="Bagian pengaturan"
        className="flex gap-1 overflow-x-auto border-b border-line"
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
                "inline-flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 text-sm font-medium transition-colors",
                active
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-ink",
              )}
            >
              {item.label}
              {item.value === "preferences" && store.profile.hide_balances ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : null}
            </button>
          );
        })}
      </div>

      <div role="tabpanel">
        {tab === "profile" ? <ProfileTab /> : null}
        {tab === "categories" ? <CategoriesTab /> : null}
        {tab === "reminders" ? <RemindersSettings /> : null}
        {tab === "preferences" ? <PreferencesTab /> : null}
        {tab === "security" ? <SecurityTab /> : null}
        {tab === "integrations" ? <IntegrationsTab /> : null}
      </div>
    </div>
  );
}
