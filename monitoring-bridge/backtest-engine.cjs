'use strict';
// Pure replay simulator. This module never talks to a broker or sends orders.
// Prices are Bid; Ask is Bid + the explicitly configured fixed spread.
// It is not wired to the journal or MT5 yet.
const { randomUUID } = require('node:crypto');
// Indicative, editable price-unit spreads for London hours. These are modelling
// assumptions, not measured broker spreads or historically accurate quotes.
const LONDON_SPREADS = Object.freeze({XAUUSD:0.30, US30:2.0, USTEC100:2.0});
function defaultSpread(asset) {
  if(!Object.hasOwn(LONDON_SPREADS,asset)) fail('Unsupported asset; select XAUUSD, US30 or USTEC100 explicitly');
  return LONDON_SPREADS[asset];
}
const finite = x => typeof x === 'number' && Number.isFinite(x);
const copy = x => structuredClone(x);
const validPrice = x => finite(x) && x > 0;
const near = (a,b) => Math.abs(a-b) <= 1e-8 * Math.max(1,Math.abs(a),Math.abs(b));
function fail(message) { throw new Error(message); }

function validateConfig(c) {
  if (!c || typeof c.symbol !== 'string' || !c.symbol.trim()) fail('Symbol is required');
  if(c.tickValueCurrency!=='USD') fail('A verified USD tick value is required');
  for (const key of ['balance','tickSize','tickValue','volumeMin','volumeMax','volumeStep'])
    if (!finite(c[key]) || c[key]<=0) fail(`Invalid ${key}`);
  if (!finite(c.spread) || c.spread<0 || c.volumeMax<c.volumeMin) fail('Invalid spread or volume range');
  if (!Number.isSafeInteger(c.startTime) || c.startTime<=0 || !validPrice(c.startBid)) fail('Invalid initial replay quote');
  return copy(c);
}
function closeProfit(config, trade, exit) {
  return (exit-trade.entry)*(trade.side==='BUY'?1:-1)/config.tickSize*config.tickValue*trade.volume;
}
function currentValue(config, trade, bid) {
  return closeProfit(config,trade,trade.side==='BUY'?bid:bid+config.spread);
}
function onGrid(x, step) { return near(x/step, Math.round(x/step)); }
// Decide whether a drawing represents an immediate entry or a pending order.
// BUY triggers on Ask, SELL on Bid; historical bars are never inspected here.
function entryOrderType(side, target, bid, spread, tickSize) {
  if(!['BUY','SELL'].includes(side) || !validPrice(target) || !validPrice(bid) || !finite(spread) || !finite(tickSize) || tickSize<=0) fail('Invalid chart entry');
  const quote=side==='BUY'?bid+spread:bid;
  if(Math.abs(target-quote)<=tickSize*0.5+1e-10) return 'MARKET';
  return side==='BUY' ? (target<quote?'LIMIT':'STOP') : (target>quote?'LIMIT':'STOP');
}
function validateOrder(state, x) {
  if (!x || !['BUY','SELL'].includes(x.side) || !['MARKET','LIMIT','STOP'].includes(x.type)) fail('Invalid order side or type');
  const c=state.config, volume=x.volume;
  if (!finite(volume) || volume<c.volumeMin-1e-10 || volume>c.volumeMax+1e-10 || !onGrid(volume-c.volumeMin,c.volumeStep)) fail('Volume is outside symbol limits or step');
  const market=x.side==='BUY'?state.bid+c.spread:state.bid;
  const price=x.type==='MARKET'?market:x.price;
  if (!validPrice(price)) fail('Invalid entry price');
  if (x.type!=='MARKET' && !onGrid(price,c.tickSize)) fail('Pending entry must align to tick size');
  if (x.type==='LIMIT' && (x.side==='BUY'?price>=market:price<=market)) fail('Limit must be on the correct side of market');
  if (x.type==='STOP' && (x.side==='BUY'?price<=market:price>=market)) fail('Stop must be on the correct side of market');
  for (const key of ['sl','tp']) if (x[key]!=null && (!validPrice(x[key]) || !onGrid(x[key],c.tickSize))) fail(`Invalid ${key}`);
  const sl=x.sl??null,tp=x.tp??null;
  if (sl!==null && (x.side==='BUY'?sl>=price:sl<=price)) fail('Stop-loss must be on the loss side of entry');
  if (tp!==null && (x.side==='BUY'?tp<=price:tp>=price)) fail('Take-profit must be on the profit side of entry');
  // A market order's SL/TP must not already be triggered by the close quote.
  const exit=x.side==='BUY'?state.bid:state.bid+c.spread;
  if (x.type==='MARKET' && ((sl!==null && (x.side==='BUY'?exit<=sl:exit>=sl)) || (tp!==null && (x.side==='BUY'?exit>=tp:exit<=tp)))) fail('Stop-loss or take-profit already triggered');
  return { side:x.side,type:x.type,volume,price,sl,tp };
}
function triggerHit(trade, bid, spread) {
  const entryQuote=trade.side==='BUY'?bid+spread:bid;
  return trade.type==='LIMIT' ? (trade.side==='BUY'?entryQuote<=trade.price:entryQuote>=trade.price)
                              : (trade.side==='BUY'?entryQuote>=trade.price:entryQuote<=trade.price);
}
function exitHit(trade, bid, spread) {
  const quote=trade.side==='BUY'?bid:bid+spread;
  if(trade.sl!==null && (trade.side==='BUY'?quote<=trade.sl:quote>=trade.sl)) return 'SL';
  if(trade.tp!==null && (trade.side==='BUY'?quote>=trade.tp:quote<=trade.tp)) return 'TP';
  return null;
}
function entryBid(trade, spread) { return trade.price-(trade.side==='BUY'?spread:0); }
function exitBid(trade, price, spread) { return price-(trade.side==='SELL'?spread:0); }
// Run one OHLC path. Each trade uses the path most adverse to that trade; this
// is deliberately conservative, not a reconstruction of historical ticks.
function walkTrade(original, path, c, at) {
  const t=copy(original);
  const openAt=(bid,gap) => {
    const quote=t.side==='BUY'?bid+c.spread:bid;
    t.entry=gap ? quote : t.price; t.status='OPEN'; t.openedAt=at;
  };
  const closeAt=(bid,reason,gap) => {
    const quote=t.side==='BUY'?bid:bid+c.spread;
    t.exit=gap ? quote : (reason==='SL'?t.sl:t.tp);
    t.closedAt=at; t.reason=reason; t.pnl=closeProfit(c,t,t.exit); t.status='CLOSED';
  };
  const first=path[0];
  if (t.status==='PENDING' && triggerHit(t,first,c.spread)) openAt(first,true);
  if (t.status==='OPEN') { const why=exitHit(t,first,c.spread); if(why) closeAt(first,why,true); }
  for(let i=1;i<path.length && t.status!=='CLOSED';i++) {
    let a=path[i-1], b=path[i];
    if(t.status==='PENDING') {
      if(!triggerHit(t,b,c.spread)) continue;
      const cross=entryBid(t,c.spread);
      if ((cross<Math.min(a,b)-1e-10) || (cross>Math.max(a,b)+1e-10)) continue;
      openAt(cross,false); a=cross;
    }
    if(t.status==='OPEN') {
      const candidates=[];
      for(const [reason,value] of [['SL',t.sl],['TP',t.tp]]) {
        if(value===null) continue;
        const cross=exitBid(t,value,c.spread);
        if(cross>=Math.min(a,b)-1e-10 && cross<=Math.max(a,b)+1e-10 && exitHit(t,cross,c.spread)===reason)
          candidates.push({reason,cross,distance:Math.abs(cross-a)});
      }
      candidates.sort((x,y)=>x.distance-y.distance || (x.reason==='SL'?-1:1));
      if(candidates.length) closeAt(candidates[0].cross,candidates[0].reason,false);
    }
  }
  return t;
}
// OHLC can revisit a price even when the two simple extrema paths do not.
// For a pending order, assume the stop can be hit after entry whenever both
// levels were reachable; this is a lower-bound convention, not tick history.
function adversePendingStop(original,bar,c) {
  if(original.status!=='PENDING' || original.sl===null) return null;
  const reachableEntry=triggerHit(original,original.type==='LIMIT'
    ? (original.side==='BUY'?bar.low:bar.high)
    : (original.side==='BUY'?bar.high:bar.low),c.spread);
  const stopQuote=original.side==='BUY'?bar.low:bar.high+c.spread;
  const reachableStop=original.side==='BUY'?stopQuote<=original.sl:stopQuote>=original.sl;
  if(!reachableEntry || !reachableStop) return null;
  const t=copy(original), atOpen=triggerHit(t,bar.open,c.spread);
  t.entry=atOpen?(t.side==='BUY'?bar.open+c.spread:bar.open):t.price;
  t.openedAt=bar.time;t.status='OPEN';
  const openQuote=t.side==='BUY'?bar.open:bar.open+c.spread;
  const gapStop=atOpen && (t.side==='BUY'?openQuote<=t.sl:openQuote>=t.sl);
  t.exit=gapStop?openQuote:t.sl;t.closedAt=bar.time;t.reason='SL';
  t.pnl=closeProfit(c,t,t.exit);t.status='CLOSED';return t;
}
function outcomeValue(t,c,bid) {
  if(t.status==='CLOSED') return t.pnl;
  if(t.status==='OPEN') return currentValue(c,t,bid);
  return 0;
}
function createBacktest(config, saved=null) {
  const initial=validateConfig(config);
  let state={config:initial,balance:initial.balance,bid:initial.startBid,time:initial.startTime,orders:[]};
  let history=[];
  const record=() => { history.push(copy(state)); };
  if(saved!==null) {
    if(!saved || saved.version!==1 || !Array.isArray(saved.history) || !saved.history.length || saved.history.length>1000000) fail('Invalid saved simulation');
    let last=initial.startTime;
    for(const item of saved.history) {
      if(!item || JSON.stringify(item.config)!==JSON.stringify(initial) || !finite(item.balance) || !validPrice(item.bid) ||
         !Number.isSafeInteger(item.time) || item.time<last || !Array.isArray(item.orders)) fail('Invalid saved simulation history');
      last=item.time;
    }
    history=copy(saved.history); state=copy(history[history.length-1]);
  } else record();
  function summary() {
    const floating=state.orders.filter(x=>x.status==='OPEN').reduce((n,x)=>n+currentValue(state.config,x,state.bid),0);
    return {...copy(state),floating,equity:state.balance+floating};
  }
  function place(order) {
    const input=validateOrder(state,order);
    const x={id:randomUUID(),...input,status:input.type==='MARKET'?'OPEN':'PENDING',createdAt:state.time,entry:input.type==='MARKET'?input.price:null,openedAt:input.type==='MARKET'?state.time:null};
    if(typeof order.externalId==='string' && order.externalId) x.externalId=order.externalId;
    state.orders.push(x); record(); return copy(x);
  }
  function modify(id, patch) {
    const t=state.orders.find(x=>x.id===id); if(!t || (t.status!=='OPEN' && t.status!=='PENDING')) fail('Active order not found');
    const c=state.config, refPrice=t.status==='OPEN'?t.entry:t.price;
    const sl=patch.sl===undefined?t.sl:patch.sl;
    const tp=patch.tp===undefined?t.tp:patch.tp;
    if(t.status==='PENDING' && patch.price!==undefined) {
      const type=entryOrderType(t.side,patch.price,state.bid,c.spread,c.tickSize);
      const updated=validateOrder(state,{side:t.side,type,volume:t.volume,price:patch.price,sl,tp});
      Object.assign(t,updated);
      if(type==='MARKET') {t.status='OPEN';t.entry=updated.price;t.openedAt=state.time;}
      record();return copy(t);
    }
    for(const [name,val] of [['sl',sl],['tp',tp]]) {
      if(val!==null && (!validPrice(val) || !onGrid(val,c.tickSize))) fail(`Invalid ${name}`);
    }
    // Pending orders are validated against their intended entry. Open orders
    // are validated against the current executable close quote below, allowing
    // a stop at break-even or in profit once the market has moved.
    if(t.status==='PENDING' && sl!==null && (t.side==='BUY'?sl>=refPrice:sl<=refPrice)) fail('Stop-loss must be on the loss side of entry');
    if(t.status==='PENDING' && tp!==null && (t.side==='BUY'?tp<=refPrice:tp>=refPrice)) fail('Take-profit must be on the profit side of entry');
    if(t.status==='OPEN') {
      const exit=t.side==='BUY'?state.bid:state.bid+c.spread;
      if((sl!==null && (t.side==='BUY'?exit<=sl:exit>=sl)) || (tp!==null && (t.side==='BUY'?exit>=tp:exit<=tp))) fail('Stop-loss or take-profit already triggered');
    }
    t.sl=sl; t.tp=tp; record(); return copy(t);
  }
  function discard(id, reason='DELETED') {
    const t=state.orders.find(x=>x.id===id); if(!t || (t.status!=='OPEN' && t.status!=='PENDING')) return null;
    if(t.status==='PENDING') { t.status='CANCELLED'; t.cancelledAt=state.time; t.reason=reason; record(); return copy(t); }
    t.exit=t.side==='BUY'?state.bid:state.bid+state.config.spread;
    t.pnl=0; t.closedAt=state.time; t.reason=reason; t.status='CLOSED';
    record(); return copy(t);
  }
  function close(id, reason='MANUAL') {
    const t=state.orders.find(x=>x.id===id); if(!t || t.status!=='OPEN') fail('Open position not found');
    t.exit=t.side==='BUY'?state.bid:state.bid+state.config.spread;
    t.pnl=closeProfit(state.config,t,t.exit); t.closedAt=state.time; t.reason=reason; t.status='CLOSED';
    state.balance+=t.pnl;record();return copy(t);
  }
  function cancel(id, reason='MANUAL') {
    const t=state.orders.find(x=>x.id===id); if(!t || t.status!=='PENDING') fail('Pending order not found');
    t.status='CANCELLED'; t.cancelledAt=state.time; t.reason=reason; record();return copy(t);
  }
  function bar(b) {
    if(!b || !Number.isSafeInteger(b.time) || b.time<=state.time) fail('Replay bar must move forwards');
    if(!['open','high','low','close'].every(k=>validPrice(b[k])) || b.low>Math.min(b.open,b.close) || b.high<Math.max(b.open,b.close) || b.low>b.high) fail('Invalid OHLC bar');
    const c=state.config, paths=[[b.open,b.high,b.low,b.close],[b.open,b.low,b.high,b.close]];
    state.orders=state.orders.map(t=>{
      if(t.status!=='PENDING' && t.status!=='OPEN') return t;
      const a=walkTrade(t,paths[0],c,b.time), d=walkTrade(t,paths[1],c,b.time);
      // Tie resolves to a closed outcome for deterministic protection.
      const av=outcomeValue(a,c,b.close),dv=outcomeValue(d,c,b.close);
      let selected=av<dv?a:dv<av?d:(a.status==='CLOSED'?a:d);
      const worst=adversePendingStop(t,b,c);
      if(worst && worst.pnl<outcomeValue(selected,c,b.close)) selected=worst;
      if(selected.status==='CLOSED') state.balance+=selected.pnl;
      return selected;
    });
    state.bid=b.close; state.time=b.time; record(); return summary();
  }
  function rewind(time) {
    if(!Number.isSafeInteger(time) || time<initial.startTime || time>state.time) fail('Invalid rewind point');
    let i=history.length-1; while(i>=0 && history[i].time>time) i--;
    if(i<0 || history[i].time!==time) fail('Rewind target must be a recorded replay point');
    state=copy(history[i]);history=history.slice(0,i+1);return summary();
  }
  return {summary,place,modify,discard,close,cancel,bar,rewind,checkpoint:()=>({version:1,history:copy(history)})};
}
module.exports={createBacktest,defaultSpread,entryOrderType};
