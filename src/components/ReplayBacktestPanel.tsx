"use client";
import React,{useEffect,useRef,useState} from "react";
import { formatStrategyLabel } from "@/lib/strategies";

type Replay={id:string;source:string;replaySymbol:string;cursor:number;bid:number;playing:boolean;snrEnabled:boolean;sequence:number;stream:string;streamOk:boolean;accountCurrency:string};
type Order={id:string;side:'BUY'|'SELL';type:'MARKET'|'LIMIT'|'STOP';volume:number;status:string;entry:number|null;price:number;sl:number|null;tp:number|null;exit?:number;pnl?:number;reason?:string};
type Session={asset:string;strategy:string;timeframe?:string;sessionName?:string;stream:string;sequence:number;time:number;bid:number;balance:number;equity:number;floating:number;config:{spread:number;symbol:string};orders:Order[]};
type View={replays:Replay[];session:Session|null;error:string;chartErrors?:{chartId:string;seq:number;message:string}[]};
const defaults={XAUUSD:.3,US30:2,USTEC100:2};
const field="w-full rounded-lg border border-slate-700 bg-[#080d14] px-2 py-2 text-xs text-white";
const button="rounded-lg border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-100 hover:border-cyan-400 disabled:cursor-not-allowed disabled:opacity-40";
const money=(n:number)=>Number.isFinite(n)?n.toFixed(2):"—";
type Props={mode:'setup'|'active';strategyId:string;timeframe?:string;sessionName?:string;onStarted?:()=>void};
export function ReplayBacktestPanel({mode,strategyId,timeframe='',sessionName='',onStarted}:Props) {
 const [view,setView]=useState<View|null>(null),[issue,setIssue]=useState(''),[busy,setBusy]=useState(false);
 const [replayId,setReplayId]=useState(''),[asset,setAsset]=useState<keyof typeof defaults>('XAUUSD'),[balance,setBalance]=useState('1000'),[spread,setSpread]=useState('0.3');
 const [side,setSide]=useState<'BUY'|'SELL'>('BUY'),[type,setType]=useState<'MARKET'|'LIMIT'|'STOP'>('MARKET'),[volume,setVolume]=useState('0.01');
 const [price,setPrice]=useState(''),[sl,setSl]=useState(''),[tp,setTp]=useState('');
 const [editingOrderId,setEditingOrderId]=useState<string|null>(null),[editSl,setEditSl]=useState(''),[editTp,setEditTp]=useState('');
 const working=useRef(false),getting=useRef(false),generation=useRef(0);
 async function get() {
  if(working.current || getting.current)return;
  getting.current=true;const request=++generation.current;
  try {const r=await fetch('/api/local-backtest',{cache:'no-store',headers:{'x-mp-monitor':'same-origin'}});if(!r.ok)throw new Error('Open the local monitor on 127.0.0.1:3210 to use replay.');
   const x:View=await r.json();if(!working.current && request===generation.current){setView(x);setIssue('');}
  }catch(e){if(!working.current && request===generation.current)setIssue(e instanceof Error?e.message:'Replay connection failed');}finally{getting.current=false;}
 }
 useEffect(()=>{get();const t=setInterval(get,1500);return()=>clearInterval(t)},[]);
 async function send(data:Record<string,unknown>) {
  if(working.current)return;generation.current++;working.current=true;setBusy(true);setIssue('');
  try {const r=await fetch('/api/local-backtest',{method:'POST',cache:'no-store',headers:{'content-type':'application/json','x-mp-monitor':'same-origin'},body:JSON.stringify(data)});
   const x=await r.json();if(!r.ok)throw new Error(x.error||'Simulation request failed');setView(x);if(data.action==='start')onStarted?.();
  }catch(e){setIssue(e instanceof Error?e.message:'Simulation request failed');}finally{working.current=false;setBusy(false);}
 }
 const session=view?.session, replay=session?view?.replays.find(x=>x.stream===session.stream):view?.replays.find(x=>x.id===replayId);
 const canTrade=!!session && !!replay && !replay.playing && replay.streamOk && replay.cursor===session.time && replay.sequence===session.sequence && !view?.error && !busy;
 const optional=(s:string)=>s.trim()===''?null:Number(s);
 return <section className="space-y-3 rounded-2xl border border-cyan-600/35 bg-[#07131a] p-4" aria-label="MT5 replay simulation">
  <div><h3 className="text-sm font-bold text-cyan-200">MT5 replay simulation <span className="text-[10px] text-amber-300">EXPERIMENTAL</span></h3>
  <p className="mt-1 text-xs text-slate-400">Simulated orders only; no real MT5 trades. Pause replay to submit or close orders. M1 fills are conservative estimates, not historical ticks.</p></div>
  {(issue||view?.error) && <p role="alert" className="rounded-lg border border-amber-700/60 p-2 text-xs text-amber-200">{issue||view?.error}</p>}
  {view?.chartErrors?.map(e=><p key={e.chartId} role="alert" className="rounded-lg border border-amber-700/60 p-2 text-xs text-amber-200">Chart {e.chartId}, command {e.seq}: {e.message}</p>)}
  {!view ? <p className="text-xs text-slate-400">{issue ? "Replay status is unavailable." : "Checking replay status…"}</p> : mode==='active' && !session ? <p className="text-xs text-slate-400">No simulation is running. Select <strong>New Backtest</strong> to choose a replay chart and start one.</p> : mode==='setup' && session ? <p className="text-xs text-amber-300">A simulation is already running. Close this window to manage it on the Backtesting page, or end it there before starting another.</p> : !session ? <div className="space-y-3">
    <label className="block text-xs text-slate-300">Active replay chart<select className={field} value={replayId} onChange={e=>{const id=e.target.value;setReplayId(id);const chosen=view?.replays.find(x=>x.id===id);const name=chosen?.source.toUpperCase()||'';const inferred=name.startsWith('XAUUSD')?'XAUUSD':name.startsWith('US30')?'US30':/^(USTEC100|USTEC|NAS100|US100)/.test(name)?'USTEC100':null;if(inferred){setAsset(inferred);setSpread(String(defaults[inferred]));}}}><option value="">Select a paused replay chart</option>{view?.replays.map(r=><option key={r.id} value={r.id}>{r.source} · {r.replaySymbol} · {r.playing?'playing':'paused'}</option>)}</select></label>
    {replay && replay.accountCurrency!=='USD' && <p className="text-xs text-amber-300">The source account currency must be USD to use its tick value without an exchange-rate guess.</p>}
    {replay && !replay.snrEnabled && <p className="text-xs text-amber-300">Replay SNR is off on this chart. Enable it in the controller to see signal overlays.</p>}
    {!view?.replays.length && <p className="text-xs text-slate-400">No active replay detected. Attach the updated replay controller and keep the local monitor running.</p>}
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      <label className="text-xs text-slate-300">Asset<select className={field} value={asset} onChange={e=>{const v=e.target.value as keyof typeof defaults;setAsset(v);setSpread(String(defaults[v]));}}>{Object.keys(defaults).map(x=><option key={x}>{x}</option>)}</select></label>
      <label className="text-xs text-slate-300">Starting balance (USD)<input className={field} type="number" min="0.01" step="any" value={balance} onChange={e=>setBalance(e.target.value)}/></label>
      <label className="text-xs text-slate-300">Fixed spread (price units)<input className={field} type="number" min="0" step="any" value={spread} onChange={e=>setSpread(e.target.value)}/></label>
    </div>
    <p className="text-xs text-slate-400">Spread is an editable estimate, not historical broker spread. Strategy: {formatStrategyLabel(strategyId)}. USD tick specifications are required.</p>
    <button type="button" className={button} disabled={busy||!replay||replay.playing||!replay.streamOk||replay.accountCurrency!=='USD'||!strategyId} onClick={()=>send({action:'start',replayId,asset,strategy:strategyId,timeframe,sessionName,balance:Number(balance),spread:Number(spread)})}>Start simulated account</button>
  </div> : <div className="space-y-3">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[['Balance',money(session.balance)],['Equity',money(session.equity)],['Floating',money(session.floating)],['Bid',String(session.bid)]].map(([k,v])=><div key={k} className="rounded-lg bg-slate-900 p-2"><div className="text-[10px] text-slate-400">{k}</div><div className="font-mono text-sm text-white">{v}</div></div>)}</div>
    <p className="text-xs text-slate-300">Strategy: {formatStrategyLabel(session.strategy)}{session.timeframe ? ` · ${session.timeframe}` : ''}{session.sessionName ? ` · ${session.sessionName}` : ''}</p>
    <p className="text-xs text-slate-400">{session.asset} · {session.config.symbol} · {replay?(replay.playing?'PLAYING':'PAUSED'):'OFFLINE'} · cursor {new Date(session.time*1000).toISOString().slice(0,16).replace('T',' ')} broker time · spread {session.config.spread}</p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <label className="text-xs text-slate-300">Side<select className={field} value={side} onChange={e=>setSide(e.target.value as typeof side)}><option>BUY</option><option>SELL</option></select></label>
      <label className="text-xs text-slate-300">Order type<select className={field} value={type} onChange={e=>setType(e.target.value as typeof type)}><option>MARKET</option><option>LIMIT</option><option>STOP</option></select></label>
      <label className="text-xs text-slate-300">Volume (lots)<input className={field} type="number" min="0" step="any" value={volume} onChange={e=>setVolume(e.target.value)}/></label>
      {type!=='MARKET' && <label className="text-xs text-slate-300">Pending price<input className={field} type="number" step="any" value={price} onChange={e=>setPrice(e.target.value)}/></label>}
      <label className="text-xs text-slate-300">Stop-loss (optional)<input className={field} type="number" step="any" value={sl} onChange={e=>setSl(e.target.value)}/></label>
      <label className="text-xs text-slate-300">Take-profit (optional)<input className={field} type="number" step="any" value={tp} onChange={e=>setTp(e.target.value)}/></label>
    </div>
    <button type="button" className={button} disabled={!canTrade} onClick={()=>send({action:'place',expectedCursor:session.time,expectedSequence:session.sequence,order:{side,type,volume:Number(volume),price:type==='MARKET'?undefined:Number(price),sl:optional(sl),tp:optional(tp)}})}>Place simulated {side} {type}</button>
    <div className="space-y-2">{session.orders.slice().reverse().map(o=><div key={o.id} className="space-y-2 rounded-lg border border-slate-700 p-2 text-xs text-slate-300"><div className="flex flex-wrap items-center justify-between gap-2"><span>{o.side} {o.type} · {o.volume} lots · {o.status} · {o.entry===null?`pending ${o.price}`:`entry ${o.entry}`}{o.sl!==null?` · SL ${o.sl}`:''}{o.tp!==null?` · TP ${o.tp}`:''} {o.pnl!==undefined?`· P/L ${money(o.pnl)}`:''} {o.reason?`· ${o.reason}`:''}</span>{['OPEN','PENDING'].includes(o.status) && <div className="flex items-center gap-1.5"><button type="button" className={button} disabled={!canTrade} onClick={()=>{setEditingOrderId(editingOrderId===o.id?null:o.id);setEditSl(o.sl!==null?String(o.sl):'');setEditTp(o.tp!==null?String(o.tp):'');}}>{editingOrderId===o.id?'Cancel edit':'Edit SL/TP'}</button><button type="button" className={button} disabled={!canTrade} onClick={()=>send({action:o.status==='OPEN'?'close':'cancel',id:o.id,expectedCursor:session.time,expectedSequence:session.sequence})}>{o.status==='OPEN'?'Close':'Cancel'}</button></div>}</div>{editingOrderId===o.id && ['OPEN','PENDING'].includes(o.status) && <div className="flex flex-wrap items-end gap-2 border-t border-slate-800 pt-2"><label className="text-[11px] text-slate-400">New SL<input className={field} type="number" step="any" value={editSl} onChange={e=>setEditSl(e.target.value)}/></label><label className="text-[11px] text-slate-400">New TP<input className={field} type="number" step="any" value={editTp} onChange={e=>setEditTp(e.target.value)}/></label><button type="button" className={button} disabled={!canTrade} onClick={()=>{void send({action:'modify',id:o.id,sl:optional(editSl),tp:optional(editTp),expectedCursor:session.time,expectedSequence:session.sequence}).then(()=>setEditingOrderId(null));}}>Save SL/TP</button></div>}</div>)}</div>
    <p className="text-xs text-amber-300">No commission, swap, margin, leverage or stop-out modelling yet. Results are not broker-realistic. Ending archives locally; it does not create journal records.</p>
    <button type="button" className={button} disabled={busy} onClick={()=>{if(window.confirm('End and archive this simulated session locally?'))send({action:'end'});}}>End &amp; archive session</button>
  </div>}
 </section>;
}
