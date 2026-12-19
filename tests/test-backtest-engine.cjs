'use strict';
const assert=require('node:assert/strict');
const {createBacktest,defaultSpread}=require('../monitoring-bridge/backtest-engine.cjs');
assert.equal(defaultSpread('XAUUSD'),.30);assert.equal(defaultSpread('US30'),2);assert.equal(defaultSpread('USTEC100'),2);assert.throws(()=>defaultSpread('UNKNOWN'));
const cfg={symbol:'TEST',tickValueCurrency:'USD',balance:1000,tickSize:.01,tickValue:1,volumeMin:.01,volumeMax:10,volumeStep:.01,spread:.2,startTime:1000,startBid:100};
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const mk=()=>createBacktest(cfg);
const candle=(time,open,high,low,close)=>({time,open,high,low,close});
{
 const x=mk(),t=x.place({side:'BUY',type:'MARKET',volume:.1,sl:99,tp:101});
 approx(t.entry,100.2);approx(x.summary().equity,998);x.bar(candle(1060,100,100.5,99.5,100.4));
 const r=x.close(t.id);approx(r.pnl,2);approx(x.summary().balance,1002);
 assert.throws(()=>x.close(t.id));
}
{
 const x=mk();x.place({side:'SELL',type:'MARKET',volume:.1,sl:101,tp:99});
 x.bar(candle(1060,100,101.2,98.5,100));const t=x.summary().orders[0];
 assert.equal(t.reason,'SL');approx(t.exit,101);approx(t.pnl,-10);approx(x.summary().balance,990);
}
{
 const x=mk();x.place({side:'BUY',type:'MARKET',volume:.1,sl:99,tp:101});
 x.bar(candle(1060,98.5,100,98,99));const t=x.summary().orders[0];
 assert.equal(t.reason,'SL');approx(t.exit,98.5);approx(t.pnl,-17);
}
{
 const x=mk();x.place({side:'BUY',type:'LIMIT',price:99,volume:.1,sl:98,tp:101});
 x.bar(candle(1060,100,102,97,100));const t=x.summary().orders[0];assert.equal(t.reason,'SL');approx(t.entry,99);approx(t.exit,98);
}
{
 const x=mk();x.place({side:'BUY',type:'LIMIT',price:99,volume:.1});
 x.bar(candle(1060,98.5,99.5,98,99));const t=x.summary().orders[0];assert.equal(t.status,'OPEN');approx(t.entry,98.7);
}
{
 const x=mk();x.place({side:'BUY',type:'STOP',price:101,volume:.1});
 x.bar(candle(1060,102,103,101,102));approx(x.summary().orders[0].entry,102.2);
}
{
 const x=mk(),p=x.place({side:'SELL',type:'LIMIT',price:101,volume:.1});
 x.bar(candle(1060,100,101.5,99,101));assert.equal(x.summary().orders[0].status,'OPEN');
 x.rewind(1000);assert.equal(x.summary().orders[0].status,'PENDING');approx(x.summary().balance,1000);
 x.cancel(p.id);assert.equal(x.summary().orders[0].status,'CANCELLED');
 assert.throws(()=>x.rewind(1060));assert.throws(()=>x.bar(candle(940,100,101,99,100)));
}
{
 const x=mk();assert.throws(()=>x.place({side:'BUY',type:'LIMIT',price:102,volume:.1}));
 assert.throws(()=>x.place({side:'BUY',type:'MARKET',volume:.015}));
 assert.throws(()=>x.place({side:'SELL',type:'MARKET',volume:.1,sl:99}));
 assert.throws(()=>x.bar(candle(1060,100,99,101,100)));assert.equal(x.summary().orders.length,0);
}
{
 const x=mk();x.place({side:'SELL',type:'STOP',price:99,volume:.1,sl:100,tp:98});
 x.bar(candle(1060,100,101,97,100));assert.equal(x.summary().orders[0].reason,'SL');
}
// All six order types and both quote sides, independently.
for(const side of ['BUY','SELL']) for(const type of ['MARKET','LIMIT','STOP']) {
 const x=mk();const price=type==='LIMIT'?(side==='BUY'?99:101):type==='STOP'?(side==='BUY'?101:99):undefined;
 x.place({side,type,volume:.1,price});
 x.bar(candle(1060,100,102,98,100));
 assert.equal(x.summary().orders[0].status,'OPEN',`${side} ${type}`);
}
// Rewind must undo both realized profit and the simulated trade's close.
{
 const x=mk(),t=x.place({side:'BUY',type:'MARKET',volume:.1});
 x.bar(candle(1060,100,102,100,101));const before=x.summary();
 x.close(t.id);assert.notEqual(x.summary().balance,1000);
 x.bar(candle(1120,101,103,100,102));x.rewind(1060);
 // Manual close occurred at this same replay point and therefore survives.
 assert.equal(x.summary().orders[0].status,'CLOSED');
 x.rewind(1000);assert.equal(x.summary().orders[0].status,'OPEN');approx(x.summary().balance,1000);
 approx(before.floating,8);
}

{
 const a=mk();a.place({side:'BUY',type:'MARKET',volume:.1});a.bar(candle(1060,100,101,99,100.5));
 const saved=JSON.parse(JSON.stringify(a.checkpoint()));const b=createBacktest(cfg,saved);
 assert.deepEqual(b.summary(),a.summary());b.rewind(1000);assert.equal(b.summary().time,1000);
 saved.history[0].balance='invalid';assert.throws(()=>createBacktest(cfg,saved));
}
// Open positions may move a stop to break-even or profit, but not beyond
// the current executable quote. Pending-order entry-side checks stay intact.
{
 const x=mk(),t=x.place({side:'BUY',type:'MARKET',volume:.1,sl:99,tp:103});
 x.bar(candle(1060,100,102,99.5,101.5));
 x.modify(t.id,{sl:100.2});x.modify(t.id,{sl:101});
 assert.throws(()=>x.modify(t.id,{sl:101.6}),/triggered/);
 const pending=x.place({side:'BUY',type:'LIMIT',price:100,volume:.1,sl:99});
 assert.throws(()=>x.modify(pending.id,{sl:100}),/loss side/);
}
{
 const x=mk(),t=x.place({side:'SELL',type:'MARKET',volume:.1,sl:102,tp:97});
 x.bar(candle(1060,100,100.5,98,98.5));
 x.modify(t.id,{sl:100});x.modify(t.id,{sl:99});
 assert.throws(()=>x.modify(t.id,{sl:98.6}),/triggered/);
}
assert.throws(()=>createBacktest({...cfg,tickValueCurrency:'EUR'}));
console.log('PASS: six order types, spread, gap fills, conservative M1 stops, P/L, validation, USD tick value and rewind');
