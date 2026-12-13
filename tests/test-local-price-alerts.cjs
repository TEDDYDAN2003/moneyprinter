const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createPriceAlertService}=require('../monitoring-bridge/price-alert-service.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mp-price-alerts-')),folder=path.join(root,'snapshots'),stateDir=path.join(root,'state');fs.mkdirSync(folder);let t=Date.now();
const file=path.join(folder,'chart_1_2.json');
const snapshot=(bid=100)=>({account:{id:'SECRET-ACCOUNT',server:'PRIVATE-BROKER'},openChartsVersion:1,openCharts:[{chartId:'2',symbol:'GOLD.m',bid,ask:bid+1,digits:2,ageSeconds:0,fresh:true},{chartId:'3',symbol:'EURUSD.pro',bid:1.1,ask:1.1001,digits:5,ageSeconds:0,fresh:true}]});
const write=(name,value)=>{fs.writeFileSync(name,JSON.stringify(value));fs.utimesSync(name,t/1000,t/1000);};
(async()=>{try{
 const s=createPriceAlertService({folder,stateDir,now:()=>t});
 const update=async(bid,sec=1)=>{t+=sec*1000;write(file,snapshot(bid));await s.tick();};
 const make=(target,initial=100)=>{s.mutate({action:'create',alert:{symbol:'GOLD.m',initialPrice:initial,targetPrice:target,notes:''}});return s.list().alerts[0].id;};
 const alert=id=>s.list().alerts.find(x=>x.id===id);
 const act=(action,id)=>s.mutate({action,id});
 write(file,snapshot());await s.tick();assert.equal(s.list().charts.length,2);assert.doesNotMatch(JSON.stringify(s.list()),/SECRET-ACCOUNT|PRIVATE-BROKER/);
 // Already above/below a target is not itself a crossing.
 let down=make(95);await update(99);assert.equal(alert(down).status,'pending');await update(94);assert.equal(alert(down).status,'triggered');assert.equal(alert(down).triggeredPrice,94);
 let up=make(100);await update(96);assert.equal(alert(up).status,'pending');await update(101);assert.equal(alert(up).status,'triggered');
 let touch=make(103);await update(103);assert.equal(alert(touch).status,'triggered');
 // Exact touch at creation is valid on next fresh evaluation; no false
 // threshold trigger when a target starts on the other side.
 let equal=make(103,103);await s.tick();assert.equal(alert(equal).status,'triggered');
 let pause=make(105,103);act('pause',pause);await update(106);assert.equal(alert(pause).status,'paused');act('resume',pause);await update(107);assert.equal(alert(pause).status,'pending');await update(104);assert.equal(alert(pause).status,'triggered');
 act('acknowledge',pause);assert.ok(alert(pause).acknowledgedAt);act('rearm',pause);await update(103);assert.equal(alert(pause).status,'pending');await update(106);assert.equal(alert(pause).status,'triggered');
 // Missing/stale snapshots reset the crossing baseline; no crossing is
 // invented over disconnected or long-unsampled intervals.
 let gap=make(110,106);t+=16000;await s.tick();assert.equal(alert(gap).status,'pending');assert.equal(s.list().charts.length,0);
 await update(112);assert.equal(alert(gap).status,'pending');await update(109);assert.equal(alert(gap).status,'triggered');
 let sleep=make(115,109);await update(116,20);assert.equal(alert(sleep).status,'pending');await update(114);assert.equal(alert(sleep).status,'triggered');
 // An account conflict pauses a symbol and destroys previous samples.
 let conflict=make(120,114);t+=1000;const other=path.join(folder,'chart_4_5.json');write(file,snapshot(114));const otherData=snapshot(121);otherData.account.id='other';write(other,otherData);await s.tick();assert.equal(s.list().charts.find(c=>c.symbol==='GOLD.m').conflict,true);assert.equal(alert(conflict).status,'pending');
 assert.throws(()=>make(120));fs.unlinkSync(other);await update(121);assert.equal(alert(conflict).status,'pending');await update(119);assert.equal(alert(conflict).status,'triggered');
 // A direct broker/account switch also starts a fresh baseline.
 let switched=make(120,119);t+=1000;const replacement=snapshot(121);replacement.account.id='new-account';write(file,replacement);await s.tick();assert.equal(alert(switched).status,'pending');
 t+=1000;replacement.openCharts[0].bid=119;replacement.openCharts[0].ask=120;write(file,replacement);await s.tick();assert.equal(alert(switched).status,'triggered');await update(119);
 // A server restart never bridges the unobserved interval, even though the
 // old latestPrice may be present in persisted local records.
 let restart=make(125,119);const restored=createPriceAlertService({folder,stateDir,now:()=>t});t+=1000;write(file,snapshot(126));await restored.tick();assert.equal(restored.list().alerts.find(a=>a.id===restart).status,'pending');t+=1000;write(file,snapshot(124));await restored.tick();assert.equal(restored.list().alerts.find(a=>a.id===restart).status,'triggered');
 // Existing directional records retain metadata but use the new symmetric rule.
 const stored=JSON.parse(fs.readFileSync(path.join(stateDir,'price-alerts.json'),'utf8'));
 stored.alerts.unshift({id:'legacy',symbol:'GOLD.m',condition:'above',initialPrice:124,targetPrice:120,positivePct:1,negativePct:2,strategy:'old',notes:'kept',status:'pending',createdAt:t});
 fs.writeFileSync(path.join(stateDir,'price-alerts.json'),JSON.stringify(stored));
 const legacy=createPriceAlertService({folder,stateDir,now:()=>t});await legacy.tick();assert.equal(legacy.list().alerts[0].status,'pending');t+=1000;write(file,snapshot(119));await legacy.tick();assert.equal(legacy.list().alerts[0].status,'triggered');assert.equal(legacy.list().alerts[0].strategy,'old');
 fs.unlinkSync(file);await legacy.tick();assert.equal(legacy.list().charts.length,0);
 console.log('PASS: bid equality, both-direction cross, no threshold trigger, overshoot, pause/rearm, stale gaps, restart, account conflict and legacy alerts. Synthetic snapshots only.');
}finally{fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1)});
