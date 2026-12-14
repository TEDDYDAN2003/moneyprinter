"use client";
import React, { useState } from "react";
import { AlertTriangle, Check, Mail, RefreshCw } from "lucide-react";
import type { ShiftLevel, ShiftResponse, SignalShift } from "@/lib/monitoring/types";

function Levels({ label, levels }: { label: string; levels: ShiftLevel[] }) {
  return <div><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</p><p className="mt-1 text-xs leading-5 text-slate-300">{levels.length ? levels.map(l=>`${l.price} (${l.label})`).join(' · ') : 'None shown'}</p></div>;
}
function Snapshot({ title, view }: { title: string; view: SignalShift['before'] }) {
  return <div className="rounded-xl border border-slate-700/80 bg-[#0a1119] p-3"><p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">{title} <span className="ml-1 text-slate-500">· D1 {view.daily}</span></p><div className="space-y-2"><Levels label="BUY candidates" levels={view.levels.BUY}/><Levels label="SELL candidates" levels={view.levels.SELL}/></div></div>;
}
function emailText(event: SignalShift) {
  switch(event.emailStatus) {
    case 'accepted': return 'Accepted by Resend · delivery not confirmed';
    case 'not_configured': return 'Email not configured';
    case 'failed': return event.emailNote || 'Email failed';
    case 'retrying': return event.emailNote || 'Email retry pending';
    case 'sending': return 'Sending email';
    case 'suppressed': return 'Candidate-change email suppressed';
    default: return 'Email queued';
  }
}
export function RecentShifts({ data, error, refresh }: { data: ShiftResponse | null; error: string; refresh: () => void }) {
  const [busy,setBusy]=useState<string|null>(null), [actionError,setActionError]=useState('');
  const entries=data?.events ?? [], unread=entries.filter(e=>!e.readAt), read=entries.filter(e=>!!e.readAt).slice(0,20);
  async function change(e: SignalShift, action: 'read'|'retry') {
    setBusy(e.id); setActionError('');
    try {
      const res=await fetch('/api/monitoring/shifts',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','x-mp-monitor':'same-origin'},body:JSON.stringify({id:e.id,action})});
      if(!res.ok) throw new Error('Could not update this shift.');
      if(action==='read') window.dispatchEvent(new CustomEvent('mp-shift-read',{detail:e.id}));
      refresh();
    } catch {setActionError('Could not update this shift. Check the local server and storage.');}
    finally {setBusy(null);}
  }
  function card(event: SignalShift) {
    const isUnread=!event.readAt;
    return <article key={event.id} className={`rounded-2xl border p-4 sm:p-5 ${isUnread?'border-rose-500/45 bg-rose-950/20':'border-slate-800 bg-[#0d141d]'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2"><h3 className="text-base font-bold text-white">{event.symbol}</h3><span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${isUnread?'border-rose-500/50 bg-rose-500/15 text-rose-200':'border-slate-700 text-slate-400'}`}>{isUnread?'Unread shift':'Read'}</span></div><p className="mt-1 text-xs text-slate-400">{new Date(event.createdAt).toLocaleString()} · chart {event.chartId}</p></div>{isUnread && <button type="button" disabled={busy===event.id} onClick={()=>change(event,'read')} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"><Check className="h-3.5 w-3.5"/>Mark as read</button>}</div>
      <div className="mt-3 space-y-1">{event.reasons.map((r,i)=><p key={`${r.kind}-${i}`} className="text-sm font-semibold text-rose-200">{r.text}</p>)}</div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2"><Snapshot title="Before" view={event.before}/><Snapshot title="After" view={event.after}/></div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400"><Mail className="h-3.5 w-3.5"/><span>{emailText(event)}</span>{event.emailStatus==='failed' && <button type="button" disabled={busy===event.id} onClick={()=>change(event,'retry')} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-slate-300 hover:text-white"><RefreshCw className="h-3 w-3"/>Retry email</button>}</div>
      <p className="mt-2 text-[11px] leading-5 text-slate-500">Observed state changes are context, not proof of a reversal or an entry. Verify in MT5.</p>
    </article>;
  }
  return <section className="space-y-3" aria-labelledby="shifts-title"><div className="flex flex-wrap items-start justify-between gap-2"><div><h2 id="shifts-title" className="flex items-center gap-2 text-lg font-semibold text-white"><AlertTriangle className="h-4 w-4 text-rose-400"/>Recent shifts {unread.length>0 && <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-xs text-rose-200">{unread.length} unread</span>}</h2><p className="mt-1 text-xs text-slate-500">Daily storyline and confirmed BUY ↔ SELL plan changes. Unread items stay until you mark them read.</p></div></div>
    {(error || data?.storageError) && <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-200">{error || data?.storageError}</p>}
    {data && !data.emailConfigured && <p className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-5 text-amber-200">Email is not configured in the local server. Set RESEND_API_KEY and MP_SHIFT_EMAIL_TO locally, and configure RESEND_FROM_EMAIL if you use a verified domain. Restart the server; do not paste your API key into this page.</p>}
    {actionError && <p role="alert" className="text-xs text-rose-300">{actionError}</p>}
    {!error && entries.length===0 && <div className="rounded-xl border border-dashed border-slate-800 p-4 text-xs leading-5 text-slate-500">No shifts observed yet. Detection starts from a fresh baseline when the local server connects to each chart.</div>}
    {unread.map(card)}
    {read.length>0 && <details className="rounded-xl border border-slate-800 p-4"><summary className="cursor-pointer text-xs font-semibold text-slate-400">Read shift history ({read.length})</summary><div className="mt-3 space-y-3">{read.map(card)}</div></details>}
  </section>;
}
