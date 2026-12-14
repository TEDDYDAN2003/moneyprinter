"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, BellOff, CheckCircle2, Upload, Volume2, VolumeX } from "lucide-react";
import type { MonitorResponse, SignalShift } from "@/lib/monitoring/types";
import { collectKeyEvents, type PendingKeyAlarm } from "@/lib/monitoring/keyAlarms";
import { loadSound, saveSound } from "@/lib/monitoring/alarmStorage";
import { isSoundAutoArmEnabled, setSoundAutoArmEnabled, tryPrimeAudio } from "@/lib/monitoring/soundAutoArm";

const PENDING = "mp-local-key-alarm-pending-v1";
const ACKED = "mp-local-key-alarm-acked-v1";
const MIXKIT_URL = "https://mixkit.co/free-sound-effects/notification/";
function readArray(key: string): unknown[] { try { const v=JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } }
type ShiftAlarm = { kind: 'shift'; id: string; shiftId: string; symbol: string; utc: number; reasons: string[] };
type AlarmItem = PendingKeyAlarm | ShiftAlarm;
function isShift(x: AlarmItem): x is ShiftAlarm { return 'kind' in x && x.kind === 'shift'; }
function isPending(x: any): x is AlarmItem {
  if (!x || typeof x.id !== 'string' || typeof x.symbol !== 'string' || typeof x.utc !== 'number') return false;
  if (x.kind === 'shift') return typeof x.shiftId === 'string' && Array.isArray(x.reasons) && x.reasons.every((r: unknown) => typeof r === 'string');
  return typeof x.touched === 'number' && typeof x.outer === 'number' && (x.direction === 'BUY' || x.direction === 'SELL') && typeof x.label === 'string' && typeof x.members === 'string';
}
function fmt(n: number) { return Number.isFinite(n) ? String(n) : "—"; }

