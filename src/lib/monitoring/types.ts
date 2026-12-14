export type MonitorStatus = "NORMAL" | "WAITING" | "POTENTIAL_ENTRY";
export type MonitorDirection = "BUY" | "SELL";
export interface Level { price: number; label: string; origin: number }
export interface Advisory { type: string; entry: number | null; stop: number | null; target: number | null; targetSource: string }
export interface Group {
  id: string; direction: MonitorDirection; status: MonitorStatus; statusAtUtc: number;
  outer: number; inner: number; reactionExtreme: number | null; levels: Level[];
  distance: number; distanceAtr: number; advisory: Advisory;
}
export interface KeyTouchEvent { id: string; utc: number; serverTime: number; direction: MonitorDirection; touched: number; outer: number; label: string; members: string }
export interface Snapshot {
  schema: 1; source: string; chartId: string; symbol: string; timeframe: string;
  account: { id: string; server: string; currency: string; balance: number; equity: number };
  ready: boolean; diagnostic: string; timestampUtc: number; quoteServerTime: number;
  bid: number; ask: number; tickSize: number; atr: number; brokerStops: number; brokerFreeze: number; daily: string; weekly: string;
  buyZone: { low: number; high: number } | null; sellZone: { low: number; high: number } | null;
  confirmedPlan: { side: MonitorDirection; entry: number; stop: number; target: number } | null;
  groups: Group[]; keyTouchVersion?: number; keyTouchEvents?: KeyTouchEvent[]; fileUpdatedAt: number; stale: boolean;
}
export interface MonitorResponse { enabled: boolean; message: string; snapshots: Snapshot[]; checkedAt: number; rejected: number }
export const STALE_MS = 15_000;
const rank: Record<MonitorStatus, number> = { NORMAL: 0, WAITING: 1, POTENTIAL_ENTRY: 2 };
export function compareGroups(a: Group, b: Group): number {
  const diff = rank[b.status] - rank[a.status];
  if (diff) return diff;
  if (a.status !== "NORMAL") return b.statusAtUtc - a.statusAtUtc || a.distanceAtr - b.distanceAtr;
  return a.distanceAtr - b.distanceAtr;
}
export type MonitorRow = { snapshot: Snapshot; group: Group | null; chartCount: number; stale: boolean };
export function buildRows(snapshots: Snapshot[]): MonitorRow[] {
  const sets = new Map<string, Snapshot[]>();
  for (const s of snapshots) {
    const key = JSON.stringify([s.account.server, s.account.id, s.symbol]);
    sets.set(key, [...(sets.get(key) ?? []), s]);
  }
  const rows: MonitorRow[] = [];
  for (const charts of Array.from(sets.values())) {
    const live = charts.filter(s => !s.stale && s.ready);
    const active = live.length ? live : [...charts].sort((a,b) => b.fileUpdatedAt - a.fileUpdatedAt).slice(0,1);
    const pairs = active.flatMap(snapshot => snapshot.groups.map(group => ({ snapshot, group })));
    pairs.sort((a,b) => compareGroups(a.group,b.group) || b.snapshot.fileUpdatedAt-a.snapshot.fileUpdatedAt);
    rows.push({ snapshot: pairs[0]?.snapshot ?? active[0], group: pairs[0]?.group ?? null, chartCount: charts.length, stale: !live.length });
  }
  rows.sort((a,b) => {
    if (a.stale !== b.stale) return a.stale ? 1 : -1;
    if (!a.group || !b.group) return a.group ? -1 : b.group ? 1 : a.snapshot.symbol.localeCompare(b.snapshot.symbol);
    return compareGroups(a.group,b.group) || a.snapshot.symbol.localeCompare(b.snapshot.symbol);
  });
  return rows;
}

export interface ShiftLevel { price: number; origin: number; label: string }
export interface ShiftView { daily: string; confirmedSide?: MonitorDirection | null; tickSize: number; atr: number; levels: { BUY: ShiftLevel[]; SELL: ShiftLevel[] } }
export interface ShiftReason { kind: 'DAILY' | 'POLARITY' | 'PLAN'; text: string; from?: string; to?: string; oldPrice?: number; newPrice?: number }
export interface SignalShift { id: string; symbol: string; chartId: string; createdAt: number; reasons: ShiftReason[]; before: ShiftView; after: ShiftView; readAt: number | null; emailStatus: 'queued' | 'not_configured' | 'sending' | 'accepted' | 'retrying' | 'failed' | 'suppressed'; emailAttempts: number; emailNote?: string }
export interface ShiftResponse { enabled: boolean; emailConfigured: boolean; storageError: string; events: SignalShift[] }
