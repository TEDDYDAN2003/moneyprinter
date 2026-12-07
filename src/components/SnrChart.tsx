import React from "react";

export type SnrExampleKind = "resistance" | "support" | "rbs" | "sbr" | "openClose" | "refinement" | "monthlyOcl";
type Scene = { prices: number[]; level: number; formation: number[]; label: string; note: string };
const scenes: Record<SnrExampleKind, Scene> = {
  resistance: { prices: [30,38,47,55,62,54,44,38,45,52,62,55,46,38], level: 62, formation: [4,5], label: "Peak close → resistance", note: "The peak close is confirmed by the following bearish candle; the later retest is schematic." },
  support: { prices: [70,62,53,45,38,46,56,62,55,48,38,45,54,62], level: 38, formation: [4,5], label: "Trough close → support", note: "The trough close is confirmed by the following bullish candle; the later retest is schematic." },
  rbs: { prices: [30,36,45,39,33,40,48,53,48,45,51,59,66,72], level: 45, formation: [2,3], label: "Resistance broken → support", note: "A close above the former peak precedes a hypothetical retest from above." },
  sbr: { prices: [70,64,55,61,67,60,52,47,52,55,49,41,34,28], level: 55, formation: [2,3], label: "Support broken → resistance", note: "A close below the former trough precedes a hypothetical retest from below." },
  openClose: { prices: [30,36,43,50,57,64,60,54,49,50,56,64,70,76], level: 50, formation: [3,4], label: "Bullish open-close junction", note: "The first bullish close, at the junction with the second bullish candle, is the level." },
  refinement: { prices: [30,38,47,55,62,54,44,38,45,52,62,55,46,38], level: 62, formation: [4,5], label: "Higher-timeframe resistance area", note: "This single schematic shows the higher-timeframe idea; a lower-timeframe refinement requires a separate chart and is not plotted here." },
  monthlyOcl: { prices: [30,37,45,52,59,64,58,50,45,50,52,46,38,29], level: 52, formation: [3,4], label: "Open-close support → SBR", note: "The close at the bullish-candle junction breaks, then is retested from below in this schematic." },
};
const x = (i: number) => 55 + i * 46;
const y = (p: number) => 350 - p * 3.2;
export function SnrChart({ kind }: { kind: SnrExampleKind }) {
  const s = scenes[kind];
  return <>
    <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#080e16]" tabIndex={0}>
      <svg viewBox="0 0 760 390" className="h-auto min-w-[640px] w-full" role="img" aria-label={`${s.label}; synthetic candle illustration`}>
        <rect width="760" height="390" fill="#080e16" />
        {[25,50,75].map(v => <line key={v} x1="30" x2="720" y1={y(v)} y2={y(v)} stroke="#1e293b" strokeDasharray="4 7" />)}
        <line x1={x(s.formation[0])} x2="700" y1={y(s.level)} y2={y(s.level)} stroke="#fbbf24" strokeWidth="2" strokeDasharray="6 5" />
        <text x="520" y={y(s.level)-9} fill="#fde68a" fontSize="12">{s.label}</text>
        {s.prices.map((close, i) => { const open = i ? s.prices[i-1] : close - 5; const color = close >= open ? "#34d399" : "#fb7185"; return <g key={i}><line x1={x(i)} x2={x(i)} y1={y(Math.max(open,close)+2)} y2={y(Math.min(open,close)-2)} stroke={color} strokeWidth="2"/><rect x={x(i)-6} y={y(Math.max(open,close))} width="12" height={Math.max(2,y(Math.min(open,close))-y(Math.max(open,close)))} fill={color}/></g>; })}
        <polyline points={s.prices.map((p,i) => `${x(i)},${y(p)}`).join(" ")} fill="none" stroke="#f8fafc" strokeWidth="1.5" opacity=".8" />
        {s.formation.map(i => <circle key={i} cx={x(i)} cy={y(s.prices[i])} r="7" fill="none" stroke="#22d3ee" strokeWidth="2" />)}
        <text x="30" y="374" fill="#94a3b8" fontSize="12">Synthetic candles · white line = closing prices · not historical OHLC</text>
      </svg>
    </div><p className="mt-2 text-xs leading-6 text-slate-400">{s.note} No entry, stop or target is implied.</p>
  </>;
}
