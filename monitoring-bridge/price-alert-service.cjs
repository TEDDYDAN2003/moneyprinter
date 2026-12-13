// Local-only, read-only MT5 Bid price alerts. No quote-provider fallback.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const STALE_MS=15000,MAX=500;
function createPriceAlertService(options={}) {
  const folder=options.folder || process.env.MP_MONITOR_DIR || (process.env.APPDATA ? path.join(process.env.APPDATA,'MetaQuotes','Terminal','Common','Files','MoneyPrinterMonitor') : '');
  const stateDir=options.stateDir || process.env.MP_SHIFT_STATE_DIR || (process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA,'MoneyPrinter','Monitoring') : path.join(os.homedir(),'.moneyprinter-monitor'));
  const stateFile=path.join(stateDir,'price-alerts.json'),now=options.now||(()=>Date.now());
  let state={version:1,alerts:[]},charts=[],warning='',storageError='',timer=null,busy=false;
  // Volatile samples never bridge server restarts, feed gaps or account switches.
  let chartSources=new Map(), chartValidUntil=new Map(), chartsCheckedAt=0;
  const samples=new Map();
  try {fs.mkdirSync(stateDir,{recursive:true,mode:0o700});if(fs.existsSync(stateFile)){let x=JSON.parse(fs.readFileSync(stateFile,'utf8'));if(x.version!==1||!Array.isArray(x.alerts)||x.alerts.length>MAX||x.alerts.some(a=>!a||typeof a.id!=='string'||typeof a.symbol!=='string'||!['pending','paused','triggered'].includes(a.status)))throw Error('invalid');state=x;}}
  catch {storageError='Cannot read local alert history. Evaluation is paused; fix storage and restart the server.';}
  function save(){try{fs.mkdirSync(stateDir,{recursive:true,mode:0o700});let tmp=stateFile+'.tmp';fs.writeFileSync(tmp,JSON.stringify(state),{encoding:'utf8',mode:0o600});fs.renameSync(tmp,stateFile);return true;}catch{storageError='Cannot save local alerts. Evaluation is paused; fix storage and restart the server.';return false;}}
  const validSymbol=s=>typeof s==='string'&&s.length>0&&s.length<=80&&!/[\x00-\x1f\x7f]/.test(s);
  function baseline(a){
    samples.delete(a.id);
    const q=charts.find(c=>c.symbol===a.symbol&&c.fresh), account=chartSources.get(a.symbol), age=now()-chartsCheckedAt;
    if(q && account && age>=0 && age<=STALE_MS && now()<=chartValidUntil.get(a.symbol)) samples.set(a.id,{price:q.bid,account,time:now()});
  }
  async function tick(){
    if(busy)return;busy=true;
    try{
      if(storageError)return;
      let names;try{names=await fs.promises.readdir(folder);}catch{charts=[];chartSources.clear();chartValidUntil.clear();samples.clear();chartsCheckedAt=now();warning='Waiting for the MT5 local snapshot folder.';return;}
      const results=[],t=now();let older=0;
      for(const name of names.filter(x=>/^chart_\d+_-?\d+\.json$/.test(x)).slice(0,200)){
        try{
          let file=path.join(folder,name),stat=await fs.promises.lstat(file),age=t-stat.mtimeMs;
          if(!stat.isFile()||stat.isSymbolicLink()||stat.size>262144||age>STALE_MS||age< -5000)continue;
          const s=JSON.parse(await fs.promises.readFile(file,'utf8'));
          if(!s.account||typeof s.account.id!=='string'||typeof s.account.server!=='string')continue;
          if(s.openChartsVersion!==1||!Array.isArray(s.openCharts)||s.openCharts.length>200){older++;continue;}
          const account=crypto.createHash('sha256').update(JSON.stringify([s.account.id,s.account.server])).digest('hex');
          for(const q of s.openCharts){
            if(!q||!validSymbol(q.symbol)||typeof q.chartId!=='string'||!Number.isInteger(q.digits)||q.digits<0||q.digits>12)continue;
            const valid=q.fresh===true&&Number.isFinite(q.bid)&&q.bid>0&&Number.isFinite(q.ask)&&q.ask>=q.bid&&Number.isFinite(q.ageSeconds)&&q.ageSeconds>=-5&&q.ageSeconds+Math.max(0,age/1000)<=15;
            results.push({symbol:q.symbol,bid:valid?q.bid:null,ask:valid?q.ask:null,digits:q.digits,fresh:valid,account,updatedAt:stat.mtimeMs,validUntil:t+Math.max(0,STALE_MS-q.ageSeconds*1000-Math.max(0,age))});
          }
        }catch{/* invalid and transient snapshot: never use it as a quote */}
      }
      const symbols=new Map();for(const q of results){const arr=symbols.get(q.symbol)||[];arr.push(q);symbols.set(q.symbol,arr);}
      chartSources=new Map();chartValidUntil=new Map();chartsCheckedAt=t;
      charts=Array.from(symbols,([symbol,items])=>{
        let conflict=new Set(items.map(q=>q.account)).size>1, sorted=items.slice().sort((a,b)=>Number(b.fresh)-Number(a.fresh)||b.updatedAt-a.updatedAt),q=sorted[0];
        if(!conflict&&q.fresh){chartSources.set(symbol,q.account);chartValidUntil.set(symbol,q.validUntil);}
        return {symbol,digits:q.digits,bid:!conflict?q.bid:null,ask:!conflict?q.ask:null,fresh:!conflict&&q.fresh,conflict};
      }).sort((a,b)=>a.symbol.localeCompare(b.symbol));
      warning=charts.some(q=>q.conflict)?'A symbol is open on multiple accounts or brokers; alerts for that symbol are paused until the ambiguity is resolved.':!charts.length&&older?'Update and recompile the Monitoring EA to publish the open chart list.':!charts.length?'No fresh open-chart list. Attach the updated Monitoring EA to one chart in this MT5 terminal.':'';
      const hits=[];
      for(const a of state.alerts){
        if(a.status!=='pending'){samples.delete(a.id);continue;}
        const q=charts.find(c=>c.symbol===a.symbol&&c.fresh), account=chartSources.get(a.symbol);
        const sampleTime=now();
        if(!q||!account||sampleTime>chartValidUntil.get(a.symbol)){samples.delete(a.id);continue;}
        const previous=samples.get(a.id);
        const continuous=previous&&previous.account===account&&sampleTime>=previous.time&&sampleTime-previous.time<=STALE_MS;
        const hit=q.bid===a.targetPrice || (continuous && ((previous.price<a.targetPrice&&q.bid>a.targetPrice)||(previous.price>a.targetPrice&&q.bid<a.targetPrice)));
        samples.set(a.id,{price:q.bid,account,time:sampleTime});
        a.latestPrice=q.bid;a.lastCheckedAt=sampleTime;
        if(hit){hits.push({a,old:{...a}});a.status='triggered';a.triggeredPrice=q.bid;a.triggeredAt=sampleTime;a.acknowledgedAt=null;}
      }
      if(hits.length&&!save())for(const {a,old} of hits)Object.assign(a,old);
    }finally{busy=false;}
  }
  function input(x,existing){
    if(!x||!validSymbol(x.symbol)||!Number.isFinite(x.targetPrice)||x.targetPrice<=0||!Number.isFinite(x.initialPrice)||x.initialPrice<=0||typeof x.notes!=='string'||x.notes.length>500)throw Error('Invalid alert fields.');
    const chart=charts.find(q=>q.symbol===x.symbol&&q.fresh), age=now()-chartsCheckedAt;
    if(!chart||age<0||age>STALE_MS||now()>chartValidUntil.get(x.symbol))throw Error('Select an open chart with a fresh, unambiguous MT5 quote.');
    // Preserve any old reference/strategy fields as inert local history; new
    // alerts have none and all pending alerts use the same touch/cross rule.
    return {...existing,symbol:x.symbol,targetPrice:x.targetPrice,initialPrice:x.initialPrice,notes:x.notes.trim(),status:'pending',triggeredAt:null,triggeredPrice:null,acknowledgedAt:null,latestPrice:chart.bid,lastCheckedAt:now(),updatedAt:now()};
  }
  function mutate(x){if(storageError)throw Error(storageError);let old=JSON.stringify(state),a;
    if(x.action==='create'){if(state.alerts.length>=MAX)throw Error('Alert limit reached.');a=input(x.alert,{id:crypto.randomUUID(),createdAt:now()});state.alerts.unshift(a);}
    else {const i=state.alerts.findIndex(v=>v.id===x.id);if(i<0)throw Error('Alert not found.');a=state.alerts[i];
      if(x.action==='edit')state.alerts[i]=input(x.alert,a);
      else if(x.action==='delete')state.alerts.splice(i,1);
      else if(x.action==='acknowledge'){if(a.status!=='triggered')throw Error('Not triggered.');a.acknowledgedAt=now();}
      else if(x.action==='pause'){if(a.status!=='pending')throw Error('Only pending alerts can be paused.');a.status='paused';}
      else if(x.action==='resume'){if(a.status!=='paused')throw Error('Only paused alerts can be resumed.');a.status='pending';}
      else if(x.action==='rearm'){if(a.status!=='triggered')throw Error('Only triggered alerts can be rearmed.');a.status='pending';a.triggeredAt=null;a.triggeredPrice=null;a.acknowledgedAt=null;}
      else throw Error('Invalid action.');
    }
    if(!save()){state=JSON.parse(old);throw Error(storageError);}
    if(['create','edit','resume','rearm'].includes(x.action))baseline(x.action==='edit'?state.alerts.find(v=>v.id===x.id):a);
    else if(['pause','delete'].includes(x.action))samples.delete(x.id);
    return true;
  }
  const list=()=>({charts,alerts:state.alerts,warning,storageError,checkedAt:now()});
  function start(){if(!timer){tick().catch(()=>{});timer=setInterval(()=>tick().catch(()=>{}),1000);timer.unref();}}
  function stop(){if(timer)clearInterval(timer);timer=null;}
  return {start,stop,tick,list,mutate};
}
module.exports={createPriceAlertService};
