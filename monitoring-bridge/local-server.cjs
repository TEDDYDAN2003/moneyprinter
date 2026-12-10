// Dedicated loopback-only MoneyPrinter Monitoring instance. No remote bind.
const http = require('node:http');
process.env.NEXT_TELEMETRY_DISABLED = '1';
const next = require('next');
const port = 3210;
if (process.env.VERCEL) throw new Error('Monitoring must not run on Vercel.');
process.env.MP_MONITOR_LOCAL = '1';
process.env.MP_MONITOR_PORT = String(port);
const app = next({ dev: true, hostname: '127.0.0.1', port });
const handler = app.getRequestHandler();
app.prepare().then(() => {
  http.createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'; media-src 'self' blob:; img-src 'self' data:; font-src 'self' data:; object-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'self'");
    if (req.headers.host !== `127.0.0.1:${port}`) { res.writeHead(403); res.end('Local host only'); return; }
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    if (url.pathname === '/') { res.writeHead(302, { Location: '/admin/monitoring' }); res.end(); return; }
    if (!(url.pathname === '/admin/monitoring' || url.pathname === '/api/monitoring' || url.pathname.startsWith('/_next/') || url.pathname === '/favicon.ico')) {
      res.writeHead(404); res.end('The local monitoring instance only serves the Monitoring tab.'); return;
    }
    handler(req, res).catch(() => { if (!res.headersSent) res.writeHead(500); res.end('Local server error'); });
  }).listen(port, '127.0.0.1', () => console.log(`MoneyPrinter Monitoring: http://127.0.0.1:${port}/admin/monitoring\nRead-only, same computer only. Close this window to stop.`));
}).catch(err => { console.error('Unable to start local monitoring:', err); process.exit(1); });
