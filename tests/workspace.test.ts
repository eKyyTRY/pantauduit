import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyStore } from "../src/lib/seed";
import {
  canManageWorkspace,
  canWriteWorkspace,
  getWorkspaceCategoryName,
  getWorkspaceKindLabel,
  getWorkspaceMemberContributions,
  getWorkspaceMembers,
  getWorkspacePendingCount,
  getWorkspacePeriodSummary,
  getWorkspaceRole,
  getWorkspaceWalletName,
  getWorkspaceWalletTotal,
} from "../src/lib/workspace";
import type { AppStore, WorkspaceTransaction } from "../src/lib/types";

function workspaceStore(): AppStore {
  const store = createEmptyStore("Raka");
  store.profile.id = "u-owner";
  store.workspaces = [
    {
      id: "ws-1",
      name: "Kas Kelas 12A",
      kind: "class",
      kind_label: null,
      owner_id: "u-owner",
      require_approval: true,
      is_archived: false,
      created_at: "2026-12-01T00:00:00.000Z",
    },
  ];
  store.workspace_members = [
    { workspace_id: "ws-1", user_id: "u-viewer", role: "viewer", display_name: "Dewi", joined_at: "2026-12-04T00:00:00.000Z" },
    { workspace_id: "ws-1", user_id: "u-owner", role: "owner", display_name: "Raka", joined_at: "2026-12-01T00:00:00.000Z" },
    { workspace_id: "ws-1", user_id: "u-member", role: "member", display_name: "Budi", joined_at: "2026-12-03T00:00:00.000Z" },
    { workspace_id: "ws-1", user_id: "u-admin", role: "admin", display_name: "Sari", joined_at: "2026-12-02T00:00:00.000Z" },
  ];
  store.workspace_wallets = [
    {
      id: "ww-cash",
      workspace_id: "ws-1",
      name: "Kas Utama",
      type: "cash",
      initial_balance: 100_000,
      current_balance: 450_000,
      currency: "IDR",
      color: "#10B981",
      icon: "wallet",
      is_default: true,
      is_archived: false,
      created_at: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "ww-bank",
      workspace_id: "ws-1",
      name: "Rekening Bersama",
      type: "bank",
      initial_balance: 0,
      current_balance: 550_000,
      currency: "IDR",
      color: "#3B82F6",
      icon: "landmark",
      is_default: false,
      is_archived: false,
      created_at: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "ww-old",
      workspace_id: "ws-1",
      name: "Dompet Lama",
      type: "cash",
      initial_balance: 0,
      current_balance: 999_000,
      currency: "IDR",
      color: "#94A3B8",
      icon: "wallet",
      is_default: false,
      is_archived: true,
      created_at: "2026-12-01T00:00:00.000Z",
    },
  ];
  store.workspace_categories = [
    {
      id: "wc-iuran",
      workspace_id: "ws-1",
      name: "Iuran",
      type: "income",
      icon: "wallet",
      color: "#10B981",
      is_default: true,
      is_archived: false,
      sort_order: 0,
    },
    {
      id: "wc-food",
      workspace_id: "ws-1",
      name: "Makanan & Minuman",
      type: "expense",
      icon: "utensils",
      color: "#F59E0B",
      is_default: true,
      is_archived: false,
      sort_order: 0,
    },
  ];
  const tx = (overrides: Partial<WorkspaceTransaction>): WorkspaceTransaction => ({
    id: "tx-1",
    workspace_id: "ws-1",
    type: "expense",
    amount: 100_000,
    occurred_at: "2026-12-10T12:00:00+07:00",
    category_id: "wc-food",
    wallet_id: "ww-cash",
    to_wallet_id: null,
    description: "Beli konsumsi",
    payment_method: "cash",
    status: "approved",
    created_by: "u-member",
    created_by_name: "Budi",
    idempotency_key: null,
    created_at: "2026-12-10T12:00:00.000Z",
    updated_at: "2026-12-10T12:00:00.000Z",
    ...overrides,
  });
  store.workspace_transactions = [
    tx({ id: "tx-income", type: "income", amount: 500_000, category_id: "wc-iuran", wallet_id: "ww-bank", created_by: "u-owner", created_by_name: "Raka" }),
    tx({ id: "tx-expense", amount: 100_000, created_by: "u-member", created_by_name: "Budi" }),
    tx({ id: "tx-transfer", type: "transfer", amount: 200_000, category_id: null, wallet_id: "ww-bank", to_wallet_id: "ww-cash", created_by: "u-admin", created_by_name: "Sari" }),
    tx({ id: "tx-pending", amount: 50_000, status: "pending", created_by: "u-member", created_by_name: "Budi" }),
    tx({ id: "tx-rejected", amount: 75_000, status: "rejected", created_by: "u-member", created_by_name: "Budi" }),
    tx({ id: "tx-november", amount: 80_000, occurred_at: "2026-11-20T12:00:00+07:00", created_by: "u-member", created_by_name: "Budi" }),
    tx({ id: "tx-other-ws", workspace_id: "ws-2", amount: 900_000, created_by: "u-member", created_by_name: "Budi" }),
  ];
  return store;
}

