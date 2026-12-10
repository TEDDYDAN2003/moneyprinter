"""Synthetic, independent specification examples; does not execute MQL5."""
from pathlib import Path
import hashlib

def clusters(values, gap):
    result=[]
    for x in sorted(values):
        if result and x-result[-1][-1] <= gap: result[-1].append(x)
        else: result.append([x])
    return result

def run(side, levels, ticks, band, away):
    outer=max(levels) if side=='BUY' else min(levels)
    state='NORMAL'; prev=None; states=[]
    for p in ticks:
        touched=any((abs(p-x)<=band and (prev is None or abs(prev-x)>band)) or (prev is not None and ((prev<x<=p) or (p<=x<prev))) for x in levels)
        was=state=='WAITING'
        if touched and state!='WAITING': state='WAITING'
        if was and ((p>=outer+away) if side=='BUY' else (p<=outer-away)): state='POTENTIAL'
        states.append(state); prev=p
    return states

assert clusters([100,99,97,110],2)==[[97,99,100],[110]] # transitive gaps
assert run('BUY',[100,99],[101,100,99,99.7,100.3,100.5],.1,.5)==['NORMAL','WAITING','WAITING','WAITING','WAITING','POTENTIAL']
assert run('SELL',[100,101],[99,100,101,100.3,99.7,99.5],.1,.5)==['NORMAL','WAITING','WAITING','WAITING','WAITING','POTENTIAL']
assert run('BUY',[100],[101,99,100.5],.1,.5)==['NORMAL','WAITING','POTENTIAL']
base=Path('/home/user/SNR-Signal-EA/MoneyPrinter_SNR_Signals_v1_23.mq5')
if base.exists():
    assert hashlib.sha256(base.read_bytes()).hexdigest()=='874d6ff1d6c40a376e5b29c5943bb8ea5f553ec0d68994510592f456b3def6fc'
source=Path('monitoring-bridge/monitoring_export.mqh').read_text()
for token in ['MonitoringClusterATR','mgroups[i].outer+away','mgroups[i].outer-away','MonitorTickArrived','SYMBOL_TRADE_FREEZE_LEVEL']:
    assert token in source,token
for forbidden in ['OrderSend(', 'OrderSendAsync(', 'CTrade', 'PositionClose(']:
    assert forbidden not in source
print('PASS: synthetic group/reclaim examples, source checks and unchanged original (when present). Not an MQL execution test.')
