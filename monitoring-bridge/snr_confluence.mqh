// User-drawn time/price rectangle and bounded, completed-bar trendline search.
// Context only: no trading, execution, or replacement of existing alert logic.
// CF_CHART and CF_NOW are supplied by the hosting monitoring/replay engine.
input group "Rectangle trendline confluence"
input double CFMaxDistanceATR=1.5;   // deprecated; retained for saved input compatibility
input double CFKeyHorizonHours=24.0; // deprecated; retained for saved input compatibility
input int CFMaxLines=6;             // max drawn H1+H4 candidate lines
input color CFH1Color=clrGreen;
input color CFH4Color=clrDodgerBlue;
input int CFMinContacts=2; // independent rectangle minimum; legacy key lines keep TrendMinContacts

struct CFLine { datetime t0,t1; double p0,p1,atNow,score; int tf,kind,contacts,regions; };
CFLine cfLines[];
bool cfDrawing=false,cfFirst=false,cfRectVisible=true;
datetime cfFirstTime=0; double cfFirstPrice=0;
string cfCache="",cfLastDiagnostic=""; int cfDrawn=0,cfVisibleCount=0;
int cfPivH1=0,cfPivH4=0,cfOriginRejected=0,cfRegionRejected=0,cfExcursionRejected=0;
int cfEarlyBreakRejected=0,cfContactsRejected=0,cfReclaimRejected=0,cfQualified=0,cfDuplicate=0,cfCreateFailed=0,cfLastCreateError=0;
void CFResetDiagnostics()
{
   cfPivH1=0; cfPivH4=0; cfOriginRejected=0; cfRegionRejected=0; cfExcursionRejected=0;
   cfEarlyBreakRejected=0; cfContactsRejected=0; cfReclaimRejected=0; cfQualified=0; cfDuplicate=0; cfCreateFailed=0; cfLastCreateError=0;
}
uint cfArmedAt=0;
string CFRectName() { return "MP_USER_RECT_"+IntegerToString(ChartID()); }
void CFReset() { cfCache=""; }
void CFDeleteLines()
{
   for(int i=0;i<cfDrawn;i++) ObjectDelete(CF_CHART,MP+"CF_LINE_"+IntegerToString(i));
   cfDrawn=0; cfVisibleCount=0; ArrayResize(cfLines,0);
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
   if((id==CHARTEVENT_OBJECT_DRAG || id==CHARTEVENT_OBJECT_CHANGE || id==CHARTEVENT_OBJECT_DELETE) && sparam==CFRectName()) { CFReset(); return true; }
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
// Clip the rightward ray to the rectangle, in both time and price.
// MT5 datetime has one-second resolution, so round the entry inward/up and
// exit inward/down. A point-only touch cannot form a visible trend segment.
bool CFClip(const datetime t0,const double p0,const double slope,const datetime left,const datetime right,const double low,const double high,datetime &from,datetime &to,double &pFrom,double &pTo)
{
   from=0; to=0; pFrom=0; pTo=0;
   if(right<left || high<low) return false;
   double begin=MathMax((double)left,(double)t0), end=(double)right;
   if(MathAbs(slope)<1e-15)
   {
      if(p0<low || p0>high) return false;
   }
   else
   {
      double x=(double)t0+(low-p0)/slope, y=(double)t0+(high-p0)/slope;
      begin=MathMax(begin,MathMin(x,y)); end=MathMin(end,MathMax(x,y));
   }
   if(end<begin) return false;
   from=(datetime)MathCeil(begin); to=(datetime)MathFloor(end);
   if(to<=from) return false;
   pFrom=p0+slope*(double)(from-t0); pTo=p0+slope*(double)(to-t0);
   // Tiny arithmetic noise at an edge is clamped inward, never outside.
   double eps=MathMax(1e-12,MathMax(MathAbs(low),MathAbs(high))*1e-12);
   if(pFrom<low-eps || pFrom>high+eps || pTo<low-eps || pTo>high+eps) return false;
   pFrom=MathMax(low,MathMin(high,pFrom)); pTo=MathMax(low,MathMin(high,pTo));
   return true;
}
// Additional candidates are exclusively for the drawn bounded area; key-level
// candidates continue to use their original selector and drawing path.
int CFRegionMatch(const datetime t0,const double p0,const double slope,const datetime now,const double bid)
{
   datetime left=0,right=0; double low=0,high=0;
   if(!CFRect(left,right,low,high)) return 0;
   datetime from=0,to=0; double pFrom=0,pTo=0;
   return CFClip(t0,p0,slope,left,right,low,high,from,to,pFrom,pTo) ? 1 : 0;
}
bool CFExistingVisible(const TrendCandidate &tr,const int dir)
{
   return SideVisible(dir) && TrendNearNow(tr);
}
bool CFExistingIntersects(const TrendCandidate &tr,const int dir,const datetime left,const datetime right,const double low,const double high)
{
   if(!CFExistingVisible(tr,dir) || tr.t1<=tr.t0) return false;
   datetime start=(datetime)MathMax((double)left,(double)tr.t0);
   double slope=(tr.p1-tr.p0)/(double)(tr.t1-tr.t0);
   return right>=start && CFIntersects(tr.t0,tr.p0,slope,start,right,low,high);
}
bool CFAnyExistingIntersects(const datetime left,const datetime right,const double low,const double high)
{
   for(int i=0;i<3;i++)
      if(CFExistingIntersects(buyTrends[i],1,left,right,low,high) || CFExistingIntersects(sellTrends[i],-1,left,right,low,high)) return true;
   return false;
}
// Avoid drawing an identical H1/H4 ray over one already displayed by the old selector.
bool CFDuplicatesExisting(const CFLine &c,const datetime now)
{
   int i=c.tf==1?0:1;
   datetime left=0,right=0; double low=0,high=0;
   if(!CFRect(left,right,low,high)) return false;
   double cs=(c.p1-c.p0)/(double)(c.t1-c.t0);
   for(int side=-1;side<=1;side+=2)
   {
      TrendCandidate tr; if(side>0) tr=buyTrends[i]; else tr=sellTrends[i];
      if(!CFExistingIntersects(tr,side,left,right,low,high)) continue;
      double ts=(tr.p1-tr.p0)/(double)(tr.t1-tr.t0);
      double at=tr.p0+ts*(double)(now-tr.t0);
      if(MathAbs(at-c.atNow)<=tickSize*2 && MathAbs((ts-cs)*14400.0)<=tickSize*2) return true;
   }
   return false;
}
void CFAdd(CFLine &candidate)
{
   // Consolidate nearly coincident same-timeframe lines within the rectangle,
   // comparing their values at BOTH time edges so intersecting lines survive.
   datetime left=0,right=0; double low=0,high=0;
   if(!CFRect(left,right,low,high)) return;
   double tolerance=MathMax(tickSize*2,currentATR*KeyTouchATR);
   double cs=(candidate.p1-candidate.p0)/(double)(candidate.t1-candidate.t0);
   double cLeft=candidate.p0+cs*(double)(left-candidate.t0);
   double cRight=candidate.p0+cs*(double)(right-candidate.t0);
   for(int i=0;i<ArraySize(cfLines);i++) if(cfLines[i].tf==candidate.tf)
   {
      double slope=(cfLines[i].p1-cfLines[i].p0)/(double)(cfLines[i].t1-cfLines[i].t0);
      double otherLeft=cfLines[i].p0+slope*(double)(left-cfLines[i].t0);
      double otherRight=cfLines[i].p0+slope*(double)(right-cfLines[i].t0);
      if(MathAbs(cLeft-otherLeft)<=tolerance && MathAbs(cRight-otherRight)<=tolerance)
      { if(candidate.score>cfLines[i].score) cfLines[i]=candidate; return; }
   }
   int n=ArraySize(cfLines);
   if(n<CFMaxLines) { ArrayResize(cfLines,n+1); cfLines[n]=candidate; return; }
   int worst=0; for(int i=1;i<n;i++) if(cfLines[i].score<cfLines[worst].score) worst=i;
   if(n>0 && candidate.score>cfLines[worst].score) cfLines[worst]=candidate;
}
// Use the prior selector's origin, excursion, confirmed-pivot contacts and
// break scoring, but match the rectangle instead of a key/session band.
// Both anchors and all counted contacts must be confirmed before the first
// close-break. Once broken, a closing reclaim invalidates that break candidate.
void CFScan(const MqlRates &bars[],const int sec,const int dir,const int tf,const datetime now,const double bid)
{
   int total=ArraySize(bars),last=-1; for(int i=0;i<total-1;i++) if(bars[i].time+sec<=now) last=i;
   int first=MathMax(SwingLeft,last-TrendLookbackBars+1);
   if(sec<=0 || last<first+SwingRight+2 || last<TrendOriginLookback+SwingRight+2) return;
   int piv[]; for(int i=first;i<=last-SwingRight;i++) if(IsClosePivot(bars,i,last,dir)) { int n=ArraySize(piv); ArrayResize(piv,n+1); piv[n]=i; }
   if(tf==1) cfPivH1+=ArraySize(piv); else cfPivH4+=ArraySize(piv);
   int pCount=ArraySize(piv);
   bool originOk[]; ArrayResize(originOk,pCount);
   for(int ai=0;ai<pCount;ai++)
   {
      int a=piv[ai]; bool ok=(a>=TrendOriginLookback);
      if(ok) for(int q=a-TrendOriginLookback;q<a;q++)
         if((dir>0 && bars[q].close<bars[a].close) || (dir<0 && bars[q].close>bars[a].close)) { ok=false; break; }
      originOk[ai]=ok;
   }
   double touch=MathMax(currentATR*KeyTouchATR,tickSize*2), breakTol=MathMax(tickSize*TrendBreakTicks,touch*0.5);
   for(int ai=0;ai<pCount-1;ai++)
   {
      if(!originOk[ai]) { cfOriginRejected+=(pCount-1-ai); continue; }
      int a=piv[ai];
      for(int bi=ai+1;bi<pCount;bi++)
      {
         int b=piv[bi]; if(bars[b].time<=bars[a].time) continue;
         double slope=(bars[b].close-bars[a].close)/(double)(bars[b].time-bars[a].time);
         if(MathAbs(slope)<1e-12) continue;
         int regions=CFRegionMatch(bars[a].time,bars[a].close,slope,now,bid); if(regions==0) { cfRegionRejected++; continue; }
         double excursion=0;
         for(int j=a+1;j<=b;j++)
         {
            double move=dir>0 ? bars[j].close-bars[a].close : bars[a].close-bars[j].close;
            if(move>excursion) excursion=move;
         }
         if(excursion<currentATR*TrendOriginMoveATR) { cfExcursionRejected++; continue; }
         int broken=-1;
         for(int j=a+1;j<=last;j++)
         {
            double line=bars[a].close+slope*(double)(bars[j].time-bars[a].time);
            if(dir>0 ? bars[j].close<line-breakTol : bars[j].close>line+breakTol) { broken=j; break; }
         }
         // Anchors must be confirmed before a break. Do not count a post-break
         // swing as evidence that the old continuation line was respected.
         if(broken>=0 && b+SwingRight>=broken) { cfEarlyBreakRejected++; continue; }
         int limit=broken>=0?broken-1:last,contacts=0;
         for(int pi=ai;pi<pCount;pi++)
         {
            int k=piv[pi]; if(k+SwingRight>limit) continue;
            double line=bars[a].close+slope*(double)(bars[k].time-bars[a].time);
            if(MathAbs(bars[k].close-line)<=touch) contacts++;
         }
         if(contacts<CFMinContacts) { cfContactsRejected++; continue; }
         int kind=0; bool invalid=false;
         if(broken>=0)
         {
            kind=1;
            for(int j=broken+1;j<=last;j++)
            {
               double line=bars[a].close+slope*(double)(bars[j].time-bars[a].time);
               bool reclaimed=dir>0 ? bars[j].close>line+breakTol : bars[j].close<line-breakTol;
               if(reclaimed) { invalid=true; break; }
               bool touches=bars[j].high>=line-touch && bars[j].low<=line+touch;
               if(touches && (dir>0 ? bars[j].close<=line : bars[j].close>=line)) kind=2;
            }
         }
         if(invalid) { cfReclaimRejected++; continue; }
         CFLine c; c.t0=bars[a].time; c.t1=bars[b].time; c.p0=bars[a].close; c.p1=bars[b].close;
         c.atNow=bars[a].close+slope*(double)(now-bars[a].time); c.tf=tf; c.kind=kind; c.contacts=contacts; c.regions=regions;
         c.score=contacts*100.0+MathMin((double)(bars[b].time-bars[a].time)/sec,500.0)*0.1-(broken>=0?10.0:0.0);
         cfQualified++;
         if(!CFDuplicatesExisting(c,now)) CFAdd(c); else cfDuplicate++;
      }
   }
}
void CFRender(const double bid)
{
   if(!g_showAutoTL || !historyReady || currentATR<=0 || tickSize<=0 || bid<=0)
   { CFDeleteLines(); CFReset(); cfLastDiagnostic=""; CFStatus(cfDrawing?(cfFirst?"Rectangle: select the opposite corner":"Rectangle: select the first corner"):""); return; }
   datetime now=CF_NOW,left=0,right=0; double low=0,high=0;
   if(now<=0) { CFDeleteLines(); CFReset(); CFStatus("Trendline search: waiting for data"); return; }
   bool rectangle=CFRect(left,right,low,high);
   if(!rectangle)
   {
      CFDeleteLines(); CFReset(); cfLastDiagnostic="";
      CFStatus(cfDrawing?(cfFirst?"Rectangle: select the opposite corner":"Rectangle: select the first corner"):"");
      return;
   }
   double step=MathMax(currentATR*0.10,tickSize);
   string sig=IntegerToString((long)(now/60))+"|"+IntegerToString((long)MathFloor(bid/step))+"|"+DoubleToString(currentATR,_Digits)+"|"+
      IntegerToString((long)left)+"|"+IntegerToString((long)right)+"|"+P(low)+"|"+P(high)+"|"+IntegerToString((long)lastH1)+"|"+IntegerToString((long)lastH4);
   for(int i=0;i<3;i++)
   {
      sig+="|"+(buyTrends[i].valid?IntegerToString((long)buyTrends[i].t0)+":"+IntegerToString((long)buyTrends[i].t1)+":"+P(buyTrends[i].p0)+":"+P(buyTrends[i].p1):"-");
      sig+="|"+(sellTrends[i].valid?IntegerToString((long)sellTrends[i].t0)+":"+IntegerToString((long)sellTrends[i].t1)+":"+P(sellTrends[i].p0)+":"+P(sellTrends[i].p1):"-");
   }
   sig+="|"+IntegerToString((int)SideVisible(1))+IntegerToString((int)SideVisible(-1));
   if(sig!=cfCache)
   {
      CFDeleteLines(); CFResetDiagnostics(); cfCache=sig;
      CFScan(cachedH1,PeriodSeconds(PERIOD_H1),1,1,now,bid); CFScan(cachedH1,PeriodSeconds(PERIOD_H1),-1,1,now,bid);
      CFScan(cachedH4,PeriodSeconds(PERIOD_H4),1,4,now,bid); CFScan(cachedH4,PeriodSeconds(PERIOD_H4),-1,4,now,bid);
      for(int i=0;i<ArraySize(cfLines);i++)
      {
         string n=MP+"CF_LINE_"+IntegerToString(i); CFLine c=cfLines[i];
         double slope=(c.p1-c.p0)/(double)(c.t1-c.t0); datetime from=0,to=0; double pFrom=0,pTo=0;
         if(!CFClip(c.t0,c.p0,slope,left,right,low,high,from,to,pFrom,pTo)) continue;
         ResetLastError();
         if(!ObjectCreate(CF_CHART,n,OBJ_TREND,0,c.t0,c.p0,c.t1,c.p1)) { cfCreateFailed++; cfLastCreateError=GetLastError(); continue; }
         cfVisibleCount++;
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
      bool found=cfVisibleCount>0 || CFAnyExistingIntersects(left,right,low,high);
      if(!found)
      {
         string detail="Rectangle scan " + _Symbol + " H1/H4 pivots="+IntegerToString(cfPivH1)+"/"+IntegerToString(cfPivH4)+
            " minContacts="+IntegerToString(CFMinContacts)+" rejected origin="+IntegerToString(cfOriginRejected)+
            " outside="+IntegerToString(cfRegionRejected)+" excursion="+IntegerToString(cfExcursionRejected)+
            " earlyBreak="+IntegerToString(cfEarlyBreakRejected)+" contacts="+IntegerToString(cfContactsRejected)+
            " reclaimed="+IntegerToString(cfReclaimRejected)+" qualified="+IntegerToString(cfQualified)+
            " duplicateExisting="+IntegerToString(cfDuplicate)+" objectCreateFailed="+IntegerToString(cfCreateFailed)+" objectError="+IntegerToString(cfLastCreateError);
         if(detail!=cfLastDiagnostic) { Print(detail); cfLastDiagnostic=detail; }
         CFStatus("No qualified rectangle lines | H1/H4 pivots "+IntegerToString(cfPivH1)+"/"+IntegerToString(cfPivH4)+" | details in Experts");
         ObjectSetString(CF_CHART,MP+"CF_STATUS",OBJPROP_TOOLTIP,detail);
      }
      else { cfLastDiagnostic=""; CFStatus(""); }
   }
}
