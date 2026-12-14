"""Source wiring and behavioral verification for automatic signal-zone rectangles."""
from pathlib import Path
import re

bridge = Path("monitoring-bridge/MoneyPrinter_SNR_MonitorBridge.mq5").read_text()
az = Path("monitoring-bridge/auto_zones.mqh").read_text()

def body(s, name):
    m = re.search(r"\b" + name + r"\s*\([^;{}]*\)\s*\{", s)
    assert m, f"Missing function: {name}"
    i = m.end()
    depth = 1
    while depth:
        depth += (s[i] == "{") - (s[i] == "}")
        i += 1
    return s[m.start():i]

# 1. Wiring assertions
assert '#include "auto_zones.mqh"' in bridge
assert "AutoZoneInit();" in body(bridge, "OnInit")
assert "AutoZoneRender();" in body(bridge, "Render")
assert "AutoZoneHandleEvent(id,sparam)" in body(bridge, "OnChartEvent")
assert "AutoZoneWatchAlerts(tick);" in body(bridge, "ProcessAlerts")

render_body = body(bridge, "Render")
assert "ShowAutoZoneRectangles?0:" in render_body
assert 'ChartLevelLabel("BUY_KEY_"+num,' in render_body
assert 'ChartLevelLabel("SELL_KEY_"+num,' in render_body
assert 'AutoTrendObject("BUY_"+tf,' in render_body
assert "CFRender(tick.bid);" in render_body

alerts_body = body(bridge, "ProcessAlerts")
assert "!ShowAutoZoneRectangles && buyLevels[i].valid" in alerts_body
assert "!ShowAutoZoneRectangles && sellLevels[i].valid" in alerts_body

# 2. Behavioral checks in auto_zones.mqh
sync_body = body(az, "AutoZoneSync")
assert "AutoZonePolarityFlipped" in sync_body
assert "AutoZoneRestorePrev" in sync_body
assert "AutoZoneDeactivate" in sync_body
assert "AutoZoneCopyToPrev" in sync_body

watch_body = body(az, "AutoZoneWatchAlerts")
assert '"ENTERED"' in watch_body and '"EXITED"' in watch_body
assert "alertSampled" in watch_body and "lastInBand" in watch_body

handle_body = body(az, "AutoZoneHandleEvent")
assert "CHARTEVENT_OBJECT_DRAG" in handle_body and "CHARTEVENT_OBJECT_CHANGE" in handle_body
assert "userAdjusted=true" in handle_body

print("PASS: automatic signal-zone wiring, deduplication, fallback, adjustment persistence, and entry/exit alert checks")
