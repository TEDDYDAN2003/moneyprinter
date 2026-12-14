# Rectangle trendline confluence — Monitoring 1.30 and replay 1.28R

## Install

Back up your working MT5 files. Put the Monitoring EA and **all four** companion `.mqh` files (`monitoring_export`, `touched_levels`, `key_alarm`, `snr_confluence`) together in its MT5 Experts directory. For replay, keep `ReplayController_SNR.mq5`, `MoneyPrinter_SNR_Replay_Engine.mqh`, and `snr_confluence.mqh` together, plus the existing replay chart creator. Compile the EA and replay controller separately with MetaEditor F7. Reload only if compilation succeeds. The Monitoring badge should say **1.30**; replay should say **1.28R**. If there are errors, send the first errors and line numbers. This release has **not** been compiled or run in MT5 here.

## What changed

The original ranked key-level trendlines are visible again and use their **previous selection, session/near-key checks, side filters, line styles and alert logic**. They can appear without any rectangle. Their original optional price labels still follow `ShowTrendlinePriceLabels` (false by default). They are independent of the extra rectangle search.

The previous release applied additional 1.5 ATR nearness and key-projection filters to its new display, had stricter break/reclaim filtering, and displayed a no-candidate message even when no rectangle was drawn. These design choices could suppress candidates. They do not establish the precise cause on any particular chart without its data. This update removes those extra distance/key filters from the rectangle search, restores the old key-line display, and limits the no-candidate message to when there is a valid rectangle.

## Using it

1. Ensure **SHOW TRENDLINES** is on. Click **RECTANGLE**, then click opposite corners in the main price pane. Press Escape or click CANCEL RECT to cancel; use MT5 selection handles to move/resize the orange outline. HIDE/SHOW RECTANGLE changes visibility only: its bounds remain active. Delete it using MT5 if no longer needed. It remains on the chart when the EA reloads; its name starts `MP_USER_RECT_`.
2. Additional H1 **green** and H4 **blue** candidates must pass through the rectangle's actual time and price boundaries, on or after the first anchor. Solid = no active break; dashed = break awaiting retest; dotted = retested. Hover a line for details. They have no extra chart price labels. Original H1 and H4 key-level lines use the same green and blue timeframe colors, keep their previous line styles, and may also pass through the rectangle. D1 lines keep their prior color. Near-identical additions are not drawn on top of an existing key line if that key line itself intersects the rectangle.
3. The bottom message appears only with a rectangle, when neither a currently displayed original key-level line nor an additional candidate intersects it under the search rules. A hidden rectangle still counts. It is not proof that no discretionary line exists. Hiding trendlines or having insufficient data suppresses the message.
4. **HIDE LABELS** still hides the EA's own level labels and horizontal key/touched, W1/D1, entry, stop and target lines, plus filled plan boxes. It does not hide user-drawn objects, the rectangle or sloping trendlines. SHOW LABELS restores them.

The existing key/trendline alerts and signal calculations remain on their original logic and toggle rules. Hiding labels does not turn off alerts. Rectangle candidates do not create new alerts or place trades.

## Search rules and limits

The additional search uses the prior selector's close-pivot, origin, minimum excursion and contact criteria and break-episode scoring, but tests the rectangle instead of requiring proximity to a key level or an active session band. It examines completed H1/H4 bars only, samples at most 64 pivots per side/timeframe, and draws at most `CFMaxLines` extra candidates (default 12). `TrendLookbackBars`, `TrendOriginLookback`, `TrendOriginMoveATR`, `TrendMinContacts`, pivot settings and loaded history affect the result. Reclaimed lines can remain candidates under the prior logic; reclaim resets the current break/retest classification. Each drawn line is a rightward ray, although the intersection is checked only inside the rectangle's bounded time/price area.

`CFMaxDistanceATR` and `CFKeyHorizonHours` remain in inputs only for compatibility with saved settings; they no longer filter rectangle lines. The original key-level selector retains its own existing filters. Several candidates may represent different plausible lines, not confirmations of profit. Replay uses its cursor and existing reconstructed history, excluding the newest aggregate. Replay quotes are an M1 proxy, not reconstructed ticks. Compilation, actual chart drawing, alert timing and performance need testing in MT5. Confluence does not guarantee an entry or result.
