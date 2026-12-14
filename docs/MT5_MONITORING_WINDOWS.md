> Current installation and rectangle controls: [MT5_RECTANGLE_CONFLUENCE.md](MT5_RECTANGLE_CONFLUENCE.md). The `snr_confluence.mqh` companion is required.

# MoneyPrinter local MT5 Monitoring — experimental

This is a separate, read-only monitoring edition based on MoneyPrinter SNR Signals v1.23. It exports the EA's own candidate/plan calculations; it never sends trade commands. The original v1.23 EA is not modified. **Neither the monitoring EA nor the end-to-end connection has yet been compiled or tested in MetaTrader on Windows.** Start with a demo account and treat every output as unverified until tested.

## 1. Install the monitoring EA

1. Open MetaTrader 5 on the same Windows computer. Choose **File → Open Data Folder** and open `MQL5\Experts`.
2. Create an `Experts\MoneyPrinterMonitor` subfolder and copy the four files from `monitoring-bridge`: `MoneyPrinter_SNR_MonitorBridge.mq5`, `monitoring_export.mqh`, `touched_levels.mqh`, and `key_alarm.mqh`. Keep them side by side. Do not replace or delete your original standalone SNR source or EX5.
3. Open `MoneyPrinter_SNR_MonitorBridge.mq5` in MetaEditor and press **F7**. Check the Errors tab. If there are errors, do not use it; save the exact messages and send them for correction. A compiled `.ex5` should appear in Navigator after refresh/restart.
4. Attach **MoneyPrinter_SNR_MonitorBridge** to each chart you wish to monitor. MT5 allows one EA per chart, so replace the existing v1.23 EA on those charts with this separate monitoring edition; you do not need both on the same chart. The chart toggle for counter-daily obstacle entries still governs visibility. Leave `PublishLocalMonitoring = true`.
5. Wait for historical data and a fresh tick. Check MT5 **Experts** for errors. If files cannot be written/replaced, messages are logged periodically. No WebRequest, DLL, trade permission or cloud database is needed for the monitor.

MT5's shared folder is normally `%APPDATA%\MetaQuotes\Terminal\Common\Files\MoneyPrinterMonitor`. The files contain chart, symbol, broker server, account number, balance, equity and price information in plaintext. They are local but not encrypted: other software and Windows users with access may read or tamper with them. Protect your Windows account, disk and backups. A normal EA removal deletes its file; an abrupt crash can leave an old file, which the website marks stale. You may delete old `chart_*.json` files after MT5 is closed; do not delete unrelated MT5 files.

## 2. Run the local website

The project contains the current MoneyPrinter website and local monitoring changes. Extract it to a private folder on the same computer. You need Node.js LTS (Node 20 or later) and npm installed. In PowerShell, open that folder and run:

```powershell
npm ci
npm run monitor
```

Leave the terminal window open. On the same computer open **http://127.0.0.1:3210/admin/monitoring** in a modern browser. Close the terminal window or press Ctrl+C to stop the local server. First startup can take a while. `npm ci` downloads the existing website's dependencies; it does not need your MT5 account details. Port 3210 must be free.

Use **only** `npm run monitor` for account data, not `npm run dev`, `npm start`, a Vercel deployment, a LAN reverse proxy, or a forwarded port. The dedicated process binds IPv4 loopback and accepts only the exact `127.0.0.1:3210` host; its monitoring API is disabled by default in ordinary website deployments, requires a same-origin browser request, and explicitly refuses Vercel mode. The dedicated instance serves the Monitoring and local MT5 Alerts tabs and their necessary Next.js assets; other sidebar links are intentionally unavailable there. See `MT5_LOCAL_PRICE_ALERTS.md` for the updated EA and price-alert setup. The local monitoring view does not invoke Supabase auth or journal sync and uses a restrictive network content-security policy. It does not send monitoring data to Supabase. If explicitly configured, Recent Shifts sends the symbol and previous/new candidate levels to Resend and your email recipient; account ID and balance are excluded. See `MT5_RECENT_SHIFTS_EMAIL.md`. `npm run monitor` disables Next.js telemetry for the local process. Local OS users/processes and malicious browser extensions are outside this protection; do not treat it as a defense against malware or other users on the same machine.

To use the changed tab in your existing repository instead, back up your work and merge the changed files in the ZIP carefully; this snapshot may be older than your own repo. The hosted tab is informational only and cannot read MT5; it links to the local URL when the local server is running. A GitHub push may trigger your existing website deployment, but must never be used to host the local account-data server.

For unusual/portable MT5 installations you may set `MP_MONITOR_DIR` **locally** to the full MT5 Common `Files\MoneyPrinterMonitor` path before launching. Example (substitute your own actual path):

```powershell
$env:MP_MONITOR_DIR = 'C:\Users\YourName\AppData\Roaming\MetaQuotes\Terminal\Common\Files\MoneyPrinterMonitor'
npm run monitor
```

## 3. How the queue works

