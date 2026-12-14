"use client";

import Link from "next/link";
import { useState } from "react";
import EntryConfluenceGuide from "@/components/EntryConfluenceGuide";
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Check, ChevronRight, CircleHelp, Clock3, Crosshair, Eye, Flag, Layers3, RotateCcw, ShieldAlert, Sparkles, Target } from "lucide-react";

type Direction = "BUY" | "SELL";
const panel = "rounded-2xl border border-slate-800/90 bg-[#0d151d]";

const steps = [
  { n: "01", title: "Level touched", tag: "PAY ATTENTION", detail: "Price reaches your existing SNR key zone. The first-touch alarm is a prompt to watch, not an entry signal." },
  { n: "02", title: "Range forms", tag: "MARK THE BOX", detail: "On M5, mark the high and low of a visible consolidation after the touch. Try at least three completed candles as a starting hypothesis, not a proven rule." },
  { n: "03", title: "Sweep & reclaim", tag: "WAIT FOR CLOSE", detail: "Watch for a move beyond the range, then a completed M5 close back beyond the group's controlling outer level. A wick alone is not the reclaim." },
  { n: "04", title: "Structure breaks", tag: "CONFIRM INTENT", detail: "After the sweep, identify a clearly formed minor swing on M1 or M5. Wait for a candle to close beyond it in the intended direction." },
  { n: "05", title: "Retest or pass", tag: "NO CHASING", detail: "The more conservative variation waits for a retest of the broken structure and another rejection. If it never retests, let it go." },
];
const checks = [
  "Price touched an existing key zone and I marked the group’s outer level.",
  "I marked an M5 range from completed candles before the sweep.",
  "Price swept the correct side and an M5 candle closed back beyond the group’s outer level.",
  "After the sweep, price closed beyond a clearly formed minor swing in my direction.",
  "For the retest variation, price retested the break and rejected again—or I chose to pass.",
  "The structural stop, spread, position size and nearest opposing target fit my risk plan.",
  "I checked upcoming news and current market conditions; I am comfortable skipping the setup.",
];

function Diagram({ direction }: { direction: Direction }) {
  const buy = direction === "BUY";
  // The path is illustrative, not market data. Vertical mirroring gives the opposite scenario.
  const flip = (y: number) => buy ? y : 370-y;
  const coords = [[20,112],[45,135],[70,154],[94,208],[116,226],[137,205],[157,257],[178,218],[196,257],[215,218],[235,286],[252,272],[270,224],[288,204],[307,190],[325,205],[344,171],[364,155],[384,190],[402,168],[424,130],[449,106],[477,94]];
  const points=coords.map(([x,y])=>`${x},${flip(y)}`).join(" ");
  return <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#091118]">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-3"><div className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${buy?'bg-emerald-400':'bg-rose-400'}`}/><span className="text-xs font-semibold text-slate-200">{direction} scenario</span><span className="text-[10px] text-slate-500">· M5 schematic</span></div><span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Illustration · not live data</span></div>
    <svg viewBox="0 0 500 370" className="block w-full" role="img" aria-label={`${direction} illustration: price reaches a level, consolidates, sweeps, reclaims, breaks structure and retests. The diagram is illustrative, not live prices.`}>
      <defs><pattern id="entry-grid" width="50" height="37" patternUnits="userSpaceOnUse"><path d="M 50 0 L 0 0 0 37" fill="none" stroke="#1b2932" strokeWidth=".7"/></pattern></defs>
      <rect width="500" height="370" fill="url(#entry-grid)"/>
      <rect x="88" y={Math.min(flip(205),flip(258))} width="132" height="53" rx="4" fill="#3b82f6" fillOpacity=".08" stroke="#60a5fa" strokeOpacity=".48" strokeDasharray="4 4"/>
      <line x1="0" x2="500" y1={flip(237)} y2={flip(237)} stroke="#f3bd62" strokeOpacity=".8" strokeDasharray="6 5"/>
      <line x1="288" x2="470" y1={flip(190)} y2={flip(190)} stroke="#8b98e5" strokeOpacity=".7" strokeDasharray="3 4"/>
      <polyline points={points} fill="none" stroke={buy?'#53e1b0':'#fb7185'} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>
      {[[235,286],[270,224],[344,171],[384,190]].map(([x,y],i)=><g key={i}><circle cx={x} cy={flip(y)} r="10" fill="#101b24" stroke={buy?'#53e1b0':'#fb7185'} strokeWidth="1.5"/><text x={x} y={flip(y)+3.5} fill="#f1f5f9" textAnchor="middle" fontSize="10" fontWeight="bold">{i+1}</text></g>)}
      <text x="103" y={flip(193)} fill="#93c5fd" fontSize="10" fontWeight="600">M5 RANGE</text>
      <text x="10" y={flip(237)+(buy?-7:15)} fill="#f3bd62" fontSize="10">GROUP OUTER LEVEL</text>
      <text x="350" y={flip(190)+(buy?14:-7)} fill="#a5b4fc" fontSize="10">MINOR SWING</text>
      <text x="12" y="352" fill="#687c88" fontSize="10">Time →</text>
    </svg>
    <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-slate-800/80 px-4 py-3 sm:grid-cols-4">{["Sweep", "M5 reclaim", "Swing break", "Retest"].map((label,i)=><div key={label} className="flex items-center gap-2 text-[11px] text-slate-400"><span className="flex h-5 w-5 items-center justify-center rounded-full border border-slate-600 text-[10px] text-slate-200">{i+1}</span>{label}</div>)}</div>
  </div>;
}