export function KeyTouchAlarm({ data, bridgeError, shifts }: { data: MonitorResponse | null; bridgeError: string; shifts: SignalShift[] }) {
  const [pending, setPending] = useState<AlarmItem[]>([]);
  const pendingRef = useRef<AlarmItem[]>([]);
  const [sound, setSound] = useState<File | null>(null);
  const [audioReady, setAudioReady] = useState(false);
  const [problem, setProblem] = useState("");
  const [storageProblem, setStorageProblem] = useState("");
  const [loaded, setLoaded] = useState(false);
  const startedAt = useRef(0);
  const known = useRef(new Set<string>());
  const acked = useRef<string[]>([]);
  const audio = useRef<HTMLAudioElement | null>(null);
  const audioReadyRef = useRef(false);
  const stopButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const supports = data?.snapshots.some(s => !s.stale && s.keyTouchVersion === 1) ?? false;
  const anyLive = data?.snapshots.some(s => !s.stale) ?? false;

  const replacePending = useCallback((events: AlarmItem[]) => {
    pendingRef.current=events; setPending(events);
    try { localStorage.setItem(PENDING,JSON.stringify(events)); setStorageProblem(""); }
    catch { setStorageProblem("Could not save the pending alarms locally; do not close or reload this tab until they are acknowledged."); }
  },[]);
  useEffect(() => {
    startedAt.current=Date.now();
    acked.current=readArray(ACKED).filter((x): x is string => typeof x === "string").slice(-1000);
    const restored=readArray(PENDING).filter(isPending);
    known.current=new Set([...acked.current,...restored.map(e=>e.id)]);
    pendingRef.current=restored; setPending(restored); setLoaded(true);
    let mounted=true;
    loadSound().then(file => { if(mounted && file) setSound(file); }).catch(() => { if(mounted) setProblem("Could not load the saved alarm sound. Import it again."); });
    return () => { mounted=false; };
  },[]);
  useEffect(() => {
    if(!sound) return;
    let active=true;
    const url=URL.createObjectURL(sound), element=new Audio(url);
    element.loop=true; element.preload="auto"; element.volume=0.85; audio.current=element;
    audioReadyRef.current=false; setAudioReady(false);
    const armIfAllowed=async () => {
      if(!active || audioReadyRef.current || audio.current!==element) return;
      const ok=await tryPrimeAudio(element, () => pendingRef.current.length>0);
      if(active && ok && audio.current===element) { audioReadyRef.current=true; setAudioReady(true); setProblem(""); }
    };
    const onGesture=() => { void armIfAllowed(); };
    if(isSoundAutoArmEnabled()) {
      void armIfAllowed().then(() => {
        if(active && !audioReadyRef.current) {
          document.addEventListener("pointerdown", onGesture, { once: true, capture: true });
          document.addEventListener("keydown", onGesture, { once: true, capture: true });
        }
      });
    }
    return () => {
      active=false;
      document.removeEventListener("pointerdown", onGesture, true);
      document.removeEventListener("keydown", onGesture, true);
      element.pause(); element.removeAttribute("src"); element.load(); URL.revokeObjectURL(url);
      if(audio.current===element) audio.current=null;
    };
  },[sound]);
  useEffect(() => {
    if(!loaded || !data?.enabled || bridgeError) return;
    const fresh=collectKeyEvents(data.snapshots,startedAt.current,known.current);
    if(fresh.length) replacePending([...pendingRef.current,...fresh]);
  },[data,bridgeError,loaded,replacePending]);
  useEffect(() => {
    if(!loaded) return;
    const fresh: ShiftAlarm[]=[];
    for(const shift of shifts) {
      const id=`shift:${shift.id}`;
      if(known.current.has(id)) continue;
      known.current.add(id);
      if(!shift.readAt) fresh.push({kind:'shift',id,shiftId:shift.id,symbol:shift.symbol,utc:Math.floor(shift.createdAt/1000),reasons:shift.reasons.map(r=>r.text)});
    }
    if(fresh.length) replacePending([...pendingRef.current,...fresh]);
  },[shifts,loaded,replacePending]);
  useEffect(() => {
    const onRead=(event: Event) => {
      const id=(event as CustomEvent<string>).detail;
      if(!pendingRef.current.some(e=>isShift(e) && e.shiftId===id)) return;
      const alarmId=`shift:${id}`;
      acked.current=Array.from(new Set([...acked.current,alarmId])).slice(-1000);
      try { localStorage.setItem(ACKED,JSON.stringify(acked.current)); }
      catch { setStorageProblem('Could not save the alarm acknowledgement locally.'); }
      replacePending(pendingRef.current.filter(e=>!(isShift(e) && e.shiftId===id)));
    };
    window.addEventListener('mp-shift-read',onRead);
    return () => window.removeEventListener('mp-shift-read',onRead);
  },[replacePending]);
  useEffect(() => {
    const el=audio.current; if(!el || !audioReadyRef.current) return;
    if(pending.length) {
      el.volume=0.85;
      el.play().catch(() => { setProblem("Sound was blocked by your browser. Click Enable sound again; the alert remains open."); audioReadyRef.current=false; setAudioReady(false); });
    } else { el.pause(); el.currentTime=0; }
  },[pending]);
  useEffect(() => {
    if(!pending.length) return;
    stopButton.current?.focus();
    const onKey=(event: KeyboardEvent) => {
      if(event.key!=="Tab" || !dialog.current) return;
      const items=Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled])'));
      if(!items.length) return;
      const first=items[0],last=items[items.length-1];
      if(event.shiftKey && document.activeElement===first) { event.preventDefault(); last.focus(); }
      else if(!event.shiftKey && document.activeElement===last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown",onKey); return () => document.removeEventListener("keydown",onKey);
  },[pending.length>0]);
  async function importSound(event: React.ChangeEvent<HTMLInputElement>) {
    const file=event.target.files?.[0]; event.target.value="";
    if(!file) return;
    if(file.size>12*1024*1024 || !/\.(wav|mp3|ogg|m4a)$/i.test(file.name)) { setProblem("Choose a WAV, MP3, OGG or M4A sound file under 12 MB."); return; }
    try { await saveSound(file); setSound(file); setProblem(""); }
    catch { setProblem("Could not store the sound in this browser. Check site storage permissions."); }
  }
  function enableSound() {
    const el=audio.current; if(!el) { setProblem("Import the chosen Mixkit sound first."); return; }
    setProblem("");
    void tryPrimeAudio(el, () => pendingRef.current.length>0).then((ok) => {
      if(ok) { setSoundAutoArmEnabled(true); audioReadyRef.current=true; setAudioReady(true); }
      else { audioReadyRef.current=false; setAudioReady(false); setProblem("Browser blocked playback. Check this site's sound permission and try again."); }
    });
  }
  function stopAlarms() {
    const el=audio.current; if(el) { el.pause(); el.currentTime=0; }
    const realIds=pendingRef.current.filter(e=>!e.id.startsWith("test-alarm-")).map(e=>e.id);
    let saved=true;
    if(realIds.length) {
      acked.current=Array.from(new Set([...acked.current,...realIds])).slice(-1000);
      try { localStorage.setItem(ACKED,JSON.stringify(acked.current)); } catch { saved=false; }
    }
    replacePending([]);
    if(!saved) setStorageProblem("Could not save acknowledgements locally; an alarm may reappear after a reload.");
  }
  function triggerTestAlarm() {
    const nowSec=Math.floor(Date.now()/1000);
    const id=`test-alarm-${Date.now()}`;
    known.current.add(id);
    const testEvent: PendingKeyAlarm = {
      id,
      utc: nowSec,
      serverTime: nowSec,
      direction: "BUY",
      touched: 2650.0,
      outer: 2650.5,
      label: "Test alarm (manual check)",
      members: "Simulated key-level touch · 2650.5",
      symbol: "TEST · XAUUSD",
      chartId: "test-chart",
      server: "local-test",
      stale: false,
    };
    replacePending([...pendingRef.current, testEvent]);
  }
  const waitingFor=bridgeError ? "Bridge disconnected" : !data?.enabled ? "Local bridge unavailable" : !anyLive ? "Waiting for a fresh MT5 chart" : !supports ? "Install the key-alarm EA to enable touch events" : audioReady ? "Armed · listening for first key touches" : "Sound not enabled";
  return <>
    <section className="rounded-2xl border border-slate-800 bg-[#0d141d] p-4 sm:p-5" aria-labelledby="key-alarm-title">
      <div className="flex flex-wrap items-start justify-between gap-4"><div><div className="flex items-center gap-2"><BellRing className="h-4 w-4 text-amber-400"/><h2 id="key-alarm-title" className="text-sm font-semibold text-white">Monitoring alarms</h2><span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${audioReady && supports && !bridgeError ? "border-emerald-500/30 text-emerald-300" : "border-amber-500/30 text-amber-300"}`}>{waitingFor}</span></div><p className="mt-2 max-w-3xl text-xs leading-5 text-slate-400">First touches of displayed BUY/SELL key candidates and major signal shifts sound here. Touches alert once per grouped zone and chart until invalidated; plan-only levels are excluded. The alarm repeats until you stop it.</p></div><div className="flex flex-wrap items-center gap-2"><label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200 hover:border-slate-500"><Upload className="h-3.5 w-3.5"/>{sound ? "Change sound" : "Import chosen sound"}<input type="file" accept="audio/wav,audio/mpeg,audio/ogg,audio/mp4,.wav,.mp3,.ogg,.m4a" className="sr-only" onChange={importSound}/></label><button type="button" onClick={enableSound} disabled={!sound} className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"><Volume2 className="h-3.5 w-3.5"/>{audioReady ? "Sound enabled" : "Enable sound"}</button><button type="button" onClick={triggerTestAlarm} className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"><BellRing className="h-3.5 w-3.5"/>Test alarm</button></div></div>
      <p className="mt-3 text-[11px] leading-5 text-slate-500">{sound ? <>Local sound: <span className="text-slate-300">{sound.name || "Imported audio"}</span>. </> : <>Download <strong className="text-slate-300">Urgent simple tone loop</strong> from <a href={MIXKIT_URL} target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline">Mixkit</a>, then import the downloaded file here. It stays in this browser. </>}Leave this tab, the local server and MT5 open. Browser audio permission and a fresh chart are required.</p>
      {(problem || storageProblem) && <p role="alert" className="mt-2 text-xs leading-5 text-amber-300">{problem} {storageProblem}</p>}
    </section>
    {pending.length>0 && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" role="presentation"><div ref={dialog} role="alertdialog" aria-modal="true" aria-labelledby="key-touch-title" aria-describedby="key-touch-description" className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-amber-400/40 bg-[#101923] p-5 shadow-2xl sm:p-6"><div className="flex items-center gap-3"><span className="rounded-xl bg-amber-500/15 p-2.5 text-amber-300"><BellRing className="h-5 w-5"/></span><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-amber-400">Monitoring alert</p><h2 id="key-touch-title" className="mt-1 text-xl font-bold text-white">Time to monitor manually</h2></div></div><p id="key-touch-description" className="mt-3 text-sm leading-6 text-slate-400">A key-level touch or major signal shift was observed. Review the details yourself; this is not a confirmed entry. The alarm stays open until you stop it.</p>
      <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">{pending.map(e=><div key={e.id} className="rounded-xl border border-slate-700 bg-slate-900/70 p-3"><div className="flex flex-wrap justify-between gap-2"><strong className="text-sm text-white">{e.symbol} · {isShift(e) ? 'SIGNAL SHIFT' : e.direction}</strong><span className="text-xs text-slate-400">{new Date(e.utc*1000).toLocaleString()} {!isShift(e) && e.stale ? "· chart stale" : ""}</span></div>{isShift(e) ? <p className="mt-1 text-xs text-rose-300">{e.reasons.join(' · ')} · review Recent shifts below</p> : <><p className="mt-1 font-mono text-xs text-slate-300">Touched {fmt(e.touched)} · controlling level {fmt(e.outer)}</p><p className="mt-1 text-xs text-slate-400">{e.label} · {e.members}</p></>}</div>)}</div>
      {!audioReady && <div className="mt-4 flex items-center gap-2 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-5 text-amber-200"><VolumeX className="h-4 w-4 shrink-0"/>Sound is not enabled{sound ? ". Enable it to hear this alarm." : "; import the sound first on the page."}</div>}
      {(problem || storageProblem || bridgeError) && <p className="mt-3 text-xs leading-5 text-amber-300">{problem} {storageProblem} {bridgeError && "The bridge is disconnected; displayed events may no longer be current."}</p>}
      <div className="mt-5 flex flex-wrap gap-2">{!sound && <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-600 px-4 py-2.5 text-xs font-semibold text-slate-200"><Upload className="h-4 w-4"/>Import sound<input type="file" accept="audio/wav,audio/mpeg,audio/ogg,audio/mp4,.wav,.mp3,.ogg,.m4a" className="sr-only" onChange={importSound}/></label>}{!audioReady && sound && <button type="button" onClick={enableSound} className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 px-4 py-2.5 text-xs font-semibold text-emerald-300"><Volume2 className="h-4 w-4"/>Enable sound</button>}<button ref={stopButton} type="button" onClick={stopAlarms} className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300"><BellOff className="h-4 w-4"/>Stop alarm &amp; acknowledge {pending.length>1?`all ${pending.length}`:""}</button></div><p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500"><CheckCircle2 className="h-3.5 w-3.5"/>No trade is placed or modified.</p>
    </div></div>}
  </>;
}
