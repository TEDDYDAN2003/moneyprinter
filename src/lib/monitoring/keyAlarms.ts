import type { KeyTouchEvent, Snapshot } from "./types";
export interface PendingKeyAlarm extends KeyTouchEvent { symbol: string; chartId: string; server: string; stale: boolean }
export function collectKeyEvents(snapshots: Snapshot[], startedAtMs: number, known: Set<string>): PendingKeyAlarm[] {
  const found: PendingKeyAlarm[] = [];
  for (const snapshot of snapshots) {
    if (snapshot.keyTouchVersion !== 1) continue;
    for (const event of snapshot.keyTouchEvents ?? []) {
      if (known.has(event.id)) continue;
      known.add(event.id);
      // Events before the page was opened are historical, not new live alarms.
      // The EA and browser share this Windows clock; allow a small rounding skew.
      if (event.utc * 1000 < startedAtMs - 1000) continue;
      found.push({ ...event, symbol: snapshot.symbol, chartId: snapshot.chartId, server: snapshot.account.server, stale: snapshot.stale });
    }
  }
  return found.sort((a,b) => a.utc - b.utc || a.id.localeCompare(b.id));
}
