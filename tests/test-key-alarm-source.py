"""Source/spec checks only. Does not compile or execute MQL5."""
from pathlib import Path
import re
base=Path('monitoring-bridge/MoneyPrinter_SNR_MonitorBridge_v1_23.mq5').read_text()
new=Path('monitoring-bridge/key-alarm-v1_25/MoneyPrinter_SNR_KeyAlarm_v1_25.mq5').read_text()
code=Path('monitoring-bridge/key-alarm-v1_25/key_alarm.mqh').read_text()
touched=Path('monitoring-bridge/key-alarm-v1_25/touched_levels.mqh').read_text()
export=Path('monitoring-bridge/key-alarm-v1_25/monitoring_export.mqh').read_text()
def function(text,name):
    m=re.search(r'\b(?:void|bool|string|int|double)\s+'+name+r'\s*\([^\n]*\)\s*\{',text)
    assert m,name
    p=m.end();depth=1
    while depth:
        if text[p]=='{':depth+=1
        if text[p]=='}':depth-=1
        p+=1
    return text[m.start():p]
for n in ('AutoTrendWatch','WatchManualRays','WatchLiveLevel','ProcessAlerts','WatchLine','RankDisplayLevels','OfferLevel'):
    assert function(base,n)==function(new,n), n
for bad in ('OrderSend(', 'OrderSendAsync(', 'CTrade', 'PositionClose(', 'WebRequest('):
    assert bad not in code+touched+export,bad
assert 'KeyAlarmTouch(side,c,when);' in touched
assert 'buyLevels[i]' in code and 'sellLevels[i]' in code and 'setup.entry' not in code
assert 'keyTouchEvents' in export
# Abstract specification for one-alert-per-cluster until all known members break.
seen=set()
def touch(members):
    global seen
    already=bool(seen.intersection(members));seen.update(members);return not already
assert touch({'A','B'}) is True
assert touch({'A','B'}) is False
assert touch({'B','C'}) is False
seen.discard('A'); assert touch({'B','C'}) is False
seen.clear(); assert touch({'A','B'}) is True
print('PASS: v1.25 source comparisons, candidate-only journal checks, grouping model. Not an MT5 compilation/runtime test.')
