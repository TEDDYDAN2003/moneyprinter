'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createBacktestService}=require('../monitoring-bridge/backtest-service.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mp-chart-tool-')),folder=path.join(root,'replay'),stateDir=path.join(root,'state');fs.mkdirSync(folder);
const stream='stream_1_123_100_50',heart=path.join(folder,'replay_1_123.json'),log=path.join(folder,stream+'.csv'),cmd=path.join(folder,'lst3_cmd_123.csv'),state=path.join(folder,'lst_state_123.txt');
const r={stream,sequence:0,streamOk:true,version:1,type:'replay-discovery',chartId:'123',source:'XAUUSD',replaySymbol:'RPL_XAUUSD',cursor:1000,bid:100,playing:false,snrEnabled:true,tickSize:.01,tickValue:1,volumeMin:.01,volumeMax:100,volumeStep:.01,accountCurrency:'USD'};
const heartbeat=()=>fs.writeFileSync(heart,JSON.stringify(r));
const status=()=>fs.readFileSync(state,'utf8').split('\n').find(x=>x.startsWith('STATUS;')).split(';');
function send(seq,act,key,side,vol,sl,tp,overrides={}) {
 const q=status(); const line=[seq,act,key,side,vol,sl,tp,overrides.stream??q[1],overrides.sequence??q[2],overrides.cursor??q[3],overrides.token??q[5],overrides.stamp??q[10],overrides.entry??(side==='BUY'?r.bid+0.3:r.bid)].join(';')+'\n';
 fs.appendFileSync(cmd,line);
}
(async()=>{try {
 heartbeat();let s=createBacktestService({folder,stateDir});await s.poll();
 assert.equal(status()[6],'1');assert.equal(status()[5],'NONE');
 send(1,'CREATE','L1','BUY',.1,99,110);await s.poll();
 assert.equal(status()[8],'OK');assert.equal(status()[7],'1');assert.equal(s.list().session.orders.length,1);
 assert.equal(s.list().session.orders[0].entry,100.3);assert.equal(s.list().session.balance,1000);
 assert.match(fs.readFileSync(state,'utf8'),/ORDER;L1;.*;BUY;OPEN;100.3;99;110/);
 // Never replay an acknowledged CREATE after service restart.
 s=createBacktestService({folder,stateDir});await s.poll();assert.equal(s.list().session.orders.length,1);assert.equal(status()[7],'1');
 // A stale replay cursor must be rejected without a trade.
 send(2,'CREATE','S2','SELL',.1,102,90,{cursor:940});await s.poll();assert.equal(status()[8],'ERROR');assert.match(status()[9],/changed/);assert.equal(s.list().session.orders.length,1);
 // A partially written command is not consumed.
 fs.appendFileSync(cmd,'3;CREATE;S3');await s.poll();assert.equal(status()[7],'2');
 fs.appendFileSync(cmd,';SELL;0.1;102;90;'+[r.stream,r.sequence,r.cursor,status()[5],status()[10],r.bid].join(';')+'\n');await s.poll();assert.equal(status()[8],'OK');assert.equal(s.list().session.orders.length,2);
 // Closing the second trade by deleting its drawing does not change balance.
 send(4,'DELETE','S3','SELL',0,102,90);await s.poll();assert.equal(s.list().session.orders[1].reason,'DELETED');assert.equal(s.list().session.orders[1].pnl,0);assert.equal(s.list().session.balance,1000);
 // Replay catch-up happens BEFORE command validation, and stale commands fail.
 send(5,'MODIFY','L1','BUY',0,99.5,110);
 fs.writeFileSync(log,'1;B;1060;100;102;99.5;101\n');r.sequence=1;r.cursor=1060;r.bid=101;heartbeat();await s.poll();
 assert.equal(s.list().session.time,1060);assert.equal(status()[8],'ERROR');assert.equal(s.list().session.orders[0].sl,99);
 // Browser and chart can move an open stop past entry, but not past the quote.
 const id=s.list().session.orders[0].id;
 await s.action({action:'modify',id,sl:100.5,tp:110,expectedCursor:1060,expectedSequence:1});
 assert.equal(s.list().session.orders[0].sl,100.5);assert.match(fs.readFileSync(state,'utf8'),/;100.5;110;/);
 send(6,'MODIFY','L1','BUY',0,100.7,110);await s.poll();assert.equal(status()[8],'OK');assert.equal(s.list().session.orders[0].sl,100.7);
 send(7,'MODIFY','L1','BUY',0,101.1,110);await s.poll();assert.equal(status()[8],'ERROR');assert.equal(s.list().session.orders[0].sl,100.7);
 r.playing=true;heartbeat();await s.poll();assert.equal(status()[6],'0');send(8,'DELETE','L1','BUY',0,100.7,110);await s.poll();assert.equal(status()[8],'ERROR');assert.equal(s.list().session.orders[0].status,'OPEN');
 r.playing=false;heartbeat();await s.poll();send(9,'DELETE','L1','BUY',0,100.7,110);await s.poll();assert.equal(status()[8],'OK');assert.equal(s.list().session.balance,1000);assert.equal(s.list().session.orders[0].pnl,0);
 // Rewind restores state as of the old bar; later actions disappear.
 fs.appendFileSync(log,'2;R;1000;0;0;0;0\n');r.sequence=2;r.cursor=1000;r.bid=100;heartbeat();await s.poll();assert.equal(s.list().session.orders[0].status,'OPEN');assert.equal(s.list().session.orders[0].sl,99);assert.equal(s.list().session.balance,1000);
 await s.end();await s.poll();assert.equal(s.list().session,null); // old CREATEs cannot re-open
 s=createBacktestService({folder,stateDir});await s.poll();assert.equal(s.list().session,null);assert.equal(status()[7],'9');
 send(10,'CREATE','L10','BUY',.1,99,110,{stamp:1});await s.poll();assert.equal(status()[8],'ERROR');assert.equal(s.list().session,null);
 // Unsupported assets must never silently become XAUUSD.
 r.source='EURUSD';heartbeat();await s.poll();assert.equal(status()[6],'0');send(11,'CREATE','L11','BUY',.1,99,110);await s.poll();assert.equal(status()[8],'ERROR');assert.equal(s.list().session,null);
 // A browser-configured balance is retained, and an attached chart trade is
 // closed by its stop on a revealed bar (not merely by a DELETE command).
 const f2=path.join(root,'other'),d2=path.join(root,'otherstate');fs.mkdirSync(f2);
 const r2={...r,chartId:'456',stream:'stream_2_456_100_50',source:'US30',replaySymbol:'RPL_US30',sequence:0,cursor:2000,bid:100,playing:false};
 const h2=path.join(f2,'replay_2_456.json'),c2=path.join(f2,'lst3_cmd_456.csv'),t2=path.join(f2,'lst_state_456.txt');
 const heart2=()=>fs.writeFileSync(h2,JSON.stringify(r2));const st2=()=>fs.readFileSync(t2,'utf8').split('\n').find(x=>x.startsWith('STATUS;')).split(';');
 const send2=(n,act,key,sl,tp)=>{const st=st2();fs.appendFileSync(c2,[n,act,key,'SELL',.1,sl,tp,st[1],st[2],st[3],st[5],st[10],r2.bid].join(';')+'\n');};
 heart2();const b=createBacktestService({folder:f2,stateDir:d2});await b.poll();
 await b.start({replayId:'replay_2_456',asset:'US30',strategy:'test',balance:2500});
 send2(1,'CREATE','S1',105,90);await b.poll();assert.equal(st2()[8],'OK');assert.equal(b.list().session.balance,2500);
 const bid=b.list().session.orders[0].id;
 await b.action({action:'modify',id:bid,sl:null,tp:90,expectedCursor:2000,expectedSequence:0});
 assert.match(fs.readFileSync(t2,'utf8'),/;100;0;90;/); // removed SL is sent back to chart
 send2(2,'MODIFY','S1',0,91);await b.poll();assert.equal(b.list().session.orders[0].sl,null);assert.equal(b.list().session.orders[0].tp,91);
 send2(3,'MODIFY','S1',105,91);await b.poll();
 fs.writeFileSync(path.join(f2,r2.stream+'.csv'),'1;B;2060;100;104;99;100\n');r2.cursor=2060;r2.sequence=1;heart2();await b.poll();
 assert.equal(b.list().session.orders[0].reason,'SL');assert.equal(b.list().session.balance,2450);assert.match(fs.readFileSync(t2,'utf8'),/;CLOSED;.*;SL;/);
 // Corrupted durable acknowledgements fail closed; old trades cannot replay.
 fs.writeFileSync(path.join(d2,'chart3-456.json'),'{bad');await b.poll();assert.equal(st2()[6],'0');assert.equal(st2()[8],'ERROR');
 const mq=fs.readFileSync(path.join(__dirname,'../replay-backtest/Indicators/LongShortTool.mq5'),'utf8');
 assert.match(mq,/DoubleToString\(t.entry,_Digits\)/);assert.match(mq,/FILE_BIN\|FILE_ANSI\|FILE_COMMON\|FILE_SHARE_READ/);assert.match(mq,/ArchiveTool\(idx\)/);assert.match(mq,/RestoreArchived\(p\[1\]\)/);assert.match(mq,/g_pending=v/);assert.match(mq,/SyncAll\(true\)/);
 assert.doesNotMatch(mq,/\bFileTruncate\s*\(/);assert.match(mq,/FileMove\(tmp,FILE_COMMON,g_cmdFile,FILE_COMMON\|FILE_REWRITE\)/);
 assert.doesNotMatch(mq,/\b(?:OrderSend|OrderSendAsync|CTrade)\s*\(/);
 console.log('PASS: chart protocol create, acknowledgements, reload, stale and partial commands, catch-up, chart/browser SL edits, deletion, rewind, stop fill, balance and unsupported asset');
} finally {fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1)});
