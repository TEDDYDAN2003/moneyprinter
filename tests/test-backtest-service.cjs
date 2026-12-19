'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createBacktestService}=require('../monitoring-bridge/backtest-service.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mp-backtest-')),folder=path.join(root,'replay'),stateDir=path.join(root,'state');fs.mkdirSync(folder);
const stream='stream_1_123_100_50',heart=path.join(folder,'replay_1_123.json'),log=path.join(folder,stream+'.csv');
const r={stream,sequence:0,streamOk:true,version:1,type:'replay-discovery',chartId:'123',source:'XAUUSD',replaySymbol:'RPL_XAUUSD',cursor:1000,bid:100,playing:false,snrEnabled:true,tickSize:.01,tickValue:1,volumeMin:.01,volumeMax:100,volumeStep:.01,accountCurrency:'USD'};
const write=()=>fs.writeFileSync(heart,JSON.stringify(r));
(async()=>{try {
 write();const s=createBacktestService({folder,stateDir});await s.poll();assert.equal(s.list().replays.length,1);
 await assert.rejects(s.start({replayId:'replay_1_123',asset:'XAUUSD',strategy:'SNR',timeframe:42,balance:1000}),/Invalid timeframe/);
 await s.start({replayId:'replay_1_123',asset:'XAUUSD',strategy:'SNR',timeframe:'15M',sessionName:'New York Session',balance:1000});assert.equal(s.list().session.balance,1000);assert.equal(s.list().session.timeframe,'15M');assert.equal(s.list().session.sessionName,'New York Session');
 await s.action({action:'place',order:{side:'BUY',type:'MARKET',volume:.1,sl:99,tp:101},expectedCursor:1000,expectedSequence:0});
 fs.writeFileSync(log,'1;B;1060;100;101.5;98.5;100\n');r.sequence=1;r.cursor=1060;r.bid=100;write();await s.poll();
 assert.equal(s.list().error,'');assert.equal(s.list().session.orders[0].reason,'SL');
 const restored=createBacktestService({folder,stateDir});await restored.poll();assert.equal(restored.list().session.orders[0].reason,'SL');assert.equal(restored.list().session.timeframe,'15M');assert.equal(restored.list().session.sessionName,'New York Session');
 fs.appendFileSync(log,'2;R;1000;0;0;0;0\n');r.sequence=2;r.cursor=1000;write();await restored.poll();
 assert.equal(restored.list().error,'');assert.equal(restored.list().session.orders[0].status,'OPEN');assert.equal(restored.list().session.balance,1000);
 await assert.rejects(restored.action({action:'close',id:restored.list().session.orders[0].id,expectedCursor:1060,expectedSequence:1}),/moved/);
 r.playing=true;write();await assert.rejects(restored.action({action:'close',id:restored.list().session.orders[0].id,expectedCursor:1000,expectedSequence:2}),/Pause/);
 r.playing=false;r.stream='stream_1_123_101_51';r.sequence=0;write();await restored.poll();
 assert.equal(restored.list().error,'');assert.equal(restored.list().session.stream,r.stream);
 const newLog=path.join(folder,r.stream+'.csv');r.sequence=1;write();fs.writeFileSync(newLog,'2;B;1060;100;101;99;100\n');await restored.poll();assert.match(restored.list().error,/invalid or missing/);
 await restored.end();assert.equal(restored.list().session,null);
 assert.equal(restored.list().archivedSessions[0].closeQuoteSource,'last-synchronized');assert.equal(restored.list().archivedSessions[0].orders[0].reason,'SESSION_END');
 // Large replay batches are consumed in bounded chunks; actions stay paused
 // until the simulated state has caught up with the acknowledged cursor.
 const folder2=path.join(root,'replay2'),state2=path.join(root,'state2');fs.mkdirSync(folder2);
 const r2={...r,stream:'stream_2_124_100_1',chartId:'124',sequence:0,cursor:1000,bid:100};
 const heart2=path.join(folder2,'replay_2_124.json');fs.writeFileSync(heart2,JSON.stringify(r2));
 const bounded=createBacktestService({folder:folder2,stateDir:state2});await bounded.poll();
 await bounded.start({replayId:'replay_2_124',asset:'XAUUSD',strategy:'SNR',balance:1000});
 let lines='';for(let i=1;i<=501;i++)lines+=`${i};B;${1000+i*60};100;101;99;100\n`;
 fs.writeFileSync(path.join(folder2,r2.stream+'.csv'),lines);r2.sequence=501;r2.cursor=1000+501*60;fs.writeFileSync(heart2,JSON.stringify(r2));
 await bounded.poll();assert.equal(bounded.list().session.sequence,500);assert.match(bounded.list().error,/Catching up/);
 await bounded.poll();assert.equal(bounded.list().session.sequence,501);assert.equal(bounded.list().error,'');
 console.log('PASS: local replay session, simulated orders, bar log, persistence, rollback and fail-closed synchronization');
}finally{fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1)});
