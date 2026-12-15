// MoneyPrinter local monitoring exporter. Included in a separate copy of v1.23.
// Read-only telemetry only. Never accepts commands or places orders.
struct MonitorLevel { int dir; double price; datetime origin; string label; };
struct MonitorGroup
{
   string id; int dir; int count; double p0; double p1; double p2; double p3;
   string members; double outer; double inner; int state; datetime stateServer;
   datetime stateUtc; bool sampled; double previousBid; double extreme;
};
MonitorGroup mgroups[];
string monitorFile="";
uint monitorLastWrite=0, monitorLastErrorLog=0, monitorTickReceivedAt=0;
bool monitorSeenTick=false;
void MonitorTickArrived() { monitorSeenTick=true; monitorTickReceivedAt=GetTickCount(); }
string MonitorEsc(string value)
{
   StringReplace(value,"\\","\\\\"); StringReplace(value,"\"","\\\"");
   StringReplace(value,"\r"," "); StringReplace(value,"\n"," "); StringReplace(value,"\t"," ");
   return value;
}
string MonitorQ(const string value) { return "\""+MonitorEsc(value)+"\""; }
string MonitorNumber(const double value) { return DoubleToString(value,_Digits); }
double MonitorMember(const MonitorGroup &g,const int i)
{ if(i==0) return g.p0; if(i==1) return g.p1; if(i==2) return g.p2; return g.p3; }
void MonitorSetMember(MonitorGroup &g,const int i,const double p)
{ if(i==0) g.p0=p; else if(i==1) g.p1=p; else if(i==2) g.p2=p; else g.p3=p; }
void MonitorAddLevel(MonitorLevel &items[],const int dir,const double price,const datetime origin,const string label)
{
   if(price<=0) return;
   for(int i=0;i<ArraySize(items);i++) if(items[i].dir==dir && MathAbs(items[i].price-price)<tickSize*0.5)
   { if(StringFind(label,"PLAN")>=0) items[i].label+=" / PLAN ENTRY"; return; }
   int n=ArraySize(items); ArrayResize(items,n+1);
   items[n].dir=dir; items[n].price=price; items[n].origin=origin; items[n].label=label;
}
void MonitorGroups(const MqlTick &tick)
{
   if(!PublishLocalMonitoring || !historyReady || currentATR<=0 || tickSize<=0) { ArrayResize(mgroups,0); return; }
   MonitorLevel levels[];
   for(int i=0;i<3;i++)
   {
      string index=IntegerToString(i+1);
      if(buyLevels[i].valid && SideVisible(1)) MonitorAddLevel(levels,1,buyLevels[i].price,buyLevels[i].origin,"BUY "+index+" "+buyLevels[i].tf+" "+buyLevels[i].kind);
      if(sellLevels[i].valid && SideVisible(-1)) MonitorAddLevel(levels,-1,sellLevels[i].price,sellLevels[i].origin,"SELL "+index+" "+sellLevels[i].tf+" "+sellLevels[i].kind);
   }
   if(LivePlanEligible(tick)) MonitorAddLevel(levels,setup.direction,setup.entry,setup.entryOrigin,"PLAN ENTRY");
   // Sort side, then ascending price. Nearby means consecutive gaps within
   // MonitoringClusterATR * completed H4 ATR (transitive grouping).
   for(int i=0;i<ArraySize(levels);i++) for(int j=i+1;j<ArraySize(levels);j++)
      if(levels[j].dir<levels[i].dir || (levels[j].dir==levels[i].dir && levels[j].price<levels[i].price))
      { MonitorLevel tmp=levels[i]; levels[i]=levels[j]; levels[j]=tmp; }
   MonitorGroup fresh[]; int i=0;
   while(i<ArraySize(levels))
   {
      int first=i, side=levels[i].dir; double prev=levels[i].price;
      while(i+1<ArraySize(levels) && levels[i+1].dir==side && levels[i+1].price-prev<=currentATR*MonitoringClusterATR)
      { i++; prev=levels[i].price; }
      int n=ArraySize(fresh); ArrayResize(fresh,n+1);
      fresh[n].dir=side; fresh[n].count=i-first+1;
      fresh[n].p0=0; fresh[n].p1=0; fresh[n].p2=0; fresh[n].p3=0;
      fresh[n].outer=side>0?levels[i].price:levels[first].price;
      fresh[n].inner=side>0?levels[first].price:levels[i].price;
      fresh[n].id=side>0?"B":"S"; fresh[n].members="";
      for(int j=first;j<=i;j++)
      {
         MonitorSetMember(fresh[n],j-first,levels[j].price);
         fresh[n].id+="|"+P(levels[j].price)+"@"+IntegerToString((long)levels[j].origin);
         if(j>first) fresh[n].members+=",";
         fresh[n].members+="{\"price\":"+MonitorNumber(levels[j].price)+",\"label\":"+MonitorQ(levels[j].label)+",\"origin\":"+IntegerToString((long)levels[j].origin)+"}";
      }
      fresh[n].state=0; fresh[n].stateServer=0; fresh[n].stateUtc=0; fresh[n].sampled=false; fresh[n].previousBid=0; fresh[n].extreme=0;
      for(int old=0;old<ArraySize(mgroups);old++) if(mgroups[old].id==fresh[n].id)
      {
         fresh[n].state=mgroups[old].state; fresh[n].stateServer=mgroups[old].stateServer;
         fresh[n].stateUtc=mgroups[old].stateUtc; fresh[n].sampled=mgroups[old].sampled;
         fresh[n].previousBid=mgroups[old].previousBid; fresh[n].extreme=mgroups[old].extreme; break;
      }
      i++;
   }
   ArrayResize(mgroups,ArraySize(fresh));
   for(int n=0;n<ArraySize(fresh);n++) mgroups[n]=fresh[n];
}
bool MonitorDataCurrent(const MqlTick &tick)
{
   if(!historyReady || !monitorSeenTick || GetTickCount()-monitorTickReceivedAt>(uint)(MonitoringMaxQuoteAgeSeconds*1000) || !TerminalInfoInteger(TERMINAL_CONNECTED) || tick.bid<=0 || tick.ask<=0 || TimeCurrent()-tick.time>MaxQuoteAgeSeconds) return false;
   datetime midnight=(datetime)(((long)TimeCurrent()/86400)*86400);
   return iTime(_Symbol,PERIOD_H1,0)==lastH1 && iTime(_Symbol,PERIOD_H4,0)==lastH4 && iTime(_Symbol,PERIOD_D1,0)==lastDay && iTime(_Symbol,PERIOD_W1,0)==lastWeek && midnight==lastAsiaSnapshot;
}
bool MonitorAdvance(const MqlTick &tick)
{
   if(!PublishLocalMonitoring) return false;
   if(!MonitorDataCurrent(tick) || currentATR<=0) { ArrayResize(mgroups,0); return false; }
   MonitorGroups(tick); bool changed=false;
   double band=MathMax(AlertTouchTicks*tickSize,0.0);
   double away=MathMax(currentATR*LiveRejectionATR,band+tickSize);
   for(int i=0;i<ArraySize(mgroups);i++)
   {
      bool interaction=false;
      for(int k=0;k<mgroups[i].count;k++)
      {
         double p=MonitorMember(mgroups[i],k), delta=tick.bid-p;
         bool inside=MathAbs(delta)<=band;
         bool before=mgroups[i].sampled && MathAbs(mgroups[i].previousBid-p)<=band;
         bool cross=mgroups[i].sampled && ((mgroups[i].previousBid<p && tick.bid>=p) || (mgroups[i].previousBid>p && tick.bid<=p));
         if((inside && (!before || !mgroups[i].sampled)) || cross) interaction=true;
      }
      if(mgroups[i].state==2 && MonitoringPotentialTTLSeconds>0 && TimeCurrent()-mgroups[i].stateServer>MonitoringPotentialTTLSeconds)
      { mgroups[i].state=0; mgroups[i].stateServer=0; mgroups[i].stateUtc=0; mgroups[i].extreme=0; changed=true; }
      bool wasWaiting=(mgroups[i].state==1);
      if(interaction && mgroups[i].state!=1)
      {
         mgroups[i].state=1; mgroups[i].stateServer=TimeCurrent(); mgroups[i].stateUtc=TimeGMT();
         mgroups[i].extreme=tick.bid; changed=true;
      }
      if(mgroups[i].state==1)
      {
         if(mgroups[i].extreme<=0) mgroups[i].extreme=tick.bid;
         else if(mgroups[i].dir>0) mgroups[i].extreme=MathMin(mgroups[i].extreme,tick.bid);
         else mgroups[i].extreme=MathMax(mgroups[i].extreme,tick.bid);
         bool reacted=mgroups[i].dir>0 ? tick.bid>=mgroups[i].outer+away : tick.bid<=mgroups[i].outer-away;
         if(wasWaiting && reacted)
         { mgroups[i].state=2; mgroups[i].stateServer=TimeCurrent(); mgroups[i].stateUtc=TimeGMT(); changed=true; }
      }
      mgroups[i].previousBid=tick.bid; mgroups[i].sampled=true;
   }
   return changed;
}
double MonitorUp(const double p) { return NormalizeDouble(MathCeil(p/tickSize-1e-9)*tickSize,_Digits); }
double MonitorDown(const double p) { return NormalizeDouble(MathFloor(p/tickSize+1e-9)*tickSize,_Digits); }
string MonitorGroupJSON(const MonitorGroup &g,const MqlTick &tick)
{
   string status=g.state==2?"POTENTIAL_ENTRY":(g.state==1?"WAITING":"NORMAL");
   double spread=MathMax(tick.ask-tick.bid,0), minimum=MathMax((double)SymbolInfoInteger(_Symbol,SYMBOL_TRADE_STOPS_LEVEL),(double)SymbolInfoInteger(_Symbol,SYMBOL_TRADE_FREEZE_LEVEL))*_Point;
   double entry=0,sl=0,tp=0; bool hasTarget=false;
   if(g.state>0)
   {
      double buffer=MathMax(MonitoringEntryTicks*tickSize,minimum)+MonitoringEntrySpreadMultiplier*spread;
      if(g.dir>0) entry=MonitorUp(MathMax(g.outer,tick.ask)+buffer);
      else entry=MonitorDown(MathMin(g.outer,tick.bid)-buffer);
      // Example conservative suggestion, adjustable: ATR/spread/tick/broker
      // minimum. Keep the stop beyond the outer line, not inside spread.
      double risk=MathMax(currentATR*MonitoringStopATR,minimum+MonitoringStopTicks*tickSize);
      double protection=MonitoringStopSpreadMultiplier*spread+MonitoringStopTicks*tickSize;
      double protectivePoint=g.inner;
      if(g.extreme>0) protectivePoint=g.dir>0?MathMin(g.inner,g.extreme):MathMax(g.inner,g.extreme);
      if(g.dir>0) sl=MonitorDown(MathMin(entry-risk,protectivePoint-protection));
      else sl=MonitorUp(MathMax(entry+risk,protectivePoint+protection));
      int last=ArraySize(cachedH4)-2;
      Zone target=NearestZone(cachedH4,last,-g.dir,entry,halfWidth);
      if(target.valid)
      {
         tp=g.dir>0?MonitorDown(target.price-halfWidth):MonitorUp(target.price+halfWidth);
         hasTarget=(g.dir>0?tp>entry+minimum:tp<entry-minimum) && tp>0;
      }
   }
   string out="{\"id\":"+MonitorQ(g.id)+",\"direction\":"+MonitorQ(g.dir>0?"BUY":"SELL")+",\"status\":"+MonitorQ(status);
   out+=",\"statusAtUtc\":"+IntegerToString((long)g.stateUtc)+",\"outer\":"+MonitorNumber(g.outer)+",\"inner\":"+MonitorNumber(g.inner);
   out+=",\"reactionExtreme\":"+(g.extreme>0?MonitorNumber(g.extreme):"null")+",\"levels\":["+g.members+"]";
   out+=",\"distance\":"+MonitorNumber(MathAbs(tick.bid-g.outer))+",\"distanceAtr\":"+DoubleToString(MathAbs(tick.bid-g.outer)/currentATR,5);
   out+=",\"advisory\":{";
   out+="\"type\":"+MonitorQ(g.dir>0?"BUY STOP":"SELL STOP")+",\"entry\":"+(entry>0?MonitorNumber(entry):"null");
   out+=",\"stop\":"+(sl>0?MonitorNumber(sl):"null")+",\"target\":"+(hasTarget?MonitorNumber(tp):"null")+",\"targetSource\":"+MonitorQ(hasTarget?"EA nearest opposing H4 zone near edge":"No eligible H4 target")+"}}";
   return out;
}
// Enumerate charts belonging to this terminal. Quotes are read-only and remain
// in the existing local snapshot; no extra MT5 files or trading operations.
string MonitorOpenChartsJSON()
{
   string result="["; int count=0; long chart=ChartFirst();
   datetime serverNow=TimeTradeServer();
   while(chart>=0 && count<200)
   {
      string symbol=ChartSymbol(chart); MqlTick quote={};
      int digits=(int)SymbolInfoInteger(symbol,SYMBOL_DIGITS);
      bool got=(symbol!="" && SymbolInfoTick(symbol,quote));
      double ts=SymbolInfoDouble(symbol,SYMBOL_TRADE_TICK_SIZE);
      double tv=SymbolInfoDouble(symbol,SYMBOL_TRADE_TICK_VALUE);
      double cs=SymbolInfoDouble(symbol,SYMBOL_TRADE_CONTRACT_SIZE);
      long age=got && serverNow>0 ? (long)serverNow-(long)quote.time : 999999;
      bool fresh=TerminalInfoInteger(TERMINAL_CONNECTED) && got && quote.bid>0 && quote.ask>=quote.bid && age>=-5 && age<=15;
      if(count>0) result+=",";
      result+="{\"symbol\":"+MonitorQ(symbol)+",\"chartId\":"+MonitorQ(IntegerToString(chart));
      result+=",\"bid\":"+(got?DoubleToString(quote.bid,digits):"null")+",\"ask\":"+(got?DoubleToString(quote.ask,digits):"null");
      result+=",\"digits\":"+IntegerToString(digits)+",\"tickSize\":"+DoubleToString(ts,10)+",\"tickValue\":"+DoubleToString(tv,6)+",\"contractSize\":"+DoubleToString(cs,2)+",\"ageSeconds\":"+IntegerToString(age)+",\"fresh\":"+(fresh?"true":"false")+"}";
      count++; chart=ChartNext(chart);
   }
   return result+"]";
}
string MonitorJournalJSON()
{
   string mode=(AccountInfoInteger(ACCOUNT_TRADE_MODE)==ACCOUNT_TRADE_MODE_REAL?"real":"demo");
   long lev=AccountInfoInteger(ACCOUNT_LEVERAGE);
   long gmtOffset=(long)TimeCurrent()-(long)TimeGMT();
   string posJson="["; int pCount=0; int totalPos=PositionsTotal();
   for(int i=0;i<totalPos && pCount<50;i++)
   {
      ulong ticket=PositionGetTicket(i);
      if(ticket==0) continue;
      string sym=PositionGetString(POSITION_SYMBOL);
      int digits=(int)SymbolInfoInteger(sym,SYMBOL_DIGITS); if(digits<=0 || digits>12) digits=5;
      long posId=PositionGetInteger(POSITION_IDENTIFIER);
      long pType=PositionGetInteger(POSITION_TYPE);
      double vol=PositionGetDouble(POSITION_VOLUME);
      double op=PositionGetDouble(POSITION_PRICE_OPEN);
      double cp=PositionGetDouble(POSITION_PRICE_CURRENT);
      double sl=PositionGetDouble(POSITION_SL);
      double tp=PositionGetDouble(POSITION_TP);
      double prof=PositionGetDouble(POSITION_PROFIT)+PositionGetDouble(POSITION_SWAP);
      long openUtc=(long)PositionGetInteger(POSITION_TIME)-gmtOffset;
      if(pCount>0) posJson+=",";
      posJson+="{\"positionId\":"+MonitorQ(IntegerToString(posId))+",\"symbol\":"+MonitorQ(sym)+",\"side\":"+MonitorQ(pType==POSITION_TYPE_BUY?"buy":"sell");
      posJson+=",\"volume\":"+DoubleToString(vol,2)+",\"openPrice\":"+DoubleToString(op,digits)+",\"currentPrice\":"+DoubleToString(cp,digits);
      posJson+=",\"sl\":"+(sl>0?DoubleToString(sl,digits):"null")+",\"tp\":"+(tp>0?DoubleToString(tp,digits):"null");
      posJson+=",\"profit\":"+DoubleToString(prof,2)+",\"openTimeUtc\":"+IntegerToString(openUtc)+"}";
      pCount++;
   }
   posJson+="]";

   string dealJson="["; int dCount=0;
   datetime fromTime=TimeCurrent()-86400*30;
   if(HistorySelect(fromTime,TimeCurrent()))
   {
      int totalDeals=HistoryDealsTotal();
      for(int i=totalDeals-1;i>=0 && dCount<30;i--)
      {
         ulong dticket=HistoryDealGetTicket(i);
         if(dticket==0) continue;
         long entry=HistoryDealGetInteger(dticket,DEAL_ENTRY);
         if(entry!=DEAL_ENTRY_OUT && entry!=DEAL_ENTRY_INOUT) continue;
         long posId=HistoryDealGetInteger(dticket,DEAL_POSITION_ID);
         if(posId<=0) continue;
         string sym=HistoryDealGetString(dticket,DEAL_SYMBOL);
         int digits=(int)SymbolInfoInteger(sym,SYMBOL_DIGITS); if(digits<=0 || digits>12) digits=5;
         double closePrice=HistoryDealGetDouble(dticket,DEAL_PRICE);
         double vol=HistoryDealGetDouble(dticket,DEAL_VOLUME);
         double prof=HistoryDealGetDouble(dticket,DEAL_PROFIT)+HistoryDealGetDouble(dticket,DEAL_COMMISSION)+HistoryDealGetDouble(dticket,DEAL_SWAP);
         long closeUtc=(long)HistoryDealGetInteger(dticket,DEAL_TIME)-gmtOffset;
         double openPrice=closePrice; long openUtc=closeUtc;
         long outType=HistoryDealGetInteger(dticket,DEAL_TYPE);
         string side=(outType==DEAL_TYPE_SELL?"buy":"sell");
         for(int j=0;j<totalDeals;j++)
         {
            ulong iticket=HistoryDealGetTicket(j);
            if(iticket==0) continue;
            if(HistoryDealGetInteger(iticket,DEAL_POSITION_ID)==posId && HistoryDealGetInteger(iticket,DEAL_ENTRY)==DEAL_ENTRY_IN)
            {
               openPrice=HistoryDealGetDouble(iticket,DEAL_PRICE);
               openUtc=(long)HistoryDealGetInteger(iticket,DEAL_TIME)-gmtOffset;
               long inType=HistoryDealGetInteger(iticket,DEAL_TYPE);
               side=(inType==DEAL_TYPE_BUY?"buy":"sell");
               break;
            }
         }
         if(dCount>0) dealJson+=",";
         dealJson+="{\"positionId\":"+MonitorQ(IntegerToString(posId))+",\"symbol\":"+MonitorQ(sym)+",\"side\":"+MonitorQ(side);
         dealJson+=",\"volume\":"+DoubleToString(vol,2)+",\"openPrice\":"+DoubleToString(openPrice,digits)+",\"closePrice\":"+DoubleToString(closePrice,digits);
         dealJson+=",\"profit\":"+DoubleToString(prof,2)+",\"openTimeUtc\":"+IntegerToString(openUtc)+",\"closeTimeUtc\":"+IntegerToString(closeUtc)+"}";
         dCount++;
      }
   }
   dealJson+="]";
   return "{\"tradeMode\":"+MonitorQ(mode)+",\"leverage\":"+IntegerToString(lev)+",\"positions\":"+posJson+",\"deals\":"+dealJson+"}";
}
void MonitorPublish(const MqlTick &tick,const bool force=false)
{
   if(!PublishLocalMonitoring || monitorFile=="") return;
   uint now=GetTickCount();
   if(!force && now-monitorLastWrite<MonitoringPublishMs) return;
   monitorLastWrite=now;
   bool ready=MonitorDataCurrent(tick);
   string json="{\"schema\":1,\"source\":\"MoneyPrinter SNR 1.23 local bridge\",\"chartId\":"+MonitorQ(IntegerToString(ChartID()));
   json+=",\"symbol\":"+MonitorQ(_Symbol)+",\"timeframe\":"+MonitorQ(EnumToString((ENUM_TIMEFRAMES)_Period));
   json+=",\"account\":{\"id\":"+MonitorQ(IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)))+",\"server\":"+MonitorQ(AccountInfoString(ACCOUNT_SERVER));
   json+=",\"currency\":"+MonitorQ(AccountInfoString(ACCOUNT_CURRENCY))+",\"balance\":"+DoubleToString(AccountInfoDouble(ACCOUNT_BALANCE),2)+",\"equity\":"+DoubleToString(AccountInfoDouble(ACCOUNT_EQUITY),2)+"}";
   json+=",\"ready\":"+(ready?"true":"false")+",\"diagnostic\":"+MonitorQ(diagnostic)+",\"timestampUtc\":"+IntegerToString((long)TimeGMT());
   json+=",\"quoteServerTime\":"+IntegerToString((long)tick.time)+",\"bid\":"+MonitorNumber(tick.bid)+",\"ask\":"+MonitorNumber(tick.ask)+",\"tickSize\":"+DoubleToString(tickSize,10);
   json+=",\"atr\":"+MonitorNumber(currentATR)+",\"brokerStops\":"+DoubleToString((double)SymbolInfoInteger(_Symbol,SYMBOL_TRADE_STOPS_LEVEL)*_Point,10);
   json+=",\"brokerFreeze\":"+DoubleToString((double)SymbolInfoInteger(_Symbol,SYMBOL_TRADE_FREEZE_LEVEL)*_Point,10);
   json+=",\"daily\":"+MonitorQ(StoryDirection(dayState))+",\"weekly\":"+MonitorQ(StoryDirection(weekState));
   json+=",\"buyZone\":"+(SideVisible(1) && nearSupport.valid?"{\"low\":"+MonitorNumber(nearSupport.price-halfWidth)+",\"high\":"+MonitorNumber(nearSupport.price+halfWidth)+"}":"null");
   json+=",\"sellZone\":"+(SideVisible(-1) && nearResistance.valid?"{\"low\":"+MonitorNumber(nearResistance.price-halfWidth)+",\"high\":"+MonitorNumber(nearResistance.price+halfWidth)+"}":"null");
   json+=",\"confirmedPlan\":"+(LivePlanEligible(tick)?"{\"side\":"+MonitorQ(setup.direction>0?"BUY":"SELL")+",\"entry\":"+MonitorNumber(setup.entry)+",\"stop\":"+MonitorNumber(setup.stop)+",\"target\":"+MonitorNumber(setup.target)+"}":"null");
   json+=",\"keyTouchVersion\":1,\"keyTouchEvents\":"+KeyAlarmJSON();
   json+=",\"openChartsVersion\":1,\"openCharts\":"+MonitorOpenChartsJSON();
   json+=",\"journalVersion\":1,\"mt5Journal\":"+MonitorJournalJSON();
   json+=",\"groups\":[";
   if(ready) for(int i=0;i<ArraySize(mgroups);i++) { if(i>0) json+=","; json+=MonitorGroupJSON(mgroups[i],tick); }
   json+="]}";
   string temp=monitorFile+".tmp"; ResetLastError();
   int file=FileOpen(temp,FILE_WRITE|FILE_TXT|FILE_ANSI|FILE_COMMON|FILE_SHARE_READ,0,CP_UTF8);
   if(file==INVALID_HANDLE)
   { if(now-monitorLastErrorLog>30000) { Print("Monitoring file open failed: ",GetLastError()); monitorLastErrorLog=now; } return; }
   FileWriteString(file,json); FileFlush(file); FileClose(file);
   ResetLastError();
   if(!FileMove(temp,FILE_COMMON,monitorFile,FILE_COMMON|FILE_REWRITE))
   { if(now-monitorLastErrorLog>30000) { Print("Monitoring file replace failed: ",GetLastError()); monitorLastErrorLog=now; } }
}
void MonitorInit()
{
   if(!PublishLocalMonitoring) return;
   FolderCreate("MoneyPrinterMonitor",FILE_COMMON);
   monitorFile="MoneyPrinterMonitor\\chart_"+IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN))+"_"+IntegerToString(ChartID())+".json";
}
void MonitorShutdown()
{
   if(monitorFile!="") { FileDelete(monitorFile,FILE_COMMON); FileDelete(monitorFile+".tmp",FILE_COMMON); }
}
