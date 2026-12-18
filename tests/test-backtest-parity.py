"""Replay/live source parity for selected strategy functions; not an MT5 test."""
from pathlib import Path
import re
live=Path('monitoring-bridge/MoneyPrinter_SNR_MonitorBridge.mq5').read_text()
replay=Path('replay-backtest/MoneyPrinter_SNR_Replay_Engine.mqh').read_text()
def body(s,name):
 m=re.search(r'\b'+name+r'\s*\([^;{}]*\)\s*\{',s);assert m,name
 i=m.end();d=1
 while d:d+=(s[i]=='{')-(s[i]=='}');i+=1
 return s[m.start():i].replace('TimeCurrent()','ReplayNow()')
for name in ('IsClosePivot','IsDailyTurn','StorySwingBreak','BuildFlipStory','CompleteDailyH4','ApplyDailyReviewBreak','NearestZone','H1EntryBreak','OfferLevel','RankLevels','RankDisplayLevels','BuildSetup','UpdateAutoTrends','SelectContextTrend'):
 assert body(live,name)==body(replay,name),name
for name in ('snr_confluence.mqh','asian_liquidity.mqh','auto_zones.mqh'):
 assert Path('monitoring-bridge',name).read_bytes()==Path('replay-backtest',name).read_bytes(),name
for part in ('AsianLiquidityRender();','AutoZoneRender();','#define CF_NOW ReplayNow()'):
 assert part in replay,part
print('PASS: selected signal functions and shared visual includes match live source; not MT5 execution or full parity')
