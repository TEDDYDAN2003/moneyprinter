// Separate visual-only touched candidate archive; no order or alert changes.
// The source chart's Bid tick must touch/cross while the candidate is visible.
struct TouchedLevelRecord
{
   int side; double price; datetime origin; datetime touchedAt;
   string tf; string kind; long serial; bool verified;
};
struct TouchedSample { string id; double bid; bool sampled; };
TouchedLevelRecord touchedLevels[];
TouchedSample touchedSamples[6];
string touchedBlocked[];
string touchedFile="";
long touchedNextSerial=1;

string TouchedIdentity(const int side,const double price,const datetime origin,const string tf)
{ return IntegerToString(side)+"|"+P(price)+"|"+IntegerToString((long)origin)+"|"+tf; }
string TouchedTag(const long serial) { return "TOUCHED_"+IntegerToString(serial); }
int TouchedFind(const int side,const double price,const datetime origin,const string tf)
{
   string id=TouchedIdentity(side,price,origin,tf);
   for(int i=0;i<ArraySize(touchedLevels);i++)
      if(TouchedIdentity(touchedLevels[i].side,touchedLevels[i].price,touchedLevels[i].origin,touchedLevels[i].tf)==id) return i;
   return -1;
}
void TouchedRemoveObjects(const long serial)
{
   string tag=TouchedTag(serial);
   ObjectDelete(0,MP+tag); ObjectDelete(0,MP+"CHART_LABEL_"+tag); ObjectDelete(0,MP+"LABEL_GUIDE_"+tag);
}
void TouchedSave()
{
   if(touchedFile=="" || (bool)MQLInfoInteger(MQL_TESTER)) return;
   string tmp=touchedFile+".tmp"; ResetLastError();
   int f=FileOpen(tmp,FILE_WRITE|FILE_CSV|FILE_ANSI|FILE_SHARE_READ,';');
   if(f==INVALID_HANDLE) { Print("MP touched-level save failed: ",GetLastError()); return; }
   for(int i=0;i<ArraySize(touchedLevels);i++)
      FileWrite(f,IntegerToString(touchedLevels[i].side),P(touchedLevels[i].price),
                IntegerToString((long)touchedLevels[i].origin),IntegerToString((long)touchedLevels[i].touchedAt),
                touchedLevels[i].tf,touchedLevels[i].kind,IntegerToString(touchedLevels[i].serial));
   FileFlush(f); FileClose(f); ResetLastError();
   if(!FileMove(tmp,0,touchedFile,FILE_REWRITE)) Print("MP touched-level replace failed: ",GetLastError());
}
uint TouchedScopeHash(const string value)
{
   uint h=2166136261;
   for(int i=0;i<StringLen(value);i++) h=(h^(uint)StringGetCharacter(value,i))*16777619;
   return h;
}
void TouchedInit()
{
   ArrayResize(touchedLevels,0); ArrayResize(touchedBlocked,0); touchedNextSerial=1;
   for(int i=0;i<6;i++) { touchedSamples[i].id=""; touchedSamples[i].sampled=false; touchedSamples[i].bid=0; }
   if((bool)MQLInfoInteger(MQL_TESTER)) return;
   if(!FolderCreate("MoneyPrinterTouched")) Print("MP touched-level folder: ",GetLastError());
   touchedFile="MoneyPrinterTouched\\chart_"+IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN))+"_"+IntegerToString(ChartID())+"_"+IntegerToString((long)TouchedScopeHash(AccountInfoString(ACCOUNT_SERVER)+"|"+_Symbol))+".csv";
   if(!FileIsExist(touchedFile)) return;
   int f=FileOpen(touchedFile,FILE_READ|FILE_CSV|FILE_ANSI|FILE_SHARE_READ,';');
   if(f==INVALID_HANDLE) { Print("MP touched-level load failed: ",GetLastError()); return; }
   while(!FileIsEnding(f))
   {
      string sideText=FileReadString(f); if(sideText=="" && FileIsEnding(f)) break;
      int side=(int)StringToInteger(sideText); double price=StringToDouble(FileReadString(f));
      datetime origin=(datetime)StringToInteger(FileReadString(f));
      datetime when=(datetime)StringToInteger(FileReadString(f));
      string tf=FileReadString(f),kind=FileReadString(f); long serial=StringToInteger(FileReadString(f));
      if((side!=1 && side!=-1) || price<=0 || origin<=0 || when<=0 || serial<1 || (tf!="H1" && tf!="H4")) continue;
      if(TouchedFind(side,price,origin,tf)>=0) continue;
      int n=ArraySize(touchedLevels); ArrayResize(touchedLevels,n+1);
      touchedLevels[n].side=side; touchedLevels[n].price=price; touchedLevels[n].origin=origin;
      touchedLevels[n].touchedAt=when; touchedLevels[n].tf=tf; touchedLevels[n].kind=kind;
      touchedLevels[n].serial=serial; touchedLevels[n].verified=false;
      if(serial>=touchedNextSerial) touchedNextSerial=serial+1;
   }
   FileClose(f);
}
// Return: 0 = unverified (never show as valid); 1 = intact; 2 = broken.
int TouchedCheckBars(const TouchedLevelRecord &level,const MqlRates &bars[],const int seconds)
{
   int n=ArraySize(bars); if(n<2 || seconds<=0 || level.touchedAt>TimeCurrent()) return 0;
   if(bars[n-1].time!=iTime(_Symbol,level.tf=="H4"?PERIOD_H4:PERIOD_H1,0)) return 0;
   bool coversTouch=false;
   for(int j=0;j<n;j++)
      if(bars[j].time<=level.touchedAt && level.touchedAt<bars[j].time+seconds) { coversTouch=true; break; }
   if(!coversTouch) return 0;
   for(int j=0;j<n-1;j++)
   {
      // A candle already closed at the moment of touch cannot invalidate it.
      if(bars[j].time+seconds<=level.touchedAt) continue;
      if(level.side>0 && bars[j].close<level.price) return 2;
      if(level.side<0 && bars[j].close>level.price) return 2;
   }
   return 1;
}
int TouchedBlockedIndex(const string id)
{
   for(int i=0;i<ArraySize(touchedBlocked);i++) if(touchedBlocked[i]==id) return i;
   return -1;
}
void TouchedBlock(const string id)
{
   if(TouchedBlockedIndex(id)>=0) return;
   int n=ArraySize(touchedBlocked); ArrayResize(touchedBlocked,n+1); touchedBlocked[n]=id;
}
void TouchedUnblock(const int index)
{
   if(index<0 || index>=ArraySize(touchedBlocked)) return;
   for(int i=index;i<ArraySize(touchedBlocked)-1;i++) touchedBlocked[i]=touchedBlocked[i+1];
   ArrayResize(touchedBlocked,ArraySize(touchedBlocked)-1);
}
void TouchedValidate()
{
   bool changed=false;
   for(int i=ArraySize(touchedLevels)-1;i>=0;i--)
   {
      int result=0;
      if(historyReady && TerminalInfoInteger(TERMINAL_CONNECTED))
      {
         if(touchedLevels[i].tf=="H4") result=TouchedCheckBars(touchedLevels[i],cachedH4,PeriodSeconds(PERIOD_H4));
         else result=TouchedCheckBars(touchedLevels[i],cachedH1,PeriodSeconds(PERIOD_H1));
      }
      if(result==2)
      {
         // Don't immediately re-mark the same level while price remains in
         // the touch band after the invalidating close.
         TouchedBlock(TouchedIdentity(touchedLevels[i].side,touchedLevels[i].price,touchedLevels[i].origin,touchedLevels[i].tf));
         TouchedRemoveObjects(touchedLevels[i].serial);
         for(int j=i;j<ArraySize(touchedLevels)-1;j++) touchedLevels[j]=touchedLevels[j+1];
         ArrayResize(touchedLevels,ArraySize(touchedLevels)-1); changed=true;
      }
      else touchedLevels[i].verified=(result==1);
   }
   if(changed) TouchedSave();
}
void KeyAlarmTouch(const int side,const KeyCandidate &touched,const datetime when);
void TouchedRecord(const int side,const KeyCandidate &c,const datetime when)
{
   if(!c.valid || c.price<=0 || c.origin<=0 || (c.tf!="H1" && c.tf!="H4")) return;
   if(TouchedFind(side,c.price,c.origin,c.tf)>=0) return;
   int n=ArraySize(touchedLevels); ArrayResize(touchedLevels,n+1);
   touchedLevels[n].side=side; touchedLevels[n].price=c.price; touchedLevels[n].origin=c.origin;
   touchedLevels[n].touchedAt=when; touchedLevels[n].tf=c.tf; touchedLevels[n].kind=c.kind;
   touchedLevels[n].serial=touchedNextSerial++; touchedLevels[n].verified=true;
   TouchedSave();
   KeyAlarmTouch(side,c,when);
}
void TouchedTick(const MqlTick &tick)
{
   datetime midnight=(datetime)(((long)TimeCurrent()/86400)*86400);
   bool ready=historyReady && TerminalInfoInteger(TERMINAL_CONNECTED) && tick.bid>0 && tick.ask>0 &&
      TimeCurrent()-tick.time<=MaxQuoteAgeSeconds && iTime(_Symbol,PERIOD_H1,0)==lastH1 &&
      iTime(_Symbol,PERIOD_H4,0)==lastH4 && iTime(_Symbol,PERIOD_D1,0)==lastDay &&
      iTime(_Symbol,PERIOD_W1,0)==lastWeek && midnight==lastAsiaSnapshot;
   if(!ready) { for(int k=0;k<6;k++) touchedSamples[k].sampled=false; return; }
   TouchedSample next[6];
   for(int i=0;i<6;i++)
   {
      int side=i<3?1:-1, slot=i%3; KeyCandidate c;
      if(side>0) c=buyLevels[slot]; else c=sellLevels[slot];
      next[i].id=""; next[i].bid=tick.bid; next[i].sampled=false;
      if(!c.valid || !SideVisible(side) || c.price<=0) continue;
      string identity=TouchedIdentity(side,c.price,c.origin,c.tf);
      bool hadPrevious=false; double previous=0;
      for(int j=0;j<6;j++) if(touchedSamples[j].sampled && touchedSamples[j].id==identity)
      { hadPrevious=true; previous=touchedSamples[j].bid; break; }
      double band=MathMax(AlertTouchTicks*tickSize,0.0);
      bool inBand=MathAbs(tick.bid-c.price)<=band;
      bool crossed=hadPrevious && ((previous<c.price && tick.bid>=c.price) || (previous>c.price && tick.bid<=c.price));
      bool entered=inBand && (!hadPrevious || MathAbs(previous-c.price)>band);
      int blocked=TouchedBlockedIndex(identity);
      if(blocked>=0 && !inBand) { TouchedUnblock(blocked); blocked=-1; }
      if(blocked<0 && (entered || crossed)) TouchedRecord(side,c,tick.time);
      next[i].id=identity; next[i].sampled=true;
   }
   for(int i=0;i<6;i++) touchedSamples[i]=next[i];
}
bool TouchedSelected(const TouchedLevelRecord &t)
{
   for(int i=0;i<3;i++)
   {
      KeyCandidate c; if(t.side>0) c=buyLevels[i]; else c=sellLevels[i];
      if(c.valid && TouchedIdentity(t.side,c.price,c.origin,c.tf)==TouchedIdentity(t.side,t.price,t.origin,t.tf)) return true;
   }
   return false;
}
bool TouchedIs(const int side,const KeyCandidate &c)
{
   int k=TouchedFind(side,c.price,c.origin,c.tf);
   return k>=0 && touchedLevels[k].verified;
}
color TouchedColor(const int side,const KeyCandidate &c,const color fallback)
{ return TouchedIs(side,c) ? TouchedLevelColor : fallback; }
void TouchedDrawExtra()
{
   for(int i=0;i<ArraySize(touchedLevels);i++)
   {
      string tag=TouchedTag(touchedLevels[i].serial);
      bool visible=touchedLevels[i].verified && SideVisible(touchedLevels[i].side) && !TouchedSelected(touchedLevels[i]);
      double price=visible?touchedLevels[i].price:0;
      HLine(tag,price,TouchedLevelColor,STYLE_DOT,touchedLevels[i].origin);
      string caption=(touchedLevels[i].side>0?"BUY":"SELL")+" TOUCHED "+touchedLevels[i].tf+" "+touchedLevels[i].kind;
      ChartLevelLabel(tag,caption,price,TouchedLevelColor,2,touchedLevels[i].origin);
   }
}
