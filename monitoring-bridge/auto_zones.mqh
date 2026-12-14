// Automatic highlighted BUY/SELL signal-zone rectangles with manual adjustment
// persistence, nearest-zone replacement, polarity-flip fallback, and entry/exit alerts.
input group "Automatic signal-zone rectangles"
input bool  ShowAutoZoneRectangles = true;     // highlight nearby BUY/SELL signal groups
input color AutoZoneBuyTint        = clrNONE;  // clrNONE = soft auto tint for chart background
input color AutoZoneSellTint       = clrNONE;  // clrNONE = soft auto tint for chart background

#define AZ_MAX 6

struct AutoZoneCluster
{
   int side;
   double low, high, origLow, origHigh;
   datetime tStart, tEnd;
   string memberKey;
   double prices[3];
   int count;
};

struct AutoZoneItem
{
   bool active;
   int side;
   string objName;
   double low, high, origLow, origHigh;
   datetime tStart, tEnd;
   bool userAdjusted;
   string memberKey;
   double prices[3];
   int count;
   bool alertSampled;
   bool lastInBand;
   bool hasPrev;
   double prevLow, prevHigh, prevOrigLow, prevOrigHigh;
   datetime prevTStart, prevTEnd;
   bool prevUserAdjusted;
   string prevMemberKey;
   double prevPrices[3];
   int prevCount;
};

AutoZoneItem azZones[AZ_MAX];

void AutoZoneInit()
{
   for(int i=0;i<AZ_MAX;i++)
   {
      azZones[i].active=false; azZones[i].side=0; azZones[i].objName=MP+"AUTO_ZONE_"+IntegerToString(i);
      azZones[i].low=0; azZones[i].high=0; azZones[i].origLow=0; azZones[i].origHigh=0;
      azZones[i].tStart=0; azZones[i].tEnd=0; azZones[i].userAdjusted=false; azZones[i].memberKey="";
      azZones[i].count=0; azZones[i].alertSampled=false; azZones[i].lastInBand=false;
      azZones[i].hasPrev=false; azZones[i].prevCount=0;
      for(int k=0;k<3;k++) { azZones[i].prices[k]=0; azZones[i].prevPrices[k]=0; }
   }
}

void AutoZoneDeactivate(const int idx)
{
   azZones[idx].active=false;
   azZones[idx].alertSampled=false;
   ObjectDelete(0,azZones[idx].objName);
}

bool AutoZonePolarityFlipped(const int side,const double origLow,const double origHigh)
{
   double tol=MathMax(tickSize*2,currentATR*KeyTouchATR);
   for(int i=0;i<3;i++)
   {
      KeyCandidate opp=(side>0?sellLevels[i]:buyLevels[i]);
      if(opp.valid && opp.price>=origLow-tol && opp.price<=origHigh+tol) return true;
   }
   return false;
}

bool AutoZoneMatches(const AutoZoneItem &z,const AutoZoneCluster &c)
{
   if(!z.active || z.side!=c.side) return false;
   if(z.memberKey==c.memberKey) return true;
   for(int i=0;i<z.count;i++) for(int j=0;j<c.count;j++)
      if(MathAbs(z.prices[i]-c.prices[j])<=tickSize*0.5) return true;
   double gap=currentATR*MonitoringClusterATR;
   return c.origHigh>=z.origLow-gap && c.origLow<=z.origHigh+gap;
}

void AutoZoneCopyToPrev(AutoZoneItem &dst,const AutoZoneItem &src)
{
   dst.hasPrev=true;
   dst.prevLow=src.low; dst.prevHigh=src.high;
   dst.prevOrigLow=src.origLow; dst.prevOrigHigh=src.origHigh;
   dst.prevTStart=src.tStart; dst.prevTEnd=src.tEnd;
   dst.prevUserAdjusted=src.userAdjusted;
   dst.prevMemberKey=src.memberKey;
   dst.prevCount=src.count;
   for(int k=0;k<3;k++) dst.prevPrices[k]=src.prices[k];
}

