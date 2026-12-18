// CreateReplayChart v2.13: original v2.12 replay creation plus SNR flag.
// Use with ReplayController_SNR.mq5. Legacy SNR files are not modified.
#property strict
#property version "2.14"
#property script_show_inputs
#property description "Create a custom replay chart with SNR warmup."
input datetime        ReplayStart         = D'2026.11.17 07:00';
input int             WarmupBars          = 500;
input ENUM_TIMEFRAMES WarmupTimeframe      = PERIOD_CURRENT;
input bool            AlignStartToChartTF = true;
input string          ReplayPrefix        = "RPL_";
input bool            EnableReplaySNR     = true; // read by ReplayController_SNR
input int             SNRMinWarmupWeeks   = 25;   // ensures >= 20 W1 & 60 D1 bars for SNR
bool EnsureSeries(const string sym,const ENUM_TIMEFRAMES period,const uint timeout_ms=5000)
{
   datetime t[]; const uint t0=GetTickCount();
   while(!IsStopped())
   {
      if(CopyTime(sym,period,0,1,t)==1 && (bool)SeriesInfoInteger(sym,period,SERIES_SYNCHRONIZED)) return true;
      if(GetTickCount()-t0>timeout_ms) break;
      Sleep(100);
   }
   return false;
}
bool WriteRates(const string sym,MqlRates &rates[],const int total)
{
   const int CHUNK=50000; MqlRates part[];
   for(int done=0; done<total; done+=CHUNK)
   {
      const int cnt=MathMin(CHUNK,total-done); ArrayResize(part,cnt);
      if(ArrayCopy(part,rates,0,done,cnt)!=cnt) { Alert("ArrayCopy failed while writing the warmup history."); return false; }
      ResetLastError(); const int w=CustomRatesUpdate(sym,part,(uint)cnt);
      if(w!=cnt) { Alert("Warmup update incomplete at bar ",done,": ",w," / ",cnt," error ",GetLastError()); return false; }
   }
   return true;
}
void OnStart()
{
   const string source=_Symbol, dest=ReplayPrefix+source;
   const ENUM_TIMEFRAMES tf=(ENUM_TIMEFRAMES)_Period;
   if((bool)SymbolInfoInteger(source,SYMBOL_CUSTOM)) { Alert("Start on a broker symbol, not a custom symbol."); return; }
   if(StringLen(dest)>31) { Alert("Replay symbol name exceeds MT5's limit. Shorten the prefix."); return; }
   if(WarmupBars<1 || ReplayStart<=0) { Alert("Choose a valid start time and at least one warmup candle."); return; }
   EnsureSeries(source,PERIOD_M1); EnsureSeries(source,tf);
   datetime start=(datetime)((long)ReplayStart/60*60);
   if(AlignStartToChartTF && tf!=PERIOD_M1)
   {
      const int sh=iBarShift(source,tf,start,false);
      datetime bar_open=(sh>=0 ? iTime(source,tf,sh) : 0);
      if(bar_open>0 && tf<PERIOD_MN1 && sh>0 && bar_open+PeriodSeconds(tf)<=start) bar_open=iTime(source,tf,sh-1);
      if(bar_open<=0) { Alert("Cannot find a ",EnumToString(tf)," candle for ",TimeToString(start)," on ",source,". Load that history first."); return; }
      start=bar_open;
   }
   ENUM_TIMEFRAMES wtf=(WarmupTimeframe==PERIOD_CURRENT ? tf : WarmupTimeframe);
   if(PeriodSeconds(wtf)<PeriodSeconds(tf)) wtf=tf;
   if(wtf!=tf) EnsureSeries(source,wtf);
   const int last_shift=iBarShift(source,wtf,start-1,false), total_bars=Bars(source,wtf);
   if(last_shift<0 || total_bars<=0) { Alert("No ",EnumToString(wtf)," history before the replay start. Load it first."); return; }
   const int first_shift=MathMin(last_shift+WarmupBars-1,total_bars-1);
   datetime from=iTime(source,wtf,first_shift);
   if(EnableReplaySNR && SNRMinWarmupWeeks>0)
   {
      EnsureSeries(source,PERIOD_W1);
      EnsureSeries(source,PERIOD_D1);
      int w_last=iBarShift(source,PERIOD_W1,start-1,false), w_total=Bars(source,PERIOD_W1);
      if(w_last>=0 && w_total>0)
      {
         int w_first=MathMin(w_last+MathMax(20,SNRMinWarmupWeeks)-1,w_total-1);
         datetime w_from=iTime(source,PERIOD_W1,w_first);
         if(w_from>0 && w_from<from) from=w_from;
      }
      datetime min_snr_from=start-(datetime)MathMax(20,SNRMinWarmupWeeks)*7*86400;
      if(min_snr_from>0 && min_snr_from<from) from=min_snr_from;
   }
   if(from<=0 || from>=start) { Alert("Cannot resolve the warmup window. Load more history first."); return; }
   MqlRates history[]; ArraySetAsSeries(history,false); ResetLastError();
   const int n=CopyRates(source,PERIOD_M1,from,start-1,history);
   if(n<=0) { Alert("No M1 history before replay start. Load it first. Error ",GetLastError()); return; }
   if(history[n-1].time>=start) { Alert("Unexpected source history timestamp; stopping."); return; }
   if(history[0].time>from+PeriodSeconds(wtf)) PrintFormat("Warning: M1 history only starts at %s (wanted %s). Higher timeframes will show fewer candles than requested.",TimeToString(history[0].time),TimeToString(from));
   bool existing_custom=false;
   if(SymbolExist(dest,existing_custom)) { Alert("Symbol ",dest," already exists. Delete it in Symbols > Custom before creating a fresh replay. Existing data was NOT changed."); return; }
   ResetLastError();
   if(!CustomSymbolCreate(dest,"Replay",source)) { Alert("CustomSymbolCreate failed: ",GetLastError()); return; }
   if(!SymbolSelect(dest,true)) { Alert("Cannot select custom symbol: ",GetLastError()); return; }
   if(!WriteRates(dest,history,n)) return;
   // Set state BEFORE opening/applying the template: a saved controller can
   // initialize as soon as its template is applied.
   GlobalVariableSet("RPL.start."+dest,(double)start);
   GlobalVariableSet("RPL.cursor."+dest,(double)history[n-1].time);
   GlobalVariableSet("RPL.snr."+dest,EnableReplaySNR ? 1.0 : 0.0);
   string tpl="ReplayChart_"+IntegerToString((int)GetTickCount())+".tpl";
   bool saved=ChartSaveTemplate(0,tpl); long id=ChartOpen(dest,tf);
   if(id==0) { Alert("Could not open replay chart: ",GetLastError()); return; }
   if(saved && !ChartApplyTemplate(id,tpl)) Print("Template could not be applied: ",GetLastError());
   PrintFormat("Created %s from %s on %s; warmup M1 bars=%d (%s -> %s), first reveal >= %s broker time. Replay SNR %s. Attach ReplayController_SNR to the NEW chart.",
               dest,source,EnumToString(tf),n,TimeToString(history[0].time,TIME_DATE|TIME_MINUTES),
               TimeToString(history[n-1].time,TIME_DATE|TIME_MINUTES),TimeToString(start,TIME_DATE|TIME_MINUTES),EnableReplaySNR?"ON":"OFF");
   Alert("Replay chart created: ",dest," (",EnumToString(tf),"). Attach ReplayController_SNR. SNR: ",EnableReplaySNR?"ON":"OFF",".");
}
