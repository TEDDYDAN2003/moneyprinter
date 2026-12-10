import type { MonitorDirection } from "./types";

// Position is relative to the controlling level, not the previous tick or a trade entry.
// Red = adverse side for the selected setup; green = rejection side. One full
// half of the gauge represents one completed H4 ATR, capped visually at 100%.
export interface GaugePosition {
  rawDelta: number;
  favorableDelta: number;
  atrDistance: number;
  signedAtr: number;
  redPercent: number;
  greenPercent: number;
  isClipped: boolean;
}
export function gaugePosition(direction: MonitorDirection, bid: number, outer: number, atr: number): GaugePosition | null {
  if ((direction !== "BUY" && direction !== "SELL") || !Number.isFinite(bid) || bid <= 0 || !Number.isFinite(outer) || outer <= 0 || !Number.isFinite(atr) || atr <= 0) return null;
  const rawDelta = bid - outer;
  const favorableDelta = direction === "BUY" ? rawDelta : -rawDelta;
  const signedAtr = favorableDelta / atr;
  if (!Number.isFinite(signedAtr)) return null;
  const percent = Math.min(100, Math.abs(signedAtr) * 100);
  return {
    rawDelta, favorableDelta, signedAtr, atrDistance: Math.abs(signedAtr),
    redPercent: favorableDelta < 0 ? percent : 0,
    greenPercent: favorableDelta > 0 ? percent : 0,
    isClipped: Math.abs(signedAtr) > 1,
  };
}
