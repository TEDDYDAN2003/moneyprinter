"use client";

import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, BookOpen, Check, ChevronRight, Info } from "lucide-react";

type Candle = { o: number; h: number; l: number; c: number };
type Side = "BUY" | "SELL";
type Confirmation = {
  id: string;
  short: string;
  title: string;
  eyebrow: string;
  description: string;
  buy: string;
  sell: string;
  caution: string;
  candles: Candle[];
  level: number;
};

// Schematic screen coordinates: smaller y = higher price. Each SELL example is
// mirrored for BUY; high and low are swapped correctly when it is reflected.
const candle = (o: number, h: number, l: number, c: number): Candle => ({ o, h, l, c });
const confirmations: Confirmation[] = [
  {
    id: "engulfing", short: "Engulfing candle", title: "An engulfing candle at the level", eyebrow: "CANDLE BODY",
    description: "A completed candle’s real body covers the previous candle’s real body in the opposite direction. It is evidence of a shift in pressure at a level—not proof of a reversal.",
    buy: "At support, a bullish candle closes higher after a bearish candle; its body covers the previous bearish body. Look at where it forms and whether price can continue above it.",
    sell: "At resistance, a bearish candle closes lower after a bullish candle; its body covers the previous bullish body. Look at where it forms and whether price can continue below it.",
    caution: "Compare real bodies, not wicks. A large candle can leave a wide stop or poor reward-to-risk; an engulfing candle alone is not an entry signal.",
    level: 148,
    candles: [candle(215,204,224,207),candle(207,184,213,190),candle(190,158,197,166),candle(166,143,173,153),candle(158,140,165,145),candle(137,130,185,175),candle(175,170,203,194)],
  },
  {
    id: "rejection", short: "Rejection wick", title: "A strong rejection wick", eyebrow: "LEVEL REACTION",
    description: "Price briefly probes the level and then closes back away from the extreme, leaving a prominent wick. The close tells a different story from the intrabar excursion.",
    buy: "At support, look for a long lower wick and a completed close away from the low. It may show that buyers absorbed the push down; observe what happens next.",
    sell: "At resistance, look for a long upper wick and a completed close away from the high. It may show that sellers absorbed the push up; observe what happens next.",
    caution: "A wick alone can be noise, especially during news or a wide spread. It can overlap with a failed break—counting both does not automatically provide independent evidence.",
    level: 145,
    candles: [candle(214,204,222,207),candle(207,185,213,192),candle(192,169,200,176),candle(176,151,183,159),candle(155,101,169,163),candle(163,157,190,183),candle(183,177,205,198)],
  },
  {
    id: "mss", short: "Structure shift", title: "A minor market-structure shift", eyebrow: "COMPLETED CLOSE",
    description: "After the level reaction, identify a clearly formed minor swing. A completed close through that swing in the intended direction is one way to define a market-structure shift (MSS).",
    buy: "After a support reaction, mark a formed minor swing high. A later candle close above it can suggest buyers are taking control; a retest is an optional, more conservative study.",
    sell: "After a resistance reaction, mark a formed minor swing low. A later candle close below it can suggest sellers are taking control; a retest is an optional, more conservative study.",
    caution: "Do not use a swing that was not yet formed at the time. A wick through the swing is not a close, and a close through structure can still fail.",
    level: 130,
    candles: [candle(216,201,222,205),candle(205,173,211,180),candle(180,121,186,140),candle(140,135,180,170),candle(170,143,175,151),candle(151,146,201,190),candle(190,184,214,207)],
  },
  {
    id: "swing", short: "Lower / higher swing", title: "Lower high or higher low", eyebrow: "FOLLOW-THROUGH",
    description: "After the first reaction, the next swing can show whether the defending side is gaining ground. A swing is clearer after later candles have formed around it.",
    buy: "After support holds and price bounces, watch for a higher low: the next pullback stops above the earlier low. A subsequent move through a minor high offers additional context.",
    sell: "After resistance holds and price falls, watch for a lower high: the next bounce stops below the earlier high. A subsequent move through a minor low offers additional context.",
    caution: "A lower high or higher low is a developing structure, not proof by itself. Avoid marking it before enough later candles exist to identify the swing.",
    level: 130,
    candles: [candle(215,201,222,205),candle(205,168,210,173),candle(173,109,180,139),candle(139,135,185,175),candle(175,143,180,151),candle(151,141,167,160),candle(160,155,205,194)],
  },
  {
    id: "failed-break", short: "Failed break", title: "A failed attempt to break the level", eyebrow: "BREAK & CLOSE BACK",
    description: "Price briefly moves beyond a marked level but a completed candle closes back on the original side. The failed attempt can indicate that the break did not hold.",
    buy: "At support, price pushes below the level but closes back above it. Watch whether subsequent price holds the reclaimed area rather than immediately accepting below it.",
    sell: "At resistance, price pushes above the level but closes back below it. Watch whether subsequent price holds the rejection rather than immediately accepting above it.",
    caution: "The chosen level and closing timeframe matter. A failed break and its rejection wick may describe the same event, rather than two independent confirmations.",
    level: 145,
    candles: [candle(215,205,223,208),candle(208,184,214,191),candle(191,163,198,171),candle(171,148,178,155),candle(155,106,166,159),candle(159,150,190,183),candle(183,177,207,198)],
  },
];

