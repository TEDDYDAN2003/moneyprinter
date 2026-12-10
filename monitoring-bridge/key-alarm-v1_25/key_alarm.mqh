// Key-candidate-only first-touch journal for the local read-only website.
// A journal event is information only; no website command enters MT5.
struct KeyAlarmSeen { int side; double price; datetime origin; datetime touchedAt; string tf; };
struct KeyAlarmEvent { long serial; datetime utc; datetime serverTime; int side; double touched; double outer; string label; string members; };
KeyAlarmSeen keyAlarmSeen[];
KeyAlarmEvent keyAlarmEvents[];
long keyAlarmNext=1;
string keyAlarmFile="";

string KeyAlarmQ(string s)
{
   StringReplace(s,"\\","\\\\"); StringReplace(s,"\"","\\\"");
   StringReplace(s,"\r"," "); StringReplace(s,"\n"," "); StringReplace(s,"\t"," ");
   return "\""+s+"\"";
}
string KeyAlarmId(const int side,const double price,const datetime origin,const string tf)
{ return TouchedIdentity(side,price,origin,tf); }
bool KeyAlarmWasSeen(const int side,const KeyCandidate &c)
{
   string id=KeyAlarmId(side,c.price,c.origin,c.tf);
   for(int i=0;i<ArraySize(keyAlarmSeen);i++)
      if(KeyAlarmId(keyAlarmSeen[i].side,keyAlarmSeen[i].price,keyAlarmSeen[i].origin,keyAlarmSeen[i].tf)==id) return true;
   return false;
}
void KeyAlarmSave()
{
   if(keyAlarmFile=="" || (bool)MQLInfoInteger(MQL_TESTER)) return;
   string tmp=keyAlarmFile+".tmp"; ResetLastError();
   int f=FileOpen(tmp,FILE_WRITE|FILE_CSV|FILE_ANSI|FILE_SHARE_READ,';');
   if(f==INVALID_HANDLE) { Print("MP key-alarm journal save failed: ",GetLastError()); return; }
   FileWrite(f,"N",IntegerToString(keyAlarmNext));
   for(int i=0;i<ArraySize(keyAlarmSeen);i++)
      FileWrite(f,"S",IntegerToString(keyAlarmSeen[i].side),P(keyAlarmSeen[i].price),IntegerToString((long)keyAlarmSeen[i].origin),IntegerToString((long)keyAlarmSeen[i].touchedAt),keyAlarmSeen[i].tf);
   for(int i=0;i<ArraySize(keyAlarmEvents);i++)
      FileWrite(f,"E",IntegerToString(keyAlarmEvents[i].serial),IntegerToString((long)keyAlarmEvents[i].utc),IntegerToString((long)keyAlarmEvents[i].serverTime),IntegerToString(keyAlarmEvents[i].side),P(keyAlarmEvents[i].touched),P(keyAlarmEvents[i].outer),keyAlarmEvents[i].label,keyAlarmEvents[i].members);
   FileFlush(f); FileClose(f); ResetLastError();
   if(!FileMove(tmp,0,keyAlarmFile,FILE_REWRITE)) Print("MP key-alarm journal replace failed: ",GetLastError());
}
void KeyAlarmInit()
{
   ArrayResize(keyAlarmSeen,0); ArrayResize(keyAlarmEvents,0); keyAlarmNext=1;
   if((bool)MQLInfoInteger(MQL_TESTER)) return;
   FolderCreate("MoneyPrinterTouched");
   keyAlarmFile="MoneyPrinterTouched\\alarm_"+IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN))+"_"+IntegerToString(ChartID())+"_"+IntegerToString((long)TouchedScopeHash(AccountInfoString(ACCOUNT_SERVER)+"|"+_Symbol))+".csv";
   if(!FileIsExist(keyAlarmFile)) return;
   int f=FileOpen(keyAlarmFile,FILE_READ|FILE_CSV|FILE_ANSI|FILE_SHARE_READ,';');
   if(f==INVALID_HANDLE) { Print("MP key-alarm journal load failed: ",GetLastError()); return; }
   while(!FileIsEnding(f))
   {
      string record=FileReadString(f); if(record=="" && FileIsEnding(f)) break;
      if(record=="N") { keyAlarmNext=StringToInteger(FileReadString(f)); if(keyAlarmNext<1) keyAlarmNext=1; }
      else if(record=="S")
      {
         int side=(int)StringToInteger(FileReadString(f)); double price=StringToDouble(FileReadString(f));
         datetime origin=(datetime)StringToInteger(FileReadString(f)),at=(datetime)StringToInteger(FileReadString(f)); string tf=FileReadString(f);
         if((side!=1 && side!=-1) || price<=0 || origin<=0 || at<=0 || (tf!="H1" && tf!="H4")) continue;
         int n=ArraySize(keyAlarmSeen); ArrayResize(keyAlarmSeen,n+1); keyAlarmSeen[n].side=side; keyAlarmSeen[n].price=price;
         keyAlarmSeen[n].origin=origin; keyAlarmSeen[n].touchedAt=at; keyAlarmSeen[n].tf=tf;
      }
      else if(record=="E")
      {
         long serial=StringToInteger(FileReadString(f)); datetime utc=(datetime)StringToInteger(FileReadString(f));
         datetime server=(datetime)StringToInteger(FileReadString(f)); int side=(int)StringToInteger(FileReadString(f));
         double price=StringToDouble(FileReadString(f)),outer=StringToDouble(FileReadString(f)); string label=FileReadString(f),members=FileReadString(f);
         if(serial<1 || utc<=0 || server<=0 || (side!=1 && side!=-1) || price<=0 || outer<=0) continue;
         int n=ArraySize(keyAlarmEvents); ArrayResize(keyAlarmEvents,n+1); keyAlarmEvents[n].serial=serial; keyAlarmEvents[n].utc=utc;
         keyAlarmEvents[n].serverTime=server; keyAlarmEvents[n].side=side; keyAlarmEvents[n].touched=price; keyAlarmEvents[n].outer=outer;
         keyAlarmEvents[n].label=label; keyAlarmEvents[n].members=members;
         if(serial>=keyAlarmNext) keyAlarmNext=serial+1;
      }
      else { Print("MP key-alarm journal contains an unknown record; remaining records not loaded."); break; }
   }
   FileClose(f);
}
void KeyAlarmValidate()
{
   bool dirty=false;
   for(int i=ArraySize(keyAlarmSeen)-1;i>=0;i--)
   {
      if(!historyReady || !TerminalInfoInteger(TERMINAL_CONNECTED)) break;
      TouchedLevelRecord check; check.side=keyAlarmSeen[i].side; check.price=keyAlarmSeen[i].price;
      check.origin=keyAlarmSeen[i].origin; check.touchedAt=keyAlarmSeen[i].touchedAt; check.tf=keyAlarmSeen[i].tf;
      int result=check.tf=="H4" ? TouchedCheckBars(check,cachedH4,PeriodSeconds(PERIOD_H4)) : TouchedCheckBars(check,cachedH1,PeriodSeconds(PERIOD_H1));
      if(result==2) { for(int j=i;j<ArraySize(keyAlarmSeen)-1;j++) keyAlarmSeen[j]=keyAlarmSeen[j+1]; ArrayResize(keyAlarmSeen,ArraySize(keyAlarmSeen)-1); dirty=true; }
   }
   if(dirty) KeyAlarmSave();
}
void KeyAlarmTouch(const int side,const KeyCandidate &touched,const datetime when)
{
   if(!PublishLocalMonitoring || currentATR<=0 || (bool)MQLInfoInteger(MQL_TESTER)) return;
   KeyCandidate levels[];
   for(int i=0;i<3;i++)
   {
      KeyCandidate c; if(side>0) c=buyLevels[i]; else c=sellLevels[i];
      if(!c.valid || c.price<=0 || c.origin<=0 || (c.tf!="H1" && c.tf!="H4") || !SideVisible(side)) continue;
      int n=ArraySize(levels); ArrayResize(levels,n+1); levels[n]=c;
   }
   for(int i=0;i<ArraySize(levels);i++) for(int j=i+1;j<ArraySize(levels);j++)
      if(levels[j].price<levels[i].price) { KeyCandidate temp=levels[i]; levels[i]=levels[j]; levels[j]=temp; }
   string target=KeyAlarmId(side,touched.price,touched.origin,touched.tf); int k=-1;
   for(int i=0;i<ArraySize(levels);i++) if(KeyAlarmId(side,levels[i].price,levels[i].origin,levels[i].tf)==target) { k=i; break; }
   if(k<0) return;
   int first=k,last=k; double threshold=currentATR*MonitoringClusterATR;
   while(first>0 && levels[first].price-levels[first-1].price<=threshold) first--;
   while(last+1<ArraySize(levels) && levels[last+1].price-levels[last].price<=threshold) last++;
   // One alert per same-side group: if any current member was already alerted,
   // newly joined members inherit its suppression without triggering again.
   bool prior=false;
   for(int i=first;i<=last;i++) if(KeyAlarmWasSeen(side,levels[i])) prior=true;
   bool changed=false; string members="";
   for(int i=first;i<=last;i++)
   {
      if(i>first) members+=", "; members+=levels[i].tf+" "+levels[i].kind+" "+P(levels[i].price);
      if(KeyAlarmWasSeen(side,levels[i])) continue;
      int n=ArraySize(keyAlarmSeen); ArrayResize(keyAlarmSeen,n+1); keyAlarmSeen[n].side=side; keyAlarmSeen[n].price=levels[i].price;
      keyAlarmSeen[n].origin=levels[i].origin; keyAlarmSeen[n].touchedAt=when; keyAlarmSeen[n].tf=levels[i].tf; changed=true;
   }
   if(!prior)
   {
      // Keep an event journal so short touch/rejection sequences survive browser polling.
      if(ArraySize(keyAlarmEvents)>=200)
      { for(int i=1;i<ArraySize(keyAlarmEvents);i++) keyAlarmEvents[i-1]=keyAlarmEvents[i]; ArrayResize(keyAlarmEvents,199); Print("MP key-alarm journal full: oldest event discarded."); }
      int n=ArraySize(keyAlarmEvents); ArrayResize(keyAlarmEvents,n+1); keyAlarmEvents[n].serial=keyAlarmNext++;
      keyAlarmEvents[n].utc=TimeGMT(); keyAlarmEvents[n].serverTime=when; keyAlarmEvents[n].side=side;
      keyAlarmEvents[n].touched=touched.price; keyAlarmEvents[n].outer=side>0?levels[last].price:levels[first].price;
      keyAlarmEvents[n].label=touched.tf+" "+touched.kind; keyAlarmEvents[n].members=members; changed=true;
   }
   if(changed) KeyAlarmSave();
}
string KeyAlarmJSON()
{
   string out="[";
   for(int i=0;i<ArraySize(keyAlarmEvents);i++)
   {
      if(i>0) out+=",";
      string id=IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN))+"-"+IntegerToString(ChartID())+"-"+IntegerToString((long)TouchedScopeHash(AccountInfoString(ACCOUNT_SERVER)+"|"+_Symbol))+"-"+IntegerToString(keyAlarmEvents[i].serial);
      out+="{\"id\":"+KeyAlarmQ(id)+",\"utc\":"+IntegerToString((long)keyAlarmEvents[i].utc)+",\"serverTime\":"+IntegerToString((long)keyAlarmEvents[i].serverTime);
      out+=",\"direction\":"+KeyAlarmQ(keyAlarmEvents[i].side>0?"BUY":"SELL")+",\"touched\":"+P(keyAlarmEvents[i].touched)+",\"outer\":"+P(keyAlarmEvents[i].outer);
      out+=",\"label\":"+KeyAlarmQ(keyAlarmEvents[i].label)+",\"members\":"+KeyAlarmQ(keyAlarmEvents[i].members)+"}";
   }
   return out+"]";
}
