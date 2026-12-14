// User-drawn time/price rectangle and bounded, completed-bar trendline search.
// Context only: no trading, execution, or replacement of existing alert logic.
// CF_CHART and CF_NOW are supplied by the hosting monitoring/replay engine.
input group "Rectangle trendline confluence"
input double CFMaxDistanceATR=1.5;   // candidate line/region near current Bid
input double CFKeyHorizonHours=24.0; // future interval for key-level intersections
input int CFMaxLines=12;             // max drawn H1+H4 candidate lines
input color CFH1Color=clrGreen;
input color CFH4Color=clrDodgerBlue;

struct CFLine { datetime t0,t1; double p0,p1,atNow,score; int tf,kind,contacts,regions; };
CFLine cfLines[];
bool cfDrawing=false,cfFirst=false,cfRectVisible=true;
datetime cfFirstTime=0; double cfFirstPrice=0;
string cfCache=""; int cfDrawn=0;
uint cfArmedAt=0;
string CFRectName() { return "MP_USER_RECT_"+IntegerToString(ChartID()); }
void CFReset() { cfCache=""; }
void CFDeleteLines()
{
   for(int i=0;i<cfDrawn;i++) ObjectDelete(CF_CHART,MP+"CF_LINE_"+IntegerToString(i));
   cfDrawn=0; ArrayResize(cfLines,0);
}
void CFStatus(const string text)
{
   string n=MP+"CF_STATUS";
   if(text=="") { ObjectDelete(CF_CHART,n); return; }
   if(ObjectFind(CF_CHART,n)<0) ObjectCreate(CF_CHART,n,OBJ_LABEL,0,0,0);
   ObjectSetInteger(CF_CHART,n,OBJPROP_CORNER,CORNER_LEFT_LOWER);
   ObjectSetInteger(CF_CHART,n,OBJPROP_XDISTANCE,10); ObjectSetInteger(CF_CHART,n,OBJPROP_YDISTANCE,65);
   ObjectSetInteger(CF_CHART,n,OBJPROP_COLOR,clrDarkOrange); ObjectSetInteger(CF_CHART,n,OBJPROP_FONTSIZE,9);
   ObjectSetInteger(CF_CHART,n,OBJPROP_SELECTABLE,false); ObjectSetInteger(CF_CHART,n,OBJPROP_HIDDEN,true);
   ObjectSetString(CF_CHART,n,OBJPROP_TEXT,text);
}
bool CFRect(datetime &left,datetime &right,double &low,double &high)
{
   string name=CFRectName(); if(ObjectFind(CF_CHART,name)<0 || (ENUM_OBJECT)ObjectGetInteger(CF_CHART,name,OBJPROP_TYPE)!=OBJ_RECTANGLE) return false;
   datetime a=(datetime)ObjectGetInteger(CF_CHART,name,OBJPROP_TIME,0), b=(datetime)ObjectGetInteger(CF_CHART,name,OBJPROP_TIME,1);
   double p=ObjectGetDouble(CF_CHART,name,OBJPROP_PRICE,0), q=ObjectGetDouble(CF_CHART,name,OBJPROP_PRICE,1);
   left=(datetime)MathMin((double)a,(double)b); right=(datetime)MathMax((double)a,(double)b);
   low=MathMin(p,q); high=MathMax(p,q);
   return left>0 && right>left && low>0 && high>low;
}
void CFInit()
{
   string name=CFRectName();
   cfDrawn=0; ArrayResize(cfLines,0);
   cfRectVisible=ObjectFind(CF_CHART,name)<0 || ObjectGetInteger(CF_CHART,name,OBJPROP_TIMEFRAMES)!=OBJ_NO_PERIODS;
   cfDrawing=false; cfFirst=false; CFReset();
}
// Buttons use the hosting EA's names.  Two chart clicks set opposite corners;
// native MT5 handles allow subsequent moving/resizing without a drawing loop.
bool CFHandleEvent(const int id,const long &lparam,const double &dparam,const string &sparam)
{
   if(id==CHARTEVENT_OBJECT_CLICK && sparam==MP+"BTN_RECT")
   {
      cfDrawing=!cfDrawing; cfFirst=false; cfArmedAt=GetTickCount();
      ObjectSetInteger(CF_CHART,sparam,OBJPROP_STATE,false); CFReset(); return true;
   }
   if(id==CHARTEVENT_OBJECT_CLICK && sparam==MP+"BTN_RECT_VIS")
   {
      string name=CFRectName();
      if(ObjectFind(CF_CHART,name)>=0)
      {
         cfRectVisible=!cfRectVisible;
         ObjectSetInteger(CF_CHART,name,OBJPROP_TIMEFRAMES,cfRectVisible?OBJ_ALL_PERIODS:OBJ_NO_PERIODS);
         ObjectSetInteger(CF_CHART,name,OBJPROP_SELECTED,false);
      }
      ObjectSetInteger(CF_CHART,sparam,OBJPROP_STATE,false); CFReset(); return true;
   }
   if(id==CHARTEVENT_KEYDOWN && lparam==27 && cfDrawing) { cfDrawing=false; cfFirst=false; CFReset(); return true; }
   if((id==CHARTEVENT_OBJECT_DRAG || id==CHARTEVENT_OBJECT_DELETE) && sparam==CFRectName()) { CFReset(); return true; }
   if(id!=CHARTEVENT_CLICK || !cfDrawing) return false;
   // Ignore the click which armed the button; other chart tools should be idle.
   if(GetTickCount()-cfArmedAt<200) return true;
   int sub=0; datetime t=0; double p=0;
   if(!ChartXYToTimePrice(CF_CHART,(int)lparam,(int)dparam,sub,t,p) || sub!=0 || t<=0 || p<=0) return true;
   if(!cfFirst) { cfFirst=true; cfFirstTime=t; cfFirstPrice=p; return true; }
   if(t==cfFirstTime || MathAbs(p-cfFirstPrice)<tickSize*0.5) return true;
   string name=CFRectName(); ObjectDelete(CF_CHART,name);
   if(!ObjectCreate(CF_CHART,name,OBJ_RECTANGLE,0,cfFirstTime,cfFirstPrice,t,p))
   { Print("SNR rectangle creation failed: ",GetLastError()); cfDrawing=false; cfFirst=false; return true; }
   ObjectSetInteger(CF_CHART,name,OBJPROP_COLOR,clrDarkOrange); ObjectSetInteger(CF_CHART,name,OBJPROP_STYLE,STYLE_DASH);
   ObjectSetInteger(CF_CHART,name,OBJPROP_FILL,false); ObjectSetInteger(CF_CHART,name,OBJPROP_BACK,false);
   ObjectSetInteger(CF_CHART,name,OBJPROP_SELECTABLE,true); ObjectSetInteger(CF_CHART,name,OBJPROP_SELECTED,true);
   ObjectSetInteger(CF_CHART,name,OBJPROP_HIDDEN,false); ObjectSetInteger(CF_CHART,name,OBJPROP_TIMEFRAMES,OBJ_ALL_PERIODS);
   ObjectSetString(CF_CHART,name,OBJPROP_TOOLTIP,"SNR analysis rectangle: drag handles to adjust; not an order.");
   cfRectVisible=true; cfDrawing=false; cfFirst=false; CFReset(); return true;
}
// Exact finite segment-vs-time/price rectangle intersection.
bool CFIntersects(const datetime t0,const double p0,const double slope,const datetime left,const datetime right,const double low,const double high)
{
   if(right<left || high<low) return false;
   double a=p0+slope*(double)(left-t0), b=p0+slope*(double)(right-t0);
   return MathMax(a,b)>=low && MathMin(a,b)<=high;
}
int CFRegionMatch(const datetime t0,const double p0,const double slope,const datetime now,const double bid)
{
   int matches=0;
   double maxDist=currentATR*CFMaxDistanceATR, band=MathMax(currentATR*KeyTouchATR,tickSize*2);
   datetime left=0,right=0; double low=0,high=0;
   if(CFRect(left,right,low,high))
   {
      // Respect the drawn time window; do not extend the line before its first anchor.
      datetime start=(datetime)MathMax((double)left,(double)t0);
      double distance=bid<low?low-bid:(bid>high?bid-high:0);
      if(right>=start && distance<=maxDist && CFIntersects(t0,p0,slope,start,right,low,high)) matches|=1;
   }
   datetime until=now+(long)(CFKeyHorizonHours*3600.0);
   for(int i=0;i<3;i++)
   {
      if(buyLevels[i].valid && MathAbs(buyLevels[i].price-bid)<=maxDist &&
         CFIntersects(t0,p0,slope,now,until,buyLevels[i].price-band,buyLevels[i].price+band)) matches|=2;
      if(sellLevels[i].valid && MathAbs(sellLevels[i].price-bid)<=maxDist &&
         CFIntersects(t0,p0,slope,now,until,sellLevels[i].price-band,sellLevels[i].price+band)) matches|=2;
   }
   return matches;
}
void CFAdd(CFLine &candidate)
{
   // Deduplicate near-identical lines in the same timeframe by their current
   // and one-H4-ahead values; retain the higher scoring representative.
   double cSlope=(candidate.p1-candidate.p0)/(double)(candidate.t1-candidate.t0);
   for(int i=0;i<ArraySize(cfLines);i++) if(cfLines[i].tf==candidate.tf)
   {
      double slope=(cfLines[i].p1-cfLines[i].p0)/(double)(cfLines[i].t1-cfLines[i].t0);
      if(MathAbs(cfLines[i].atNow-candidate.atNow)<=tickSize*2 && MathAbs((slope-cSlope)*14400.0)<=tickSize*2)
      { if(candidate.score>cfLines[i].score) cfLines[i]=candidate; return; }
   }
   int n=ArraySize(cfLines);
   if(n<CFMaxLines) { ArrayResize(cfLines,n+1); cfLines[n]=candidate; return; }
   int worst=0; for(int i=1;i<n;i++) if(cfLines[i].score<cfLines[worst].score) worst=i;
   if(n>0 && candidate.score>cfLines[worst].score) cfLines[worst]=candidate;
}
// kind: 0 intact continuation; 1 broken awaiting retest; 2 broken/retested.
// Pivots and rejection are based on completed bars. A close back across a
// broken line invalidates that break/retest candidate. No wick-only break.
void CFScan(const MqlRates &bars[],const int sec,const int dir,const int tf,const datetime now,const double bid)
{
   int total=ArraySize(bars),last=-1; for(int i=0;i<total-1;i++) if(bars[i].time+sec<=now) last=i;
   int first=MathMax(SwingLeft,last-TrendLookbackBars+1);
   if(sec<=0 || last<first+SwingRight+2) return;
   int piv[]; for(int i=first;i<=last-SwingRight;i++) if(IsClosePivot(bars,i,last,dir)) { int n=ArraySize(piv); ArrayResize(piv,n+1); piv[n]=i; }
   if(ArraySize(piv)>64)
   {
      int sampled[]; ArrayResize(sampled,64); int n=ArraySize(piv);
      for(int k=0;k<64;k++) sampled[k]=piv[(int)MathFloor((double)k*(n-1)/63.0)];
      ArrayCopy(piv,sampled); ArrayResize(piv,64);
   }
   double touch=MathMax(currentATR*KeyTouchATR,tickSize*2), breakTol=tickSize*TrendBreakTicks;
   for(int ai=0;ai<ArraySize(piv)-1;ai++) for(int bi=ai+1;bi<ArraySize(piv);bi++)
   {
      int a=piv[ai],b=piv[bi]; if(bars[b].time<=bars[a].time) continue;
      double slope=(bars[b].close-bars[a].close)/(double)(bars[b].time-bars[a].time);
      if(MathAbs(slope)<1e-12) continue;
      double atNow=bars[a].close+slope*(double)(now-bars[a].time);
      if(MathAbs(atNow-bid)>currentATR*CFMaxDistanceATR) continue;
      int regions=CFRegionMatch(bars[a].time,bars[a].close,slope,now,bid); if(regions==0) continue;
      int broken=-1;
      for(int j=a+1;j<=last;j++)
      {
         double line=bars[a].close+slope*(double)(bars[j].time-bars[a].time);
         if(dir>0 ? bars[j].close<line-breakTol : bars[j].close>line+breakTol) { broken=j; break; }
      }
      int limit=broken>=0?broken-1:last,contacts=0;
      for(int pi=ai;pi<ArraySize(piv);pi++)
      {
         int k=piv[pi]; if(k+SwingRight>limit) continue;
         double line=bars[a].close+slope*(double)(bars[k].time-bars[a].time);
         if(MathAbs(bars[k].close-line)<=touch) contacts++;
      }
      if(contacts<TrendMinContacts || (broken>=0 && b+SwingRight>=broken)) continue;
      int kind=0; bool invalid=false,retested=false;
      if(broken>=0)
      {
         kind=1;
         for(int j=broken+1;j<=last;j++)
         {
            double line=bars[a].close+slope*(double)(bars[j].time-bars[a].time);
            // A closing reclaim through the line invalidates this break.
            if(dir>0 ? bars[j].close>line+breakTol : bars[j].close<line-breakTol) { invalid=true; break; }
            bool touches=bars[j].high>=line-touch && bars[j].low<=line+touch;
            if(touches && (dir>0 ? bars[j].close<=line : bars[j].close>=line)) retested=true;
         }
         if(invalid) continue;
         if(retested) kind=2;
      }
      CFLine c; c.t0=bars[a].time; c.t1=bars[b].time; c.p0=bars[a].close; c.p1=bars[b].close;
      c.atNow=atNow; c.tf=tf; c.kind=kind; c.contacts=contacts; c.regions=regions;
      c.score=(regions&1?10000.0:0.0)+contacts*100.0+MathMin((double)(bars[b].time-bars[a].time)/sec,500.0)*0.1-MathAbs(atNow-bid)/MathMax(tickSize,currentATR);
      CFAdd(c);
   }
}
void CFRender(const double bid)
{
   if(!g_showAutoTL || !historyReady || currentATR<=0 || tickSize<=0 || bid<=0)
   { CFDeleteLines(); CFReset(); CFStatus(cfDrawing?(cfFirst?"Rectangle: select the opposite corner":"Rectangle: select the first corner"):""); return; }
   datetime now=CF_NOW,left=0,right=0; double low=0,high=0;
   if(now<=0) { CFDeleteLines(); CFReset(); CFStatus("Trendline search: waiting for data"); return; }
   bool rectangle=CFRect(left,right,low,high);
   double step=MathMax(currentATR*0.10,tickSize);
   string sig=IntegerToString((long)(now/60))+"|"+IntegerToString((long)MathFloor(bid/step))+"|"+DoubleToString(currentATR,_Digits)+"|"+
      IntegerToString((long)left)+"|"+IntegerToString((long)right)+"|"+P(low)+"|"+P(high)+"|"+IntegerToString((long)lastH1)+"|"+IntegerToString((long)lastH4);
   for(int i=0;i<3;i++) sig+="|"+(buyLevels[i].valid?P(buyLevels[i].price):"-")+"|"+(sellLevels[i].valid?P(sellLevels[i].price):"-");
   if(sig!=cfCache)
   {
      CFDeleteLines(); cfCache=sig;
      CFScan(cachedH1,PeriodSeconds(PERIOD_H1),1,1,now,bid); CFScan(cachedH1,PeriodSeconds(PERIOD_H1),-1,1,now,bid);
      CFScan(cachedH4,PeriodSeconds(PERIOD_H4),1,4,now,bid); CFScan(cachedH4,PeriodSeconds(PERIOD_H4),-1,4,now,bid);
      for(int i=0;i<ArraySize(cfLines);i++)
      {
         string n=MP+"CF_LINE_"+IntegerToString(i); CFLine c=cfLines[i];
         if(!ObjectCreate(CF_CHART,n,OBJ_TREND,0,c.t0,c.p0,c.t1,c.p1)) continue;
         ObjectSetInteger(CF_CHART,n,OBJPROP_RAY_RIGHT,true); ObjectSetInteger(CF_CHART,n,OBJPROP_RAY_LEFT,false);
         ObjectSetInteger(CF_CHART,n,OBJPROP_COLOR,c.tf==4?CFH4Color:CFH1Color);
         ObjectSetInteger(CF_CHART,n,OBJPROP_STYLE,c.kind==0?STYLE_SOLID:(c.kind==1?STYLE_DASH:STYLE_DOT));
         ObjectSetInteger(CF_CHART,n,OBJPROP_WIDTH,1); ObjectSetInteger(CF_CHART,n,OBJPROP_SELECTABLE,false); ObjectSetInteger(CF_CHART,n,OBJPROP_HIDDEN,true);
         ObjectSetString(CF_CHART,n,OBJPROP_TOOLTIP,(c.tf==4?"H4 ":"H1 ")+(c.kind==0?"continuation":(c.kind==1?"break; awaiting retest":"break and retest"))+" | confirmed pivot contacts "+IntegerToString(c.contacts)+" | candidate, not entry");
      }
      cfDrawn=ArraySize(cfLines);
   }
   if(cfDrawing) CFStatus(cfFirst?"Rectangle: select the opposite corner":"Rectangle: select the first corner");
   else
   {
      bool found=false; for(int i=0;i<ArraySize(cfLines);i++) if(!rectangle || (cfLines[i].regions&1)!=0) { found=true; break; }
      if(!found) CFStatus("No possible trendline confluence"); else CFStatus("");
   }
}
