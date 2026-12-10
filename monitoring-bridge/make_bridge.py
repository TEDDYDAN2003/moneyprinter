from pathlib import Path
import sys
# Regeneration is optional. Run from the project root with the untouched v1.23 source path.
if len(sys.argv) != 2:
    raise SystemExit('Usage: python monitoring-bridge/make_bridge.py <untouched-v1.23-source.mq5>')
base_path=Path(sys.argv[1])
base=base_path.read_text()
def repl(a,b):
 global base
 assert base.count(a)==1,(a[:100],base.count(a)); base=base.replace(a,b)
repl('input int    WarnDailyAgeDays      = 21;', '''input int    WarnDailyAgeDays      = 21;
input group "Local MoneyPrinter monitoring (read-only)"
input bool   PublishLocalMonitoring = true; // writes only to MT5 Common Files
input double MonitoringClusterATR = 0.25;  // adjacent candidate gap, H4 ATR fraction
input double MonitoringEntrySpreadMultiplier = 1.0; // additional entry distance, multiples of spread
input int    MonitoringEntryTicks = 1; // entry buffer in trade ticks
input double MonitoringStopSpreadMultiplier = 1.0; // protective-point buffer, multiples of spread
input int    MonitoringStopTicks = 2; // protective-point buffer in trade ticks
input double MonitoringStopATR = 0.05;     // advisory minimum stop distance, H4 ATR fraction
input int    MonitoringPotentialTTLSeconds = 1800; // expire potential, 0 disables expiry
input int    MonitoringMaxQuoteAgeSeconds = 15; // wall-clock time since chart received a tick
input int    MonitoringPublishMs = 1000;   // price heartbeat; state changes write immediately''')
repl('void Evaluate()\n{', '#include "monitoring_export.mqh"\n\nvoid Evaluate()\n{')
repl('if(SwingLeft<1 ||','if(MonitoringClusterATR<=0 || MonitoringStopATR<=0 || MonitoringEntrySpreadMultiplier<0 || MonitoringEntryTicks<1 || MonitoringStopSpreadMultiplier<0 || MonitoringStopTicks<1 || MonitoringPotentialTTLSeconds<0 || MonitoringMaxQuoteAgeSeconds<1 || MonitoringMaxQuoteAgeSeconds>3600 || MonitoringPublishMs<250 || SwingLeft<1 ||')
repl('EventSetTimer(TimerSeconds); Evaluate();','MonitorInit(); EventSetTimer(TimerSeconds); Evaluate();\n   MqlTick startTick={}; SymbolInfoTick(_Symbol,startTick); if(historyReady) MonitorGroups(startTick); MonitorPublish(startTick,true);')
repl('void OnDeinit(const int reason) { EventKillTimer(); DeleteOwned(); ChartRedraw(); }','void OnDeinit(const int reason) { EventKillTimer(); MonitorShutdown(); DeleteOwned(); ChartRedraw(); }')
repl('void OnTimer() { Evaluate(); }','''void OnTimer()
{
   Evaluate(); MqlTick tick={}; SymbolInfoTick(_Symbol,tick);
   if(MonitorDataCurrent(tick)) MonitorGroups(tick); else ArrayResize(mgroups,0);
   MonitorPublish(tick,true);
}''')
repl('MqlTick t; if(historyReady && SymbolInfoTick(_Symbol,t)) ProcessAlerts(t);','''MqlTick t;
   if(SymbolInfoTick(_Symbol,t))
   {
      MonitorTickArrived();
      if(historyReady) ProcessAlerts(t);
      bool changed=MonitorAdvance(t); MonitorPublish(t,changed);
   }''')
repl('#property description "SNR weekly/daily states, H4 zones and conditional H4/H1 plans. No trades."', '#property description "SNR v1.23 with optional local read-only Monitoring export. No trades."')
Path('monitoring-bridge/MoneyPrinter_SNR_MonitorBridge_v1_23.mq5').write_text(base)
