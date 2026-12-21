export const ANOMALY_NOTIFY_GLOBAL_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const ANOMALY_NOTIFY_SAME_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export interface AnomalyNotifyState {
  last_notified_at: number;
  anomalies: Record<string, number>;
}

export function parseAnomalyNotifyState(raw: string | null): AnomalyNotifyState {
  if (!raw) return { last_notified_at: 0, anomalies: {} };
  try {
    const parsed = JSON.parse(raw) as { last_notified_at?: unknown; anomalies?: unknown } | null;
    const anomalies: Record<string, number> = {};
    if (parsed && typeof parsed === "object" && parsed.anomalies && typeof parsed.anomalies === "object") {
      for (const [key, value] of Object.entries(parsed.anomalies as Record<string, unknown>)) {
        if (typeof value === "number" && Number.isFinite(value)) anomalies[key] = value;
      }
    }
    const last =
      parsed && typeof parsed === "object" && typeof parsed.last_notified_at === "number" && Number.isFinite(parsed.last_notified_at)
        ? parsed.last_notified_at
        : 0;
    return { last_notified_at: last, anomalies };
  } catch {
    return { last_notified_at: 0, anomalies: {} };
  }
}

export function pickAnomalyToNotify<T extends { id: string }>(
  anomalies: T[],
  state: AnomalyNotifyState,
  now: number,
  options: { globalCooldownMs?: number; sameCooldownMs?: number } = {},
): T | null {
  const globalCooldownMs = options.globalCooldownMs ?? ANOMALY_NOTIFY_GLOBAL_COOLDOWN_MS;
  const sameCooldownMs = options.sameCooldownMs ?? ANOMALY_NOTIFY_SAME_COOLDOWN_MS;
  if (anomalies.length === 0) return null;
  if (state.last_notified_at > 0 && now - state.last_notified_at < globalCooldownMs) return null;
  return (
    anomalies.find((item) => {
      const last = state.anomalies[item.id] ?? 0;
      return last === 0 || now - last >= sameCooldownMs;
    }) ?? null
  );
}

export function markAnomalyNotified(
  state: AnomalyNotifyState,
  anomalyId: string,
  now: number,
): AnomalyNotifyState {
  return {
    last_notified_at: now,
    anomalies: { ...state.anomalies, [anomalyId]: now },
  };
}