test("peran workspace: hak kelola dan hak tulis", () => {
  assert.equal(canManageWorkspace("owner"), true);
  assert.equal(canManageWorkspace("admin"), true);
  assert.equal(canManageWorkspace("member"), false);
  assert.equal(canManageWorkspace("viewer"), false);
  assert.equal(canManageWorkspace(null), false);
  assert.equal(canWriteWorkspace("member"), true);
  assert.equal(canWriteWorkspace("viewer"), false);
});

test("getWorkspaceRole membaca keanggotaan pengguna", () => {
  const store = workspaceStore();
  assert.equal(getWorkspaceRole(store, "ws-1", "u-owner"), "owner");
  assert.equal(getWorkspaceRole(store, "ws-1", "u-admin"), "admin");
  assert.equal(getWorkspaceRole(store, "ws-1", "u-stranger"), null);
  assert.equal(getWorkspaceRole(store, "ws-1", null), null);
});

test("getWorkspaceMembers mengurutkan pemilik, admin, anggota, hanya lihat", () => {
  const store = workspaceStore();
  const ids = getWorkspaceMembers(store, "ws-1").map((member) => member.user_id);
  assert.deepEqual(ids, ["u-owner", "u-admin", "u-member", "u-viewer"]);
});

test("ringkasan periode hanya menghitung transaksi approved dan memisahkan pending", () => {
  const store = workspaceStore();
  const summary = getWorkspacePeriodSummary(store, "ws-1", 2026, 12);
  assert.equal(summary.income, 500_000);
  assert.equal(summary.expense, 100_000);
  assert.equal(summary.net, 400_000);
  assert.equal(summary.transaction_count, 3);
  assert.equal(summary.pending_count, 1);
  assert.equal(getWorkspacePendingCount(store, "ws-1"), 1);
});

test("total saldo dompet mengabaikan dompet arsip", () => {
  const store = workspaceStore();
  assert.equal(getWorkspaceWalletTotal(store, "ws-1"), 1_000_000);
});

test("kontribusi anggota dihitung per pencatat untuk transaksi approved", () => {
  const store = workspaceStore();
  const rows = getWorkspaceMemberContributions(store, "ws-1", 2026, 12);
  const byId = new Map(rows.map((row) => [row.user_id, row]));
  assert.equal(byId.get("u-owner")?.income, 500_000);
  assert.equal(byId.get("u-owner")?.expense, 0);
  assert.equal(byId.get("u-member")?.expense, 100_000);
  assert.equal(byId.get("u-member")?.count, 1);
  assert.equal(byId.get("u-admin")?.count, 1);
  assert.equal(byId.get("u-viewer")?.count, 0);
});

test("nama kategori dan dompet workspace dicari dalam ruang yang benar", () => {
  const store = workspaceStore();
  assert.equal(getWorkspaceCategoryName(store, "ws-1", "wc-food"), "Makanan & Minuman");
  assert.equal(getWorkspaceCategoryName(store, "ws-1", null), "Tanpa kategori");
  assert.equal(getWorkspaceWalletName(store, "ws-1", "ww-cash"), "Kas Utama");
  assert.equal(getWorkspaceWalletName(store, "ws-2", "ww-cash"), "Dompet tidak ditemukan");
});

test("label jenis ruang memakai teks bebas untuk Lainnya dan fallback bawaan", () => {
  const store = workspaceStore();
  assert.equal(getWorkspaceKindLabel(store.workspaces[0]), "Kas kelas");
  assert.equal(getWorkspaceKindLabel({ kind: "other", kind_label: "Komunitas Lari" }), "Komunitas Lari");
  assert.equal(getWorkspaceKindLabel({ kind: "other", kind_label: "  " }), "Lainnya");
  assert.equal(getWorkspaceKindLabel({ kind: "family", kind_label: "Diabaikan" }), "Keluarga");
});
