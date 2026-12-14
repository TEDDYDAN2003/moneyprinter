> Current installation and rectangle controls: [MT5_RECTANGLE_CONFLUENCE.md](MT5_RECTANGLE_CONFLUENCE.md). The `snr_confluence.mqh` companion is required.

# Experimental local first-touch alarm

This adds a website modal and a repeating sound for **visible BUY/SELL key candidates only**. It does not place or modify orders and does not add alarms for W1/D1 lines, trendlines, H4 area edges, or an entry that exists only as a confirmed plan. Existing MT5 alert settings and notifications are unchanged. These instructions are for the local Windows monitoring instance, not the hosted website.

**Testing status:** the new EA has not been compiled or run in Windows MT5 here. The preceding EA had reported compiler errors, and it is not known whether the running EX5 matches that source. Synthetic tests and a local web API test do not validate real MT5 event delivery. Compile and test on a demo account; do not rely on this as your only trading alert.

## 1. Install the separate alarm EA

1. Close the existing monitoring EA on a demo chart. In MT5 choose **File → Open Data Folder → MQL5 → Experts**.
2. Create a new subfolder named `MoneyPrinterMonitor` so the include filenames don't overwrite your other EAs. Copy these four files, all from `monitoring-bridge`, into that folder:
   - `MoneyPrinter_SNR_MonitorBridge.mq5`
   - `touched_levels.mqh`
   - `key_alarm.mqh`
   - `monitoring_export.mqh`
3. Open the new `.mq5` in MetaEditor and press **F7**. If compilation fails, don't use it. Send the first 10–15 errors at the top of the Errors list, including filenames and line numbers.
4. Refresh Navigator, then attach this version to each chart you want monitored. MT5 allows one EA per chart; this edition includes the previous touched-line colour feature and the Monitoring exporter. Keep `PublishLocalMonitoring = true`, and turn on counter-daily obstacle entries if you want those candidates watched.
5. Start the local website with `npm run monitor` and visit `http://127.0.0.1:3210/admin/monitoring` on the **same computer**. A fresh chart using this EA must be detected; older bridge versions do not export the key-touch journal.

## 2. Import the chosen sound and enable it

The selected sound is **Urgent simple tone loop** from [Mixkit's notification effects](https://mixkit.co/free-sound-effects/notification/). Mixkit's [sound-effects licence](https://mixkit.co/license/modal/sfxFree/) restricts redistribution of sound files with source code, so the sound is **not bundled in the repository or ZIP**. Download it yourself from Mixkit, then choose **Import chosen sound** on the local Monitoring page. WAV, MP3, OGG or M4A files up to 12 MB are accepted. The file is stored in this browser's local IndexedDB; it is not uploaded to MoneyPrinter, Supabase or the EA.

Click **Enable sound** after importing and whenever the browser requires it again. This deliberate click lets the browser grant playback; check your OS and site sound settings. Leave MT5, the local Node server and the monitoring browser tab open, and keep the PC awake. Refreshing, closing or suspending the tab can stop the sound; browsers may require another click before audio resumes. An active modal can be restored on refresh, but sound may need to be re-enabled. Use one monitoring tab to avoid duplicate sounds. If the same symbol is attached to multiple charts, each chart tracks and may alarm independently.

When a new touch is captured, the modal shows symbol, side, touched candidate, controlling level, time and grouped members. The sound loops and the modal remains until **you click Stop alarm & acknowledge**. If multiple new zones are pending, the button acknowledges all listed events. Losing the bridge does not intentionally dismiss an already open modal; it warns that prices may be stale. If an event occurs before sound is enabled, the modal can still show, but it cannot play sound until you enable it. Browser storage is local to the current browser profile; clearing it deletes the imported sound and acknowledgements.

## 3. Trigger and re-arming rules

- The EA checks its visible BUY/SELL **candidate levels** on Bid ticks using the existing `AlertTouchTicks` tolerance; it also detects a sampled crossing. A candidate already in the band at first sampling can count as a touch. It does not watch all parent support/resistance lines. A plan-only entry is excluded, though a plan entry at the same price as an actual candidate does not disqualify the candidate.
- Candidate levels of the same side separated by adjacent gaps of at most `MonitoringClusterATR × H4 ATR` (default 0.25) form a transitive group. The first observed candidate touch creates **one** alarm per chart for that group, including its outermost level (highest BUY, lowest SELL). The alarm group is candidate-only; the normal monitoring card may also group a confirmed plan entry, so its members can differ.
- Acknowledging the alarm does not re-arm it. A tracked member is invalidated on a **completed candle of its H1/H4 source timeframe** closing strictly below a BUY level or above a SELL level. After all matching tracked members of a group are invalidated, a newly eligible group can alarm on a later observed touch. Group membership, EA ranking and broker data can change; a changed/split zone can behave as a new group.
- The EA stores up to 200 recent key-touch events per chart in local terminal files and includes them in its normal local snapshots. This lets a short-lived touch survive the website's two-second poll. Events before the Monitoring page opened are not replayed as fresh alarms, except a modal that was already pending in that browser. The EA logs if its 200-event journal overflows. A source chart closing before the website reads its snapshot, a crash or a failed disk write can still lose an event. The chart/account/server/symbol scope includes MT5 chart ID; a new chart ID may not recover earlier suppression state.
- Terminal disconnection, missing history, stale quotes, event coalescing, browser throttling, sleeping Windows, sound device settings and disk failures can cause missed or delayed alarms. File errors appear in MT5 Experts. The app cannot reconstruct a tick that MT5 never processed. A popup is an instruction to **review manually**, not evidence of rejection or a trade recommendation.

## Privacy and checks

MT5 account data and first-touch events stay in MT5 files, the loopback-only server, and your local browser; the audio import is local too. If you enable Recent Shifts email, the local server sends the symbol and before/after candidate levels through Resend and to your recipient, without account ID or balance. See `MT5_RECENT_SHIFTS_EMAIL.md`. Other Windows software/users with access to these locations may read or modify them. No external sound URL is loaded while monitoring. The browser's local server is configured to permit locally imported `blob:` media; it still blocks remote connections from the local monitoring view.

Developer checks: `node tests/test-key-alarm.cjs`, `python tests/test-key-alarm-source.py`, `node tests/test-monitor.cjs`, and `npx tsc --noEmit`. They include synthetic queue/group checks, not MT5 compilation or live tick tests.
