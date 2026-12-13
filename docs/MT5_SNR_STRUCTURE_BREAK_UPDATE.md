# Daily storyline: swing-structure-only update

The Monitoring bridge EA version 1.26 uses a completed, matching H4 swing-structure close-break to confirm a daily storyline. An H4 open-close level break is **not** daily-storyline evidence, a hint, or a fallback. The engine recomputes historical daily states under this rule. A previous valid storyline may carry forward, enter review, or be unknown; the update does not automatically force a reversal. WEEKLY confirmation continues to use D1 swing breaks.

The implementation is mechanical: it finds the latest prior pivot confirmed by `SwingLeft` and `SwingRight` closed candles, requires the H4 close to cross that pivot in the relevant completed D1 rejection period, and still requires complete aligned H4 data. This is not a full discretionary QM detector. Missing data, gaps, superseded levels, or a rejected-both-sides case can lead to review or no confirmation. The `H4OCLLookback` input is retained for old saved settings but is unused.

This change concerns **daily storyline breaks**. Existing OCL-derived support/resistance, H4 candidate levels, the separate H4/H1 entry confirmation, alerts, trendlines, and touch behavior are not intentionally changed. Those independent features can still show OCL levels.

## Installing the monitoring EA

1. Update the local repository/server according to `MT5_MONITORING_WINDOWS.md`, keeping your existing local configuration and secrets private.
2. In MT5 open **File → Open Data Folder → MQL5 → Experts**. Copy `MoneyPrinter_SNR_MonitorBridge.mq5`, `monitoring_export.mqh`, `touched_levels.mqh` and `key_alarm.mqh` from `monitoring-bridge/` into the **same folder**, replacing the old monitoring copies. Do not replace the standalone SNR EA.
3. Open the monitoring EA in MetaEditor and press **F7**; inspect the Errors tab. Only attach or reload the new EA if compilation succeeds. The compact badge should say **1.26**. Start/restart your local Monitoring server and confirm the EA is publishing fresh data.
4. A changed storyline can affect candidates and Monitoring/shift notifications. On a practice chart, check the expanded log: a confirmed D1 event should show **H4 SWING**, not H4 OCL. Compare the D1 rejection and H4 swing candle to the broker history.

No MQL compiler or MT5 terminal was available for this update; C++ tests of translated swing functions and static source checks are not substitutes for compilation or MT5 replay testing. The earlier US30 screenshot has not been reproduced with broker history, so the resulting direction at that replay cursor is unverified.
