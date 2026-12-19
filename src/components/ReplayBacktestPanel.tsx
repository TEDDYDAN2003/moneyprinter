"use client";
import React,{useEffect,useRef,useState} from "react";
import { formatStrategyLabel } from "@/lib/strategies";

type Replay={id:string;source:string;replaySymbol:string;cursor:number;bid:number;playing:boolean;snrEnabled:boolean;sequence:number;stream:string;streamOk:boolean;accountCurrency:string};
type Order={id:string;side:'BUY'|'SELL';type:'MARKET'|'LIMIT'|'STOP';volume:number;status:string;entry:number|null;price:number;sl:number|null;tp:number|null;exit?:number;pnl?:number;reason?:string;createdAt:number;openedAt?:number;closedAt?:number;cancelledAt?:number;externalId?:string};
type Session={id:string;asset:string;strategy:string;timeframe?:string;sessionName?:string;stream:string;sequence:number;time:number;bid:number;balance:number;equity:number;floating:number;config:{spread:number;symbol:string;tickSize:number;tickValue:number};orders:Order[];finishedAt?:number;closeQuoteSource?:string};
type View={replays:Replay[];session:Session|null;error:string;chartErrors?:{chartId:string;seq:number;message:string}[];archivedSessions?:Session[]};
const defaults={XAUUSD:.3,US30:2,USTEC100:2};
const field="w-full rounded-lg border border-slate-700 bg-[#080d14] px-2 py-2 text-xs text-white";
const button="rounded-lg border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-100 hover:border-cyan-400 disabled:cursor-not-allowed disabled:opacity-40";
const money=(n:number)=>Number.isFinite(n)?n.toFixed(2):"—";
const replayTime=(n?:number)=>n?new Date(n*1000).toISOString().slice(0,16).replace('T',' '):'—';
function pnl(o:Order,s:Session) {
 if(o.pnl!==undefined)return money(o.pnl);
 if(o.status!=='OPEN'||o.entry===null||!s.config.tickSize)return '—';
 const exit=o.side==='BUY'?s.bid:s.bid+s.config.spread;
 return money((exit-o.entry)*(o.side==='BUY'?1:-1)/s.config.tickSize*s.config.tickValue*o.volume);
}
type Props={mode:'setup'|'active';strategyId:string;timeframe?:string;sessionName?:string;onStarted?:()=>void};
export function ReplayBacktestPanel({mode,strategyId,timeframe='',sessionName='',onStarted}:Props) {
 const [view,setView]=useState<View|null>(null),[issue,setIssue]=useState(''),[busy,setBusy]=useState(false),[confirmEnd,setConfirmEnd]=useState(false);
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
 async function send(data:Record<string,unknown>):Promise<boolean> {
  if(working.current)return false;generation.current++;working.current=true;setBusy(true);setIssue('');
  try {const r=await fetch('/api/local-backtest',{method:'POST',cache:'no-store',headers:{'content-type':'application/json','x-mp-monitor':'same-origin'},body:JSON.stringify(data)});
   const x=await r.json();if(!r.ok)throw new Error(x.error||'Simulation request failed');setView(x);if(data.action==='start')onStarted?.();if(data.action==='configure')onStarted?.();return true;
  }catch(e){setIssue(e instanceof Error?e.message:'Simulation request failed');return false;}finally{working.current=false;setBusy(false);}
 }
 const session=view?.session, replay=session?view?.replays.find(x=>x.stream===session.stream):view?.replays.find(x=>x.id===replayId);
 const canTrade=!!session && !!replay && !replay.playing && replay.streamOk && replay.cursor===session.time && replay.sequence===session.sequence && !view?.error && !busy;
 const optional=(s:string)=>s.trim()===''?null:Number(s);
 function tradeRows(s:Session,editable:boolean) {
  return <div className="overflow-x-auto rounded-lg border border-slate-700"><table className="w-full min-w-[900px] text-left text-xs text-slate-300">
   <thead className="bg-slate-900 text-[10px] uppercase text-slate-400"><tr>{['Symbol / side','Lots','Opened (replay time)','Entry → exit','SL / TP','Status','P/L','Actions'].map(h=><th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
   <tbody>{s.orders.slice().reverse().map(o=><React.Fragment key={o.id}>
    <tr className="border-t border-slate-800"><td className="p-2">{s.config.symbol} · {o.side}<div className="text-[10px] text-slate-500">{o.type}{o.externalId?' · chart':' · browser'}</div></td>
    <td className="p-2">{o.volume}</td><td className="p-2">{replayTime(o.openedAt||o.createdAt)}</td><td className="p-2">{o.entry??o.price} → {o.exit??'—'}</td>
    <td className="p-2">{o.sl??'—'} / {o.tp??'—'}</td><td className="p-2">{o.status}{o.reason?` · ${o.reason}`:''}<div className="text-[10px] text-slate-500">{o.closedAt?`Closed ${replayTime(o.closedAt)}`:''}</div></td>
    <td className="p-2 tabular-nums">{pnl(o,s)}</td><td className="p-2">{editable && ['OPEN','PENDING'].includes(o.status) && <div className="flex gap-1"><button type="button" className={button} disabled={!canTrade} onClick={()=>{setEditingOrderId(editingOrderId===o.id?null:o.id);setEditSl(o.sl!==null?String(o.sl):'');setEditTp(o.tp!==null?String(o.tp):'');}}>{editingOrderId===o.id?'Cancel edit':'Edit SL/TP'}</button><button type="button" className={button} disabled={!canTrade} onClick={()=>send({action:o.status==='OPEN'?'close':'cancel',id:o.id,expectedCursor:s.time,expectedSequence:s.sequence})}>{o.status==='OPEN'?'Close':'Cancel'}</button></div>}</td></tr>
    {editable && editingOrderId===o.id && ['OPEN','PENDING'].includes(o.status) && <tr><td colSpan={8} className="p-2"><div className="flex flex-wrap items-end gap-2"><label className="text-[11px] text-slate-400">New SL<input className={field} type="number" step="any" value={editSl} onChange={e=>setEditSl(e.target.value)}/></label><label className="text-[11px] text-slate-400">New TP<input className={field} type="number" step="any" value={editTp} onChange={e=>setEditTp(e.target.value)}/></label><button type="button" className={button} disabled={!canTrade} onClick={()=>{void send({action:'modify',id:o.id,sl:optional(editSl),tp:optional(editTp),expectedCursor:s.time,expectedSequence:s.sequence}).then(ok=>{if(ok)setEditingOrderId(null);});}}>Save SL/TP</button></div></td></tr>}
   </React.Fragment>)}</tbody></table>{!s.orders.length && <p className="p-3 text-xs text-slate-500">No simulated trades yet. Create a long or short drawing on the paused replay chart.</p>}</div>;
 }
 return <section className="space-y-3 rounded-2xl border border-cyan-600/35 bg-[#07131a] p-4" aria-label="MT5 replay simulation">
  <div><h3 className="text-sm font-bold text-cyan-200">MT5 replay simulation <span className="text-[10px] text-amber-300">EXPERIMENTAL</span></h3><p className="mt-1 text-xs text-slate-400">Simulated orders only; no real MT5 trades. Pause replay to submit or close orders. M1 fills are estimates, not historical ticks.</p></div>
  {(issue||view?.error) && <p role="alert" className="rounded-lg border border-amber-700/60 p-2 text-xs text-amber-200">{issue||view?.error}</p>}
  {view?.chartErrors?.map(e=><p key={e.chartId} role="alert" className="rounded-lg border border-amber-700/60 p-2 text-xs text-amber-200">Chart {e.chartId}, command {e.seq}: {e.message}</p>)}
  {!view ? <p className="text-xs text-slate-400">{issue?'Replay status is unavailable.':'Checking replay status…'}</p> : mode==='active' && !session ? <p className="text-xs text-slate-400">No simulation is running. Select <strong>New Backtest</strong> or create a drawing on a paused replay chart.</p> : mode==='setup' && session ? <div className="space-y-2"><p className="text-xs text-amber-300">A simulation is already running. Apply the selected strategy, timeframe and session to it, or close this window to manage and end it.</p><button type="button" className={button} disabled={busy||!strategyId} onClick={()=>send({action:'configure',strategy:strategyId,timeframe,sessionName})}>Use current simulation with these details</button></div> : !session ? <div className="space-y-3">
   <label className="block text-xs text-slate-300">Active replay chart<select className={field} value={replayId} onChange={e=>{const id=e.target.value;setReplayId(id);const name=view?.replays.find(x=>x.id===id)?.source.toUpperCase()||'';const inferred=name.startsWith('XAUUSD')?'XAUUSD':name.startsWith('US30')?'US30':/^(USTEC100|USTEC|NAS100|US100)/.test(name)?'USTEC100':null;if(inferred){setAsset(inferred);setSpread(String(defaults[inferred]));}}}><option value="">Select a paused replay chart</option>{view?.replays.map(r=><option key={r.id} value={r.id}>{r.source} · {r.replaySymbol} · {r.playing?'playing':'paused'}</option>)}</select></label>
   {replay && replay.accountCurrency!=='USD' && <p className="text-xs text-amber-300">The source account currency must be USD.</p>}{!view?.replays.length && <p className="text-xs text-slate-400">No active replay detected. Attach the replay controller and keep the local monitor running.</p>}
   <div className="grid grid-cols-1 gap-2 sm:grid-cols-3"><label className="text-xs text-slate-300">Asset<select className={field} value={asset} onChange={e=>{const v=e.target.value as keyof typeof defaults;setAsset(v);setSpread(String(defaults[v]));}}>{Object.keys(defaults).map(x=><option key={x}>{x}</option>)}</select></label><label className="text-xs text-slate-300">Starting balance (USD)<input className={field} type="number" min="0.01" step="any" value={balance} onChange={e=>setBalance(e.target.value)}/></label><label className="text-xs text-slate-300">Fixed spread (price units)<input className={field} type="number" min="0" step="any" value={spread} onChange={e=>setSpread(e.target.value)}/></label></div>
   <p className="text-xs text-slate-400">Spread is an estimate. Strategy: {formatStrategyLabel(strategyId)}. USD tick specifications are required.</p><button type="button" className={button} disabled={busy||!replay||replay.playing||!replay.streamOk||replay.accountCurrency!=='USD'||!strategyId} onClick={()=>send({action:'start',replayId,asset,strategy:strategyId,timeframe,sessionName,balance:Number(balance),spread:Number(spread)})}>Start simulated account</button>
  </div> : <div className="space-y-3">
   <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[['Balance',money(session.balance)],['Equity',money(session.equity)],['Floating',money(session.floating)],['Bid',String(session.bid)]].map(([k,v])=><div key={k} className="rounded-lg bg-slate-900 p-2"><div className="text-[10px] text-slate-400">{k}</div><div className="font-mono text-sm text-white">{v}</div></div>)}</div>
   <p className="text-xs text-slate-300">Strategy: {formatStrategyLabel(session.strategy)}{session.timeframe?` · ${session.timeframe}`:''}{session.sessionName?` · ${session.sessionName}`:''}</p>
   <p className="text-xs text-slate-400">{session.asset} · {session.config.symbol} · {replay?(replay.playing?'PLAYING':'PAUSED'):'OFFLINE'} · cursor {replayTime(session.time)} broker time · spread {session.config.spread}</p>
   <h4 className="text-xs font-semibold text-cyan-200">Running and closed simulated trades</h4><p className="text-xs text-slate-400">A drawing opens at its middle line. If the current executable quote is not at that line, it stays PENDING until touched; BUY uses Ask and SELL uses Bid.</p>{tradeRows(session,true)}
   <details className="rounded-lg border border-slate-700 p-2"><summary className="cursor-pointer text-xs text-slate-300">Place a separate simulated order</summary><div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
    <label className="text-xs text-slate-300">Side<select className={field} value={side} onChange={e=>setSide(e.target.value as typeof side)}><option>BUY</option><option>SELL</option></select></label>
    <label className="text-xs text-slate-300">Order type<select className={field} value={type} onChange={e=>setType(e.target.value as typeof type)}><option>MARKET</option><option>LIMIT</option><option>STOP</option></select></label>
    <label className="text-xs text-slate-300">Volume (lots)<input className={field} type="number" min="0" step="any" value={volume} onChange={e=>setVolume(e.target.value)}/></label>
    {type!=='MARKET' && <label className="text-xs text-slate-300">Pending price<input className={field} type="number" step="any" value={price} onChange={e=>setPrice(e.target.value)}/></label>}
    <label className="text-xs text-slate-300">Stop-loss (optional)<input className={field} type="number" step="any" value={sl} onChange={e=>setSl(e.target.value)}/></label><label className="text-xs text-slate-300">Take-profit (optional)<input className={field} type="number" step="any" value={tp} onChange={e=>setTp(e.target.value)}/></label>
    </div><button type="button" className={`${button} mt-2`} disabled={!canTrade} onClick={()=>send({action:'place',expectedCursor:session.time,expectedSequence:session.sequence,order:{side,type,volume:Number(volume),price:type==='MARKET'?undefined:Number(price),sl:optional(sl),tp:optional(tp)}})}>Place simulated {side} {type}</button></details>
   <p className="text-xs text-amber-300">No commission, swap, margin, leverage or stop-out modelling. Backtest logs are stored locally and do not change real or demo accounts.</p>
   {!confirmEnd?<button type="button" className={button} disabled={busy} onClick={()=>setConfirmEnd(true)}>End &amp; archive session</button>:<div className="space-y-2 rounded-lg border border-amber-700 p-3"><p className="text-xs text-amber-200">Open trades will close at the latest synchronized simulated quote and realize P/L; pending orders will be cancelled. If replay is offline or out of sync, that quote may be stale. Continue?</p><div className="flex gap-2"><button type="button" className={button} disabled={busy} onClick={()=>{void send({action:'end'}).then(ok=>{if(ok)setConfirmEnd(false);});}}>Confirm end &amp; archive</button><button type="button" className={button} disabled={busy} onClick={()=>setConfirmEnd(false)}>Keep running</button></div></div>}
  </div>}
  {mode==='active' && !!view?.archivedSessions?.length && <div className="space-y-2 border-t border-slate-800 pt-3"><h4 className="text-xs font-semibold text-cyan-200">Archived backtest logs</h4>{view.archivedSessions.map(s=><details key={s.id} className="rounded-lg border border-slate-700 p-2"><summary className="cursor-pointer text-xs text-slate-200">{s.config.symbol} · {formatStrategyLabel(s.strategy)}{s.timeframe?` · ${s.timeframe}`:''}{s.sessionName?` · ${s.sessionName}`:''} · {s.orders.length} trades · balance {money(s.balance)} · {s.finishedAt?new Date(s.finishedAt).toLocaleString():''}</summary><div className="mt-2 space-y-2"><p className="text-[11px] text-slate-400">Final quote: {s.closeQuoteSource==='last-synchronized'?'last synchronized (replay unavailable or out of sync)':s.closeQuoteSource||'unknown'} · Replay cursor {replayTime(s.time)}</p>{tradeRows(s,false)}</div></details>)}</div>}
 </section>;
}
