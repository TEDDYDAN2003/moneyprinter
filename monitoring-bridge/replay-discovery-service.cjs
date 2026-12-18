'use strict';
// Read-only discovery of active replay controllers; no order submission.
const fs=require('node:fs');
const path=require('node:path');
const MAX_AGE=15000;
function createReplayDiscovery(options={}) {
  const folder=options.folder || process.env.MP_REPLAY_DIR || (process.env.APPDATA ? path.join(process.env.APPDATA,'MetaQuotes','Terminal','Common','Files','MoneyPrinterReplay') : '');
  const clock=options.now || (()=>Date.now());
  let latest=[];
  const positive=x=>typeof x==='number' && Number.isFinite(x) && x>0;
  function valid(x) {
    return x && x.version===1 && x.type==='replay-discovery' && typeof x.chartId==='string' && /^-?\d+$/.test(x.chartId) &&
      typeof x.source==='string' && x.source.length>0 && x.source.length<=31 &&
      typeof x.replaySymbol==='string' && x.replaySymbol.length>0 && x.replaySymbol.length<=31 &&
      Number.isSafeInteger(x.cursor) && x.cursor>0 && positive(x.bid) &&
      typeof x.playing==='boolean' && typeof x.snrEnabled==='boolean' &&
      typeof x.stream==='string' && /^stream_\d+_-?\d+_\d+_\d+$/.test(x.stream) &&
      Number.isSafeInteger(x.sequence) && x.sequence>=0 && typeof x.streamOk==='boolean' &&
      typeof x.accountCurrency==='string' && x.accountCurrency.length<=12 &&
      ['tickSize','tickValue','volumeMin','volumeMax','volumeStep'].every(k=>typeof x[k]==='number' && Number.isFinite(x[k]) && x[k]>=0);
  }
  async function tick() {
    if(!folder) {latest=[];return;}
    let names;try { names=await fs.promises.readdir(folder); } catch { latest=[];return; }
    const found=[];const now=clock();
    for(const name of names.filter(n=>/^replay_\d+_-?\d+\.json$/.test(n)).slice(0,200)) {
      try {
        const file=path.join(folder,name),s=await fs.promises.lstat(file),age=now-s.mtimeMs;
        if(!s.isFile() || s.isSymbolicLink() || s.size>8192 || age>MAX_AGE || age< -5000) continue;
        const x=JSON.parse(await fs.promises.readFile(file,'utf8'));
        if(!valid(x)) continue;
        found.push({...x,id:name.slice(0,-5),updatedAt:s.mtimeMs});
      } catch { /* missing, malformed, or being atomically replaced */ }
    }
    latest=found.sort((a,b)=>a.source.localeCompare(b.source) || a.chartId.localeCompare(b.chartId));
  }
  return {tick,list:()=>structuredClone(latest),folder};
}
module.exports={createReplayDiscovery};
