import { promises as fs } from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { STALE_MS, type Snapshot, type MonitorResponse } from "@/lib/monitoring/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" };
function output(body: MonitorResponse, status = 200) { return NextResponse.json(body, { status, headers }); }
function disabled(message: string, status = 403) { return output({ enabled: false, message, snapshots: [], checkedAt: Date.now(), rejected: 0 }, status); }
const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
function validSnapshot(x: any): x is Snapshot {
  return x && x.schema === 1 && typeof x.symbol === "string" && typeof x.chartId === "string" && typeof x.timeframe === "string" &&
    x.account && typeof x.account.id === "string" && typeof x.account.server === "string" && typeof x.account.currency === "string" && num(x.account.balance) && num(x.account.equity) &&
    typeof x.ready === "boolean" && typeof x.diagnostic === "string" && num(x.bid) && num(x.ask) && num(x.tickSize) && num(x.atr) && num(x.brokerStops) && num(x.brokerFreeze) &&
    (x.keyTouchVersion === undefined || (x.keyTouchVersion === 1 && Array.isArray(x.keyTouchEvents) && x.keyTouchEvents.length <= 200 && x.keyTouchEvents.every((e: any) => e && typeof e.id === "string" && e.id.length <= 180 && num(e.utc) && num(e.serverTime) && ["BUY", "SELL"].includes(e.direction) && num(e.touched) && num(e.outer) && typeof e.label === "string" && typeof e.members === "string"))) &&
    Array.isArray(x.groups) && x.groups.length <= 8 && x.groups.every((g: any) => g && typeof g.id === "string" && ["BUY", "SELL"].includes(g.direction) && ["NORMAL", "WAITING", "POTENTIAL_ENTRY"].includes(g.status) && num(g.outer) && num(g.inner) && num(g.distanceAtr) && num(g.distance) && num(g.statusAtUtc) && Array.isArray(g.levels) && g.levels.length > 0 && g.levels.length <= 4 && g.levels.every((l: any) => num(l.price) && typeof l.label === "string") && g.advisory && [g.advisory.entry,g.advisory.stop,g.advisory.target].every((v: unknown) => v === null || num(v)) && typeof g.advisory.targetSource === "string");
}
export async function GET(req: NextRequest) {
  // The local launcher binds loopback only; this route is unavailable by default and on Vercel.
  if (process.env.MP_MONITOR_LOCAL !== "1" || process.env.VERCEL) return disabled("Local monitoring is not enabled on this server.", 404);
  const port = process.env.MP_MONITOR_PORT || "3210";
  const host = `127.0.0.1:${port}`;
  if (req.headers.get("host") !== host || req.headers.get("x-mp-monitor") !== "same-origin" || req.headers.get("sec-fetch-site") !== "same-origin") return disabled("Local same-origin requests only.");
  const origin = req.headers.get("origin");
  if (origin && origin !== `http://${host}`) return disabled("Origin not allowed.");
  const folder = process.env.MP_MONITOR_DIR || (process.env.APPDATA ? path.join(process.env.APPDATA, "MetaQuotes", "Terminal", "Common", "Files", "MoneyPrinterMonitor") : "");
  if (!folder) return disabled("MT5 Common Files directory not found. Set MP_MONITOR_DIR locally.", 503);
  let files: string[];
  try { files = await fs.readdir(folder); }
  catch (err: any) {
    if (err?.code === "ENOENT") return output({ enabled: true, message: "Waiting for an attached monitoring EA to create its local snapshot.", snapshots: [], checkedAt: Date.now(), rejected: 0 });
    return output({ enabled: true, message: "Cannot read the MT5 Common Files folder; check local permissions.", snapshots: [], checkedAt: Date.now(), rejected: 0 }, 503);
  }
  let rejected = 0;
  const now = Date.now();
  const snapshots = (await Promise.all(files.filter(f => /^chart_\d+_-?\d+\.json$/.test(f)).slice(0, 200).map(async file => {
    try {
      const target = path.join(folder, file);
      const info = await fs.lstat(target);
      if (!info.isFile() || info.isSymbolicLink() || info.size > 131072) { rejected++; return null; }
      const parsed = JSON.parse(await fs.readFile(target,"utf8"));
      if (!validSnapshot(parsed)) { rejected++; return null; }
      const age = now - info.mtimeMs;
      const stale = age > STALE_MS || age < -5000 || !parsed.ready;
      return { ...parsed, fileUpdatedAt: info.mtimeMs, stale, groups: stale ? [] : parsed.groups, confirmedPlan: stale ? null : parsed.confirmedPlan } as Snapshot;
    } catch { rejected++; return null; }
  }))).filter((x): x is Snapshot => x !== null);
  return output({ enabled: true, message: snapshots.length ? "Reading local MT5 snapshots." : "No monitored charts found yet.", snapshots, checkedAt: now, rejected });
}
