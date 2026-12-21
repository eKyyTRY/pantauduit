import { D, roundMoney } from "./finance";
import { datePart, monthKey } from "./format";
import { WORKSPACE_KIND_LABELS } from "./validation";
import type {
  AppStore,
  Workspace,
  WorkspaceCategory,
  WorkspaceMember,
  WorkspaceRole,
  WorkspaceTransaction,
  WorkspaceWallet,
} from "./types";

export function getWorkspaceKindLabel(workspace: Pick<Workspace, "kind" | "kind_label">): string {
  if (workspace.kind === "other" && workspace.kind_label?.trim()) return workspace.kind_label.trim();
  return WORKSPACE_KIND_LABELS[workspace.kind];
}

export function canManageWorkspace(role: WorkspaceRole | null | undefined): boolean {
  return role === "owner" || role === "admin";
}

export function canWriteWorkspace(role: WorkspaceRole | null | undefined): boolean {
  return role === "owner" || role === "admin" || role === "member";
}

export function getWorkspaceById(store: AppStore, workspaceId: string): Workspace | undefined {
  return store.workspaces.find((workspace) => workspace.id === workspaceId);
}

export function getWorkspaceRole(
  store: AppStore,
  workspaceId: string,
  userId: string | null | undefined,
): WorkspaceRole | null {
  if (!userId) return null;
  return (
    store.workspace_members.find((member) => member.workspace_id === workspaceId && member.user_id === userId)?.role ??
    null
  );
}

export function getWorkspaceMembers(store: AppStore, workspaceId: string): WorkspaceMember[] {
  return store.workspace_members
    .filter((member) => member.workspace_id === workspaceId)
    .sort((a, b) => {
      const order: Record<WorkspaceRole, number> = { owner: 0, admin: 1, member: 2, viewer: 3 };
      const diff = order[a.role] - order[b.role];
      if (diff !== 0) return diff;
      return a.joined_at.localeCompare(b.joined_at);
    });
}

export function getWorkspaceWallets(
  store: AppStore,
  workspaceId: string,
  includeArchived = false,
): WorkspaceWallet[] {
  return store.workspace_wallets
    .filter((wallet) => wallet.workspace_id === workspaceId && (includeArchived || !wallet.is_archived))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export function getWorkspaceCategories(
  store: AppStore,
  workspaceId: string,
  type?: "income" | "expense",
  includeArchived = false,
): WorkspaceCategory[] {
  return store.workspace_categories
    .filter(
      (category) =>
        category.workspace_id === workspaceId &&
        (includeArchived || !category.is_archived) &&
        (type ? category.type === type : true),
    )
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}

export function getWorkspaceTransactions(store: AppStore, workspaceId: string): WorkspaceTransaction[] {
  return store.workspace_transactions
    .filter((tx) => tx.workspace_id === workspaceId)
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at) || b.created_at.localeCompare(a.created_at));
}

export function getWorkspaceWalletTotal(store: AppStore, workspaceId: string): number {
  return roundMoney(
    getWorkspaceWallets(store, workspaceId).reduce((sum, wallet) => sum.plus(D(wallet.current_balance)), D(0)),
  );
}

export function getWorkspacePendingTransactions(store: AppStore, workspaceId: string): WorkspaceTransaction[] {
  return getWorkspaceTransactions(store, workspaceId).filter((tx) => tx.status === "pending");
}

export function getWorkspacePendingCount(store: AppStore, workspaceId: string): number {
  return store.workspace_transactions.filter((tx) => tx.workspace_id === workspaceId && tx.status === "pending").length;
}

export interface WorkspacePeriodSummary {
  income: number;
  expense: number;
  net: number;
  transaction_count: number;
  pending_count: number;
}

export function getWorkspacePeriodSummary(
  store: AppStore,
  workspaceId: string,
  year: number,
  month: number,
): WorkspacePeriodSummary {
  const key = monthKey(year, month);
  let income = D(0);
  let expense = D(0);
  let count = 0;
  let pending = 0;
  for (const tx of store.workspace_transactions) {
    if (tx.workspace_id !== workspaceId) continue;
    if (datePart(tx.occurred_at).slice(0, 7) !== key) continue;
    if (tx.status === "pending") {
      pending += 1;
      continue;
    }
    if (tx.status !== "approved") continue;
    count += 1;
    if (tx.type === "income") income = income.plus(D(tx.amount));
    else if (tx.type === "expense") expense = expense.plus(D(tx.amount));
  }
  const incomeValue = roundMoney(income);
  const expenseValue = roundMoney(expense);
  return {
    income: incomeValue,
    expense: expenseValue,
    net: roundMoney(D(incomeValue).minus(expenseValue)),
    transaction_count: count,
    pending_count: pending,
  };
}

export interface WorkspaceMemberContribution {
  user_id: string;
  display_name: string;
  role: WorkspaceRole;
  income: number;
  expense: number;
  count: number;
}

export function getWorkspaceMemberContributions(
  store: AppStore,
  workspaceId: string,
  year: number,
  month: number,
): WorkspaceMemberContribution[] {
  const key = monthKey(year, month);
  const members = getWorkspaceMembers(store, workspaceId);
  const map = new Map<string, { income: ReturnType<typeof D>; expense: ReturnType<typeof D>; count: number }>();
  for (const member of members) {
    map.set(member.user_id, { income: D(0), expense: D(0), count: 0 });
  }
  for (const tx of store.workspace_transactions) {
    if (tx.workspace_id !== workspaceId) continue;
    if (tx.status !== "approved") continue;
    if (datePart(tx.occurred_at).slice(0, 7) !== key) continue;
    if (!tx.created_by) continue;
    const row = map.get(tx.created_by);
    if (!row) continue;
    row.count += 1;
    if (tx.type === "income") row.income = row.income.plus(D(tx.amount));
    else if (tx.type === "expense") row.expense = row.expense.plus(D(tx.amount));
  }
  return members.map((member) => {
    const row = map.get(member.user_id) ?? { income: D(0), expense: D(0), count: 0 };
    return {
      user_id: member.user_id,
      display_name: member.display_name,
      role: member.role,
      income: roundMoney(row.income),
      expense: roundMoney(row.expense),
      count: row.count,
    };
  });
}

export function getWorkspaceCategoryName(
  store: AppStore,
  workspaceId: string,
  categoryId: string | null,
): string {
  if (!categoryId) return "Tanpa kategori";
  const category = store.workspace_categories.find(
    (item) => item.id === categoryId && item.workspace_id === workspaceId,
  );
  return category?.name ?? "Kategori tidak ditemukan";
}

export function getWorkspaceWalletName(store: AppStore, workspaceId: string, walletId: string | null): string {
  if (!walletId) return "-";
  const wallet = store.workspace_wallets.find((item) => item.id === walletId && item.workspace_id === workspaceId);
  return wallet?.name ?? "Dompet tidak ditemukan";
}
