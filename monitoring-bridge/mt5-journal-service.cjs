// Local-only, read-only MT5 account, open-position & closed-deal reader for /admin/journal.
const fs = require('node:fs');
const path = require('node:path');

const STALE_MS = 15000;

function createMt5JournalService(options = {}) {
  const folder =
    options.folder ||
    process.env.MP_MONITOR_DIR ||
    (process.env.APPDATA
      ? path.join(process.env.APPDATA, 'MetaQuotes', 'Terminal', 'Common', 'Files', 'MoneyPrinterMonitor')
      : '');
  const now = options.now || (() => Date.now());
  let latest = {
    enabled: true,
    connected: false,
    account: null,
    positions: [],
    deals: [],
    openSymbols: [],
    checkedAt: 0,
  };
  let timer = null;
  let busy = false;

  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const t = now();
      if (!folder) {
        latest = { enabled: true, connected: false, account: null, positions: [], deals: [], openSymbols: [], checkedAt: t };
        return;
      }
      let names = [];
      try {
        names = await fs.promises.readdir(folder);
      } catch {
        latest = { enabled: true, connected: false, account: null, positions: [], deals: [], openSymbols: [], checkedAt: t };
        return;
      }

      let best = null;
      let bestMtime = -1;
      for (const name of names.filter((x) => /^chart_\d+_-?\d+\.json$/.test(x)).slice(0, 200)) {
        try {
          const file = path.join(folder, name);
          const stat = await fs.promises.lstat(file);
          const age = t - stat.mtimeMs;
          if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 524288 || age > STALE_MS || age < -5000) continue;
          const parsed = JSON.parse(await fs.promises.readFile(file, 'utf8'));
          if (!parsed || !parsed.account || typeof parsed.account.id !== 'string') continue;
          if (stat.mtimeMs > bestMtime) {
            bestMtime = stat.mtimeMs;
            best = parsed;
          }
        } catch {
          // Ignore transient/invalid snapshot
        }
      }

      if (!best) {
        latest = { enabled: true, connected: false, account: null, positions: [], deals: [], openSymbols: [], checkedAt: t };
        return;
      }

      const openMap = new Map();
      if (best.openChartsVersion === 1 && Array.isArray(best.openCharts)) {
        for (const c of best.openCharts) {
          if (!c || typeof c.symbol !== 'string' || !c.symbol || openMap.has(c.symbol)) continue;
          openMap.set(c.symbol, {
            symbol: c.symbol,
            bid: typeof c.bid === 'number' ? c.bid : null,
            ask: typeof c.ask === 'number' ? c.ask : null,
            digits: Number.isInteger(c.digits) ? c.digits : 5,
            tickSize: typeof c.tickSize === 'number' && c.tickSize > 0 ? c.tickSize : 0,
            tickValue: typeof c.tickValue === 'number' && c.tickValue > 0 ? c.tickValue : 0,
            contractSize: typeof c.contractSize === 'number' && c.contractSize > 0 ? c.contractSize : 0,
          });
        }
      }

      const mj = best.journalVersion === 1 && best.mt5Journal ? best.mt5Journal : null;
      latest = {
        enabled: true,
        connected: true,
        account: {
          id: best.account.id,
          server: best.account.server || '',
          currency: best.account.currency || 'USD',
          balance: Number(best.account.balance) || 0,
          equity: Number(best.account.equity) || 0,
          tradeMode: mj?.tradeMode === 'real' ? 'real' : 'demo',
          leverage: Number(mj?.leverage) || 100,
          updatedAt: bestMtime,
        },
        positions: Array.isArray(mj?.positions) ? mj.positions : [],
        deals: Array.isArray(mj?.deals) ? mj.deals : [],
        openSymbols: Array.from(openMap.values()).sort((a, b) => a.symbol.localeCompare(b.symbol)),
        checkedAt: t,
      };
    } finally {
      busy = false;
    }
  }

  function list() {
    return latest;
  }

  function start() {
    if (!timer) {
      tick().catch(() => {});
      timer = setInterval(() => tick().catch(() => {}), 2000);
      timer.unref();
    }
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  return { start, stop, tick, list };
}

module.exports = { createMt5JournalService };
