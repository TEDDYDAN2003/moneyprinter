'use strict';
// Local simulation only. No MT5 account/order APIs are called.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {randomUUID}=require('node:crypto');
const {createBacktest,defaultSpread}=require('./backtest-engine.cjs');
const {createReplayDiscovery}=require('./replay-discovery-service.cjs');
function createBacktestService(options={}) {
  const discovery=options.discovery || createReplayDiscovery(options);
  const stateDir=options.stateDir || process.env.MP_BACKTEST_STATE_DIR || (process.env.LOCALAPPDATA?path.join(process.env.LOCALAPPDATA,'MoneyPrinter','Backtest'):path.join(os.homedir(),'.moneyprinter-backtest'));
  const stateFile=path.join(stateDir,'session.json');
  let saved=null,engine=null,error='';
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
  function writeToolState(r, sim) {
    if (!discovery.folder || !r || !/^-?\d+$/.test(String(r.chartId))) return;
    try {
      const target = path.join(discovery.folder, `lst_state_${r.chartId}.txt`);
      const tmp = target + '.tmp';
      const lines = [];
      if (sim && saved && saved.chartId === r.chartId) {
        const s = sim.summary();
        lines.push(`SESSION;1;${s.balance.toFixed(2)};${s.equity.toFixed(2)};${s.floating.toFixed(2)};${s.bid};${s.config.spread}`);
        for (const o of s.orders) {
          if (!o.externalId) continue;
          const prefix = `${r.chartId}:`;
          if (!o.externalId.startsWith(prefix)) continue;
          const toolKey = o.externalId.slice(prefix.length);
          const pnl = typeof o.pnl === 'number' ? o.pnl.toFixed(2) : '0.00';
          lines.push(`ORDER;${toolKey};${o.id};${o.side};${o.status};${o.entry ?? o.price};${o.sl ?? 0};${o.tp ?? 0};${pnl};${o.reason || ''}`);
        }
      } else {
        lines.push(`SESSION;0;1000.00;1000.00;0.00;${r.bid};0`);
      }
      fs.writeFileSync(tmp, lines.join('\n') + '\n', { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, target);
    } catch {
      // Ignore transient file write errors
    }
  }
  function processToolCommands(r) {
    if (!discovery.folder || !r || !/^-?\d+$/.test(String(r.chartId))) return;
    const cmdFile = path.join(discovery.folder, `lst_cmd_${r.chartId}.csv`);
    if (!fs.existsSync(cmdFile)) return;
    let raw = '';
    try { raw = fs.readFileSync(cmdFile, 'utf8'); } catch { return; }
    const lastSeq = (saved && saved.lstSeq && saved.lstChartId === r.chartId) ? saved.lstSeq : 0;
    const rows = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    let maxSeq = lastSeq;
    let pending = [];
    for (const line of rows) {
      const p = line.split(';');
      if (p.length < 7) continue;
      const seq = Number(p[0]), act = p[1], toolKey = p[2], side = p[3], vol = Number(p[4]), sl = Number(p[5]), tp = Number(p[6]);
      if (!Number.isSafeInteger(seq) || seq <= lastSeq || !toolKey || !['CREATE', 'MODIFY', 'DELETE'].includes(act)) continue;
      if (seq > maxSeq) maxSeq = seq;
      pending.push({ seq, act, toolKey, side, vol, sl, tp });
    }
    if (!pending.length) return;

    // Auto-start a simulation on the RPL_ chart if none is active yet and a CREATE arrives
    if (!saved && pending.some(c => c.act === 'CREATE')) {
      const asset = inferAsset(r.source) || 'XAUUSD';
      if (r.accountCurrency === 'USD' && [r.tickSize, r.tickValue, r.volumeMin, r.volumeMax, r.volumeStep].every(x => x > 0) && r.streamOk) {
        const spread = defaultSpread(asset);
        const config = { symbol: r.source, tickValueCurrency: 'USD', balance: 1000, tickSize: r.tickSize, tickValue: r.tickValue, volumeMin: r.volumeMin, volumeMax: r.volumeMax, volumeStep: r.volumeStep, spread, startTime: r.cursor, startBid: r.bid };
        const sim = createBacktest(config);
        const buf = logBuffer(r), offset = findOffset(r, buf);
        save({ version: 1, id: randomUUID(), chartId: r.chartId, replaySymbol: r.replaySymbol, stream: r.stream, replayId: r.id, sequence: r.sequence, offset, config, asset, strategy: 'manual_chart_tool', timeframe: '', sessionName: '', lstChartId: r.chartId, lstSeq: lastSeq, createdAt: Date.now() }, sim);
        error = '';
      }
    }

    if (!saved || !engine || saved.chartId !== r.chartId) return;
    const trial = createBacktest(saved.config, engine.checkpoint());
    let changed = false;
    for (const c of pending) {
      const extId = `${r.chartId}:${c.toolKey}`;
      try {
        if (c.act === 'CREATE') {
          const exists = trial.summary().orders.find(o => o.externalId === extId && (o.status === 'OPEN' || o.status === 'PENDING'));
          if (!exists && ['BUY', 'SELL'].includes(c.side) && c.vol > 0) {
            trial.place({ side: c.side, type: 'MARKET', volume: c.vol, sl: c.sl > 0 ? c.sl : null, tp: c.tp > 0 ? c.tp : null, externalId: extId });
            changed = true;
          }
        } else if (c.act === 'MODIFY') {
          const ord = trial.summary().orders.find(o => o.externalId === extId && (o.status === 'OPEN' || o.status === 'PENDING'));
          if (ord) {
            trial.modify(ord.id, { sl: c.sl > 0 ? c.sl : null, tp: c.tp > 0 ? c.tp : null });
            changed = true;
          }
        } else if (c.act === 'DELETE') {
          const ord = trial.summary().orders.find(o => o.externalId === extId && (o.status === 'OPEN' || o.status === 'PENDING'));
          if (ord) {
            trial.discard(ord.id);
            changed = true;
          }
        }
      } catch (err) {
        error = err.message || 'Chart tool sync error';
      }
    }
    if (changed || maxSeq > (saved.lstSeq || 0)) {
      save({ ...saved, lstChartId: r.chartId, lstSeq: maxSeq }, trial);
    }
  }
  function currentReplay() {return saved && discovery.list().find(r=>r.stream===saved.stream);}
  async function poll() {
    await discovery.tick();
    for (const dr of discovery.list()) {
      if (!saved || saved.chartId === dr.chartId) processToolCommands(dr);
    }
    if(!saved || !engine) {
      for (const dr of discovery.list()) writeToolState(dr, null);
      return;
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
    if(!r) {error='Replay controller offline; simulation is paused.';return;}
    if(!r.streamOk) {error='Replay event journal failed; simulation is paused.';return;}
    if(r.sequence<saved.sequence) {error='Replay event log was reset; start a new simulation.';return;}
    try {
      if(r.sequence===saved.sequence) {
        const view=engine.summary();
        if(view.time!==r.cursor || Math.abs(view.bid-r.bid)>saved.config.tickSize*0.01) fail('Waiting for replay chart and event journal to synchronize');
        error='';return;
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
    if (r) writeToolState(r, engine);
  }
  async function start(input) {
    await discovery.tick();if(error && !saved) fail(error);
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
    if(!saved || !engine) fail('No simulation is active');
    await poll();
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
  function end() {
    if(!saved) return;
    // Archive before clearing; simulated trades do not alter real journal records.
    const archive=path.join(stateDir,'sessions');fs.mkdirSync(archive,{recursive:true,mode:0o700});
    const id=typeof saved.id==='string' && /^[0-9a-f-]{36}$/.test(saved.id)?saved.id:randomUUID();
    const target=path.join(archive,id+'.json');
    if(fs.existsSync(target)) fail('Session archive already exists');
    fs.writeFileSync(target,JSON.stringify({...saved,finishedAt:Date.now()}),{mode:0o600,flag:'wx'});
    fs.unlinkSync(stateFile);saved=null;engine=null;error='';
    for (const dr of discovery.list()) writeToolState(dr, null);
  }
  function list() {return {replays:discovery.list(),session:saved&&engine?{asset:saved.asset,strategy:saved.strategy,timeframe:saved.timeframe||'',sessionName:saved.sessionName||'',stream:saved.stream,sequence:saved.sequence,...engine.summary()}:null,error};}
  let timer=null;
  function startPolling(){if(!timer){poll().catch(()=>{});timer=setInterval(()=>poll().catch(()=>{}),1000);timer.unref();}}
  function stopPolling(){if(timer)clearInterval(timer);timer=null;}
  return {poll,start,action,end,list,startPolling,stopPolling};
}
module.exports={createBacktestService};
