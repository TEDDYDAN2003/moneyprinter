import type { Group, Snapshot } from "@/lib/monitoring/types";
import { gaugePosition } from "@/lib/monitoring/gauge";

export function MonitoringPriceGauge({ group, snapshot, formatPrice }: { group: Group | null; snapshot: Snapshot; formatPrice: (value: number | null | undefined) => string }) {
  const position = group ? gaugePosition(group.direction, snapshot.bid, group.outer, snapshot.atr) : null;
  if (!group || !position) return <div className="rounded-xl border border-slate-800/80 bg-[#090D13] px-4 py-3" aria-label="Price position unavailable"><div className="text-xs font-semibold text-slate-400">Price position · unavailable</div><p className="mt-1 text-xs text-slate-500">A fresh Bid, controlling level and H4 ATR are needed.</p><div aria-hidden="true" className="mt-3 h-2 rounded-full bg-slate-800/80" /></div>;
  const side = position.favorableDelta > 0 ? "reclaim side" : position.favorableDelta < 0 ? "adverse side" : "at controlling level";
  const signedPriceDelta = `${position.rawDelta > 0 ? "+" : position.rawDelta < 0 ? "−" : ""}${formatPrice(Math.abs(position.rawDelta))}`;
  const current = `${side}, ${position.atrDistance.toFixed(2)} H4 ATR from level${position.isClipped ? "; gauge capped at one ATR" : ""}`;
  return <div className="rounded-xl border border-slate-800/80 bg-[#090D13] px-4 py-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><div className="text-xs font-semibold text-slate-200">Price position <span className="font-normal text-slate-500">· Bid vs controlling level</span></div><div className="font-mono text-xs text-slate-300">Bid {formatPrice(snapshot.bid)} <span className="text-slate-500">({signedPriceDelta})</span></div></div>
    <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-[10px] leading-4"><span className="text-rose-400">← Adverse side<br/><span className="text-slate-500">1 H4 ATR</span></span><span className="text-center text-slate-400">Zone / zero<br/><span className="text-slate-300">{formatPrice(group.outer)}</span></span><span className="text-right text-emerald-400">Reclaim side →<br/><span className="text-slate-500">1 H4 ATR</span></span></div>
    <div className="relative mt-2 grid h-2.5 grid-cols-2 gap-0.5 overflow-hidden rounded-full bg-slate-800/90" role="meter" aria-label={`Bid position relative to ${group.direction} controlling level`} aria-valuemin={-1} aria-valuemax={1} aria-valuenow={Math.max(-1,Math.min(1,position.signedAtr))} aria-valuetext={current}>
      <div className="flex justify-end bg-slate-900/80"><div className="h-full bg-gradient-to-l from-rose-500 to-rose-400 transition-all duration-500" style={{width:`${position.redPercent}%`}} /></div>
      <div className="flex justify-start bg-slate-900/80"><div className="h-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-500" style={{width:`${position.greenPercent}%`}} /></div>
      <span aria-hidden="true" className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-slate-400" />
    </div>
    <p className="mt-2 text-[11px] leading-5 text-slate-500"><span className={position.favorableDelta > 0 ? "text-emerald-400" : position.favorableDelta < 0 ? "text-rose-400" : "text-slate-300"}>{position.atrDistance.toFixed(2)} ATR · {side}</span>{position.isClipped ? " · bar capped at 1 ATR" : ""}. Position only—not direction of travel or a trade result. Green alone is not a rejection; the EA determines status.</p>
  </div>;
}
