"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, CircleHelp, LockKeyhole, Radio, RefreshCw, ShieldCheck } from "lucide-react";
import { buildRows, type Group, type MonitorResponse, type MonitorRow, type Snapshot, type ShiftResponse } from "@/lib/monitoring/types";
import { MonitoringPriceGauge } from "@/components/MonitoringPriceGauge";
import { KeyTouchAlarm } from "@/components/KeyTouchAlarm";
import { RecentShifts } from "@/components/RecentShifts";

const statusLabel = { NORMAL: "MONITORING LEVEL", WAITING: "WAITING FOR REJECTION", POTENTIAL_ENTRY: "POTENTIAL ENTRY" } as const;
function price(value: number | null | undefined, tick: number) {
  if (value == null || !Number.isFinite(value)) return "—";
  const exponent = tick > 0 ? Math.min(10, Math.max(0, Math.ceil(-Math.log10(tick) - 1e-9))) : 2;
  // Some trade ticks, such as 0.25, need more than their order of magnitude.
  let digits = exponent;
  while (digits < 10 && Math.abs(tick * 10 ** digits - Math.round(tick * 10 ** digits)) > 1e-6) digits++;
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
function accountAmount(amount: number, currency: string) { return `${currency} ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
function statusStyle(group: Group | null, stale: boolean) {
  if (stale) return "border-slate-700 bg-slate-800/60 text-slate-400";
  if (group?.status === "POTENTIAL_ENTRY") return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
  if (group?.status === "WAITING") return "border-amber-500/30 bg-amber-500/10 text-amber-300";
  return "border-slate-700 bg-slate-800/60 text-slate-300";
}
function Value({ label, children }: { label: string; children: React.ReactNode }) { return <div><div className="text-[10px] uppercase tracking-[.13em] text-slate-500">{label}</div><div className="mt-1 font-mono text-sm text-slate-100">{children}</div></div>; }
function ChartCard({ row }: { row: MonitorRow }) {
  const { snapshot: s, group: g, stale } = row;
  const fmt = (v: number | null | undefined) => price(v, s.tickSize);
  const isAdvisory = !!g && g.status !== "NORMAL" && !stale;
  const seen = Math.max(0, Math.floor((Date.now() - s.fileUpdatedAt) / 1000));
  const suggestion = g?.advisory;
  const geometryOK = !!(suggestion?.entry && suggestion.stop && (g?.direction === "BUY" ? suggestion.stop < suggestion.entry : suggestion.stop > suggestion.entry));
  return <article className={`overflow-hidden rounded-2xl border bg-[#0d141d] ${stale ? "border-slate-800 opacity-80" : g?.status === "POTENTIAL_ENTRY" ? "border-emerald-500/30" : "border-slate-800"}`}>
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 p-5">
      <div><div className="flex items-center gap-2"><h3 className="text-lg font-bold tracking-tight text-white">{s.symbol}</h3><span className="rounded-md bg-slate-800 px-2 py-1 font-mono text-[10px] text-slate-400">{s.timeframe.replace("PERIOD_", "")}</span>{row.chartCount > 1 && <span className="text-xs text-slate-500">{row.chartCount} charts</span>}</div><p className="mt-1 text-xs text-slate-500">{s.account.server} · account ••••{s.account.id.slice(-4)} · chart {s.chartId}</p></div>
      <span className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-bold tracking-wider ${statusStyle(g, stale)}`}>{stale ? "OFFLINE / STALE" : g ? statusLabel[g.status] : "NO ELIGIBLE LEVELS"}</span>
    </div>
    {stale ? <div className="space-y-4 p-5 text-sm leading-relaxed text-slate-400"><p>This chart is disconnected, has no fresh quote, or stopped publishing. Its levels and suggestions are hidden. Last snapshot {seen}s ago. {s.diagnostic && <span>EA: {s.diagnostic}</span>}</p><MonitoringPriceGauge group={null} snapshot={s} formatPrice={fmt}/></div> : <div className="space-y-5 p-5">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4"><Value label="Bid / Ask">{fmt(s.bid)} / {fmt(s.ask)}</Value><Value label="Spread">{fmt(s.ask - s.bid)}</Value><Value label="H4 ATR">{fmt(s.atr)}</Value><Value label="Broker stop / freeze">{fmt(s.brokerStops)} / {fmt(s.brokerFreeze)}</Value></div>
      <div className="flex flex-wrap gap-2 text-xs"><span className="rounded-lg bg-slate-800/70 px-2.5 py-1.5 text-slate-300">D1 {s.daily}</span><span className="rounded-lg bg-slate-800/70 px-2.5 py-1.5 text-slate-300">W1 {s.weekly}</span><span className="rounded-lg bg-slate-800/70 px-2.5 py-1.5 text-slate-400">updated {seen}s ago</span></div>
      {s.daily.includes(" / H4 REVIEW BREAK") && <p className="rounded-lg border border-amber-400/20 bg-amber-400/5 px-3 py-2 text-xs leading-5 text-amber-200">Intraday bias updated from an H4 swing break during review. This is not a completed D1 rejection confirmation.</p>}
      {g && <div className="rounded-xl border border-slate-700/70 bg-[#101b25] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2 text-sm font-semibold text-slate-100">{g.direction === "BUY" ? <ArrowUpRight className="h-4 w-4 text-emerald-400"/> : <ArrowDownRight className="h-4 w-4 text-rose-400"/>}{g.direction} controlling zone · {fmt(g.outer)}</div><span className="font-mono text-xs text-slate-400">{fmt(g.distance)} away · {g.distanceAtr.toFixed(2)} ATR</span></div><p className="mt-2 text-xs leading-5 text-slate-400">{g.levels.map(l => `${l.label}: ${fmt(l.price)}`).join("  ·  ")}</p><p className="mt-2 text-xs leading-5 text-slate-500">{g.direction === "BUY" ? "Highest" : "Lowest"} grouped level controls the reaction. {g.status === "WAITING" ? "Price must reclaim it by the EA rejection distance on a later tick." : g.status === "POTENTIAL_ENTRY" ? "Intrabar reclaim observed; not a confirmed trade." : "Monitoring for an interaction."}</p></div>}
      <MonitoringPriceGauge group={g} snapshot={s} formatPrice={fmt}/>
      {isAdvisory && suggestion && <div className="rounded-xl border border-amber-500/20 bg-amber-500/[.035] p-4"><div className="mb-3 flex items-center justify-between gap-3"><span className="text-xs font-bold uppercase tracking-wider text-amber-300">Discretionary {suggestion.type}</span><span className="text-[10px] uppercase tracking-wider text-slate-500">Not an order</span></div><div className="grid grid-cols-3 gap-2"><Value label="Suggested entry">{fmt(suggestion.entry)}</Value><Value label="Suggested stop">{fmt(suggestion.stop)}</Value><Value label="Suggested target">{fmt(suggestion.target)}</Value></div><p className="mt-3 text-xs leading-5 text-slate-400">{!geometryOK ? "Incomplete stop geometry; do not use. " : ""}{suggestion.target === null ? "No usable opposing H4 target; suggestion is incomplete. " : "Target: opposing H4 zone near edge. "}Distances use current spread, tick size and broker stop distance; verify in MT5 before acting. Stops can widen after deeper touches.</p></div>}
      <details className="group border-t border-slate-800 pt-3"><summary className="cursor-pointer text-xs font-semibold text-slate-400 hover:text-white">All eligible levels &amp; EA plan</summary><div className="mt-3 space-y-2 text-xs leading-5 text-slate-400">{s.groups.map(z => <p key={z.id}><span className="font-semibold text-slate-300">{z.direction}</span> · {z.levels.map(l => `${l.label} ${fmt(l.price)}`).join(" · ")}</p>)}{s.groups.length===0 && <p>No eligible candidate or plan levels.</p>}{s.buyZone && <p>EA H4 buy area: {fmt(s.buyZone.low)} – {fmt(s.buyZone.high)}</p>}{s.sellZone && <p>EA H4 sell area: {fmt(s.sellZone.low)} – {fmt(s.sellZone.high)}</p>}{s.confirmedPlan ? <p className="rounded-lg bg-slate-800/60 p-3 text-slate-300">EA confirmed {s.confirmedPlan.side} plan · entry {fmt(s.confirmedPlan.entry)} · SL {fmt(s.confirmedPlan.stop)} · TP {fmt(s.confirmedPlan.target)}. This is the EA plan, not the advisory above.</p> : <p>No currently eligible confirmed EA plan.</p>}</div></details>
    </div>}
  </article>;
}
export default function MonitoringPage() {
  const [data, setData] = useState<MonitorResponse | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [shiftData,setShiftData] = useState<ShiftResponse | null>(null);
  const [shiftError,setShiftError] = useState('');
  const refreshShifts=useCallback(async () => {
    try {
      const response=await fetch('/api/monitoring/shifts',{cache:'no-store',headers:{'x-mp-monitor':'same-origin'}});
      if(!response.ok) throw new Error('Unavailable');
      setShiftData(await response.json() as ShiftResponse); setShiftError('');
    } catch { setShiftError('Local shift service unavailable. Start or restart the local monitoring server.'); }
  },[]);
  useEffect(() => { refreshShifts(); const timer=setInterval(refreshShifts,2000); return () => clearInterval(timer); },[refreshShifts]);
  useEffect(() => {
    let active = true; let controller: AbortController | null = null;
    async function poll() {
      controller?.abort(); controller = new AbortController();
      try {
        const res = await fetch("/api/monitoring", { cache: "no-store", headers: { "x-mp-monitor": "same-origin" }, signal: controller.signal });
        const payload = await res.json() as MonitorResponse;
        if (!active) return;
        setData(payload); setError(res.ok ? "" : payload.message || "Local monitor unavailable."); setNow(Date.now());
      } catch (e) { if (active && !(e instanceof DOMException && e.name === "AbortError")) { setData(null); setError("Local bridge unavailable. No quote or suggestion is current."); setNow(Date.now()); } }
    }
    poll(); const timer = setInterval(poll, 2000);
    return () => { active = false; clearInterval(timer); controller?.abort(); };
  }, []);
  const rows = useMemo(() => buildRows((data?.snapshots ?? []).map(s => ({ ...s, stale: s.stale || now - s.fileUpdatedAt > 15000, groups: now - s.fileUpdatedAt > 15000 ? [] : s.groups }))), [data, now]);
  const accounts = useMemo(() => {
    const m = new Map<string, Snapshot>();
    for (const s of data?.snapshots ?? []) if (!s.stale && now - s.fileUpdatedAt <= 15000) {
      const key = `${s.account.server}:${s.account.id}`; if (!m.has(key) || s.fileUpdatedAt > m.get(key)!.fileUpdatedAt) m.set(key,s);
    }
    return Array.from(m.values());
  }, [data,now]);
  const live = rows.filter(r => !r.stale).length;
  return <div className="mx-auto max-w-6xl space-y-6 pb-12">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.22em] text-emerald-400"><Activity className="h-3.5 w-3.5"/> MoneyPrinter / local desk</div><h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">MT5 Monitoring</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">A read-only view of the SNR levels on your attached charts. Watch the interaction; make the decision yourself.</p></div><div className="flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs font-medium text-emerald-300"><LockKeyhole className="h-3.5 w-3.5"/> Local · no trade execution</div></div>
    <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-slate-800 bg-[#0d141d] p-4"><div className="text-xs text-slate-500">Connection</div><div className="mt-2 flex items-center gap-2 text-sm font-semibold text-white"><Radio className={`h-4 w-4 ${data?.enabled && !error ? "text-emerald-400" : "text-amber-400"}`}/>{data?.enabled && !error ? "Local bridge available" : "Local bridge unavailable"}</div></div><div className="rounded-xl border border-slate-800 bg-[#0d141d] p-4"><div className="text-xs text-slate-500">Live symbols</div><div className="mt-2 text-lg font-semibold text-white">{live} <span className="text-xs font-normal text-slate-500">/ {rows.length} detected</span></div></div><div className="rounded-xl border border-slate-800 bg-[#0d141d] p-4"><div className="text-xs text-slate-500">Account balance</div><div className="mt-2 text-sm font-semibold text-white">{accounts.length ? accounts.map(a => <div key={`${a.account.server}:${a.account.id}`}>{accountAmount(a.account.balance, a.account.currency)} <span className="font-normal text-slate-500">••••{a.account.id.slice(-4)}</span></div>) : "—"}</div></div></div>
    {(error || !data?.enabled) && <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-sm leading-6 text-amber-100"><div className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4"/>Open the local monitor</div><p className="mt-1 text-amber-100/75">{error || "Start the local monitoring server on the same Windows computer as MT5."} The hosted website never receives this data. Open <a className="underline underline-offset-4" href="http://127.0.0.1:3210/admin/monitoring">127.0.0.1:3210/admin/monitoring</a> after starting the local server.</p></div>}
    <KeyTouchAlarm data={data} bridgeError={error} shifts={shiftData?.events ?? []}/>
    <RecentShifts data={shiftData} error={shiftError} refresh={refreshShifts}/>
    {data?.enabled && !error && <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-semibold text-white">Priority queue</h2><p className="mt-1 text-xs text-slate-500">Potential entries first · waiting next · then nearest by H4 ATR</p></div><div className="flex items-center gap-1.5 text-xs text-slate-500"><RefreshCw className="h-3 w-3"/> Updates every 2 seconds</div></div>}
    {data?.enabled && !error && rows.length === 0 && <div className="rounded-2xl border border-dashed border-slate-700 bg-[#0d141d] p-10 text-center"><Radio className="mx-auto h-6 w-6 text-slate-500"/><h3 className="mt-3 font-semibold text-white">Waiting for MT5 charts</h3><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-400">{data.message} Attach the monitoring version of the SNR EA to each chart you want to see. Check the installation guide and MT5 Experts log.</p></div>}
    <div className="grid gap-4">{rows.map(row => <ChartCard key={`${row.snapshot.account.server}:${row.snapshot.account.id}:${row.snapshot.symbol}`} row={row}/>)}</div>
    {!!data?.rejected && <p className="text-xs text-amber-400">{data.rejected} snapshot file(s) could not be read. MT5 may be writing; check Experts if this persists.</p>}
    <div className="grid gap-3 rounded-2xl border border-slate-800 bg-[#0b121a] p-5 text-xs leading-5 text-slate-400 sm:grid-cols-2"><div className="flex gap-3"><ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400"/><p><strong className="text-slate-200">Read-only by design.</strong> The bridge only reads local files. It cannot place, modify or close trades. Local Windows users and software with file access may still read these files.</p></div><div className="flex gap-3"><CircleHelp className="h-4 w-4 shrink-0 text-amber-400"/><p><strong className="text-slate-200">A reaction is not confirmation.</strong> Suggestions are illustrative and can be incomplete, stale or rejected by the broker. Confirm spread, stop/freeze limits, levels and risk in MT5.</p></div></div>
  </div>;
}