void AutoZoneRestorePrev(AutoZoneItem &z)
{
   z.low=z.prevLow; z.high=z.prevHigh;
   z.origLow=z.prevOrigLow; z.origHigh=z.prevOrigHigh;
   z.tStart=z.prevTStart; z.tEnd=z.prevTEnd;
   z.userAdjusted=z.prevUserAdjusted;
   z.memberKey=z.prevMemberKey;
   z.count=z.prevCount;
   for(int k=0;k<3;k++) z.prices[k]=z.prevPrices[k];
   z.hasPrev=false;
   z.alertSampled=false;
}

void AutoZoneApplyCluster(AutoZoneItem &z,const AutoZoneCluster &c,const bool preserveManual)
{
   z.active=true;
   z.side=c.side;
   z.origLow=c.origLow; z.origHigh=c.origHigh;
   z.memberKey=c.memberKey;
   z.count=c.count;
   for(int k=0;k<3;k++) z.prices[k]=c.prices[k];
   if(!preserveManual || !z.userAdjusted)
   {
      z.low=c.low; z.high=c.high;
      z.tStart=c.tStart; z.tEnd=c.tEnd;
      z.userAdjusted=false;
   }
}

void AutoZoneBuildClusters(AutoZoneCluster &clusters[])
{
   ArrayResize(clusters,0);
   if(!historyReady || currentATR<=0 || tickSize<=0) return;
   int sides[6]; double prices[6]; datetime origins[6]; int total=0;
   for(int i=0;i<3;i++)
   {
      if(buyLevels[i].valid && SideVisible(1) && buyLevels[i].price>0)
      { sides[total]=1; prices[total]=buyLevels[i].price; origins[total]=buyLevels[i].origin; total++; }
      if(sellLevels[i].valid && SideVisible(-1) && sellLevels[i].price>0)
      { sides[total]=-1; prices[total]=sellLevels[i].price; origins[total]=sellLevels[i].origin; total++; }
   }
   for(int i=0;i<total;i++) for(int j=i+1;j<total;j++)
      if(sides[j]<sides[i] || (sides[j]==sides[i] && prices[j]<prices[i]))
      {
         int ts=sides[i]; sides[i]=sides[j]; sides[j]=ts;
         double tp=prices[i]; prices[i]=prices[j]; prices[j]=tp;
         datetime to=origins[i]; origins[i]=origins[j]; origins[j]=to;
      }
   datetime now=TimeCurrent();
   datetime rightEnd=now+PeriodSeconds(PERIOD_H4)*12;
   datetime fallbackStart=now-PeriodSeconds(PERIOD_H4)*6;
   double gap=currentATR*MonitoringClusterATR;
   int idx=0;
   while(idx<total)
   {
      int first=idx, side=sides[idx];
      double prev=prices[idx];
      while(idx+1<total && sides[idx+1]==side && prices[idx+1]-prev<=gap)
      { idx++; prev=prices[idx]; }
      int n=ArraySize(clusters); ArrayResize(clusters,n+1);
      clusters[n].side=side;
      clusters[n].origLow=prices[first];
      clusters[n].origHigh=prices[idx];
      clusters[n].count=0;
      clusters[n].memberKey=(side>0?"B":"S");
      datetime earliest=0;
      for(int k=first;k<=idx && clusters[n].count<3;k++)
      {
         if(clusters[n].count>0 && MathAbs(prices[k]-clusters[n].prices[clusters[n].count-1])<tickSize*0.5) continue;
         int m=clusters[n].count;
         clusters[n].prices[m]=prices[k];
         clusters[n].count++;
         clusters[n].memberKey+="|"+P(prices[k])+"@"+IntegerToString((long)origins[k]);
         if(origins[k]>0 && (earliest==0 || origins[k]<earliest)) earliest=origins[k];
      }
      double pad=MathMax(tickSize*2,halfWidth*0.25);
      if(clusters[n].origHigh-clusters[n].origLow<tickSize*2)
      { clusters[n].low=clusters[n].origLow-pad; clusters[n].high=clusters[n].origHigh+pad; }
      else
      { clusters[n].low=clusters[n].origLow; clusters[n].high=clusters[n].origHigh; }
      clusters[n].tStart=(earliest>0?earliest:fallbackStart);
      clusters[n].tEnd=rightEnd;
      idx++;
   }
}

