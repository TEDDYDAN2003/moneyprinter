// Local-only signal-change observation and email queue. Never places trades.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const STALE_MS = 15000;
// Retain a baseline briefly only for a recognized H4-series synchronization.
const SYNC_GRACE_MS = 5000;
const sleepBetweenAttempts = 1500;
const MAX_ATTEMPTS = 5;
const email = value => typeof value === 'string' && /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(value.trim());
const h = value => crypto.createHash('sha256').update(value).digest('hex');
function candidateLevels(snapshot) {
  const result = { BUY: [], SELL: [] };
  for (const group of Array.isArray(snapshot.groups) ? snapshot.groups : []) {
    const side = group?.direction;
    if (side !== 'BUY' && side !== 'SELL') continue;
    for (const level of Array.isArray(group.levels) ? group.levels : []) {
      if (typeof level.label !== 'string' || !new RegExp(`^${side}\\s+\\d+\\s+`).test(level.label) || !Number.isFinite(level.price) || level.price <= 0 || !Number.isFinite(level.origin)) continue;
      const label = level.label.replace(new RegExp(`^${side}\\s+\\d+\\s+`), '').replace(/\s*\/\s*PLAN ENTRY\s*$/, '');
      if (!result[side].some(x => x.price === level.price && x.origin === level.origin && x.label === label)) result[side].push({price:level.price,origin:level.origin,label});
    }
  }
  result.BUY.sort((a,b) => a.price-b.price || a.origin-b.origin || a.label.localeCompare(b.label));
  result.SELL.sort((a,b) => a.price-b.price || a.origin-b.origin || a.label.localeCompare(b.label));
  return result;
}
const direction = value => typeof value === 'string' && /^BULLISH(?:\s*\/.*)?$/.test(value) ? 'BULLISH' : typeof value === 'string' && /^BEARISH(?:\s*\/.*)?$/.test(value) ? 'BEARISH' : null;
function differsAtPrice(a, list, tick) { return !list.some(b => Math.abs(a.price-b.price) < tick*0.5); }
function describe(before, after, matchAtr=0.25) {
  const reasons=[];
  const oldDaily=direction(before.daily),newDaily=direction(after.daily);
  if (oldDaily && newDaily && oldDaily !== newDaily) reasons.push({kind:'DAILY',text:`Daily storyline ${oldDaily} → ${newDaily}`});
  const tick=Math.max(before.tickSize || 0, after.tickSize || 0);
  const atr=after.atr;
  if (Number.isFinite(tick) && tick>0 && Number.isFinite(atr) && atr>0) {
    const tolerance=Math.max(tick,atr*matchAtr);
    for (const [from,to] of [['BUY','SELL'],['SELL','BUY']]) {
      const removed=before.levels[from].filter(x=>differsAtPrice(x,after.levels[from],tick));
      const added=after.levels[to].filter(x=>differsAtPrice(x,before.levels[to],tick));
      for (const old of removed) {
        const closest=added.filter(x=>Math.abs(x.price-old.price)<=tolerance).sort((a,b)=>Math.abs(a.price-old.price)-Math.abs(b.price-old.price))[0];
        if (closest) reasons.push({kind:'POLARITY',text:`Possible ${from} → ${to} near ${old.price} / ${closest.price}`,from,to,oldPrice:old.price,newPrice:closest.price});
      }
    }
  }
  return reasons;
}
function project(snapshot) { return {daily:typeof snapshot.daily==='string'?snapshot.daily:'UNKNOWN',tickSize:snapshot.tickSize,atr:snapshot.atr,levels:candidateLevels(snapshot)}; }
function validSnapshot(x) {
  return !!(x && x.schema===1 && typeof x.symbol==='string' && x.symbol.length<=80 && typeof x.chartId==='string' && x.account && typeof x.account.id==='string' && typeof x.account.server==='string' && typeof x.ready==='boolean' && Number.isFinite(x.tickSize) && x.tickSize>0 && Number.isFinite(x.atr) && x.atr>0 && Array.isArray(x.groups) && x.groups.length<=8 && x.groups.every(g=>g && Array.isArray(g.levels) && g.levels.length<=4));
}
function bodyFor(event) {
  const lines=(side,view) => view.levels[side].length ? view.levels[side].map(x=>`  ${x.price} · ${x.label}`).join('\n') : '  None';
  return [`MoneyPrinter observed a potential signal shift for ${event.symbol}.`, '', ...event.reasons.map(r=>r.text), '', 'Before:', `Daily: ${event.before.daily}`, 'BUY:',lines('BUY',event.before),'SELL:',lines('SELL',event.before),'', 'After:',`Daily: ${event.after.daily}`,'BUY:',lines('BUY',event.after),'SELL:',lines('SELL',event.after),'', `Observed: ${new Date(event.createdAt).toISOString()}`, 'This is a comparison of visible EA candidates, not a trade signal or confirmation of the cause. Verify price, spread and levels in MT5.'].join('\n');
}
function createShiftService(options={}) {
  const folder=options.folder || process.env.MP_MONITOR_DIR || (process.env.APPDATA ? path.join(process.env.APPDATA,'MetaQuotes','Terminal','Common','Files','MoneyPrinterMonitor') : '');
  const stateDir=options.stateDir || process.env.MP_SHIFT_STATE_DIR || (process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA,'MoneyPrinter','Monitoring') : path.join(os.homedir(),'.moneyprinter-monitor'));
  const stateFile=path.join(stateDir,'recent-shifts.json');
  const clock=options.now || (()=>Date.now());
  const sender=options.send || (async (event,config) => {
    const response=await fetch('https://api.resend.com/emails', {method:'POST',headers:{'Authorization':`Bearer ${config.key}`,'Content-Type':'application/json','User-Agent':'MoneyPrinter-Local-Monitor/1.0','Idempotency-Key':`moneyprinter-shift/${event.id}`},body:JSON.stringify({from:config.from,to:[config.to],subject:`MoneyPrinter: potential shift on ${event.symbol.replace(/[\r\n]/g,' ')}`,text:bodyFor(event)}),signal:AbortSignal.timeout(12000)});
    return {ok:response.ok,status:response.status};
  });
  let state={version:1,events:[]},storageError='',timer=null,busy=false,sending=false,lastSend=0;
  const baselines=new Map(), fileKeys=new Map(), syncPending=new Map();
  const identity=s => s && s.account && typeof s.account.server==='string' && typeof s.account.id==='string' && typeof s.symbol==='string' && typeof s.chartId==='string' ? JSON.stringify([s.account.server,s.account.id,s.symbol,s.chartId]) : null;
  function forgetFile(name) { const key=fileKeys.get(name); if(key) baselines.delete(key); fileKeys.delete(name); syncPending.delete(name); }
  try {
    fs.mkdirSync(stateDir,{recursive:true,mode:0o700});
    if(fs.existsSync(stateFile)) { const x=JSON.parse(fs.readFileSync(stateFile,'utf8')); if(x.version===1 && Array.isArray(x.events)) state=x; else throw new Error('Invalid state file'); }
  } catch { storageError='Cannot read local shift history. Alerts paused to avoid losing unread items.'; }
  function save() {
    try {
      fs.mkdirSync(stateDir,{recursive:true,mode:0o700});
      const tmp=stateFile+'.tmp'; fs.writeFileSync(tmp,JSON.stringify(state),{encoding:'utf8',mode:0o600}); fs.renameSync(tmp,stateFile); storageError=''; return true;
    } catch { storageError='Cannot save local shift history. Alerts paused to avoid losing unread items.'; return false; }
  }
  const config=() => ({key:process.env.RESEND_API_KEY || '',to:(process.env.MP_SHIFT_EMAIL_TO || '').trim(),from:(process.env.RESEND_FROM_EMAIL || 'MoneyPrinter <onboarding@resend.dev>').trim()});
  const configured=() => { const c=config(); return !!c.key && email(c.to) && !!c.from; };
  function ingest(snapshot,observedAt=clock()) {
    const key=identity(snapshot);
    if (!validSnapshot(snapshot) || !snapshot.ready || storageError) { if(key) baselines.delete(key); return null; }
    const next=project(snapshot),old=baselines.get(key); baselines.set(key,{observedAt,value:next});
    if(!old || observedAt-old.observedAt>STALE_MS || observedAt<old.observedAt) return null;
    const raw=Number(process.env.MP_SHIFT_MATCH_ATR || '0.25'), tolerance=Number.isFinite(raw)&&raw>0&&raw<=3?raw:0.25;
    const reasons=describe(old.value,next,tolerance); if(!reasons.length) return null;
    const accountHash=h(JSON.stringify([snapshot.account.server,snapshot.account.id]));
    // Collapse duplicate observations from two charts on the same account/symbol.
    const fingerprint=h(JSON.stringify([accountHash,snapshot.symbol,old.value.daily,next.daily,old.value.levels,next.levels,reasons]));
    if(state.events.some(e=>e.fingerprint===fingerprint && observedAt-e.createdAt>=0 && observedAt-e.createdAt<15000)) return null;
    const event={id:crypto.randomUUID(),symbol:snapshot.symbol,chartId:snapshot.chartId,createdAt:observedAt,reasons,before:old.value,after:next,readAt:null,emailStatus:configured()?'queued':'not_configured',emailAttempts:0,nextAttemptAt:0,fingerprint};
    state.events.unshift(event);
    // Never drop unread shifts; retain up to 200 read items.
    let read=0; state.events=state.events.filter(e=>!e.readAt || ++read<=200);
    if(!save()) { state.events=state.events.filter(e=>e.id!==event.id); baselines.delete(key); return null; }
    return event;
  }
  async function tick() {
    if(busy) return; busy=true;
    try {
      if(!folder || storageError) return;
      let names=[]; try { names=await fs.promises.readdir(folder); } catch { for(const name of Array.from(fileKeys.keys())) forgetFile(name); return; }
      const now=clock(), current=names.filter(f=>/^chart_\d+_-?\d+\.json$/.test(f)).slice(0,200);
      for(const previous of Array.from(fileKeys.keys())) if(!current.includes(previous)) forgetFile(previous);
      for(const name of current) {
        try {
          const file=path.join(folder,name), stat=await fs.promises.lstat(file),age=now-stat.mtimeMs;
          if(!stat.isFile() || stat.isSymbolicLink() || stat.size>131072 || age>STALE_MS || age< -5000) { forgetFile(name); continue; }
          const snapshot=JSON.parse(await fs.promises.readFile(file,'utf8')), key=identity(snapshot);
          if(!key || !validSnapshot(snapshot)) { forgetFile(name); continue; }
          if(!snapshot.ready) {
            const previous=baselines.get(key);
            const transient=snapshot.diagnostic==='Waiting for synchronized timeframe bars' && fileKeys.get(name)===key && previous && now>=previous.observedAt && now-previous.observedAt<=SYNC_GRACE_MS;
            if(!transient) forgetFile(name);
            else syncPending.set(name,previous.observedAt+SYNC_GRACE_MS);
            continue;
          }
          if(fileKeys.has(name) && fileKeys.get(name)!==key) forgetFile(name);
          if(syncPending.has(name) && now>syncPending.get(name)) forgetFile(name);
          syncPending.delete(name);
          fileKeys.set(name,key); ingest(snapshot,now);
        } catch { forgetFile(name); /* no inferred shift across missing/corrupt samples */ }
      }
      for(const [key,v] of baselines) if(now-v.observedAt>STALE_MS*2) baselines.delete(key);
    } finally { busy=false; await deliver(); }
  }
  async function deliver() {
    if(sending || storageError || clock()-lastSend<sleepBetweenAttempts) return;
    const c=config(); if(!configured()) return;
    const item=state.events.find(e=>['queued','not_configured','retrying'].includes(e.emailStatus) && e.emailAttempts<MAX_ATTEMPTS && e.nextAttemptAt<=clock());
    if(!item) return;
    sending=true; lastSend=clock(); item.emailStatus='sending'; item.emailAttempts++; if(!save()) {sending=false; return;}
    try {
      const r=await sender(item,c);
      if(r.ok) { item.emailStatus='accepted'; item.emailNote='Accepted by Resend; delivery is not confirmed.'; }
      else if(r.status===429 || r.status>=500) { item.emailStatus=item.emailAttempts<MAX_ATTEMPTS?'retrying':'failed'; item.nextAttemptAt=clock()+Math.min(120000,2000*2**(item.emailAttempts-1)); item.emailNote=`Resend returned ${r.status}; ${item.emailStatus}.`; }
      else { item.emailStatus='failed'; item.emailNote=`Resend returned ${r.status}. Check the key, recipient and verified sender.`; }
    } catch { item.emailStatus=item.emailAttempts<MAX_ATTEMPTS?'retrying':'failed'; item.nextAttemptAt=clock()+Math.min(120000,2000*2**(item.emailAttempts-1)); item.emailNote='Network error; delivery is not confirmed.'; }
    finally { save(); sending=false; }
  }
  // If the previous process stopped after starting a request, a retry uses the same idempotency key.
  for(const event of state.events) if(event.emailStatus==='sending') { event.emailStatus='retrying'; event.nextAttemptAt=0; }
  function list() {
    return { enabled:true, emailConfigured:configured(), storageError, events:state.events.map(({fingerprint,nextAttemptAt,...e})=>e) };
  }
  function markRead(id) { const e=state.events.find(x=>x.id===id); if(!e) return false; const old=e.readAt; e.readAt=e.readAt||clock(); if(!save()) { e.readAt=old; return false; } return true; }
  function retry(id) { const e=state.events.find(x=>x.id===id); if(!e || e.emailStatus==='accepted' || e.emailStatus==='sending') return false; e.emailStatus=configured()?'queued':'not_configured';e.emailAttempts=0;e.nextAttemptAt=0;delete e.emailNote;return save(); }
  function start() { if(!timer) {tick().catch(()=>{});timer=setInterval(()=>tick().catch(()=>{}),2000);timer.unref();} }
  function stop() { if(timer) clearInterval(timer);timer=null; }
  return {start,stop,tick,deliver,ingest,list,markRead,retry};
}
module.exports={createShiftService,candidateLevels,describe,bodyFor,validSnapshot};
