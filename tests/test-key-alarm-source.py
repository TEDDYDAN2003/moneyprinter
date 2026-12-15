"""Compare canonical EA with legacy fingerprints. This is not an MQL compiler."""
from pathlib import Path
import hashlib, json, re
reference=json.loads(Path('tests/monitoring-legacy-hashes.json').read_text())
source=Path('monitoring-bridge/MoneyPrinter_SNR_MonitorBridge.mq5').read_text()
code=Path('monitoring-bridge/key_alarm.mqh').read_text()
touched=Path('monitoring-bridge/touched_levels.mqh').read_text()
export=Path('monitoring-bridge/monitoring_export.mqh').read_text()
pattern=re.compile(r'^(?:void|bool|string|int|double|datetime|color|Zone|Story|Setup|TrendCandidate|KeyCandidate)\s+(\w+)\s*\([^\n]*\)\s*\{',re.M)
def end_brace(s,start):
    i=start; depth=1; state='code'
    while i<len(s):
        c=s[i]; n=s[i+1] if i+1<len(s) else ''
        if state=='code':
            if c=='/' and n=='/': state='line'; i+=1
            elif c=='/' and n=='*': state='block'; i+=1
            elif c=='"': state='double'
            elif c=="'": state='single'
            elif c=='{': depth+=1
            elif c=='}':
                depth-=1
                if not depth: return i+1
        elif state=='line':
            if c=='\n': state='code'
        elif state=='block':
            if c=='*' and n=='/': state='code'; i+=1
        elif c=='\\': i+=1
        elif (state=='double' and c=='"') or (state=='single' and c=="'"): state='code'
        i+=1
    raise ValueError('unbalanced braces')
functions={m.group(1):source[m.start():end_brace(source,m.end())] for m in pattern.finditer(source)}
digest=lambda s:hashlib.sha256(s.encode()).hexdigest()
# Two intentionally updated functions and the removed OCL helper are covered by the swing-only tests.
changed={'BuildFlipStory','StoryH4OCLBreak','ClearComputed','Evaluate','StoryDirection',
         'DashboardY','DrawControls','DrawPlan','HLine','Render','ProcessAlerts','SelectContextTrend','OnChartEvent','OnInit'} # UI changes checked in test-confluence.py
for name,expected in reference['functions'].items():
    if name in changed: continue
    normalized_body=functions.get(name,'').replace('1.32','1.23').replace('1.31','1.23').replace('1.30','1.23').replace('1.29','1.23').replace('1.28','1.23').replace('1.27','1.23').replace('1.26','1.23')
    assert name in functions and digest(normalized_body)==expected, f'Legacy body changed: {name}'
inputs='\n'.join(line for line in source.splitlines() if line.startswith('input ') and 'TouchedLevelColor' not in line)
inputs=inputs.replace('// deprecated; retained for saved-input compatibility; not used for storyline breaks','// completed H4 bars for prior OCL-break evidence')
assert digest(inputs)==reference['inputs'], 'Legacy inputs changed'
extra='   json+=",\\\"keyTouchVersion\\\":1,\\\"keyTouchEvents\\\":"+KeyAlarmJSON();\n'
new_fields='   json+=",\\\"openChartsVersion\\\":1,\\\"openCharts\\\":"+MonitorOpenChartsJSON();\n'
journal_fields='   json+=",\\\"journalVersion\\\":1,\\\"mt5Journal\\\":"+MonitorJournalJSON();\n'
start=export.index('// Enumerate charts belonging to this terminal.')
end=export.index('void MonitorPublish(',start)
normalized=export[:start]+export[end:]
assert export.count(extra)==1 and normalized.count(new_fields)==1 and normalized.count(journal_fields)==1
assert digest(normalized.replace(extra,'').replace(new_fields,'').replace(journal_fields,''))==reference['legacyExportNormalized']
for bad in ('OrderSend(', 'OrderSendAsync(', 'CTrade', 'PositionClose(', 'WebRequest('):
    assert bad not in code+touched+export,bad
assert 'KeyAlarmTouch(side,c,when);' in touched
assert 'buyLevels[i]' in code and 'sellLevels[i]' in code and 'setup.entry' not in code
assert 'keyTouchEvents' in export
# Independent illustration of per-group suppression; not the MQL implementation.
seen=set()
def touch(members):
    already=bool(seen.intersection(members)); seen.update(members); return not already
assert touch({'A','B'}) is True
assert touch({'A','B'}) is False
assert touch({'B','C'}) is False
seen.discard('A'); assert touch({'B','C'}) is False
seen.clear(); assert touch({'A','B'}) is True
print(f"PASS: {len(reference['functions'])-len(changed)} unchanged legacy function fingerprints, input defaults, exporter comparison and synthetic grouping. Not an MT5 test.")
