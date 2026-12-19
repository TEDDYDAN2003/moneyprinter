'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createBacktestService}=require('../monitoring-bridge/backtest-service.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mp-be-'));
async function run(side,via) {
 const folder=path.join(root,side),stateDir=path.join(root,side+'-state');fs.mkdirSync(folder);
 const stream='stream_1_123_100_50',heart=path.join(folder,'replay_1_123.json'),cmd=path.join(folder,'lst3_cmd_123.csv'),state=path.join(folder,'lst_state_123.txt'),log=path.join(folder,stream+'.csv');
 const r={stream,sequence:0,streamOk:true,version:1,type:'replay-discovery',chartId:'123',source:'XAUUSD',replaySymbol:'RPL_XAUUSD',cursor:1000,bid:100,playing:false,snrEnabled:true,tickSize:.01,tickValue:1,volumeMin:.01,volumeMax:100,volumeStep:.01,accountCurrency:'USD'};
 const beat=()=>fs.writeFileSync(heart,JSON.stringify(r));const status=()=>fs.readFileSync(state,'utf8').split('\n').find(x=>x.startsWith('STATUS;')).split(';');
 const send=(n,act,sl,tp)=>{const v=status();fs.appendFileSync(cmd,[n,act,side==='BUY'?'L1':'S1',side,.1,sl,tp,v[1],v[2],v[3],v[5],v[10],side==='BUY'?100.3:100].join(';')+'\r\n');};
 beat();const s=createBacktestService({folder,stateDir});await s.poll();send(1,'CREATE',side==='BUY'?99:102,side==='BUY'?105:95);await s.poll();const order=s.list().session.orders[0];assert.equal(order.status,'OPEN');
 fs.writeFileSync(log,side==='BUY'?'1;B;1060;100;101;99.5;101\n':'1;B;1060;100;100.5;98.5;99\n');r.sequence=1;r.cursor=1060;r.bid=side==='BUY'?101:99;beat();await s.poll();
 if(via==='chart') {send(2,'MODIFY',order.entry,side==='BUY'?105:95);await s.poll();assert.equal(status()[8],'OK');}
 else await s.action({action:'modify',id:order.id,sl:order.entry,tp:95,expectedCursor:1060,expectedSequence:1});
 assert.equal(s.list().session.orders[0].sl,order.entry);assert.match(fs.readFileSync(state,'utf8'),/;OPEN;/);
 fs.appendFileSync(log,side==='BUY'?'2;B;1120;101;101.5;100;100.5\n':'2;B;1120;99;100;98.5;99.2\n');r.sequence=2;r.cursor=1120;r.bid=side==='BUY'?100.5:99.2;beat();await s.poll();
 const closed=s.list().session.orders[0];assert.equal(closed.reason,'SL');assert.ok(Math.abs(closed.exit-order.entry)<1e-9);assert.ok(Math.abs(closed.pnl)<1e-9);assert.ok(Math.abs(s.list().session.balance-1000)<1e-9);
}
(async()=>{try{await run('BUY','chart');await run('SELL','browser');const mq=fs.readFileSync('replay-backtest/Indicators/LongShortTool.mq5','utf8');assert.match(mq,/STOP BREAK EVEN/);console.log('PASS: chart BUY and browser SELL break-even stop, actual M1 exit and zero simulated P/L');}finally{fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1)});
