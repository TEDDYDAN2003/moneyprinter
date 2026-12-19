'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createBacktestService}=require('../monitoring-bridge/backtest-service.cjs');
const {createBacktest}=require('../monitoring-bridge/backtest-engine.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mp-entry-'));
function fixture(name) {
 const folder=path.join(root,name),stateDir=path.join(root,name+'-state');fs.mkdirSync(folder);
 const stream='stream_1_123_100_50',heart=path.join(folder,'replay_1_123.json'),cmd=path.join(folder,'lst3_cmd_123.csv'),state=path.join(folder,'lst_state_123.txt'),log=path.join(folder,stream+'.csv');
 const r={stream,sequence:0,streamOk:true,version:1,type:'replay-discovery',chartId:'123',source:'XAUUSD',replaySymbol:'RPL_XAUUSD',cursor:1000,bid:100,playing:false,snrEnabled:true,tickSize:.01,tickValue:1,volumeMin:.01,volumeMax:100,volumeStep:.01,accountCurrency:'USD'};
 const beat=()=>fs.writeFileSync(heart,JSON.stringify(r));
 const status=()=>fs.readFileSync(state,'utf8').split('\n').find(x=>x.startsWith('STATUS;')).split(';');
 const send=(n,act,key,side,entry,sl,tp)=>{const v=status();fs.appendFileSync(cmd,[n,act,key,side,.1,sl,tp,v[1],v[2],v[3],v[5],v[10],entry].join(';')+'\r\n');};
 const s=createBacktestService({folder,stateDir});return {folder,s,r,beat,status,send,log,cmd};
}
(async()=>{try {
 for(const [name,side,entry,type,sl,tp,bar] of [
  ['buy-limit','BUY',99,'LIMIT',97,103,'100;100.5;98;98.5'],
  ['buy-stop','BUY',101,'STOP',99,105,'100;101;99.5;100.9'],
  ['sell-limit','SELL',101,'LIMIT',103,97,'100;101.5;99.5;100.5'],
  ['sell-stop','SELL',99,'STOP',102,95,'100;100.5;98.5;99']
 ]) {
  const x=fixture(name);x.beat();await x.s.poll();x.send(1,'CREATE',side==='BUY'?'L1':'S1',side,entry,sl,tp);await x.s.poll();
  let o=x.s.list().session.orders[0];assert.equal(o.type,type,name);assert.equal(o.price,entry);assert.equal(o.status,'PENDING');assert.equal(x.s.list().session.balance,1000);assert.equal(x.s.list().session.floating,0);
  const close=Number(bar.split(';')[3]);fs.writeFileSync(x.log,`1;B;1060;${bar}\n`);x.r.sequence=1;x.r.cursor=1060;x.r.bid=close;x.beat();await x.s.poll();o=x.s.list().session.orders[0];assert.equal(o.status,'OPEN',name);assert.equal(o.entry,entry,name);
 }
 // Exact executable quote opens immediately; a historical touch does not.
 {const x=fixture('historical');x.r.sequence=1;x.r.cursor=1060;fs.writeFileSync(x.log,'1;B;1060;100;101;98;100\n');x.beat();await x.s.poll();
  x.send(1,'CREATE','L1','BUY',99,97,103);await x.s.poll();assert.equal(x.s.list().session.orders[0].status,'PENDING');
  x.send(2,'CREATE','S2','SELL',100,102,95);await x.s.poll();assert.equal(x.s.list().session.orders[1].status,'OPEN');assert.equal(x.s.list().session.orders[1].entry,100);
 }
 // Dragging a pending line reclassifies it, and dragging it onto Ask opens it.
 {const x=fixture('edit');x.beat();await x.s.poll();x.send(1,'CREATE','L1','BUY',99,97,104);await x.s.poll();
  x.send(2,'MODIFY','L1','BUY',101,97,104);await x.s.poll();let o=x.s.list().session.orders[0];assert.equal(o.type,'STOP');assert.equal(o.price,101);assert.equal(o.status,'PENDING');
  x.send(3,'MODIFY','L1','BUY',100.3,97,104);await x.s.poll();o=x.s.list().session.orders[0];assert.equal(o.status,'OPEN');assert.equal(o.entry,100.3);assert.equal(o.type,'MARKET');
 }
 // Rewind restores a pending drawing and removes the later fill; a new touch can fill it again.
 {const x=fixture('rewind');x.beat();await x.s.poll();x.send(1,'CREATE','L1','BUY',99,97,104);await x.s.poll();
  fs.writeFileSync(x.log,'1;B;1060;100;100.5;98;98.5\n');x.r.sequence=1;x.r.cursor=1060;x.r.bid=98.5;x.beat();await x.s.poll();assert.equal(x.s.list().session.orders[0].status,'OPEN');
  fs.appendFileSync(x.log,'2;R;1000;0;0;0;0\n');x.r.sequence=2;x.r.cursor=1000;x.r.bid=100;x.beat();await x.s.poll();assert.equal(x.s.list().session.orders[0].status,'PENDING');assert.equal(x.s.list().session.balance,1000);
  fs.appendFileSync(x.log,'3;B;1060;100;100.5;98;98.5\n');x.r.sequence=3;x.r.cursor=1060;x.r.bid=98.5;x.beat();await x.s.poll();assert.equal(x.s.list().session.orders[0].status,'OPEN');
 }
 // A pending drawing can be deleted without changing the balance.
 {const x=fixture('cancel');x.beat();await x.s.poll();x.send(1,'CREATE','S1','SELL',101,103,97);await x.s.poll();x.send(2,'DELETE','S1','SELL',101,103,97);await x.s.poll();assert.equal(x.s.list().session.orders[0].status,'CANCELLED');assert.equal(x.s.list().session.balance,1000);}
 // An existing v2 session with a high old command counter can migrate without
 // dropping its open trade or interpreting old commands as new ones.
 {const name='migration',folder=path.join(root,name),stateDir=path.join(root,name+'-state');fs.mkdirSync(folder);fs.mkdirSync(stateDir);
  const config={symbol:'XAUUSD',tickValueCurrency:'USD',balance:1000,tickSize:.01,tickValue:1,volumeMin:.01,volumeMax:100,volumeStep:.01,spread:.3,startTime:1000,startBid:100};
  const engine=createBacktest(config);engine.place({side:'BUY',type:'MARKET',volume:.1,sl:99,tp:104,externalId:'123:L7'});
  const stream='stream_1_123_100_50',r={stream,sequence:0,streamOk:true,version:1,type:'replay-discovery',chartId:'123',source:'XAUUSD',replaySymbol:'RPL_XAUUSD',cursor:1000,bid:100,playing:false,snrEnabled:true,tickSize:.01,tickValue:1,volumeMin:.01,volumeMax:100,volumeStep:.01,accountCurrency:'USD'};
  fs.writeFileSync(path.join(folder,'replay_1_123.json'),JSON.stringify(r));fs.writeFileSync(path.join(folder,'lst_cmd_123.csv'),'19;CREATE;L7;BUY;0.1;99;104\n');
  fs.writeFileSync(path.join(stateDir,'chart-123.json'),JSON.stringify({seq:19,result:'ERROR',message:'Invalid or obsolete chart command'}));
  fs.writeFileSync(path.join(stateDir,'session.json'),JSON.stringify({version:1,id:'11111111-1111-4111-8111-111111111111',chartId:'123',replaySymbol:r.replaySymbol,stream,replayId:'replay_1_123',sequence:0,offset:0,config,asset:'XAUUSD',strategy:'test',lstSeq:19,checkpoint:engine.checkpoint()}));
  const s=createBacktestService({folder,stateDir});await s.poll();const status=fs.readFileSync(path.join(folder,'lst_state_123.txt'),'utf8').split('\n').find(v=>v.startsWith('STATUS;')).split(';');assert.equal(status[7],'0');assert.equal(status[8],'-');assert.equal(s.list().session.orders.length,1);
  fs.writeFileSync(path.join(folder,'lst3_cmd_123.csv'),[1,'MODIFY','L7','BUY',0,99.1,104,status[1],status[2],status[3],status[5],status[10],100.3].join(';')+'\n');await s.poll();assert.equal(s.list().session.orders[0].sl,99.1);assert.equal(s.list().session.orders.length,1);
 }
 // The new journal does not consume legacy/malformed entries from the old protocol.
 {const x=fixture('legacy');fs.writeFileSync(path.join(x.folder,'lst_cmd_123.csv'),'19;CREATE;L1;BUY;0.1;99;105\r\n');x.beat();await x.s.poll();assert.equal(x.status()[7],'0');assert.equal(x.status()[8],'-');assert.match(x.s.list().chartErrors[0].message,/Older indicator/);
  fs.writeFileSync(x.cmd,'1;CREATE;L1;BUY\r\n');await x.s.poll();assert.equal(x.status()[8],'ERROR');assert.match(x.status()[9],/expected 13 fields, received 4/);
  x.send(2,'CREATE','L2','BUY',100.3,99,105);await x.s.poll();assert.equal(x.status()[8],'OK');assert.equal(x.s.list().chartErrors.length,0);
 }
 const mq=fs.readFileSync('replay-backtest/Indicators/LongShortTool.mq5','utf8');assert.match(mq,/lst3_cmd_/);assert.match(mq,/double entry=at_price/);assert.match(mq,/tools\[i\]\.simStatus=="PENDING"/);assert.match(mq,/p\[11\]!="3"/);
 console.log('PASS: all four chart pending types, current quote, no historical lookback, pending entry edits and isolated legacy commands');
}finally{fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1)});