- Every attached chart exports its actual v1.23-derived visible BUY/SELL key candidates and eligible confirmed-plan entry, respecting the obstacle visibility toggle. The details section also shows the EA's nearest H4 areas and an eligible confirmed plan's own entry, SL and TP. It does not watch every W1/D1 line.
- Same-side candidate/plan levels are sorted by price; consecutive gaps of at most `MonitoringClusterATR × completed H4 ATR` are combined transitively. Default is **0.25 ATR**. Thus a chain can span more than 0.25 ATR overall. BUY uses the **highest** member as controlling outer level; SELL uses the **lowest**. Group membership can change as EA levels/ATR change, which resets that group's watch state.
- Touch/cross uses **Bid** and the EA's `AlertTouchTicks` band. If any group member is touched, the group waits. On a **later EA tick**, BUY requires Bid at or above the outer level plus `max(LiveRejectionATR × H4 ATR, touch band + 1 trade tick)`; SELL requires Bid at or below the outer level minus that distance. Default `LiveRejectionATR` is 0.05. This is a mechanical intrabar reaction, **not** candle-close confirmation or evidence of profitability.
- A potential entry expires after `MonitoringPotentialTTLSeconds` (default 1,800 seconds); 0 disables expiry. A new touch/cross re-arms it. A waiting state persists until reaction, changed levels, stale data, restart or EA removal. It does not carry across restarts. Ticks may be coalesced by MT5; very fast touches/reactions can be missed. Exports are local snapshots, not a historical tick log. A browser polling every two seconds may miss very short-lived states.
- One row per account/server/symbol; if several attached charts share that symbol, its highest-priority fresh chart/group controls the row and the row identifies that chart. Newest potential entries are first, then waiting, then normal groups by distance in H4 ATR; stale symbols last. Other eligible levels from the selected chart remain in its details, but their statuses are not promoted into competing rows.
- A chart is offline/stale if its snapshot hasn't been updated for 15 seconds, its EA reports data unavailable, or it hasn't received an actual chart tick for `MonitoringMaxQuoteAgeSeconds` (default 15). Market closures and quiet instruments can therefore be marked offline. No suggestion or balance is shown as live for a stale chart. These thresholds intentionally prefer safety to continuous display.

## 4. Advisory geometry and limits

Advice only appears in WAITING/POTENTIAL states and is not an order or an EA-confirmed signal. With `spread = Ask - Bid`, `minimum = max(broker stop level, broker freeze level) × point`:

- BUY STOP = round **up** to a trade tick after `max(outer, Ask) + max(entry ticks, minimum) + entry-spread-multiplier × spread`. SELL STOP mirrors this with `min(outer, Bid)` and rounds down. Defaults: 1 entry tick and 1× spread. Freeze is conservatively included, although broker rules may differ.
- Protective point is the more extreme of the group's inner member and the Bid extreme recorded during waiting. The SL is beyond it by stop-spread-multiplier × spread plus stop ticks, and is at least `max(stop ATR × H4 ATR, minimum + stop ticks)` from entry. BUY rounds down; SELL rounds up. Defaults: 1× spread, 2 ticks and 0.05 ATR. A deep touch or wide spread can make this wider than expected.
- Suggested TP uses the near edge of the nearest intact opposing H4 zone selected by the same v1.23 `NearestZone` logic at the advisory entry, rounded toward the entry. If the EA cannot find a usable target beyond the broker-distance buffer, TP is blank and the suggestion is incomplete. The EA-confirmed plan's own TP, if one exists, is shown separately and can differ.
- Tick sizes and points are broker-reported; no automatic forex-pip convention is assumed for gold, indices or other instruments. Inputs are adjusted per chart/symbol. Prices, spread, required distances and the account can change between observation and any manual action. The broker may apply additional rules, spreads, freeze restrictions or execution conditions that this estimate does not model. Verify in MT5 and apply your own risk management. Never treat the displayed figures as guaranteed valid, a recommendation, or an instruction to trade.

## 5. Testing and troubleshooting

The development environment has no MT5, MetaEditor, Windows broker session or broker market data. Source-level and synthetic checks cannot prove the EA compiles, its exact live behaviour, the broker's stop rules, or reliable touch detection. For initial verification: compare displayed candidates, visibility toggles and confirmed plan to the same live demo chart; test grouped BUY and SELL touches/reclaims, deeper touches, reconnect/restart, chart close and account switch; then check unusual tick sizes and missing targets. If any value differs, stop and report the symbol, EA inputs, screenshots, the Experts log and MetaEditor errors. Do not share account files or logs publicly without removing sensitive details.

`node tests/test-monitor.cjs` exercises synthetic queue ordering only. A network/browser client is not a substitute for an MT5 test. `MonitoringPublishMs` controls ordinary tick snapshot rate (default 1 second); state transitions write immediately and the EA timer refreshes too. Disk writes run inside EA event handlers and can add latency; MT5 can coalesce events. Avoid using on a live account until you have verified acceptable behavior on your setup.

## Card price-position gauge

Every monitoring card has a state tag and a red/green position gauge. The center is the selected group's controlling outer level; Bid is compared with that level. For BUY, Bid below the level fills red and Bid above it fills green; for SELL, the directions are reversed. Each half spans one H4 ATR and visually caps at that distance, while the number remains the actual distance. The gauge is a current position, not the change since the last tick, a profit/loss meter, or evidence of a rejection: only the EA's state tag indicates WAITING FOR REJECTION or POTENTIAL ENTRY. A stale chart or one without a valid level/ATR shows an unavailable gauge.

## Daily storyline structure-break update

The current Monitoring EA requires a completed H4 swing break, not an H4 OCL break, to confirm a daily storyline. See [MT5_SNR_STRUCTURE_BREAK_UPDATE.md](MT5_SNR_STRUCTURE_BREAK_UPDATE.md) for installation, scope and limitations.
