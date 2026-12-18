// Asian session High & Low liquidity horizontal segments with centered "$$$" labels.
// Visual context only (no highlighted session box, no trades).
input group "Asian session liquidity levels"
input bool   ShowAsianLiquidity  = true;         // horizontal Asian high/low liquidity lines with $$$
input int    AsianStartHourUTC   = 0;            // Asian session open hour (UTC, 0-23)
input int    AsianEndHourUTC     = 6;            // Asian session close hour (UTC, 0-23)
input color  AsianLineColor      = clrBlack;     // Asian liquidity line & $$$ color

void AsianLiquidityDelete()
{
   ObjectDelete(0,MP+"ASIAN_HI_LINE");
   ObjectDelete(0,MP+"ASIAN_LO_LINE");
   ObjectDelete(0,MP+"ASIAN_HI_LBL");
   ObjectDelete(0,MP+"ASIAN_LO_LBL");
}

void AsianLiquiditySegment(const string name,const datetime tStart,const datetime tEnd,const double price,const string tip)
{
   if(ObjectFind(0,name)<0) ObjectCreate(0,name,OBJ_TREND,0,tStart,price,tEnd,price);
   ObjectMove(0,name,0,tStart,price);
   ObjectMove(0,name,1,tEnd,price);
   ObjectSetInteger(0,name,OBJPROP_RAY_LEFT,false);
   ObjectSetInteger(0,name,OBJPROP_RAY_RIGHT,false);
   ObjectSetInteger(0,name,OBJPROP_COLOR,AsianLineColor);
   ObjectSetInteger(0,name,OBJPROP_STYLE,STYLE_SOLID);
   ObjectSetInteger(0,name,OBJPROP_WIDTH,2);
   ObjectSetInteger(0,name,OBJPROP_SELECTABLE,false);
   ObjectSetInteger(0,name,OBJPROP_HIDDEN,true);
   ObjectSetString(0,name,OBJPROP_TOOLTIP,tip);
}

void AsianLiquidityLabel(const string name,const datetime tMid,const double price,const ENUM_ANCHOR_POINT anchor,const string tip)
{
   if(ObjectFind(0,name)<0) ObjectCreate(0,name,OBJ_TEXT,0,tMid,price);
   ObjectMove(0,name,0,tMid,price);
   ObjectSetString(0,name,OBJPROP_TEXT,"$$$");
   ObjectSetString(0,name,OBJPROP_FONT,"Arial Bold");
   ObjectSetInteger(0,name,OBJPROP_FONTSIZE,9);
   ObjectSetInteger(0,name,OBJPROP_ANCHOR,anchor);
   ObjectSetInteger(0,name,OBJPROP_COLOR,AsianLineColor);
   ObjectSetInteger(0,name,OBJPROP_SELECTABLE,false);
   ObjectSetInteger(0,name,OBJPROP_HIDDEN,true);
   ObjectSetString(0,name,OBJPROP_TOOLTIP,tip);
}

void AsianLiquidityRender()
{
   if(!ShowAsianLiquidity || !g_showLabels || !historyReady)
   {
      AsianLiquidityDelete();
      return;
   }
   datetime utc=0; int offset=0; string err="";
   if(!CurrentUTC(utc,offset,err))
   {
      AsianLiquidityDelete();
      return;
   }
   int startH=MathMax(0,MathMin(23,AsianStartHourUTC));
   int endH=MathMax(0,MathMin(23,AsianEndHourUTC));
   MqlDateTime d={}; TimeToStruct(utc,d);
   datetime startUTC=CivilTime(d.year,d.mon,d.day,startH);
   datetime endUTC=CivilTime(d.year,d.mon,d.day,endH);
   if(endUTC<=startUTC) endUTC+=86400;
   if(utc<startUTC) { startUTC-=86400; endUTC-=86400; }

   datetime tStart=startUTC+offset;
   datetime tEnd=endUTC+offset;
   if(tEnd<=tStart) { AsianLiquidityDelete(); return; }
   datetime tLimit=(CF_NOW>0 && CF_NOW<tEnd) ? CF_NOW : tEnd-1;
   if(tLimit<tStart) { AsianLiquidityDelete(); return; }

   MqlRates rates[];
   ArraySetAsSeries(rates,false);
   int got=CopyRates(_Symbol,PERIOD_M15,tStart,tLimit,rates);
   if(got<=0) got=CopyRates(_Symbol,PERIOD_H1,tStart,tLimit,rates);
   if(got<=0) { AsianLiquidityDelete(); return; }

   double hi=-DBL_MAX, lo=DBL_MAX;
   for(int i=0;i<got;i++)
   {
      if(rates[i].high>hi) hi=rates[i].high;
      if(rates[i].low<lo) lo=rates[i].low;
   }
   if(hi<=0 || lo<=0 || hi<lo) { AsianLiquidityDelete(); return; }

   datetime tMid=tStart+(tEnd-tStart)/2;
   AsianLiquiditySegment(MP+"ASIAN_HI_LINE",tStart,tEnd,hi,"Asian High Liquidity ("+P(hi)+")");
   AsianLiquiditySegment(MP+"ASIAN_LO_LINE",tStart,tEnd,lo,"Asian Low Liquidity ("+P(lo)+")");
   AsianLiquidityLabel(MP+"ASIAN_HI_LBL",tMid,hi,ANCHOR_LOWER,"Asian High Liquidity ("+P(hi)+")");
   AsianLiquidityLabel(MP+"ASIAN_LO_LBL",tMid,lo,ANCHOR_UPPER,"Asian Low Liquidity ("+P(lo)+")");
}
