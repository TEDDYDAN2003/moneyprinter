const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createShiftService,candidateLevels,describe,bodyFor}=require('../monitoring-bridge/shift-service.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'moneyprinter-shift-test-'));
let time=1000000, sends=[];
const saved={};for(const k of ['RESEND_API_KEY','MP_SHIFT_EMAIL_TO','RESEND_FROM_EMAIL','MP_SHIFT_MATCH_ATR']) saved[k]=process.env[k];
process.env.RESEND_API_KEY='test-local-only';process.env.MP_SHIFT_EMAIL_TO='recipient@example.test';process.env.RESEND_FROM_EMAIL='Test <onboarding@resend.dev>';
const base={schema:1,symbol:'TESTUSD',chartId:'101',account:{id:'SECRET_ACCOUNT_123',server:'BROKER'},ready:true,daily:'BULLISH',tickSize:0.1,atr:10,groups:[{direction:'BUY',levels:[{price:100,label:'BUY 1 H4 SNR',origin:123}]},{direction:'SELL',levels:[{price:110,label:'SELL 1 H4 OCL',origin:124}]}]};
const mk=(daily,buy,sell,chartId='101')=>({...base,daily,chartId,groups:[{direction:'BUY',levels:buy},{direction:'SELL',levels:sell}]});
const b=(n,p=100)=>({price:p,label:`BUY ${n} H4 SNR`,origin:123});
const s=(n,p=101)=>({price:p,label:`SELL ${n} H4 OCL`,origin:124});
(async()=>{try {
 let results=[{ok:true,status:200}];
 const svc=createShiftService({stateDir:dir,now:()=>time,send:async(event,cfg)=>{sends.push({event,cfg});return results.shift() || {ok:true,status:200};}});
 assert.equal(candidateLevels({...base,groups:[{direction:'BUY',levels:[b(2),{price:77,label:'PLAN ENTRY',origin:55}]}]}).BUY.length,1);
 assert.equal(svc.ingest(base,time),null); // fresh baseline
 time+=2000;assert.equal(svc.ingest(mk('BULLISH',[b(3)],[s(2,110)]),time),null); // rank changes ignored
 time+=2000;assert.equal(svc.ingest(mk('BULLISH',[b(2),b(1,98)],[s(1,110)]),time),null); // addition alone ignored
 time+=2000;const e=svc.ingest(mk('BULLISH',[b(1,98)],[s(1,101),s(2,110)]),time);
 assert.ok(e);assert.equal(e.reasons[0].kind,'POLARITY');assert.equal(e.reasons[0].from,'BUY');
 assert.equal(e.before.levels.BUY.length,2);assert.equal(e.after.levels.SELL.length,2);assert.equal(e.emailStatus,'queued');
 assert.doesNotMatch(bodyFor(e),/SECRET_ACCOUNT_123|10000|BROKER/);
 time+=2000;await svc.deliver();assert.equal(svc.list().events[0].emailStatus,'accepted');assert.equal(sends.length,1);
 assert.equal(svc.markRead(e.id),true);assert.ok(svc.list().events[0].readAt);
 const restored=createShiftService({stateDir:dir,now:()=>time,send:async()=>({ok:true,status:200})});
 assert.equal(restored.list().events.length,1);assert.ok(restored.list().events[0].readAt);
 assert.equal(restored.ingest(mk('BEARISH',[],[]),time),null); // no comparison across restart
 time+=2000;const daily=restored.ingest(mk('BULLISH',[],[]),time);assert.ok(daily.reasons.some(r=>r.kind==='DAILY'));
 time+=20000;assert.equal(restored.ingest(mk('BEARISH',[],[]),time),null); // no invented event after outage
 time+=1000;assert.equal(restored.ingest({...mk('BEARISH',[],[]),ready:false},time),null);
 time+=1000;assert.equal(restored.ingest(mk('BULLISH',[],[]),time),null); // no inference over an explicit disconnect
 // Unknown or review-only changes do not claim a bullish/bearish flip.
 const v=(daily)=>({daily,tickSize:.1,atr:10,levels:{BUY:[],SELL:[]}});
 assert.equal(describe(v('UNKNOWN'),v('BULLISH')).length,0);
 assert.equal(describe(v('BULLISH'),v('BULLISH / REVIEW')).length,0);
 assert.equal(describe(v('BULLISH / REVIEW'),v('BEARISH / H4 REVIEW BREAK'))[0].kind,'DAILY');
 assert.equal(describe(v('BULLISH / REVIEW'),v('BULLISH / H4 REVIEW BREAK')).length,0);
 const failedDir=fs.mkdtempSync(path.join(os.tmpdir(),'mp-shift-error-'));
 try {
  const broken=createShiftService({stateDir:failedDir,now:()=>time,send:async()=>({ok:false,status:403})});
  broken.ingest(base,time);time+=2000;const err=broken.ingest({...base,daily:'BEARISH'},time);await broken.deliver();
  assert.equal(broken.list().events[0].emailStatus,'failed');assert.equal(broken.retry(err.id),true);assert.equal(broken.list().events[0].emailStatus,'queued');
 } finally {fs.rmSync(failedDir,{recursive:true,force:true});}
 console.log('PASS: daily and candidate polarity, rank/addition suppression, unread persistence, no cross-gap invention, mocked email acceptance/failure/retry, no account in email');
} finally {for(const k of Object.keys(saved)) if(saved[k]===undefined) delete process.env[k];else process.env[k]=saved[k];fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1);});
