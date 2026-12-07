import React from "react";

export type TrendScene = "sell" | "buy" | "flip" | "eq" | "failure";

// Stylised close paths: these are explanatory reconstructions, not recovered OHLC data.
const paths: Record<TrendScene, number[]> = {
  sell: [86, 76, 69, 82, 70, 61, 72, 63, 78, 69, 59, 50, 42, 36],
  buy: [25, 32, 40, 35, 41, 51, 46, 56, 63, 56, 62, 70, 78, 84],
  flip: [40, 47, 43, 49, 46, 52, 46, 43, 48, 53, 46, 38, 30, 24],
  eq: [86, 76, 69, 82, 70, 61, 72, 63, 78, 69, 59, 50, 42, 36],
  failure: [25, 32, 40, 35, 41, 51, 46, 56, 63, 56, 47, 53, 64, 72],
};
const X = (i: number) => 56 + i * 46;
const Y = (v: number) => 350 - v * 3.2;

export function SnrTrendLineChart({ scene }: { scene: TrendScene }) {
  const prices = paths[scene];
  const bullish = scene === "buy" || scene === "failure";
  const zone = bullish ? 56 : scene === "flip" ? 54 : 78;
  const marker = bullish ? 9 : scene === "flip" ? 9 : 8;
  const anchors = bullish ? [1, 9] : scene === "flip" ? [0, 4] : [0, 8];
  const lineY = (i: number) => {
    const [a, b] = anchors;
    return Y(prices[a] + (prices[b] - prices[a]) * (i - a) / (b - a));
  };
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#080e16]" tabIndex={0}>
      <svg viewBox="0 0 760 390" className="h-auto w-full min-w-[640px]" role="img" aria-label={`Schematic ${scene} candle chart: key level and closing-price trend line`}>
        <rect width="760" height="390" fill="#080e16" />
        {[25, 50, 75].map(v => <line key={v} x1="30" x2="720" y1={Y(v)} y2={Y(v)} stroke="#1e293b" strokeDasharray="4 7" />)}
        <rect x="48" y={Y(zone + 2)} width="608" height={Y(zone - 2) - Y(zone + 2)} fill="#fbbf24" opacity=".15" />
        <line x1="48" x2="680" y1={Y(zone)} y2={Y(zone)} stroke="#fbbf24" strokeDasharray="5 5" />
        <text x="515" y={Y(zone) - 9} fill="#fde68a" fontSize="12">Key level / area</text>
        {prices.map((close, i) => {
          const open = i ? prices[i - 1] : close - 5;
          const high = Math.max(open, close) + 2.5, low = Math.min(open, close) - 2.5;
          const color = close >= open ? "#34d399" : "#fb7185";
          return <g key={i}><line x1={X(i)} x2={X(i)} y1={Y(high)} y2={Y(low)} stroke={color} strokeWidth="2" /><rect x={X(i) - 6} y={Y(Math.max(open, close))} width="12" height={Math.max(2, Y(Math.min(open, close)) - Y(Math.max(open, close)))} fill={color} /></g>;
        })}
        <polyline points={prices.map((p, i) => `${X(i)},${Y(p)}`).join(" ")} fill="none" stroke="#f8fafc" strokeWidth="1.5" opacity=".8" />
        <line x1={X(anchors[0])} y1={lineY(anchors[0])} x2={X(11)} y2={lineY(11)} stroke="#22d3ee" strokeWidth="2.5" />
        {anchors.map(i => <circle key={i} cx={X(i)} cy={Y(prices[i])} r="5" fill="#080e16" stroke="#22d3ee" strokeWidth="2" />)}
        {scene === "eq" && <line x1={X(5)} y1={Y(61)} x2={X(10)} y2={Y(61 + (78 - 61) * 5 / 3)} stroke="#c084fc" strokeWidth="2" />}
        <circle cx={X(marker)} cy={Y(prices[marker])} r="10" fill="none" stroke="#fbbf24" strokeWidth="2" />
        <text x="32" y="374" fill="#94a3b8" fontSize="12">Schematic candles · white = closes · cyan = trend line · not historical OHLC</text>
      </svg>
    </div>
  );
}
