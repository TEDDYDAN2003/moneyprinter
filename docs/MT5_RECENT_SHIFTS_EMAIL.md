# Recent shifts and Resend email (local monitoring)

This adds a background observer to the existing local Node monitoring server. **No MT5 source files need to be replaced or recompiled for this feature**, provided the existing monitoring EA is already compiling and producing valid snapshots. It observes only EA-attached charts whose local snapshots are fresh. It never sends trade commands.

## Configuration on the same Windows computer as MT5

1. Update the local MoneyPrinter project, open its folder and create or edit `.env.local` privately (do not commit or share this file). If the Resend key is already there, leave it in place. Add:

```dotenv
RESEND_API_KEY=YOUR_EXISTING_RESEND_KEY
MP_SHIFT_EMAIL_TO=teddydan2003@gmail.com
RESEND_FROM_EMAIL="MoneyPrinter <onboarding@resend.dev>"
```

Do **not** post your actual API key in chat or commit it. `RESEND_API_KEY` and the recipient must be available to the **local Node process on your Windows computer**; environment variables configured only on Vercel or another computer are not automatically available locally. If they already exist in the local process environment you don't have to duplicate them in `.env.local`.

2. Resend's `onboarding@resend.dev` is a **test sender** and normally sends only to the email address associated with your Resend account. If your desired recipient is different, verify a domain in Resend and set `RESEND_FROM_EMAIL` to an address at that verified domain. See [Resend's sender documentation](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain). You may set `MP_SHIFT_MATCH_ATR=0.25` to adjust the nearby-zone comparison; valid values are above 0 and at most 3.
3. Start or restart the local service: `npm run monitor`. Leave MT5 and the server running, the computer awake, and the EA attached. The background process observes shifts and attempts email even if the monitoring browser tab is closed. It cannot observe shifts while MT5/server is stopped, disconnected or Windows sleeps.
4. Open `http://127.0.0.1:3210/admin/monitoring`. The Recent shifts section displays unread shifts in red and retains them until **Mark as read**. Email status is shown per event. `Accepted by Resend` means accepted by the API, **not confirmed delivered**. Check your mailbox and spam folder. If the API rejects a request, check the key, recipient, domain, quota and sender, then use **Retry email**. A configuration change requires a local server restart.
5. For the audible alert, import your previously selected sound and click **Enable sound** in Monitoring alarms. Keep that browser tab open. Browsers can block playback without a click, and closing/suspending the tab stops playback. An observed unread shift opens the same manual-stop alarm; stopping the sound does **not** mark the shift read. To clear its red banner, also click **Mark as read**. No sound or delivery is guaranteed.

## What counts as a major shift

- A known daily storyline moves **BULLISH → BEARISH** or **BEARISH → BULLISH**. Unknown-to-known and a change solely in the `/ REVIEW` suffix are not direction changes.
- Or a candidate BUY disappears and a newly displayed candidate SELL appears within `max(one trade tick, 0.25 × H4 ATR)` of it, or the reverse. The ATR multiplier is configurable as above. The comparison uses the EA's candidate levels, not standalone W1/D1 levels or plan-only entries. **This is an inferred nearby region change**, not proof that the same structure genuinely flipped or that a candle closed through it. Changes in settings, ranking, history or obstacle visibility can also produce an apparent shift. A simple reorder of unchanged levels, a single level addition/removal by itself, or a WAITING/POTENTIAL status change is not enough.
- Each entry shows both previous and new **BUY and SELL candidate lists**, plus the previous and new daily storyline. The email contains the symbol, comparison, observed time and reasoning, but **not** account ID, broker server, balance or equity. This deliberately sends market/signal information through Resend and to the recipient's email provider; it is not exclusively local. Resend's retention and privacy policies apply.

The local service samples fresh EA snapshots about every two seconds and establishes a new baseline after startup, disconnect, stale data, missing files, or invalid snapshots. It does not infer changes that happened across those gaps; brief shifts that occur and reverse between samples may be missed. A baseline reset is not shown as a new shift. The observer can run only for charts with the EA exporting data. Several attached charts with different settings may produce separate alerts. Similar identical observations on the same account/symbol within 15 seconds are deduplicated.

## Storage, privacy and reliability

Unread and read history is stored locally at `%LOCALAPPDATA%\MoneyPrinter\Monitoring\recent-shifts.json` on Windows (or under `~/.moneyprinter-monitor` where LOCALAPPDATA is absent). The file contains signal/price information and is not encrypted. Unread items are not automatically deleted; the history retains up to 200 read entries. Local Windows users, malware or software with access can read/alter the file. If storage fails, the service pauses creating shifts and reports an error rather than claiming they were saved.

Messages are queued locally. Transient network and Resend 429/5xx errors are retried with bounded backoff and a stable Resend idempotency key; permanent errors are shown as failed, with a manual retry button. A queued email may be sent after configuration or reconnection, so check its observed timestamp. The Resend idempotency window is limited; rare duplicates remain possible. API acceptance is not inbox delivery, and a full mailbox, spam filter, quota, unverified sender, broken connection, process crash or machine sleep can delay or prevent delivery. No alerts should be treated as complete or as trade instructions.

The loopback endpoint is disabled on normal hosted deployments and only served by the local monitor process with same-origin checks. It does not send account data to Supabase. Resend is used **only** for the explicitly configured shift emails.

## Tests and limitations

Run `node tests/test-shift-service.cjs`, `node tests/test-shift-files.cjs`, `node tests/test-key-alarm.cjs`, `node tests/test-monitor.cjs`, `python tests/test-key-alarm-source.py`, and TypeScript checks. Local unit and integration tests can use synthetic snapshots and a mocked email sender; they do not demonstrate real email delivery, browser audio permissions, live MT5 timing or signal profitability. Check the comparison and inbox on a demo account before relying on it.
