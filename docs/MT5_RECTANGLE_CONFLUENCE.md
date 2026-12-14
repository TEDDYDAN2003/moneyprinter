# Rectangle trendline confluence — Monitoring 1.29 and replay 1.27R

## Install

Back up your working MT5 files. Place the Monitoring EA and **all four** companion `.mqh` files (`monitoring_export`, `touched_levels`, `key_alarm`, `snr_confluence`) together in its MT5 Experts directory. For replay, keep `ReplayController_SNR.mq5`, `MoneyPrinter_SNR_Replay_Engine.mqh`, and `snr_confluence.mqh` together (plus your existing replay chart creator). Compile the EA and replay controller separately with MetaEditor F7. Only reload them if compilation succeeds. The Monitoring badge should say 1.29; replay should say 1.27R. If there are errors, send the first errors and line numbers. This release has **not** been compiled or run in MT5 here.

## Using it

1. Ensure **SHOW TRENDLINES** is on. Click **RECTANGLE**, then click opposite corners in the main price pane. Press Escape or click CANCEL RECT to cancel; use MT5 selection handles to move/resize the resulting orange outline. Use HIDE/SHOW RECTANGLE to hide its appearance without removing its bounds from the search. Delete the rectangle using MT5 if it is no longer needed. It remains on the chart if the EA is reloaded; its name starts `MP_USER_RECT_`.
2. The scanner looks for lines intersecting the actual rectangle time and price bounds (not before the line's first anchor), as well as nearby existing BUY/SELL key regions. H1 is green and H4 blue. Solid = intact; dashed = close-broken, awaiting retest; dotted = subsequently retested. Hover a line for its description. No extra price labels are drawn for these candidates.
3. If a rectangle exists, the bottom message means no *displayed* candidate was found for that rectangle under these filters. Without a rectangle it refers to key regions. A hidden rectangle still counts. No message is generated when trendlines are hidden or data is unavailable.
4. **HIDE LABELS** hides the EA's own level labels and horizontal key/touched, W1/D1, entry, stop and target lines, along with filled plan boxes. It does not hide user-drawn objects, the rectangle or sloping trendlines. SHOW LABELS restores them.

The existing alert and signal calculations remain separate from the new visual search. In particular, the pre-existing ranked trendline/key alert uses its previous candidate and toggle rules; that alert candidate is no longer separately drawn, and need not match a new line on screen. Hiding labels does not turn off alerts. The rectangle search does not create new alerts or place trades.

## Search rules and limits

Candidates connect at least `TrendMinContacts` confirmed close-pivots over `TrendLookbackBars`, with at most 64 sampled pivots per side/timeframe. They must be near Bid and near the rectangle or a key region, using the H4 ATR. A close beyond `TrendBreakTicks` counts as a break; a subsequent completed candle touching the line and closing on the broken side counts as a retest. A close reclaiming the line invalidates that break candidate. Drawing is capped and near-duplicates are consolidated. Rectangle intersections use its bounded time/price window, but lines are displayed as rightward rays; key region intersections use the future horizon below. Candidate availability depends on loaded history, pivot/ATR settings and filtering. Several candidates may represent different plausible lines, not confirmations of profit.

Inputs `CFMaxDistanceATR` (default 1.5), `CFKeyHorizonHours` (24) and `CFMaxLines` (12) control nearness, key-region projection and maximum lines; color inputs are also available. These limits can omit lines. If a rectangle is completely in the past, it is matched only against historical portions of a candidate; lines and price still must pass the current-nearness filter. The scanner is a mechanical approximation, not discretionary validation; an empty result does not prove no human-drawn line exists.

Replay uses the replay cursor, its existing reconstructed history and completed higher-timeframe bars; the newest aggregate is conservatively excluded. Replay quotes use the existing M1 proxy, not reconstructed ticks. No lookahead, visual interaction, compilation, alert timing, or performance is proven until tested in the actual MT5 environment. Market prices can gap and confluence does not guarantee an entry or result.
