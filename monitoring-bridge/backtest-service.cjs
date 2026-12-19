'use strict';
// Local simulation only. No MT5 account/order APIs are called.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {randomUUID}=require('node:crypto');
const {createBacktest,defaultSpread,entryOrderType}=require('./backtest-engine.cjs');
const {createReplayDiscovery}=require('./replay-discovery-service.cjs');
function createBacktestService(options={}) {
  const discovery=options.discovery || createReplayDiscovery(options);
  const stateDir=options.stateDir || process.env.MP_BACKTEST_STATE_DIR || (process.env.LOCALAPPDATA?path.join(process.env.LOCALAPPDATA,'MoneyPrinter','Backtest'):path.join(os.homedir(),'.moneyprinter-backtest'));
  const stateFile=path.join(stateDir,'session.json');
  let saved=null,engine=null,error='',ending=false;
  const launchedAt=Date.now();
  const archiveCache=new Map();
  const fail=m=>{throw new Error(m)};
  try {
    if(fs.existsSync(stateFile)) {
      saved=JSON.parse(fs.readFileSync(stateFile,'utf8'));
      if(saved.version!==1 || !saved.config || !saved.checkpoint) fail('Invalid saved session');
      engine=createBacktest(saved.config,saved.checkpoint);
    }
  } catch {saved=null;engine=null;error='Could not load the saved backtest; trading is disabled to protect the record.';}
  function save(next,sim) {
    fs.mkdirSync(stateDir,{recursive:true,mode:0o700});
    const data={...next,checkpoint:sim.checkpoint()};
    const tmp=stateFile+'.tmp';
    fs.writeFileSync(tmp,JSON.stringify(data),{mode:0o600});fs.renameSync(tmp,stateFile);
    saved=data;engine=sim;
  }
  function logBuffer(info) {
    if(!discovery.folder || !/^stream_\d+_-?\d+_\d+_\d+$/.test(info.stream)) fail('Invalid replay stream');
    const file=path.join(discovery.folder,info.stream+'.csv');
    if(info.sequence===0 && !fs.existsSync(file)) return Buffer.alloc(0);
    const st=fs.lstatSync(file);
    if(!st.isFile() || st.isSymbolicLink() || st.size>64*1024*1024) fail('Replay event log unavailable or too large');
    return fs.readFileSync(file);
  }
  function decode(buf,offset,limit,after) {
    let pos=offset,seq=after,events=[];
    if(!Number.isSafeInteger(offset) || offset<0 || offset>buf.length) fail('Replay event log was truncated');
    while(seq<limit) {
      const end=buf.indexOf(10,pos);if(end<0) fail('Waiting for complete replay events');
      const parts=buf.subarray(pos,end).toString('utf8').trim().split(';');
      const n=Number(parts[0]),time=Number(parts[2]);
      if(parts.length!==7 || n!==seq+1 || !Number.isSafeInteger(time) || time<=0 || !['B','R'].includes(parts[1])) fail('Replay event log is invalid or missing an event');
      if(parts[1]==='B') {
        const vals=parts.slice(3).map(Number);
        if(vals.some(v=>!Number.isFinite(v)||v<=0)) fail('Invalid replay price');
        events.push({type:'B',bar:{time,open:vals[0],high:vals[1],low:vals[2],close:vals[3]}});
      } else events.push({type:'R',time});
      pos=end+1;seq=n;
    }
    return {offset:pos,seq,events};
  }
  function findOffset(info,buf) {
    if(info.sequence===0) return 0;
    return decode(buf,0,info.sequence,0).offset;
  }
  function inferAsset(source) {
    const s = String(source || '').toUpperCase();
    if (/^XAUUSD/.test(s)) return 'XAUUSD';
    if (/^US30/.test(s)) return 'US30';
    if (/^(USTEC100|USTEC|NAS100|US100)/.test(s)) return 'USTEC100';
    return null;
  }
  // Chart commands are acknowledged in a local durable ledger. Each command
  // includes the sampled stream, sequence, cursor and session token. A stale
  // command is rejected rather than being filled at a different replay bar.
  function ledgerFile(r) { return path.join(stateDir, `chart3-${r.chartId}.json`); }
  function getLedger(r) {
    try {
      const x=JSON.parse(fs.readFileSync(ledgerFile(r),'utf8'));
      if(Number.isSafeInteger(x.seq) && x.seq>=0 && typeof x.result==='string') return x;
      throw new Error('Invalid chart ledger');
    } catch(e) {
      if(e.code==='ENOENT') return {seq:0,result:'',message:''};
      return {seq:0,result:'ERROR',message:'Chart command ledger is unreadable; trading is disabled to protect the record',corrupt:true};
    }
  }
  function putLedger(r,x) {
    fs.mkdirSync(stateDir,{recursive:true,mode:0o700});
    const f=ledgerFile(r),tmp=f+'.tmp';
    fs.writeFileSync(tmp,JSON.stringify(x),{mode:0o600});fs.renameSync(tmp,f);
  }
  function synced(r) {
    if(!r.streamOk || r.playing || !inferAsset(r.source) || getLedger(r).corrupt) return false;
    if(!saved) return r.accountCurrency==='USD' && [r.tickSize,r.tickValue,r.volumeMin,r.volumeMax,r.volumeStep].every(x=>x>0);
    if(!engine || saved.chartId!==r.chartId || saved.stream!==r.stream || saved.sequence!==r.sequence) return false;
    const v=engine.summary();
    return v.time===r.cursor && Math.abs(v.bid-r.bid)<=saved.config.tickSize*0.01;
  }
  function writeToolState(r, sim) {
    if (!discovery.folder || !r || !/^-?\d+$/.test(String(r.chartId))) return;
    try {
      const target=path.join(discovery.folder,`lst_state_${r.chartId}.txt`),tmp=target+'.tmp';
      const mine=!!(sim && saved && saved.chartId===r.chartId);
      const s=mine?sim.summary():null, asset=inferAsset(r.source);
      const spread=s?s.config.spread:(asset?defaultSpread(asset):0);
      const lines=[s?`SESSION;1;${s.balance.toFixed(2)};${s.equity.toFixed(2)};${s.floating.toFixed(2)};${s.bid};${spread}`:
        `SESSION;0;1000.00;1000.00;0.00;${r.bid};${spread}`];
      const spec=s?s.config:r;
      lines.push(`SPEC;${spec.tickSize};${spec.tickValue};${spec.volumeMin};${spec.volumeMax};${spec.volumeStep}`);
      const ack=getLedger(r);
      lines.push(`STATUS;${r.stream};${r.sequence};${r.cursor};${r.playing?1:0};${mine?saved.id:'NONE'};${synced(r)?1:0};${ack.seq};${ack.result||'-'};${String(ack.message||'-').replace(/[;\r\n]/g,' ').slice(0,180)};${Math.floor(Date.now()/1000)};3`);
      if(s) for(const o of s.orders) {
        const prefix=`${r.chartId}:`;
        if(!o.externalId || !o.externalId.startsWith(prefix)) continue;
        const pnl=typeof o.pnl==='number'?o.pnl.toFixed(2):'0.00';
        lines.push(`ORDER;${o.externalId.slice(prefix.length)};${o.id};${o.side};${o.status};${o.entry??o.price};${o.sl??0};${o.tp??0};${pnl};${o.reason||'-'};${o.volume}`);
      }
      fs.writeFileSync(tmp,lines.join('\n')+'\n',{encoding:'utf8',mode:0o600});fs.renameSync(tmp,target);
    } catch(e) { error='Could not write chart-tool state: '+(e.message||'file error'); }
  }
  function processToolCommands(r) {
    if (!discovery.folder || !r || !/^-?\d+$/.test(String(r.chartId))) return;
    const f=path.join(discovery.folder,`lst3_cmd_${r.chartId}.csv`);
    let raw;
    try {
      const st=fs.lstatSync(f);
      if(!st.isFile() || st.isSymbolicLink() || st.size>4*1024*1024) throw new Error('Chart command file unavailable or exceeds 4 MB');
      raw=fs.readFileSync(f,'utf8');
    } catch(e) {if(e.code!=='ENOENT') error=e.message;return;}
    // Only complete newline-terminated records may be consumed.
    const end=raw.lastIndexOf('\n'); if(end<0) return;
    let ack=getLedger(r);
    if(ack.corrupt) { error=ack.message; return; }
    // If a crash happened after the session checkpoint but before the ledger,
    // the checkpoint is authoritative and must not execute a command twice.
    if(saved && saved.chartId===r.chartId && (saved.lst3Seq||0)>ack.seq)
      { ack={seq:saved.lst3Seq,result:saved.lst3Result||'OK',message:saved.lst3Message||''}; putLedger(r,ack); }
    const lines=raw.slice(0,end).split(/\r?\n/);
    for(const line of lines) {
      const p=line.trim().split(';'),seq=Number(p[0]);
      if(!Number.isSafeInteger(seq) || seq<=ack.seq) continue;
      let result='OK',message='';
      try {
        if(seq!==ack.seq+1) throw new Error('Chart command sequence gap; reconnect indicator');
        if(p.length!==13) throw new Error(`Invalid chart command: expected 13 fields, received ${p.length}. Update and reattach the indicator.`);
        if(!['CREATE','MODIFY','DELETE','REMOVE'].includes(p[1])) throw new Error('Invalid chart command action');
        if(!/^[LS]\d+$/.test(p[2])) throw new Error('Invalid chart drawing identifier');
        if(!['BUY','SELL'].includes(p[3])) throw new Error('Invalid chart trade side');
        const [,,key,side,volText,slText,tpText,stream,sequence,cursor,token,stamp,entryText]=p;
        if(p[1]==='REMOVE') {
          // Removal only neutral-closes this chart's own drawings. It remains
          // valid while playing/offline, but must be fenced to its session.
          if(!saved || saved.chartId!==r.chartId || (token!==saved.id && !(token==='NONE' && saved.autoStart3CmdSeq===seq-1))) throw new Error('Indicator removal belongs to another simulation');
          const trial=createBacktest(saved.config,engine.checkpoint()),prefix=`${r.chartId}:`;
          for(const o of trial.summary().orders) if(o.externalId && o.externalId.startsWith(prefix) && (o.status==='OPEN'||o.status==='PENDING')) trial.discard(o.id,'INDICATOR_REMOVED');
          save({...saved,lst3Seq:seq,lst3Result:'OK',lst3Message:''},trial);
          ack={seq,result:'OK',message:''};putLedger(r,ack);continue;
        }
        if(!Number.isSafeInteger(Number(stamp)) || Math.abs(Math.floor(Date.now()/1000)-Number(stamp))>8) throw new Error('Chart status expired; wait for the bridge and retry');
        if(!synced(r)) throw new Error('Pause replay and wait for synchronization');
        if(stream!==r.stream || Number(sequence)!==r.sequence || Number(cursor)!==r.cursor || token!==(saved?saved.id:'NONE')) throw new Error('Replay or session changed; retry on the current chart');
        const vol=Number(volText),sl=Number(slText),tp=Number(tpText),entry=Number(entryText);
        if(![vol,sl,tp,entry].every(Number.isFinite) || sl<0 || tp<0 || entry<0) throw new Error('Invalid chart-tool values');
        if(!saved) {
          if(p[1]!=='CREATE') throw new Error('No active simulation');
          const asset=inferAsset(r.source);
          const config={symbol:r.source,tickValueCurrency:'USD',balance:1000,tickSize:r.tickSize,tickValue:r.tickValue,volumeMin:r.volumeMin,volumeMax:r.volumeMax,volumeStep:r.volumeStep,spread:defaultSpread(asset),startTime:r.cursor,startBid:r.bid};
          const sim=createBacktest(config),offset=findOffset(r,logBuffer(r));
          // Do not persist a session until its first order has passed validation.
          const type=entryOrderType(side,entry,r.bid,config.spread,config.tickSize);
          sim.place({side,type,price:entry,volume:vol,sl:sl||null,tp:tp||null,externalId:`${r.chartId}:${key}`});
          save({version:1,id:randomUUID(),chartId:r.chartId,replaySymbol:r.replaySymbol,stream:r.stream,replayId:r.id,sequence:r.sequence,offset,config,asset,strategy:'manual_chart_tool',timeframe:'',sessionName:'',autoStart3CmdSeq:seq,lst3Seq:seq,lst3Result:'OK',lst3Message:'',createdAt:Date.now()},sim);
        } else {
          const trial=createBacktest(saved.config,engine.checkpoint()),extId=`${r.chartId}:${key}`;
          const ord=trial.summary().orders.find(o=>o.externalId===extId && (o.status==='OPEN'||o.status==='PENDING'));
          if(p[1]==='CREATE') {
            if(trial.summary().orders.some(o=>o.externalId===extId)) throw new Error('Drawing already has a simulated trade');
            const view=trial.summary(),type=entryOrderType(side,entry,view.bid,view.config.spread,view.config.tickSize);
            trial.place({side,type,price:entry,volume:vol,sl:sl||null,tp:tp||null,externalId:extId});
          } else if(!ord) throw new Error('No active simulated trade for this drawing');
          else if(p[1]==='MODIFY') trial.modify(ord.id,{sl:sl||null,tp:tp||null,...(ord.status==='PENDING'?{price:entry}:{})});
          else trial.discard(ord.id);
          save({...saved,lst3Seq:seq,lst3Result:'OK',lst3Message:''},trial);
        }
      } catch(e) { result='ERROR';message=e.message||'Chart command failed'; }
      ack={seq,result,message};putLedger(r,ack);
      // The indicator sends one command at a time; don't silently reorder.
    }
  }
  function currentReplay() {return saved && discovery.list().find(r=>r.stream===saved.stream);}
  async function poll() {
    await discovery.tick();
    if(!saved || !engine) {
      for(const dr of discovery.list()) { processToolCommands(dr); writeToolState(dr, saved && saved.chartId===dr.chartId ? engine : null); }
      if(!saved || !engine) return;
    }
    let r=currentReplay();
    if(!r && saved.chartId && saved.replaySymbol) {
      // A reattached controller gets a new stream. Resume only at the exact
      // saved cursor and quote before it has emitted new bars.
      const view=engine.summary();
      const matches=discovery.list().filter(x=>x.chartId===saved.chartId && x.replaySymbol===saved.replaySymbol &&
        x.source===saved.config.symbol && x.sequence===0 && !x.playing && x.streamOk && x.cursor===view.time &&
        Math.abs(x.bid-view.bid)<=saved.config.tickSize*0.01);
      if(matches.length===1) {
        try {save({...saved,stream:matches[0].stream,replayId:matches[0].id,sequence:0,offset:0},engine);r=matches[0];}
        catch {error='Could not save replay reconnection; simulation is paused.';return;}
      }
    }
    if(!r) {
      error='Replay controller offline; showing the last synchronized quote.';
      if(saved.chartId) processToolCommands({chartId:saved.chartId,stream:saved.stream,sequence:-1,cursor:-1,playing:true,streamOk:false,source:saved.config.symbol});
      return;
    }
    if(!r.streamOk) {error='Replay event journal failed; simulation is paused.';return;}
    if(r.sequence<saved.sequence) {error='Replay event log was reset; start a new simulation.';return;}
    try {
      if(r.sequence===saved.sequence) {
        const view=engine.summary();
        if(view.time!==r.cursor || Math.abs(view.bid-r.bid)>saved.config.tickSize*0.01) fail('Waiting for replay chart and event journal to synchronize');
        error='';
        for(const dr of discovery.list()) { processToolCommands(dr); writeToolState(dr, saved && saved.chartId===dr.chartId ? engine : null); }
        return;
      }
      const buf=logBuffer(r),limit=Math.min(r.sequence,saved.sequence+500),chunk=decode(buf,saved.offset,limit,saved.sequence);
      const trial=createBacktest(saved.config,engine.checkpoint());
      for(const e of chunk.events) {if(e.type==='B') trial.bar(e.bar);else trial.rewind(e.time);}
      const view=trial.summary();
      if(chunk.seq===r.sequence && (view.time!==r.cursor || Math.abs(view.bid-r.bid)>saved.config.tickSize*0.01)) fail('Waiting for replay chart and event journal to synchronize');
      save({...saved,sequence:chunk.seq,offset:chunk.offset},trial);
      error=chunk.seq<r.sequence?'Catching up with revealed replay bars; actions are paused.':'';
      writeToolState(r, trial);
    } catch(e) {error=e.message || 'Replay data could not be synchronized.';}
    for(const dr of discovery.list()) {
      if(!error) processToolCommands(dr);
      writeToolState(dr, saved && saved.chartId===dr.chartId ? engine : null);
    }
  }
  async function start(input) {
    if(ending) fail('Session is already ending');
    await discovery.tick();
    if(ending) fail('Session is already ending');if(error && !saved) fail(error);
    if(saved) fail('End the current simulation before starting another');
    const r=discovery.list().find(v=>v.id===input.replayId);
    if(!r || !r.streamOk || r.playing) fail('Choose an active, paused replay chart');
    if(r.accountCurrency!=='USD' || ![r.tickSize,r.tickValue,r.volumeMin,r.volumeMax,r.volumeStep].every(x=>x>0)) fail('The source symbol must provide valid USD tick and volume specifications');
    if(!['XAUUSD','US30','USTEC100'].includes(input.asset)) fail('Choose a supported asset');
    const patterns={XAUUSD:/^XAUUSD/i,US30:/^US30/i,USTEC100:/^(USTEC100|USTEC|NAS100|US100)/i};
    if(!patterns[input.asset].test(r.source)) fail('Selected replay symbol does not match the asset');
    if(typeof input.strategy!=='string' || !input.strategy.trim() || input.strategy.length>120) fail('Choose a strategy');
    for(const key of ['timeframe','sessionName'])
      if(input[key]!==undefined && (typeof input[key]!=='string' || input[key].length>80)) fail(`Invalid ${key}`);
    const spread=input.spread===undefined?defaultSpread(input.asset):input.spread;
    const config={symbol:r.source,tickValueCurrency:'USD',balance:input.balance,tickSize:r.tickSize,tickValue:r.tickValue,volumeMin:r.volumeMin,volumeMax:r.volumeMax,volumeStep:r.volumeStep,spread,startTime:r.cursor,startBid:r.bid};
    const sim=createBacktest(config);const buf=logBuffer(r),offset=findOffset(r,buf);
    save({version:1,id:randomUUID(),chartId:r.chartId,replaySymbol:r.replaySymbol,stream:r.stream,replayId:r.id,sequence:r.sequence,offset,config,asset:input.asset,strategy:input.strategy,timeframe:input.timeframe||'',sessionName:input.sessionName||'',createdAt:Date.now()},sim);error='';writeToolState(r,sim);return list();
  }
  async function action(input) {
    if(ending) fail('Session is already ending');
    if(!saved || !engine) fail('No simulation is active');
    await poll();
    if(ending) fail('Session is already ending');
    const r=currentReplay();
    if(error || !r || r.playing) fail(error || 'Pause replay before submitting a simulated action');
    // Browser confirms the exact sampled replay cursor to avoid executing on an
    // out-of-date price. No action is ever sent to the MT5 trading system.
    if(input.expectedCursor!==r.cursor || input.expectedSequence!==r.sequence) fail('Replay moved; review the latest price and retry');
    const trial=createBacktest(saved.config,engine.checkpoint());
    if(input.action==='place') trial.place(input.order);
    else if(input.action==='modify') trial.modify(input.id, { sl: input.sl, tp: input.tp });
    else if(input.action==='close') trial.close(input.id);
    else if(input.action==='cancel') trial.cancel(input.id);
    else fail('Invalid simulation action');
    save(saved,trial);writeToolState(r, trial);return list();
  }
  function configure(input) {
    if(ending) fail('Session is already ending');
    if(!saved || !engine) fail('No simulation is active');
    if(typeof input.strategy!=='string' || !input.strategy.trim() || input.strategy.length>120) fail('Choose a strategy');
    for(const key of ['timeframe','sessionName']) if(input[key]!==undefined && (typeof input[key]!=='string' || input[key].length>80)) fail(`Invalid ${key}`);
    save({...saved,strategy:input.strategy,timeframe:input.timeframe||'',sessionName:input.sessionName||''},engine);return list();
  }
  async function end() {
    if(ending) fail('Session is already ending');
    if(!saved) return list();
    ending=true;
    try {
    await poll();
    if(!saved || !engine) return list();
    const r=currentReplay();
    const quoteFresh=!!(r && !error && r.streamOk && saved.sequence===r.sequence && engine.summary().time===r.cursor && Math.abs(engine.summary().bid-r.bid)<=saved.config.tickSize*0.01);
    const archive=path.join(stateDir,'sessions');fs.mkdirSync(archive,{recursive:true,mode:0o700});
    const id=typeof saved.id==='string' && /^[0-9a-f-]{36}$/.test(saved.id)?saved.id:randomUUID();
    const target=path.join(archive,id+'.json');
    // A previous attempt may have written the archive but failed to remove
    // session.json. Preserve that file and create a recovered snapshot rather
    // than refusing forever or overwriting data.
    const destination=fs.existsSync(target)?path.join(archive,`${id}-${randomUUID()}.json`):target;
    const trial=createBacktest(saved.config,engine.checkpoint());
    for(const o of trial.summary().orders) {
      if(o.status==='OPEN') trial.close(o.id,'SESSION_END');
      else if(o.status==='PENDING') trial.cancel(o.id,'SESSION_END');
    }
    const data={...saved,checkpoint:trial.checkpoint(),finishedAt:Date.now(),closeQuoteSource:quoteFresh?'replay':'last-synchronized'};
    const tmp=destination+'.tmp';
    fs.writeFileSync(tmp,JSON.stringify(data),{mode:0o600,flag:'wx'});
    fs.renameSync(tmp,destination);
    try { fs.unlinkSync(stateFile); } catch(e) { if(e.code!=='ENOENT') throw e; }
    saved=null;engine=null;error='';
    for(const dr of discovery.list()) writeToolState(dr,null);
    return list();
    } finally { ending=false; }
  }
  function archivedSessions() {
    const dir=path.join(stateDir,'sessions');let files=[];
    try { files=fs.readdirSync(dir).filter(n=>/^[0-9a-f-]+\.json$/.test(n)); } catch { return []; }
    const rows=[];
    files=files.map(name=>{try{return {name,mtime:fs.lstatSync(path.join(dir,name)).mtimeMs};}catch{return {name,mtime:0};}}).sort((a,b)=>b.mtime-a.mtime).slice(0,200).map(x=>x.name);
    for(const name of files) try {
      const f=path.join(dir,name),stat=fs.lstatSync(f);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>64*1024*1024) continue;
      const cached=archiveCache.get(name);
      if(cached && cached.size===stat.size && cached.mtime===stat.mtimeMs) { rows.push(cached.value);continue; }
      const x=JSON.parse(fs.readFileSync(f,'utf8'));
      if(x.version!==1 || !x.config || !Array.isArray(x.checkpoint?.history) || typeof x.id!=='string') continue;
      const v=x.checkpoint.history.at(-1),c=x.config;
      if(!v || !Array.isArray(v.orders) || !Number.isFinite(v.balance) || !Number.isFinite(v.bid) || !Number.isSafeInteger(v.time) || !(c.tickSize>0) || !(c.tickValue>0)) continue;
      const floating=v.orders.filter(o=>o.status==='OPEN' && Number.isFinite(o.entry) && Number.isFinite(o.volume)).reduce((n,o)=>n+((o.side==='BUY'?v.bid:v.bid+c.spread)-o.entry)*(o.side==='BUY'?1:-1)/c.tickSize*c.tickValue*o.volume,0);
      const value={id:x.id,asset:x.asset,strategy:x.strategy,timeframe:x.timeframe||'',sessionName:x.sessionName||'',finishedAt:x.finishedAt||stat.mtimeMs,closeQuoteSource:x.closeQuoteSource||'unknown',config:c,balance:v.balance,bid:v.bid,time:v.time,orders:v.orders,floating,equity:v.balance+floating};
      archiveCache.set(name,{mtime:stat.mtimeMs,size:stat.size,value});rows.push(value);
    } catch {}
    const names=new Set(files);for(const name of archiveCache.keys()) if(!names.has(name)) archiveCache.delete(name);
    rows.sort((a,b)=>b.finishedAt-a.finishedAt);
    const seen=new Set();return rows.filter(x=>{if(seen.has(x.id)) return false;seen.add(x.id);return true;}).slice(0,100);
  }
  function list() {
    const replays=discovery.list();
    const chartErrors=replays.map(r=>({chartId:r.chartId,...getLedger(r)})).filter(x=>x.result==='ERROR');
    // Old journals are deliberately not executed: their records lack a safe
    // cursor/session fence. Flag new writes from an out-of-date indicator.
    for(const r of replays) try {
      const f=path.join(discovery.folder,`lst_cmd_${r.chartId}.csv`),st=fs.lstatSync(f);
      let newer=false;
      try {const next=fs.lstatSync(path.join(discovery.folder,`lst3_cmd_${r.chartId}.csv`));newer=next.isFile() && !next.isSymbolicLink() && next.mtimeMs>=st.mtimeMs && getLedger(r).seq>0;} catch {}
      if(st.isFile() && !st.isSymbolicLink() && st.mtimeMs>=launchedAt && !newer && !chartErrors.some(e=>e.chartId===r.chartId))
        chartErrors.push({chartId:r.chartId,seq:0,result:'ERROR',message:'Older indicator detected: compile and reattach the current LongShortTool.'});
    } catch {}
    return {chartErrors,archivedSessions:archivedSessions(),replays,session:saved&&engine?{id:saved.id,asset:saved.asset,strategy:saved.strategy,timeframe:saved.timeframe||'',sessionName:saved.sessionName||'',stream:saved.stream,sequence:saved.sequence,...engine.summary()}:null,error};
  }
  let timer=null;
  function startPolling(){if(!timer){poll().catch(()=>{});timer=setInterval(()=>poll().catch(()=>{}),1000);timer.unref();}}
  function stopPolling(){if(timer)clearInterval(timer);timer=null;}
  return {poll,start,configure,action,end,list,startPolling,stopPolling};
}
module.exports={createBacktestService};
