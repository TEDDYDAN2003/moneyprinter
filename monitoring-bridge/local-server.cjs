// Dedicated loopback-only MoneyPrinter Monitoring instance. No remote bind.
const http = require('node:http');
process.env.NEXT_TELEMETRY_DISABLED = '1';
const next = require('next');
const { createShiftService } = require('./shift-service.cjs');
const { createPriceAlertService } = require('./price-alert-service.cjs');
const { createMt5JournalService } = require('./mt5-journal-service.cjs');
const { createBacktestService } = require('./backtest-service.cjs');
const port = 3210;
if (process.env.VERCEL) throw new Error('Monitoring must not run on Vercel.');
process.env.MP_MONITOR_LOCAL = '1';
process.env.MP_MONITOR_PORT = String(port);
const app = next({ dev: true, hostname: '127.0.0.1', port });
const handler = app.getRequestHandler();
app.prepare().then(() => {
  const shifts = createShiftService();
  shifts.start();
  const priceAlerts = createPriceAlertService();
  priceAlerts.start();
  const mt5Journal = createMt5JournalService();
  mt5Journal.start();
  const backtest = createBacktestService();
  backtest.startPolling();
  http.createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'; media-src 'self' blob:; img-src 'self' data: blob:; font-src 'self' data:; object-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'self'");
    if (req.headers.host !== `127.0.0.1:${port}`) { res.writeHead(403); res.end('Local host only'); return; }
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    if (url.pathname === '/') { res.writeHead(302, { Location: '/admin/monitoring' }); res.end(); return; }
    if (url.pathname === '/api/local-backtest') {
      res.setHeader('Content-Type','application/json; charset=utf-8');
      res.setHeader('Cross-Origin-Resource-Policy','same-origin');
      const origin=req.headers.origin;
      if(req.headers['x-mp-monitor']!=='same-origin' || req.headers['sec-fetch-site']!=='same-origin' || (origin && origin!==`http://127.0.0.1:${port}`)) {res.writeHead(403);res.end(JSON.stringify({error:'Local same-origin requests only.'}));return;}
      if(req.method==='GET') {
        backtest.poll().then(()=>{res.writeHead(200);res.end(JSON.stringify(backtest.list()));}).catch(()=>{res.writeHead(503);res.end(JSON.stringify({error:'Could not read replay state.'}));});return;
      }
      if(req.method!=='POST') {res.writeHead(405);res.end(JSON.stringify({error:'Method not allowed'}));return;}
      if(!(req.headers['content-type']||'').toLowerCase().startsWith('application/json')) {res.writeHead(415);res.end(JSON.stringify({error:'JSON required'}));return;}
      let body='',tooLarge=false;
      req.on('data',chunk=>{body+=chunk;if(body.length>8192){tooLarge=true;req.destroy();}});
      req.on('end',async()=>{
        if(tooLarge)return;
        try {
          const v=JSON.parse(body);let result;
          if(v.action==='start') result=await backtest.start(v);
          else if(v.action==='end') result=await backtest.end();
          else if(v.action==='configure') result=backtest.configure(v);
          else result=await backtest.action(v);
          res.writeHead(200);res.end(JSON.stringify(result));
        } catch(e) {res.writeHead(400);res.end(JSON.stringify({error:e.message||'Simulation request failed'}));}
      });return;
    }
    if (url.pathname === '/api/local-mt5-journal') {
      res.setHeader('Content-Type','application/json; charset=utf-8');
      res.setHeader('Cross-Origin-Resource-Policy','same-origin');
      const origin=req.headers.origin;
      if(req.headers['x-mp-monitor']!=='same-origin' || req.headers['sec-fetch-site']!=='same-origin' || (origin && origin!==`http://127.0.0.1:${port}`)) {res.writeHead(403);res.end(JSON.stringify({error:'Local same-origin requests only.'}));return;}
      if(req.method==='GET'){res.writeHead(200);res.end(JSON.stringify(mt5Journal.list()));return;}
      res.writeHead(405);res.end(JSON.stringify({error:'Method not allowed'}));return;
    }
    if (url.pathname === '/api/local-price-alerts') {
      res.setHeader('Content-Type','application/json; charset=utf-8');
      res.setHeader('Cross-Origin-Resource-Policy','same-origin');
      const origin=req.headers.origin;
      if(req.headers['x-mp-monitor']!=='same-origin' || req.headers['sec-fetch-site']!=='same-origin' || (origin && origin!==`http://127.0.0.1:${port}`)) {res.writeHead(403);res.end(JSON.stringify({error:'Local same-origin requests only.'}));return;}
      if(req.method==='GET'){res.writeHead(200);res.end(JSON.stringify(priceAlerts.list()));return;}
      if(req.method!=='POST'){res.writeHead(405);res.end(JSON.stringify({error:'Method not allowed'}));return;}
      if(!(req.headers['content-type']||'').toLowerCase().startsWith('application/json')){res.writeHead(415);res.end(JSON.stringify({error:'JSON required'}));return;}
      let body='',tooLarge=false;
      req.on('data',chunk=>{body+=chunk;if(body.length>8192){tooLarge=true;req.destroy();}});
      req.on('end',()=>{if(tooLarge)return;try{const data=JSON.parse(body);if(!data||typeof data.action!=='string')throw Error('Invalid request');priceAlerts.mutate(data);res.writeHead(200);res.end(JSON.stringify({ok:true}));}catch(err){res.writeHead(400);res.end(JSON.stringify({error:err.message||'Invalid request'}));}});return;
    }
    if (url.pathname === '/api/monitoring/shifts') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      const origin=req.headers.origin;
      if (req.headers['x-mp-monitor'] !== 'same-origin' || req.headers['sec-fetch-site'] !== 'same-origin' || (origin && origin !== `http://127.0.0.1:${port}`)) {
        res.writeHead(403); res.end(JSON.stringify({error:'Local same-origin requests only.'})); return;
      }
      if(req.method==='GET') { res.writeHead(200); res.end(JSON.stringify(shifts.list())); return; }
      if(req.method!=='POST') { res.writeHead(405); res.end(JSON.stringify({error:'Method not allowed'})); return; }
      if(!(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {res.writeHead(415);res.end(JSON.stringify({error:'JSON required'}));return;}
      let body='', tooLarge=false;
      req.on('data',chunk=>{ body+=chunk; if(body.length>2048) {tooLarge=true;req.destroy();} });
      req.on('end',()=>{
        if(tooLarge) return;
        try {
          const x=JSON.parse(body);
          if(!x || typeof x.id!=='string' || !/^[0-9a-f-]{36}$/.test(x.id) || !['read','retry'].includes(x.action)) {res.writeHead(400);res.end(JSON.stringify({error:'Invalid request'}));return;}
          const ok=x.action==='read'?shifts.markRead(x.id):shifts.retry(x.id);
          res.writeHead(ok?200:409);res.end(JSON.stringify(ok?{ok:true}:{error:'Could not update this shift.'}));
        } catch {res.writeHead(400);res.end(JSON.stringify({error:'Invalid request'}));}
      }); return;
    }
    if (!(url.pathname === '/admin/monitoring' || url.pathname === '/admin/alerts' || url.pathname === '/admin/journal' || url.pathname === '/api/monitoring' || url.pathname.startsWith('/_next/') || url.pathname === '/favicon.ico')) {
      res.writeHead(404); res.end('The local monitoring instance only serves Monitoring, Alerts, and Journal.'); return;
    }
    handler(req, res).catch(() => { if (!res.headersSent) res.writeHead(500); res.end('Local server error'); });
  }).listen(port, '127.0.0.1', () => console.log(`MoneyPrinter Monitoring: http://127.0.0.1:${port}/admin/monitoring\nRead-only, same computer only. Close this window to stop.`));
}).catch(err => { console.error('Unable to start local monitoring:', err); process.exit(1); });
