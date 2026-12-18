// ReplayController 2.12 with an optional, separate MoneyPrinter replay engine.
// The original ReplayController and legacy MoneyPrinter sources are not modified.
#property strict
#property version "2.13"
#property description "Manual replay with optional SNR. Never places trades."
input string SourceSymbol = "";
input string ReplayPrefix = "RPL_";
input int BarsPerSecond = 2;
input int SearchDays = 14;
input bool StepByChartTF = true;
input bool ShowCursorLine = false;
input group "Live price"
input bool ShowPriceLine = true;
input color PriceLineColor = clrDodgerBlue;
input ENUM_LINE_STYLE PriceLineStyle = STYLE_DASH;
input group "Session highlighting (broker server time)"
input bool ShowSessions = true;
input ENUM_TIMEFRAMES SessionsMaxTF = PERIOD_H1;
input int SessionDaysBack = 10;
input bool SessionAsia = false;
input string AsiaHours = "02:00-11:00";
input color AsiaColor = C'235,235,250';
input bool SessionLondon = true;
input string LondonHours = "10:00-19:00";
input color LondonColor = C'255,248,215';
input bool SessionNewYork = true;
input string NewYorkHours = "15:00-24:00";
input color NewYorkColor = C'255,230,230';
input group "Replay SNR master switch"
enum ENUM_REPLAY_SNR_MODE { SNR_FOLLOW_CREATOR=0, SNR_FORCE_OFF=1, SNR_FORCE_ON=2 };
input ENUM_REPLAY_SNR_MODE ReplaySNRMode = SNR_FOLLOW_CREATOR;
#include "MoneyPrinter_SNR_Replay_Engine.mqh"
struct SessionDef { string name; int from_m; int to_m; color clr; };
string src, dest, prefix="RPLCTRL_";
datetime cursor, initial_start, base_cursor;
int speed; bool playing=false, busy=false, snrEnabled=false;
MqlRates buffer[]; int buffer_index=0, buffer_count=0;
SessionDef sess[3]; int sess_count=0; bool ses_drawn=false;
uint snrLastCheck=0; bool snrDirty=true;
#include "replay_discovery.mqh"
void Label(string name,string text,int x,int y,int w,int h,color bg)
{
   string obj=prefix+name;
   if(ObjectFind(0,obj)<0) ObjectCreate(0,obj,OBJ_BUTTON,0,0,0);
   ObjectSetInteger(0,obj,OBJPROP_CORNER,CORNER_LEFT_LOWER);
   ObjectSetInteger(0,obj,OBJPROP_XDISTANCE,x); ObjectSetInteger(0,obj,OBJPROP_YDISTANCE,y);
   ObjectSetInteger(0,obj,OBJPROP_XSIZE,w); ObjectSetInteger(0,obj,OBJPROP_YSIZE,h);
   ObjectSetInteger(0,obj,OBJPROP_COLOR,clrWhite); ObjectSetInteger(0,obj,OBJPROP_BGCOLOR,bg);
   ObjectSetInteger(0,obj,OBJPROP_FONTSIZE,9); ObjectSetString(0,obj,OBJPROP_TEXT,text);
   ObjectSetInteger(0,obj,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,obj,OBJPROP_HIDDEN,true);
}
string TFLabel() { if(!StepByChartTF) return "M1"; return StringSubstr(EnumToString((ENUM_TIMEFRAMES)Period()),7); }
string DayName(datetime t) { string n[7]={"Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"}; MqlDateTime d; TimeToStruct(t,d); return n[d.day_of_week]; }
int ParseHM(string t)
{
   StringTrimLeft(t); StringTrimRight(t); string p[];
   if(StringSplit(t,':',p)!=2) return -1;
   int h=(int)StringToInteger(p[0]), m=(int)StringToInteger(p[1]);
   if(h<0 || h>24 || m<0 || m>59) return -1;
   return h*60+m;
}
bool ParseHours(const string s,int &a,int &b) { string parts[]; if(StringSplit(s,'-',parts)!=2) return false; a=ParseHM(parts[0]); b=ParseHM(parts[1]); return (a>=0 && b>=0); }
void AddSession(string name,bool on,string hours,color clr)
{
   if(!on || sess_count>=3) return;
   int a=0,b=0;
   if(!ParseHours(hours,a,b)) { PrintFormat("Session %s: invalid hours '%s' (use HH:MM-HH:MM). Skipped.",name,hours); return; }
   sess[sess_count].name=name; sess[sess_count].from_m=a; sess[sess_count].to_m=b; sess[sess_count].clr=clr; sess_count++;
}
void SessionPrices()
{
   if(!ses_drawn) return;
   double hi=ChartGetDouble(0,CHART_PRICE_MAX), lo=ChartGetDouble(0,CHART_PRICE_MIN);
   if(hi<=lo) return;
   double pad=hi-lo; string pre=prefix+"SES_";
   for(int i=ObjectsTotal(0,0,OBJ_RECTANGLE)-1;i>=0;i--)
   {
      string n=ObjectName(0,i,0,OBJ_RECTANGLE); if(StringFind(n,pre)!=0) continue;
      ObjectSetDouble(0,n,OBJPROP_PRICE,0,lo-pad); ObjectSetDouble(0,n,OBJPROP_PRICE,1,hi+pad);
   }
}
void DrawSessions()
{
   ENUM_TIMEFRAMES tf=(ENUM_TIMEFRAMES)Period();
   bool want=(ShowSessions && sess_count>0 && PeriodSeconds(tf)<=PeriodSeconds(SessionsMaxTF));
   if(!want) { if(ses_drawn) { ObjectsDeleteAll(0,prefix+"SES_"); ses_drawn=false; } return; }
   ses_drawn=true; long day0=(long)cursor/86400*86400; int back=MathMax(0,SessionDaysBack);
   for(int k=0;k<sess_count;k++)
   {
      for(int o=1;o<=3;o++)
      {
         string old=prefix+"SES_"+sess[k].name+"_"+IntegerToString((int)((day0-(long)(back+o)*86400)/86400));
         if(ObjectFind(0,old)>=0) ObjectDelete(0,old);
      }
      for(int b=back;b>=0;b--)
      {
         long d=day0-(long)b*86400;
         string name=prefix+"SES_"+sess[k].name+"_"+IntegerToString((int)(d/86400));
         MqlDateTime dt; TimeToStruct((datetime)d,dt);
         long st=d+(long)sess[k].from_m*60, e=d+(long)sess[k].to_m*60;
         if(sess[k].to_m<=sess[k].from_m) e+=86400;
         bool skip=(dt.day_of_week==0 || dt.day_of_week==6 || st>(long)cursor);
         if(skip) { if(ObjectFind(0,name)>=0) ObjectDelete(0,name); continue; }
         if(e>(long)cursor+60) e=(long)cursor+60;
         if(ObjectFind(0,name)<0) ObjectCreate(0,name,OBJ_RECTANGLE,0,(datetime)st,0,(datetime)e,0);
         ObjectSetInteger(0,name,OBJPROP_TIME,0,(datetime)st); ObjectSetInteger(0,name,OBJPROP_TIME,1,(datetime)e);
         ObjectSetInteger(0,name,OBJPROP_COLOR,sess[k].clr); ObjectSetInteger(0,name,OBJPROP_FILL,true);
         ObjectSetInteger(0,name,OBJPROP_BACK,true); ObjectSetInteger(0,name,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,name,OBJPROP_HIDDEN,true);
         ObjectSetString(0,name,OBJPROP_TOOLTIP,sess[k].name);
      }
   }
   SessionPrices();
}
void RemovePrice()
{
   string a=prefix+"px_line", b=prefix+"px_tag", c=prefix+"price";
   if(ObjectFind(0,a)>=0) ObjectDelete(0,a); if(ObjectFind(0,b)>=0) ObjectDelete(0,b); if(ObjectFind(0,c)>=0) ObjectDelete(0,c);
}
void UpdatePrice()
{
   if(!ShowPriceLine) { RemovePrice(); return; }
   MqlRates r[]; ArraySetAsSeries(r,false);
   int n=CopyRates(dest,PERIOD_M1,cursor,1,r);
   if(n!=1 || r[0].time!=cursor) n=CopyRates(dest,PERIOD_M1,0,1,r);
   if(n!=1) return;
   double px=r[0].close; int dg=(int)SymbolInfoInteger(dest,SYMBOL_DIGITS);
   color bg=clrDarkSlateGray; MqlRates c[]; ArraySetAsSeries(c,false);
   if(CopyRates(dest,(ENUM_TIMEFRAMES)Period(),0,1,c)==1) bg=(px>=c[0].open ? clrSeaGreen : clrFireBrick);
   string ln=prefix+"px_line";
   if(ObjectFind(0,ln)<0) ObjectCreate(0,ln,OBJ_HLINE,0,0,px);
   ObjectSetDouble(0,ln,OBJPROP_PRICE,px); ObjectSetInteger(0,ln,OBJPROP_COLOR,PriceLineColor);
   ObjectSetInteger(0,ln,OBJPROP_STYLE,PriceLineStyle); ObjectSetInteger(0,ln,OBJPROP_WIDTH,1);
   ObjectSetInteger(0,ln,OBJPROP_BACK,false); ObjectSetInteger(0,ln,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,ln,OBJPROP_HIDDEN,true);
   ObjectSetString(0,ln,OBJPROP_TOOLTIP,"Replay price "+DoubleToString(px,dg));
   string tg=prefix+"px_tag";
   if(ObjectFind(0,tg)<0) ObjectCreate(0,tg,OBJ_ARROW_RIGHT_PRICE,0,cursor,px);
   ObjectSetInteger(0,tg,OBJPROP_TIME,cursor); ObjectSetDouble(0,tg,OBJPROP_PRICE,px); ObjectSetInteger(0,tg,OBJPROP_COLOR,PriceLineColor);
   ObjectSetInteger(0,tg,OBJPROP_WIDTH,1); ObjectSetInteger(0,tg,OBJPROP_BACK,false); ObjectSetInteger(0,tg,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,tg,OBJPROP_HIDDEN,true);
   Label("price","PRICE "+DoubleToString(px,dg),607,35,140,25,bg);
}
void UpdateUI()
{
   DrawSessions(); Label("play",playing?"PAUSE":"PLAY",10,35,72,25,clrSeaGreen);
   Label("back","BACK",86,35,65,25,clrSlateGray); Label("step","STEP",155,35,65,25,clrSteelBlue);
   Label("speed","SPEED "+IntegerToString(speed)+"/s",224,35,105,25,clrDarkSlateBlue);
   Label("status",TFLabel()+" | "+DayName(cursor)+" "+TimeToString(cursor,TIME_DATE|TIME_MINUTES),333,35,270,25,clrDarkSlateGray);
   UpdatePrice(); ChartRedraw();
}
void MoveMarker()
{
   string obj=prefix+"cursor";
   if(!ShowCursorLine) { if(ObjectFind(0,obj)>=0) ObjectDelete(0,obj); return; }
   if(ObjectFind(0,obj)<0) ObjectCreate(0,obj,OBJ_VLINE,0,cursor,0);
   ObjectSetInteger(0,obj,OBJPROP_TIME,cursor); ObjectSetInteger(0,obj,OBJPROP_COLOR,clrOrange);
   ObjectSetInteger(0,obj,OBJPROP_WIDTH,2); ObjectSetInteger(0,obj,OBJPROP_SELECTABLE,true);
   ObjectSetInteger(0,obj,OBJPROP_SELECTED,false); ObjectSetInteger(0,obj,OBJPROP_HIDDEN,false);
}
void SaveCursor() { GlobalVariableSet("RPL.cursor."+dest,(double)cursor); }
bool FillBuffer(datetime after)
{
   ArrayFree(buffer); ArraySetAsSeries(buffer,false);
   datetime from=(datetime)MathMax((double)(after+60),(double)initial_start), until=from+(long)MathMax(1,SearchDays)*86400;
   ResetLastError(); buffer_count=CopyRates(src,PERIOD_M1,from,until,buffer); buffer_index=0;
   if(buffer_count<=0) { buffer_count=0; PrintFormat("No M1 source bars found in next %d days, or history still downloading. error=%d",SearchDays,GetLastError()); return false; }
   return true;
}
datetime CandleOpen(datetime t,ENUM_TIMEFRAMES tf)
{
   MqlDateTime d; TimeToStruct(t,d);
   if(tf==PERIOD_MN1) { d.day=1; d.hour=0; d.min=0; d.sec=0; return StructToTime(d); }
   if(tf==PERIOD_W1) return (datetime)((long)t/86400*86400-(long)d.day_of_week*86400);
   long secs=PeriodSeconds(tf); return (datetime)((long)t/secs*secs);
}
datetime CandleClose(datetime open,ENUM_TIMEFRAMES tf)
{
   if(tf==PERIOD_MN1) { MqlDateTime d; TimeToStruct(open,d); d.mon++; if(d.mon>12) { d.mon=1; d.year++; } return StructToTime(d); }
   return open+PeriodSeconds(tf);
}
datetime StepEnd(datetime next_m1)
{
   datetime one=next_m1+60; ENUM_TIMEFRAMES tf=(ENUM_TIMEFRAMES)Period();
   if(!StepByChartTF || tf==PERIOD_M1) return one;
   datetime e=0; int sh=iBarShift(src,tf,next_m1,false);
   if(sh>0) e=iTime(src,tf,sh-1);
   if(e<=next_m1)
   {
      e=CandleClose(CandleOpen(next_m1,tf),tf);
      static ENUM_TIMEFRAMES warned=PERIOD_CURRENT;
      if(warned!=tf) { warned=tf; PrintFormat("Source %s %s series not ready; using computed candle boundaries.",src,EnumToString(tf)); }
   }
   return (e>next_m1 ? e : one);
}
bool Step()
{
   MqlRates batch[]; int k=0; datetime end=0, last=cursor;
   for(;;)
   {
      if(buffer_index>=buffer_count && !FillBuffer(last)) break;
      MqlRates b=buffer[buffer_index];
      if(b.time<=last || b.time<initial_start) { Print("Unexpected source order; stopping."); buffer_count=0; buffer_index=0; return false; }
      if(k==0) end=StepEnd(b.time); else if(b.time>=end) break;
      ArrayResize(batch,k+1,256); batch[k++]=b; last=b.time; buffer_index++;
      if(last+60>=end) break;
   }
   if(k==0) return false;
   ResetLastError();
   if(CustomRatesUpdate(dest,batch,(uint)k)!=k) { Print("CustomRatesUpdate failed: ",GetLastError()); buffer_count=0; buffer_index=0; return false; }
   cursor=batch[k-1].time; SaveCursor();
   if(!ReplayStreamAppend("B",batch,k)) { playing=false; ReplayDiscoveryPublish(true); return false; }
   return true;
}
bool StepBack()
{
   if(cursor<=base_cursor) { Print("Already at the replay start."); return false; }
   datetime open=cursor; ENUM_TIMEFRAMES tf=(ENUM_TIMEFRAMES)Period();
   if(StepByChartTF && tf!=PERIOD_M1) { int sh=iBarShift(src,tf,cursor,false); if(sh>=0) { datetime o=iTime(src,tf,sh); if(o>0) open=o; } }
   MqlRates f[]; ArraySetAsSeries(f,false); datetime target=base_cursor;
   if(CopyRates(dest,PERIOD_M1,open-1,1,f)==1 && f[0].time>base_cursor) target=f[0].time;
   if(target>=cursor) return false;
   ResetLastError(); int deleted=CustomRatesDelete(dest,target+60,D'2099.12.31 23:59');
   if(deleted<0) { Print("Step back failed: ",GetLastError()); return false; }
   cursor=target; buffer_count=0; buffer_index=0; SaveCursor();
   MqlRates none[]; if(!ReplayStreamAppend("R",none,0,target)) { playing=false; ReplayDiscoveryPublish(true); return false; }
   return true;
}
// SNR is immediately invalidated whenever the cursor changes; rebuilds are
// coalesced on the timer, and retried while custom-symbol series synchronize.
void ReplaySNRInvalidate()
{
   if(!snrEnabled) return;
   snrDirty=true; SNR_Invalidate();
}
void ReplaySNRPoll()
{
   if(!snrEnabled) return;
   uint now=GetTickCount();
   if(!snrDirty && historyReady) return;
   if(now-snrLastCheck<500) return;
   snrLastCheck=now; SNR_Evaluate();
   snrDirty=!historyReady;
}
int OnInit()
{
   dest=_Symbol;
   if(!(bool)SymbolInfoInteger(dest,SYMBOL_CUSTOM) || StringFind(dest,ReplayPrefix)!=0)
   { Alert("Attach only to a replay custom-symbol chart created by CreateReplayChart."); return INIT_FAILED; }
   src=SourceSymbol; if(src=="") src=StringSubstr(dest,StringLen(ReplayPrefix));
   if(src==dest || !SymbolSelect(src,true)) { Alert("Cannot select source symbol: ",src); return INIT_FAILED; }
   string key="RPL.start."+dest, ck="RPL.cursor."+dest;
   if(!GlobalVariableCheck(key) || !GlobalVariableCheck(ck)) { Alert("Replay state missing. Create a fresh replay chart with the script."); return INIT_FAILED; }
   initial_start=(datetime)GlobalVariableGet(key); cursor=(datetime)GlobalVariableGet(ck);
   speed=MathMax(1,MathMin(50,BarsPerSecond)); if(SearchDays<1) return INIT_PARAMETERS_INCORRECT;
   MqlRates f0[]; ArraySetAsSeries(f0,false);
   base_cursor=(CopyRates(dest,PERIOD_M1,initial_start-1,1,f0)==1 ? f0[0].time : initial_start-60);
   if(base_cursor>cursor) base_cursor=cursor;
   datetime warm[]; CopyTime(src,(ENUM_TIMEFRAMES)Period(),0,1,warm);
   ObjectDelete(0,"RPL_price_m1ref"); ObjectDelete(0,"RPL_price_m1label");
   sess_count=0; ses_drawn=false;
   AddSession("Asia",SessionAsia,AsiaHours,AsiaColor); AddSession("London",SessionLondon,LondonHours,LondonColor); AddSession("NewYork",SessionNewYork,NewYorkHours,NewYorkColor);
   string sk="RPL.snr."+dest;
   snrEnabled=(ReplaySNRMode==SNR_FORCE_ON) || (ReplaySNRMode==SNR_FOLLOW_CREATOR && GlobalVariableCheck(sk) && GlobalVariableGet(sk)>0.5);
   if(snrEnabled && SNR_Init()!=INIT_SUCCEEDED) { Alert("Replay SNR inputs invalid; controller not started."); return INIT_FAILED; }
   ReplayDiscoveryInit();
   EventSetMillisecondTimer(100); MoveMarker(); UpdateUI(); ReplayDiscoveryPublish(true);
   Print("Replay controller ready. Source=",src," custom=",dest," SNR=",snrEnabled?"on":"off",". Playback starts paused. No orders will be sent.");
   return INIT_SUCCEEDED;
}
void OnDeinit(const int reason)
{
   EventKillTimer(); SaveCursor(); ReplayDiscoveryShutdown();
   if(snrEnabled) SNR_Deinit(reason);
   ObjectsDeleteAll(0,prefix); ChartRedraw();
}
void OnTick() { }
void OnTimer()
{
   if(busy) return;
   if(playing)
   {
      static double credit=0; credit+=speed/10.0; int count=(int)credit; credit-=count;
      if(count>0)
      {
         busy=true; ReplaySNRInvalidate();
         for(int i=0;i<count;i++) if(!Step()) { playing=false; break; }
         MoveMarker(); UpdateUI(); busy=false;
      }
   }
   ReplaySNRPoll(); ReplayDiscoveryPublish();
}
void OnChartEvent(const int id,const long &lparam,const double &dparam,const string &sparam)
{
   if(busy) return;
   if(snrEnabled && StringFind(sparam,"MP_SNR_REPLAY_")==0) { SNR_ChartEvent(id,lparam,dparam,sparam); return; }
   if(snrEnabled && ((id==CHARTEVENT_CLICK && cfDrawing) || (id==CHARTEVENT_KEYDOWN && lparam==27 && cfDrawing) ||
      ((id==CHARTEVENT_OBJECT_DRAG || id==CHARTEVENT_OBJECT_CHANGE || id==CHARTEVENT_OBJECT_DELETE) && sparam==CFRectName())))
   { SNR_ChartEvent(id,lparam,dparam,sparam); return; }
   if(id==CHARTEVENT_CHART_CHANGE) { SessionPrices(); if(snrEnabled) { snrDirty=true; } return; }
   if(id==CHARTEVENT_OBJECT_CLICK)
   {
      if(sparam==prefix+"play") playing=!playing;
      else if(sparam==prefix+"back") { playing=false; if(snrEnabled) InitAlertState(); ReplaySNRInvalidate(); StepBack(); MoveMarker(); }
      else if(sparam==prefix+"step") { playing=false; ReplaySNRInvalidate(); Step(); MoveMarker(); }
      else if(sparam==prefix+"speed") { if(speed<2) speed=2; else if(speed<5) speed=5; else if(speed<10) speed=10; else if(speed<25) speed=25; else if(speed<50) speed=50; else speed=1; }
      ObjectSetInteger(0,sparam,OBJPROP_STATE,false); UpdateUI(); ReplayDiscoveryPublish(true);
   }
   if(id==CHARTEVENT_OBJECT_DRAG && sparam==prefix+"cursor")
   {
      playing=false; datetime desired=(datetime)ObjectGetInteger(0,sparam,OBJPROP_TIME); desired=(datetime)((long)desired/60*60);
      if(desired<initial_start || desired>=cursor) { Print("Marker rewind must be inside already revealed replay history."); MoveMarker(); UpdateUI(); return; }
      MqlRates found[]; ArraySetAsSeries(found,false);
      if(CopyRates(dest,PERIOD_M1,desired,1,found)!=1 || found[0].time<initial_start)
      { Print("No replay bar at or before selected marker position."); MoveMarker(); UpdateUI(); return; }
      datetime target=found[0].time;
      if(snrEnabled) InitAlertState(); ReplaySNRInvalidate(); ResetLastError(); int deleted=CustomRatesDelete(dest,target+60,D'2099.12.31 23:59');
      if(deleted<0) { Print("Rewind delete failed: ",GetLastError()); MoveMarker(); UpdateUI(); return; }
      cursor=target; buffer_count=0; buffer_index=0; SaveCursor();
      MqlRates none[]; ReplayStreamAppend("R",none,0,target);
      Print("Rewound to ",TimeToString(cursor,TIME_DATE|TIME_MINUTES),"; deleted ",deleted," later M1 bars."); MoveMarker(); UpdateUI();
   }
}
