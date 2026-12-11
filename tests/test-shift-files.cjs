const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createShiftService}=require('../monitoring-bridge/shift-service.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mp-shift-files-'));
const folder=path.join(dir,'snapshots'),stateDir=path.join(dir,'state');fs.mkdirSync(folder);
const file=path.join(folder,'chart_1_2.json');
let now=Date.now();
const base={schema:1,symbol:'TEST',chartId:'2',account:{id:'1',server:'TEST'},ready:true,daily:'BULLISH',tickSize:.01,atr:1,groups:[]};
const write=x=>{fs.writeFileSync(file,typeof x==='string'?x:JSON.stringify(x));fs.utimesSync(file,now/1000,now/1000);};
(async()=>{try{
 const svc=createShiftService({folder,stateDir,now:()=>now});
 write(base);await svc.tick();
 now+=2000;write({...base,daily:'BEARISH'});await svc.tick();assert.equal(svc.list().events.length,1);
 fs.unlinkSync(file);now+=2000;await svc.tick();now+=2000;write(base);await svc.tick();assert.equal(svc.list().events.length,1,'missing file must rebaseline');
 now+=2000;write('{broken');await svc.tick();now+=2000;write({...base,daily:'BEARISH'});await svc.tick();assert.equal(svc.list().events.length,1,'corrupt file must rebaseline');
 now+=2000;write({...base,ready:false});await svc.tick();now+=2000;write(base);await svc.tick();assert.equal(svc.list().events.length,1,'not-ready file must rebaseline');
 now+=16000;await svc.tick();now+=2000;write({...base,daily:'BEARISH'});await svc.tick();assert.equal(svc.list().events.length,1,'stale file must rebaseline');
 now+=2000;write(base);await svc.tick();assert.equal(svc.list().events.length,2,'new live changes still generate shifts');
 console.log('PASS: file polling rebaselines after missing, corrupt, not-ready and stale snapshots');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1);});
