const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const source = fs.readFileSync('src/lib/monitoring/types.ts','utf8');
const js = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const scope = {exports:{}}; vm.runInNewContext(js,scope);
const {buildRows} = scope.exports;
const snapshot = JSON.parse(fs.readFileSync('tests/monitor-fixtures/chart_123_456.json','utf8'));
snapshot.fileUpdatedAt=Date.now(); snapshot.stale=false;
function chart(symbol,status,time,distance,overrides={}) {return {...snapshot, symbol, ...overrides, groups:[{...snapshot.groups[0],status,statusAtUtc:time,distanceAtr:distance}]};}
let result=buildRows([chart('C','NORMAL',0,.01),chart('D','WAITING',30,.1),chart('A','POTENTIAL_ENTRY',20,.9),chart('B','POTENTIAL_ENTRY',40,4),chart('Z','POTENTIAL_ENTRY',99,.01,{stale:true})]);
assert.equal(result.map(r=>r.snapshot.symbol).join(','),'B,A,D,C,Z');
result=buildRows([chart('X','WAITING',1,.1,{chartId:'a'}),chart('X','POTENTIAL_ENTRY',2,1,{chartId:'b'})]);
assert.equal(result.length,1); assert.equal(result[0].group.status,'POTENTIAL_ENTRY'); assert.equal(result[0].chartCount,2);
assert.equal(scope.exports.STALE_MS,15000);
console.log('PASS: priority, potential recency, waiting, normalized proximity, stale-last, and duplicate-symbol reduction');
