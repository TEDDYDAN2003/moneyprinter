import { alertTargetGauge } from "@/lib/monitoring/alertGauge";

interface Props {
  symbol: string;
  initialPrice: number;
  targetPrice: number;
  currentPrice: number | null;
  digits: number;
  stale: boolean;
  formatPrice: (value: number | null | undefined, digits?: number) => string;
}

export function AlertTargetGauge({
  symbol,
  initialPrice,
  targetPrice,
  currentPrice,
  digits,
  stale,
  formatPrice,
}: Props) {
  const g = alertTargetGauge(initialPrice, targetPrice, currentPrice);
  if (!g) {
    return (
      <div className="mt-3 rounded-xl border border-slate-800/80 bg-[#090D13] px-4 py-3" aria-label="Target gauge unavailable">
        <div className="text-xs font-semibold text-slate-400">Target proximity · unavailable</div>
        <p className="mt-1 text-xs text-slate-500">Waiting for a valid MT5 Bid quote to measure distance to target.</p>
        <div aria-hidden="true" className="mt-3 h-2 rounded-full bg-slate-800/80" />
      </div>
    );
  }

  const statusText =
    g.travel === "at_target"
      ? "Target reached"
      : g.travel === "towards"
        ? `${g.progressPct.toFixed(0)}% toward target`
        : g.travel === "away"
          ? `${Math.abs(g.progressPct).toFixed(0)}% away from target`
          : "At initial Bid";

  const statusColor =
    g.travel === "at_target" || g.travel === "towards"
      ? "text-emerald-400"
      : g.travel === "away"
        ? "text-rose-400"
        : "text-slate-300";

  return (
    <div className="mt-3 rounded-xl border border-slate-800/80 bg-[#090D13] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-slate-200">
          Target proximity{" "}
          <span className="font-normal text-slate-500">· {stale ? "last known Bid" : "live Bid"} vs target</span>
        </div>
        <div className="font-mono text-xs text-slate-300">
          Remaining{" "}
          <span className={g.travel === "at_target" ? "text-emerald-400 font-semibold" : "text-white font-semibold"}>
            {formatPrice(g.remainingPrice, digits)}
          </span>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-2 font-mono text-[10px] leading-4">
        <span className="text-rose-400">
          ← Moving away
          <br />
          <span className="text-slate-500">−100% span</span>
        </span>
        <span className="text-center text-slate-400">
          Initial Bid
          <br />
          <span className="text-slate-300">{formatPrice(initialPrice, digits)}</span>
        </span>
        <span className="text-right text-emerald-400">
          Target →
          <br />
          <span className="text-slate-300">{formatPrice(targetPrice, digits)}</span>
        </span>
      </div>

      <div
        className="relative mt-2 grid h-2.5 grid-cols-2 gap-0.5 overflow-hidden rounded-full bg-slate-800/90"
        role="meter"
        aria-label={`${symbol} Bid proximity to target ${formatPrice(targetPrice, digits)}`}
        aria-valuemin={-100}
        aria-valuemax={100}
        aria-valuenow={Math.round(Math.max(-100, Math.min(100, g.progressPct)))}
        aria-valuetext={statusText}
      >
        <div className="flex justify-end bg-slate-900/80">
          <div
            className="h-full bg-gradient-to-l from-rose-500 to-rose-400 transition-all duration-500"
            style={{ width: `${g.redPercent}%` }}
          />
        </div>
        <div className="flex justify-start bg-slate-900/80">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-500"
            style={{ width: `${g.greenPercent}%` }}
          />
        </div>
        <span aria-hidden="true" className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-slate-400" />
      </div>

      <p className="mt-2 text-[11px] leading-5 text-slate-500">
        <span className={statusColor}>{statusText}</span>
        {g.isClipped ? " · bar capped at ±100%" : ""}
        {stale ? " · quote stale" : ""}
      </p>
    </div>
  );
}
