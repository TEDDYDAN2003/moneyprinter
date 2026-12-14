// Content, candle geometry and SSR smoke checks. This is not a browser test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const sourcePath = path.resolve('src/components/EntryConfluenceGuide.tsx');
const source = fs.readFileSync(sourcePath, 'utf8');
const js = ts.transpileModule(source + '\nexport { confirmations };\n', {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
}).outputText;
const mod = new Module(sourcePath, module);
mod.filename = sourcePath;
mod.paths = Module._nodeModulePaths(path.dirname(sourcePath));
// Stand in for decorative icons; Next bundles lucide's ESM in the actual app.
mod.require = function(name) {
  if (name === 'lucide-react') return new Proxy({}, { get: () => () => React.createElement('svg', { 'aria-hidden': true }) });
  return Module.prototype.require.call(this, name);
};
mod._compile(js, sourcePath);
const { default: Guide, confirmations } = mod.exports;
assert.deepEqual(confirmations.map(x => x.id), ['engulfing', 'rejection', 'mss', 'swing', 'failed-break']);
for (const item of confirmations) {
  assert.ok(item.title.length > 10, `${item.id} missing title`);
  for (const key of ['description','buy','sell','caution']) assert.ok(item[key].length > 25, `${item.id} missing ${key}`);
  assert.ok(item.candles.length >= 6, item.id);
  for (const {o,h,l,c} of item.candles) {
    assert.ok(h <= Math.min(o,c) && l >= Math.max(o,c), `${item.id}: malformed OHLC`);
    assert.ok([o,h,l,c].every(v => Number.isFinite(v) && v >= 60 && v <= 230), item.id);
  }
  // Exercise every selection and verify both sides render, including SVGs.
  const previous = React.useState;
  try {
    React.useState = () => [item.id, () => {}];
    const html = renderToStaticMarkup(React.createElement(Guide));
    assert.ok(html.includes(item.title), item.id);
    assert.ok(html.includes(item.buy) && html.includes(item.sell), `${item.id}: missing side-specific notes`);
    assert.ok(html.includes(`confirmation-grid-${item.id}-buy`) && html.includes(`confirmation-grid-${item.id}-sell`));
    assert.equal((html.match(/aria-pressed="true"/g) || []).length, 1, `${item.id}: selected control`);
  } finally { React.useState = previous; }
}
const engulf = confirmations[0].candles;
assert.ok(engulf[4].c < engulf[4].o && engulf[5].c > engulf[5].o, 'SELL engulfing has opposite candle directions');
assert.ok(engulf[5].o < engulf[4].c && engulf[5].c > engulf[4].o, 'SELL body engulfs previous body');
const reject = confirmations[1].candles[4];
assert.ok(Math.min(reject.o,reject.c)-reject.h > 2*Math.abs(reject.o-reject.c), 'long upper wick');
const mss = confirmations[2].candles;
assert.ok(mss[5].c > mss[3].l, 'SELL close breaks formed minor swing low');
const swing = confirmations[3].candles;
assert.ok(swing[5].h > swing[2].h, 'SELL later high is lower');
const failed = confirmations[4];
assert.ok(failed.candles[4].h < failed.level && failed.candles[4].c > failed.level, 'SELL failed break closes below resistance');
const page = fs.readFileSync('src/app/admin/strategy/snr-strategy/entry-guide/page.tsx', 'utf8');
assert.ok(page.includes('<EntryConfluenceGuide/>') && page.includes('href="#confirmations"'));
assert.ok(page.includes('Educational guide only'));
console.log('PASS: five selectable confirmation lessons, BUY/SELL SSR diagrams and illustrative candle geometry. Not a browser test.');