function ConfirmationDiagram({ item, side }: { item: Confirmation; side: Side }) {
  const buy = side === "BUY";
  const y = (value: number) => buy ? 280 - value : value;
  const x = (index: number) => 61 + index * 61;
  const level = y(item.level);
  const gridId = `confirmation-grid-${item.id}-${side.toLowerCase()}`;
  return <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#081018]">
    <div className="flex items-center justify-between border-b border-slate-800/80 px-3 py-2.5">
      <span className={`flex items-center gap-1.5 text-[11px] font-bold ${buy ? "text-emerald-300" : "text-rose-300"}`}>{buy ? <ArrowUpRight className="h-3.5 w-3.5"/> : <ArrowDownRight className="h-3.5 w-3.5"/>}{side} · {buy ? "SUPPORT" : "RESISTANCE"}</span>
      <span className="font-mono text-[9px] uppercase tracking-wider text-slate-500">Illustration</span>
    </div>
    <svg viewBox="0 0 520 280" className="block w-full" role="img" aria-label={`${side} schematic for ${item.title}, at ${buy ? "support" : "resistance"}. Illustrative, not market data.`}>
      <defs><pattern id={gridId} width="52" height="40" patternUnits="userSpaceOnUse"><path d="M 52 0 L 0 0 0 40" fill="none" stroke="#20303b" strokeWidth=".8"/></pattern></defs>
      <rect width="520" height="280" fill={`url(#${gridId})`}/>
      <rect x="25" y={level-7} width="464" height="14" rx="3" fill="#f7be61" fillOpacity=".08"/>
      <line x1="25" x2="489" y1={level} y2={level} stroke="#f5bf6a" strokeWidth="1.2" strokeDasharray="5 5"/>
      <text x="29" y={level+(buy?20:-11)} fill="#f5bf6a" fontSize="10" fontWeight="600">{buy?"SUPPORT":"RESISTANCE"}</text>
      {item.id === "mss" && <g><line x1={x(3)} x2="478" y1={y(180)} y2={y(180)} stroke="#a5b4fc" strokeWidth="1.3" strokeDasharray="3 4"/><text x="245" y={y(180)+(buy?-8:16)} fill="#c4b5fd" fontSize="10">MINOR SWING {buy?"HIGH":"LOW"}</text><circle cx={x(5)} cy={y(190)} r="7" fill="none" stroke="#c4b5fd" strokeWidth="2"/></g>}
      {item.id === "swing" && <g><line x1={x(2)} y1={y(109)} x2={x(5)} y2={y(141)} stroke="#c4b5fd" strokeWidth="1.5" strokeDasharray="4 4"/><circle cx={x(2)} cy={y(109)} r="4" fill="#c4b5fd"/><circle cx={x(5)} cy={y(141)} r="4" fill="#c4b5fd"/><text x={x(5)+8} y={y(141)+(buy?18:-9)} fill="#c4b5fd" fontSize="10">{buy?"HIGHER LOW":"LOWER HIGH"}</text></g>}
      {item.candles.map((bar, index) => {
        const open=y(bar.o), close=y(bar.c), high=buy?y(bar.l):bar.h, low=buy?y(bar.h):bar.l;
        const bullish=close<open;
        const col=bullish?"#4adea6":"#fb7185";
        const emphasis=(item.id==="engulfing" && (index===4 || index===5)) || ((item.id==="rejection" || item.id==="failed-break") && index===4) || (item.id==="mss" && index===5);
        return <g key={index} opacity={emphasis?1:.78}><line x1={x(index)} x2={x(index)} y1={high} y2={low} stroke={col} strokeWidth="2"/><rect x={x(index)-7} y={Math.min(open,close)} width="14" height={Math.max(3,Math.abs(open-close))} rx="1.5" fill={col}/>{emphasis && <circle cx={x(index)} cy={buy?low+9:high-9} r="3" fill="#f8d38b"/>}</g>;
      })}
      <text x="25" y="260" fill="#718694" fontSize="10">Schematic candles · time →</text>
    </svg>
  </div>;
}