void AutoZoneSync()
{
   if(!ShowAutoZoneRectangles || !historyReady || currentATR<=0 || tickSize<=0)
   {
      for(int i=0;i<AZ_MAX;i++) AutoZoneDeactivate(i);
      return;
   }
   // 1. Check polarity-flip fallback before matching new clusters.
   for(int i=0;i<AZ_MAX;i++)
   {
      if(azZones[i].active && azZones[i].hasPrev && AutoZonePolarityFlipped(azZones[i].side,azZones[i].origLow,azZones[i].origHigh))
      {
         if(!AutoZonePolarityFlipped(azZones[i].side,azZones[i].prevOrigLow,azZones[i].prevOrigHigh))
            AutoZoneRestorePrev(azZones[i]);
         else
            AutoZoneDeactivate(i);
      }
   }
   AutoZoneCluster clusters[];
   AutoZoneBuildClusters(clusters);
   bool zoneMatched[AZ_MAX]; bool clusterDone[];
   for(int i=0;i<AZ_MAX;i++) zoneMatched[i]=false;
   ArrayResize(clusterDone,ArraySize(clusters));
   for(int c=0;c<ArraySize(clusters);c++) clusterDone[c]=false;

   // 2. Match existing active zones (deduplicating when two groups merge).
   for(int c=0;c<ArraySize(clusters);c++)
   {
      int primary=-1;
      for(int i=0;i<AZ_MAX;i++)
      {
         if(!AutoZoneMatches(azZones[i],clusters[c])) continue;
         if(primary<0) primary=i;
         else if(!azZones[primary].userAdjusted && azZones[i].userAdjusted)
         { AutoZoneDeactivate(primary); zoneMatched[primary]=false; primary=i; }
         else
         { AutoZoneDeactivate(i); zoneMatched[i]=false; }
      }
      if(primary>=0)
      {
         AutoZoneApplyCluster(azZones[primary],clusters[c],true);
         zoneMatched[primary]=true;
         clusterDone[c]=true;
      }
   }

   // 3. Unmatched new clusters replace the nearest eligible unmatched zone on the same side.
   for(int c=0;c<ArraySize(clusters);c++)
   {
      if(clusterDone[c]) continue;
      double cMid=(clusters[c].origLow+clusters[c].origHigh)*0.5;
      int nearest=-1; double bestDist=DBL_MAX;
      for(int i=0;i<AZ_MAX;i++)
      {
         if(!azZones[i].active || zoneMatched[i] || azZones[i].side!=clusters[c].side) continue;
         double d=MathAbs((azZones[i].low+azZones[i].high)*0.5-cMid);
         if(d<bestDist) { bestDist=d; nearest=i; }
      }
      if(nearest>=0)
      {
         AutoZoneItem snapshot=azZones[nearest];
         AutoZoneCopyToPrev(azZones[nearest],snapshot);
         azZones[nearest].alertSampled=false;
         AutoZoneApplyCluster(azZones[nearest],clusters[c],false);
         zoneMatched[nearest]=true;
         clusterDone[c]=true;
         continue;
      }
      for(int i=0;i<AZ_MAX;i++) if(!azZones[i].active)
      {
         azZones[i].hasPrev=false; azZones[i].alertSampled=false;
         AutoZoneApplyCluster(azZones[i],clusters[c],false);
         zoneMatched[i]=true;
         clusterDone[c]=true;
         break;
      }
   }

   // 4. Clean up unmatched non-adjusted zones.
   for(int i=0;i<AZ_MAX;i++)
      if(azZones[i].active && !zoneMatched[i] && !azZones[i].userAdjusted) AutoZoneDeactivate(i);
}

color AutoZoneResolveColor(const int side)
{
   color custom=(side>0?AutoZoneBuyTint:AutoZoneSellTint);
   if(custom!=clrNONE) return custom;
   long bg=ChartGetInteger(0,CHART_COLOR_BACKGROUND);
   int r=(int)(bg&0xFF), g=(int)((bg>>8)&0xFF), b=(int)((bg>>16)&0xFF);
   bool light=(r+g+b)>384;
   if(side>0) return light ? C'225,245,233' : C'18,40,32';
   return light ? C'252,226,228' : C'46,20,24';
}