export default function EntryGuidePage() {
  const [direction, setDirection] = useState<Direction>("BUY");
  const [checked, setChecked] = useState<boolean[]>(checks.map(()=>false));
  const buy=direction==="BUY";
  return <div className="mx-auto max-w-6xl space-y-6 pb-20">
    <Link href="/admin/strategy/snr-strategy" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 transition hover:text-emerald-300"><ArrowLeft className="h-3.5 w-3.5"/> Back to SNR strategy</Link>
    <header className="relative overflow-hidden rounded-3xl border border-emerald-400/20 bg-gradient-to-br from-[#153b32] via-[#0d1b20] to-[#0c131c] p-6 sm:p-9">
      <div className="pointer-events-none absolute -right-24 -top-36 h-80 w-80 rounded-full bg-emerald-400/10 blur-3xl"/>
      <div className="relative max-w-3xl"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full border border-emerald-300/25 bg-emerald-300/10 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[.18em] text-emerald-300">SNR field guide</span><span className="rounded-full border border-slate-600/70 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-300">M5 / M1 · Manual study</span></div>
        <h1 className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-5xl">From reaction<br/><span className="text-emerald-300">to a reasoned entry.</span></h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">A practical way to study lower-timeframe structure at your existing SNR levels. Slow down after the first touch; look for a sequence, not a perfect candle.</p>
        <div className="mt-6 flex flex-wrap gap-3"><a href="#sequence" className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-4 py-3 text-xs font-bold text-[#071711] hover:bg-emerald-300">Explore the sequence <ArrowRight className="h-3.5 w-3.5"/></a><a href="#confirmations" className="inline-flex items-center gap-2 rounded-xl border border-sky-300/35 bg-sky-400/10 px-4 py-3 text-xs font-semibold text-sky-100 hover:border-sky-300">Study confirmations <BookOpen className="h-3.5 w-3.5"/></a><a href="#checklist" className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-900/40 px-4 py-3 text-xs font-semibold text-slate-200 hover:border-slate-400">Open study checklist <ChevronRight className="h-3.5 w-3.5"/></a></div>
      </div>
    </header>
    <div className="flex items-start gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-4"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300"/><p className="text-xs leading-6 text-amber-100/85"><strong className="text-amber-200">Educational guide only.</strong> This page does not read MT5, validate candles or produce live signals. There is no perfect entry; a tight stop can be hit by normal movement. The sequence is an unproven hypothesis to practise and backtest—not a trade recommendation.</p></div>
    <EntryConfluenceGuide/>
    <section id="sequence" className="scroll-mt-6"><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">The process</p><h2 className="mt-2 text-2xl font-bold text-white">A reaction is the beginning, not the entry.</h2><p className="mt-2 text-sm text-slate-400">Work from the higher-timeframe level down to the smaller structure.</p></div><span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400"><Clock3 className="h-3 w-3"/> Patience over prediction</span></div>
      <div className="grid gap-2 md:grid-cols-5">{steps.map((s,i)=><div key={s.n} className={`${panel} relative p-4`}><div className="flex items-center justify-between"><span className="font-mono text-xs font-bold text-emerald-400">{s.n}</span>{i<4&&<ChevronRight className="hidden h-4 w-4 text-slate-600 md:block"/>}</div><h3 className="mt-4 text-sm font-bold text-white">{s.title}</h3><p className="mt-1 text-[9px] font-bold uppercase tracking-[.12em] text-emerald-400/75">{s.tag}</p><p className="mt-3 text-xs leading-6 text-slate-400">{s.detail}</p></div>)}</div>
    </section>
    <section className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
      <div className={`${panel} p-4 sm:p-5`}><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><p className="font-mono text-[10px] font-bold uppercase tracking-[.18em] text-emerald-400">See the sequence</p><h2 className="mt-1 text-lg font-bold text-white">Anatomy of a setup</h2></div><div className="flex rounded-xl border border-slate-700 bg-[#080f16] p-1" aria-label="Example direction">{(["BUY","SELL"] as const).map(side=><button key={side} type="button" aria-pressed={direction===side} onClick={()=>setDirection(side)} className={`rounded-lg px-4 py-2 text-xs font-bold transition ${direction===side ? side==='BUY'?'bg-emerald-400/15 text-emerald-300':'bg-rose-400/15 text-rose-300':'text-slate-500 hover:text-slate-200'}`}>{side}</button>)}</div></div><Diagram direction={direction}/><p className="mt-3 text-[11px] leading-5 text-slate-500">Schematic path only: numbered points illustrate the order, not actual candle closes, executions or exact prices. Your chart may look different.</p></div>
      <div className={`${panel} p-5 sm:p-6`}><div className="flex items-center gap-2"><span className={`rounded-xl p-2 ${buy?'bg-emerald-400/10 text-emerald-300':'bg-rose-400/10 text-rose-300'}`}>{buy?<ArrowUpRight className="h-5 w-5"/>:<ArrowDownRight className="h-5 w-5"/>}</span><div><p className="text-[10px] uppercase tracking-wider text-slate-500">Directional playbook</p><h2 className="text-lg font-bold text-white">{buy?'BUY · From below to above':'SELL · From above to below'}</h2></div></div>
        <div className="mt-5 space-y-4">{[
          ["Group boundary", buy?'Use the highest level in the grouped BUY zone.':'Use the lowest level in the grouped SELL zone.'],
          ["Sweep", buy?'Price moves below the previously marked M5 range low.':'Price moves above the previously marked M5 range high.'],
          ["Reclaim", buy?'An M5 candle closes above the group’s highest level.':'An M5 candle closes below the group’s lowest level.'],
          ["Structure", buy?'After the sweep, an M1 or M5 candle closes above a formed minor swing high.':'After the sweep, an M1 or M5 candle closes below a formed minor swing low.'],
          ["Retest & invalidation", buy?'For the retest variation, watch for a retest and rejection; a structural stop is normally below the sweep low plus a buffer.':'For the retest variation, watch for a retest and rejection; a structural stop is normally above the sweep high plus a buffer.'],
        ].map(([title,text])=><div key={title} className="flex gap-3"><Check className={`mt-0.5 h-4 w-4 shrink-0 ${buy?'text-emerald-400':'text-rose-400'}`}/><div><h3 className="text-xs font-bold text-slate-200">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-400">{text}</p></div></div>)}</div>
        <div className="mt-5 rounded-xl border border-sky-400/15 bg-sky-400/[0.04] p-3 text-xs leading-5 text-slate-400"><CircleHelp className="mr-1 inline h-3.5 w-3.5 text-sky-300"/> A “clearly formed” swing, consolidation and rejection still require judgement. Agree on objective definitions before comparing backtests.</div>
      </div>
    </section>
    <section className="grid gap-4 md:grid-cols-3">{[
      {icon:Target,title:'Structure before stop size',text:'Put the invalidation beyond the sweep, then include a symbol-aware buffer. If the valid stop is too wide for your risk budget, skip—not squeeze—the trade.'},
      {icon:Layers3,title:'Know the costs & target',text:'Check the nearest opposing level and reward-to-risk after spread, fees and possible slippage. For SELL positions, protective stops are normally triggered by Ask.'},
      {icon:Eye,title:'Let unclear setups go',text:'Pass when price stays trapped, spread is unusually wide, the target is too close, news is imminent or the move has already run too far.'},
    ].map(({icon:Icon,title,text})=><article key={title} className={`${panel} p-5`}><Icon className="h-5 w-5 text-emerald-400"/><h3 className="mt-4 text-sm font-bold text-white">{title}</h3><p className="mt-2 text-xs leading-6 text-slate-400">{text}</p></article>)}</section>
    <section id="checklist" className={`${panel} scroll-mt-6 overflow-hidden`}><div className="grid lg:grid-cols-[.8fr_1.2fr]"><div className="border-b border-slate-800 bg-gradient-to-br from-emerald-400/[0.07] to-transparent p-6 lg:border-b-0 lg:border-r sm:p-7"><div className="inline-flex rounded-xl bg-emerald-400/10 p-2.5 text-emerald-300"><BookOpen className="h-5 w-5"/></div><p className="mt-5 font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">A pause before a position</p><h2 className="mt-2 text-2xl font-bold text-white">Your study checklist</h2><p className="mt-3 text-sm leading-6 text-slate-400">Use this while reviewing your MT5 chart. Check items yourself; the page cannot verify them or tell you whether to trade.</p><p className="mt-5 text-xs leading-5 text-slate-500">Checks reset when you leave or refresh this page. Missing conditions? It is okay to stand aside.</p><button type="button" onClick={()=>setChecked(checks.map(()=>false))} className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white"><RotateCcw className="h-3.5 w-3.5"/> Reset checklist</button></div>
      <div className="space-y-2 p-5 sm:p-7">{checks.map((text,i)=><label key={text} className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-800 bg-[#0a1119] p-3.5 text-xs leading-5 text-slate-300 hover:border-slate-700"><input type="checkbox" checked={checked[i]} onChange={()=>setChecked(old=>old.map((v,j)=>j===i?!v:v))} className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-400"/>{text}</label>)}<p className="pt-2 text-[11px] leading-5 text-slate-500">Checking every box is not a confirmed setup, guarantee, or recommendation.</p></div></div>
    </section>
    <section className="flex flex-col gap-5 rounded-2xl border border-slate-800 bg-[#0b121a] p-6 sm:flex-row sm:items-start"><span className="w-fit rounded-xl bg-violet-400/10 p-2.5 text-violet-300"><Sparkles className="h-5 w-5"/></span><div><p className="font-mono text-[10px] font-bold uppercase tracking-[.18em] text-violet-300">Before risking money</p><h2 className="mt-2 text-lg font-bold text-white">Practise first. Test the assumptions.</h2><p className="mt-2 max-w-3xl text-xs leading-6 text-slate-400">Replay historical M1/M5 data using realistic spreads and costs. Record missed entries as well as losses and wins. Compare entry after the structure break with entry after the retest; the retest may improve the stop but can miss moves. Define the range, swing, rejection and news rules before testing, and review results on a demo account.</p></div><Flag className="hidden h-5 w-5 shrink-0 text-slate-600 sm:block"/></section>
    <div className="text-center"><Link href="/admin/strategy/snr-strategy" className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400 hover:text-emerald-300"><ArrowLeft className="h-3.5 w-3.5"/> Return to the SNR strategy</Link></div>
  </div>;
}