export default function EntryConfluenceGuide() {
  const [selected, setSelected] = useState(confirmations[0].id);
  const item = confirmations.find((confirmation) => confirmation.id === selected) ?? confirmations[0];
  return <section id="confirmations" className="scroll-mt-6 overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0d151d]" aria-labelledby="confirmations-title">
    <div className="border-b border-slate-800 bg-gradient-to-r from-sky-400/[0.07] via-transparent to-emerald-400/[0.04] px-5 py-6 sm:px-7">
      <div className="flex items-start gap-3"><span className="rounded-xl bg-sky-400/10 p-2.5 text-sky-300"><BookOpen className="h-5 w-5"/></span><div><p className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-sky-300">Confirmation library</p><h2 id="confirmations-title" className="mt-1 text-xl font-bold text-white sm:text-2xl">What is price doing at the level?</h2><p className="mt-2 max-w-3xl text-xs leading-6 text-slate-400 sm:text-sm">Support is not automatically a buy, and resistance is not automatically a sell. Choose a confirmation below to study both sides.</p></div></div>
      <div className="mt-5 flex flex-wrap gap-2" aria-label="Choose a confirmation to study">{confirmations.map((entry,i)=><button key={entry.id} type="button" aria-pressed={selected===entry.id} onClick={()=>setSelected(entry.id)} className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 ${selected===entry.id ? "border-sky-300/50 bg-sky-300/10 text-sky-200" : "border-slate-700/80 bg-[#0b131b] text-slate-400 hover:border-slate-500 hover:text-slate-100"}`}><span className="font-mono text-[10px] opacity-60">0{i+1}</span>{entry.short}<ChevronRight className="h-3 w-3 opacity-60"/></button>)}</div>
    </div>
    <div className="p-5 sm:p-7" aria-live="polite"><div className="max-w-4xl"><p className="font-mono text-[10px] font-bold uppercase tracking-[.18em] text-sky-300">{item.eyebrow}</p><h3 className="mt-2 text-lg font-bold text-white sm:text-xl">{item.title}</h3><p className="mt-2 text-xs leading-6 text-slate-400 sm:text-sm">{item.description}</p></div>
      <div className="mt-5 grid gap-4 lg:grid-cols-2">{(["BUY","SELL"] as const).map(side=><article key={`${item.id}-${side}`} className="rounded-2xl border border-slate-800 bg-[#0a1219] p-3 sm:p-4"><ConfirmationDiagram item={item} side={side}/><div className="flex items-start gap-2 px-1 pt-4"><Check className={`mt-0.5 h-4 w-4 shrink-0 ${side==="BUY"?"text-emerald-400":"text-rose-400"}`}/><p className="text-xs leading-6 text-slate-300">{side==="BUY"?item.buy:item.sell}</p></div></article>)}</div>
      <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-400/15 bg-amber-400/[0.04] p-3.5"><Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300"/><p className="text-xs leading-6 text-amber-100/75">{item.caution}</p></div>
      <p className="mt-4 text-xs leading-6 text-slate-500"><strong className="font-semibold text-slate-300">Putting evidence together:</strong> You may prefer to study at least two confirmations before considering an entry. They can overlap or fail together, so two do not guarantee a trade or replace your risk plan. Decide your definitions and backtest them.</p>
    </div>
  </section>;
}
