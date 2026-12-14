export type AlertTravelDirection = "towards" | "away" | "at_initial" | "at_target";

export interface AlertTargetGaugeState {
  progressPct: number;
  remainingPrice: number;
  travel: AlertTravelDirection;
  redPercent: number;
  greenPercent: number;
  isClipped: boolean;
}

/** Compute how close current Bid is to the alert target relative to initial Bid. */
export function alertTargetGauge(
  initialPrice: number,
  targetPrice: number,
  currentPrice: number | null | undefined
): AlertTargetGaugeState | null {
  if (
    !Number.isFinite(initialPrice) ||
    initialPrice <= 0 ||
    !Number.isFinite(targetPrice) ||
    targetPrice <= 0 ||
    currentPrice == null ||
    !Number.isFinite(currentPrice) ||
    currentPrice <= 0
  ) {
    return null;
  }

  const remainingPrice = Math.abs(targetPrice - currentPrice);
  const span = targetPrice - initialPrice;

  if (span === 0) {
    const atTarget = currentPrice === targetPrice;
    return {
      progressPct: atTarget ? 100 : 0,
      remainingPrice,
      travel: atTarget ? "at_target" : "away",
      redPercent: atTarget ? 0 : 100,
      greenPercent: atTarget ? 100 : 0,
      isClipped: !atTarget,
    };
  }

  const ratio = (currentPrice - initialPrice) / span;
  if (!Number.isFinite(ratio)) return null;

  const progressPct = ratio * 100;
  let travel: AlertTravelDirection = "at_initial";
  if (ratio >= 1 || remainingPrice === 0) travel = "at_target";
  else if (ratio > 0) travel = "towards";
  else if (ratio < 0) travel = "away";

  return {
    progressPct,
    remainingPrice,
    travel,
    redPercent: ratio < 0 ? Math.min(100, Math.abs(progressPct)) : 0,
    greenPercent: ratio > 0 ? Math.min(100, progressPct) : 0,
    isClipped: ratio < -1 || ratio > 1,
  };
}

export interface SortableAlert {
  id: string;
  symbol: string;
  initialPrice: number;
  targetPrice: number;
  status: "pending" | "paused" | "triggered";
  latestPrice: number | null;
  acknowledgedAt: number | null;
  createdAt: number;
}

export interface SortableChart {
  symbol: string;
  bid: number | null;
  fresh: boolean;
}

function alertTier(a: SortableAlert): number {
  if (a.status === "triggered" && !a.acknowledgedAt) return 0;
  if (a.status === "pending") return 1;
  if (a.status === "triggered") return 2;
  return 3;
}

/** Auto-sort alerts: unread triggered first, then pending closest to target (by % remaining). */
export function sortAlertsByProximity<T extends SortableAlert>(
  alerts: T[],
  charts: SortableChart[]
): T[] {
  const bySymbol = new Map(charts.map((c) => [c.symbol, c]));

  const metrics = (a: T) => {
    const c = bySymbol.get(a.symbol);
    const fresh = !!c?.fresh && c.bid != null;
    const price = fresh ? c!.bid : a.latestPrice;
    const remainingPct =
      price != null && Number.isFinite(price) && a.targetPrice > 0
        ? Math.abs(a.targetPrice - price) / a.targetPrice
        : Number.POSITIVE_INFINITY;
    const g = alertTargetGauge(a.initialPrice, a.targetPrice, price);
    return {
      tier: alertTier(a),
      fresh,
      remainingPct,
      progressPct: g ? g.progressPct : Number.NEGATIVE_INFINITY,
    };
  };

  return [...alerts].sort((a, b) => {
    const ma = metrics(a);
    const mb = metrics(b);
    if (ma.tier !== mb.tier) return ma.tier - mb.tier;
    if (ma.fresh !== mb.fresh) return ma.fresh ? -1 : 1;
    if (ma.remainingPct !== mb.remainingPct) return ma.remainingPct - mb.remainingPct;
    if (ma.progressPct !== mb.progressPct) return mb.progressPct - ma.progressPct;
    return b.createdAt - a.createdAt;
  });
}
