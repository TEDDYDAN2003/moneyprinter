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

## Current-Bid D1 and W1 levels (Monitoring v1.27)

The selected D1 and W1 support must be at or below current **Bid**; resistance must be at or above Bid. The engine filters the completed-snapshot candidate set by current Bid and retains the existing rejection-recency ranking among candidates on the correct side. If none is eligible, the dashboard says `not found` and removes that side's line. The new price-side selection does not itself change a level's underlying polarity or confirm a storyline; an old candidate may be selected again if Bid returns before a completed parent close invalidates/flips it. The selected line is not necessarily the nearest price, nor necessarily the historical storyline basis.

The parent-candle/confirmation cut-off remains the previous broker-midnight snapshot; live ticks do not create new D1/W1 levels or confirm a bias. Current selection refreshes on valid MT5 tick handling and timer evaluations; disconnects, stale data, slow processing, market gaps and rendering delays can interrupt updates. `ManualDailySupport` is still an explicit override; it is hidden while it is above Bid. Ask can be above a selected resistance while Bid is below it: the invariant uses Bid, not the entire spread.

The expanded log includes W1 evidence with the D1 `SWING` close time. W1 rejection plus a matching **D1** swing close-break confirms the weekly storyline; an OCL-only break does not. D1 rejection plus H4 swing confirms daily. The pivot-based approximation is not full discretionary structure identification.

Level selection now changes when Bid crosses an eligible line. The old selected S/R watch is sampled on the crossing tick before re-selection; subsequent alerts follow the newly selected level. A later H1-close alert for the *old* line is not guaranteed once that line stops being selected. Trendline/key-confluence rules were not intentionally changed. Test all alerts on demo; this is sampled logic, not guaranteed notification delivery.
