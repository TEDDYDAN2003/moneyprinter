'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createBacktestService}=require('../monitoring-bridge/backtest-service.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mp-life-')),folder=path.join(root,'common'),stateDir=path.join(root,'state');fs.mkdirSync(folder);
const r={stream:'stream_1_123_100_50',sequence:0,streamOk:true,version:1,type:'replay-discovery',chartId:'123',source:'XAUUSD',replaySymbol:'RPL_XAUUSD',cursor:1000,bid:100,playing:false,snrEnabled:true,tickSize:.01,tickValue:1,volumeMin:.01,volumeMax:100,volumeStep:.01,accountCurrency:'USD'};
const heart=path.join(folder,'replay_1_123.json'),cmd=path.join(folder,'lst3_cmd_123.csv'),state=path.join(folder,'lst_state_123.txt');
const write=()=>fs.writeFileSync(heart,JSON.stringify(r));const st=()=>fs.readFileSync(state,'utf8').split('\n').find(x=>x.startsWith('STATUS;')).split(';');
function command(n,act,key,side,sl,tp,token) {const x=st();fs.appendFileSync(cmd,[n,act,key,side,.1,sl,tp,x[1],x[2],x[3],token??x[5],x[10],side==='BUY'?r.bid+0.3:r.bid].join(';')+'\r\n');}
(async()=>{try {
 write();let s=createBacktestService({folder,stateDir});await s.poll();await s.start({replayId:'replay_1_123',asset:'XAUUSD',strategy:'old',balance:1500});
 s.configure({strategy:'pullback',timeframe:'15M',sessionName:'New York Session'});assert.equal(s.list().session.strategy,'pullback');
 await s.action({action:'place',order:{side:'BUY',type:'MARKET',volume:.1},expectedCursor:1000,expectedSequence:0});
 command(1,'CREATE','L1','BUY',99,110);await s.poll();command(2,'CREATE','S2','SELL',102,90);await s.poll();
 assert.equal(s.list().session.orders.filter(x=>x.status==='OPEN').length,3);const token=st()[5];
 // Removal is accepted while playing, closes only chart trades, and realizes zero.
 r.playing=true;write();await s.poll();command(3,'REMOVE','L0','BUY',0,0);await s.poll();
 let orders=s.list().session.orders;assert.equal(st()[8],'OK');assert.equal(s.list().session.balance,1500);
 assert.equal(orders.filter(x=>x.reason==='INDICATOR_REMOVED'&&x.pnl===0).length,2);
 assert.equal(orders.filter(x=>x.status==='OPEN').length,1);assert.equal(orders.find(x=>x.status==='OPEN').externalId,undefined);
 // A stale removal token cannot affect the current session.
 command(4,'REMOVE','L0','BUY',0,0,'00000000-0000-4000-8000-000000000000');await s.poll();assert.equal(st()[8],'ERROR');assert.equal(s.list().session.orders.filter(x=>x.status==='OPEN').length,1);
 // Simulate a prior partial archive: ending is retryable and keeps both files.
 const archive=path.join(stateDir,'sessions');fs.mkdirSync(archive);const id=s.list().session.id;
 fs.copyFileSync(path.join(stateDir,'session.json'),path.join(archive,id+'.json'));
 fs.unlinkSync(heart);await s.end();assert.equal(s.list().session,null);
 const logs=s.list().archivedSessions;assert.equal(logs.length,1);assert.equal(logs[0].strategy,'pullback');assert.equal(logs[0].timeframe,'15M');assert.equal(logs[0].sessionName,'New York Session');
 assert.equal(logs[0].closeQuoteSource,'last-synchronized');assert.equal(logs[0].orders.find(x=>!x.externalId).reason,'SESSION_END');
 assert.ok(Math.abs(logs[0].balance-1497)<1e-7);assert.equal(fs.readdirSync(archive).filter(x=>x.endsWith('.json')).length,2);
 s=createBacktestService({folder,stateDir});assert.equal(s.list().session,null);assert.equal(s.list().archivedSessions.length,1);
 // A removal request remains actionable if the controller disappears first.
 write();r.playing=false;write();await s.poll();await s.start({replayId:'replay_1_123',asset:'XAUUSD',strategy:'again',balance:1000});await s.poll();
 command(5,'CREATE','L5','BUY',99,110);await s.poll();assert.equal(s.list().session.orders[0].status,'OPEN');
 command(6,'REMOVE','L0','BUY',0,0);fs.unlinkSync(heart);await s.poll();assert.equal(s.list().session.orders[0].reason,'INDICATOR_REMOVED');assert.equal(s.list().session.balance,1000);
 console.log('PASS: metadata, per-drawing removal while playing/offline, zero balance impact, stale fencing, retryable archive, last-known market close and durable logs');
}finally{fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1)});