void AutoZoneRender()
{
   AutoZoneSync();
   for(int i=0;i<AZ_MAX;i++)
   {
      if(!azZones[i].active || azZones[i].low<=0 || azZones[i].high<=azZones[i].low)
      { ObjectDelete(0,azZones[i].objName); continue; }
      string n=azZones[i].objName;
      if(ObjectFind(0,n)<0)
         ObjectCreate(0,n,OBJ_RECTANGLE,0,azZones[i].tStart,azZones[i].low,azZones[i].tEnd,azZones[i].high);
      else if(!azZones[i].userAdjusted)
      {
         ObjectMove(0,n,0,azZones[i].tStart,azZones[i].low);
         ObjectMove(0,n,1,azZones[i].tEnd,azZones[i].high);
      }
      color fill=AutoZoneResolveColor(azZones[i].side);
      ObjectSetInteger(0,n,OBJPROP_COLOR,fill);
      ObjectSetInteger(0,n,OBJPROP_FILL,true);
      ObjectSetInteger(0,n,OBJPROP_BACK,true);
      ObjectSetInteger(0,n,OBJPROP_SELECTABLE,true);
      ObjectSetInteger(0,n,OBJPROP_HIDDEN,false);
      ObjectSetInteger(0,n,OBJPROP_TIMEFRAMES,(g_showLabels && ShowAutoZoneRectangles)?OBJ_ALL_PERIODS:OBJ_NO_PERIODS);
      ObjectSetString(0,n,OBJPROP_TOOLTIP,(azZones[i].side>0?"BUY":"SELL")+" signal zone ["+P(azZones[i].low)+" - "+P(azZones[i].high)+"] (drag handles to adjust)");
   }
}

bool AutoZoneHandleEvent(const int id,const string &sparam)
{
   if(StringFind(sparam,MP+"AUTO_ZONE_")!=0) return false;
   for(int i=0;i<AZ_MAX;i++)
   {
      if(azZones[i].objName!=sparam) continue;
      if(id==CHARTEVENT_OBJECT_DELETE) { azZones[i].active=false; azZones[i].alertSampled=false; return true; }
      if(id==CHARTEVENT_OBJECT_DRAG || id==CHARTEVENT_OBJECT_CHANGE)
      {
         datetime t0=(datetime)ObjectGetInteger(0,sparam,OBJPROP_TIME,0);
         datetime t1=(datetime)ObjectGetInteger(0,sparam,OBJPROP_TIME,1);
         double p0=ObjectGetDouble(0,sparam,OBJPROP_PRICE,0);
         double p1=ObjectGetDouble(0,sparam,OBJPROP_PRICE,1);
         if(p0>0 && p1>0 && t0>0 && t1>0)
         {
            azZones[i].tStart=(datetime)MathMin((double)t0,(double)t1);
            azZones[i].tEnd=(datetime)MathMax((double)t0,(double)t1);
            azZones[i].low=MathMin(p0,p1);
            azZones[i].high=MathMax(p0,p1);
            azZones[i].userAdjusted=true;
            azZones[i].alertSampled=false;
         }
         return true;
      }
   }
   return false;
}

void AutoZoneWatchAlerts(const MqlTick &tick)
{
   for(int i=0;i<AZ_MAX;i++)
   {
      if(!azZones[i].active || azZones[i].low<=0 || azZones[i].high<azZones[i].low) continue;
      bool inBand=(tick.bid>=azZones[i].low && tick.bid<=azZones[i].high);
      if(!azZones[i].alertSampled) { azZones[i].lastInBand=inBand; azZones[i].alertSampled=true; continue; }
      if(inBand!=azZones[i].lastInBand)
      {
         azZones[i].lastInBand=inBand;
         AlertEvent((azZones[i].side>0?"BUY":"SELL")+" zone "+(inBand?"ENTERED":"EXITED")+" ["+P(azZones[i].low)+" - "+P(azZones[i].high)+"] @ bid "+P(tick.bid)+"; review manually");
      }
   }
}
