'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createReplayDiscovery}=require('../monitoring-bridge/replay-discovery-service.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mp-replay-discovery-'));let now=Date.now();
const data={stream:'stream_1_123_100_50',sequence:0,streamOk:true,version:1,type:'replay-discovery',chartId:'123',source:'XAUUSD',replaySymbol:'RPL_XAUUSD',cursor:1700000000,bid:2000,playing:false,snrEnabled:true,tickSize:.01,tickValue:1,volumeMin:.01,volumeMax:100,volumeStep:.01,accountCurrency:'USD'};
const write=(name,x)=>{const f=path.join(dir,name);fs.writeFileSync(f,typeof x==='string'?x:JSON.stringify(x));fs.utimesSync(f,now/1000,now/1000);};
(async()=>{try {
 const svc=createReplayDiscovery({folder:dir,now:()=>now});
 write('replay_1_123.json',data);write('replay_1_456.json',{...data,chartId:'456',source:'US30',replaySymbol:'RPL_US30'});
 write('chart_1_2.json',data);write('replay_1_789.json','{broken');
 await svc.tick();assert.equal(svc.list().length,2);assert.equal(svc.list()[1].source,'XAUUSD');
 fs.symlinkSync(path.join(dir,'replay_1_123.json'),path.join(dir,'replay_1_999.json'));await svc.tick();assert.equal(svc.list().length,2);
 write('replay_1_456.json',{...data,cursor:-1});await svc.tick();assert.equal(svc.list().length,1);
 now+=16000;await svc.tick();assert.equal(svc.list().length,0);
 console.log('PASS: replay discovery validates fresh controller files, rejects stale, invalid and symlinked data');
} finally {fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1)});
