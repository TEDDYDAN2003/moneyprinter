//+------------------------------------------------------------------+
//| LongShortTool.mq5                                                |
//| Draggable long/short drawings with local replay simulation sync. |
//| This indicator NEVER submits broker orders.                     |
//+------------------------------------------------------------------+
#property strict
#property version "1.30"
#property description "Long/short drawings with MoneyPrinter replay simulation sync"
#property indicator_chart_window
#property indicator_plots 0

input group "Position sizing (for money / lots in the labels)"
input double RiskPercent=1.0;
input double FixedLots=0.0; // >0 fixed lots; otherwise risk percentage
input int PointsPerPip=0;
input group "New tool defaults"
input double DefaultRR=2.0;
input int DefaultWidthBars=20;
input double DefaultStopPct=12.0;
input group "Look"
input color TPFillColor=C'190,230,215';
input color SLFillColor=C'250,205,205';
input color TPTextColor=clrSeaGreen;
input color SLTextColor=clrCrimson;
input color EntryTextColor=clrDimGray;
input color EntryLineColor=clrDimGray;
input int FontSize=9;

const string PFX="LST_",BTN_LONG="LSTBTN_long",BTN_SHORT="LSTBTN_short",BTN_CLEAR="LSTBTN_clear",LBL_RPL="LSTBTN_rpl";
struct Tool { int id; bool is_long; double entry,tp,sl; datetime t1,t2; string simStatus; double simPnl; string simReason; double sentSL,sentTP,sentEntry,simLots; bool slActive,tpActive; };
Tool tools[];
int next_id=1,armed=0;
uint armed_tick=0;
bool prev_mouse_evt=false,g_isReplay=false,g_simActive=false,g_dragging=false,g_ready=false,g_clearing=false;
double g_simBalance=1000.0,g_simEquity=1000.0,g_simBid=0.0,g_simSpread=0.0;
double g_tickSize=0,g_tickValue=0,g_volumeMin=0,g_volumeMax=0,g_volumeStep=0;
long g_cmdSeq=0,g_pending=0,g_replaySeq=0,g_cursor=0,g_stamp=0;
int g_pendingId=0;
string g_pendingAction="",g_cmdFile="",g_stateFile="",g_stream="",g_token="NONE",g_message="";
uint g_lastState=0;

double Norm(double x) { double tick=(g_isReplay && g_tickSize>0)?g_tickSize:SymbolInfoDouble(_Symbol,SYMBOL_TRADE_TICK_SIZE); if(g_isReplay && tick>0) x=MathRound(x/tick)*tick; return NormalizeDouble(x,_Digits); }
string ToolKey(const Tool &t) { return (t.is_long?"L":"S")+IntegerToString(t.id); }
string Base(const Tool &t) { return PFX+ToolKey(t)+"_"; }
int FindTool(int id) { for(int i=0;i<ArraySize(tools);i++) if(tools[i].id==id) return i; return -1; }
bool ParseName(const string n,bool &is_long,int &id,string &part)
{
   if(StringFind(n,PFX)!=0) return false;
   string rest=StringSubstr(n,StringLen(PFX)); int us=StringFind(rest,"_");
   if(us<2) return false;
   string tag=StringSubstr(rest,0,1); if(tag!="L" && tag!="S") return false;
   is_long=(tag=="L"); id=(int)StringToInteger(StringSubstr(rest,1,us-1)); part=StringSubstr(rest,us+1); return true;
}
double PipSize()
{
   int p=PointsPerPip;
   if(p<=0) { string s=_Symbol; StringToUpper(s); p=(StringFind(s,"XAU")>=0 || StringFind(s,"GOLD")>=0 || _Digits==3 || _Digits==5)?10:1; }
   return _Point*p;
}
double Money(double dist,double lots)
{
   double ts=(g_isReplay && g_tickSize>0)?g_tickSize:SymbolInfoDouble(_Symbol,SYMBOL_TRADE_TICK_SIZE),tv=(g_isReplay && g_tickValue>0)?g_tickValue:SymbolInfoDouble(_Symbol,SYMBOL_TRADE_TICK_VALUE);
   return (ts>0 && tv>0)?dist/ts*tv*lots:0;
}
double CalcLots(double dist)
{
   if(FixedLots>0) return FixedLots;
   if(dist<=0) return 0;
   double bal=g_isReplay?g_simBalance:AccountInfoDouble(ACCOUNT_BALANCE);
   double risk=bal*RiskPercent/100.0,perlot=Money(dist,1.0);
   if(perlot<=0 || risk<=0) return 0;
   double lots=risk/perlot,step=(g_isReplay && g_volumeStep>0)?g_volumeStep:SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_STEP),mn=(g_isReplay && g_volumeMin>0)?g_volumeMin:SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_MIN),mx=(g_isReplay && g_volumeMax>0)?g_volumeMax:SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_MAX);
   if(step>0) lots=(mn>0 && lots>=mn)?mn+MathFloor((lots-mn)/step+1e-9)*step:MathFloor(lots/step)*step;
   if(mn>0 && lots<mn) lots=mn;
   if(mx>0 && lots>mx) lots=mx;
   return lots;
}
void SetP(string n,int mod,double v) { if(MathAbs(ObjectGetDouble(0,n,OBJPROP_PRICE,mod)-v)>_Point*0.1) ObjectSetDouble(0,n,OBJPROP_PRICE,mod,v); }
void SetT(string n,int mod,datetime v) { if((datetime)ObjectGetInteger(0,n,OBJPROP_TIME,mod)!=v) ObjectSetInteger(0,n,OBJPROP_TIME,mod,v); }
void MakeRect(string n,color c,datetime t1,double p1,datetime t2,double p2)
{
   if(ObjectFind(0,n)>=0) return;
   ObjectCreate(0,n,OBJ_RECTANGLE,0,t1,p1,t2,p2);
   ObjectSetInteger(0,n,OBJPROP_COLOR,c); ObjectSetInteger(0,n,OBJPROP_FILL,true); ObjectSetInteger(0,n,OBJPROP_BACK,true);
   ObjectSetInteger(0,n,OBJPROP_WIDTH,1); ObjectSetInteger(0,n,OBJPROP_SELECTABLE,true); ObjectSetInteger(0,n,OBJPROP_SELECTED,false); ObjectSetInteger(0,n,OBJPROP_HIDDEN,false);
}
void MakeLine(string n,datetime t1,datetime t2,double p)
{
   if(ObjectFind(0,n)>=0) return;
   ObjectCreate(0,n,OBJ_TREND,0,t1,p,t2,p); ObjectSetInteger(0,n,OBJPROP_COLOR,EntryLineColor); ObjectSetInteger(0,n,OBJPROP_WIDTH,1);
   ObjectSetInteger(0,n,OBJPROP_STYLE,STYLE_DASH); ObjectSetInteger(0,n,OBJPROP_RAY_RIGHT,false); ObjectSetInteger(0,n,OBJPROP_RAY_LEFT,false);
   ObjectSetInteger(0,n,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,n,OBJPROP_HIDDEN,true);
}
void MakeText(string n,color c)
{
   if(ObjectFind(0,n)>=0) return;
   ObjectCreate(0,n,OBJ_TEXT,0,0,0); ObjectSetInteger(0,n,OBJPROP_COLOR,c); ObjectSetInteger(0,n,OBJPROP_FONTSIZE,FontSize);
   ObjectSetString(0,n,OBJPROP_FONT,"Segoe UI"); ObjectSetInteger(0,n,OBJPROP_BACK,false); ObjectSetInteger(0,n,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,n,OBJPROP_HIDDEN,true);
}
void BuildObjects(const Tool &t)
{
   string b=Base(t); MakeRect(b+"TP",TPFillColor,t.t1,t.entry,t.t2,t.tp); MakeRect(b+"SL",SLFillColor,t.t1,t.entry,t.t2,t.sl);
   MakeLine(b+"LN",t.t1,t.t2,t.entry); MakeText(b+"TPT",TPTextColor); MakeText(b+"SLT",SLTextColor); MakeText(b+"ENT",EntryTextColor);
}
void MakeButton(string n,string text,int x,int y,int w,color bg)
{
   if(ObjectFind(0,n)<0) ObjectCreate(0,n,OBJ_BUTTON,0,0,0);
   ObjectSetInteger(0,n,OBJPROP_CORNER,CORNER_LEFT_UPPER); ObjectSetInteger(0,n,OBJPROP_XDISTANCE,x); ObjectSetInteger(0,n,OBJPROP_YDISTANCE,y);
   ObjectSetInteger(0,n,OBJPROP_XSIZE,w); ObjectSetInteger(0,n,OBJPROP_YSIZE,24); ObjectSetInteger(0,n,OBJPROP_COLOR,clrWhite); ObjectSetInteger(0,n,OBJPROP_BGCOLOR,bg);
   ObjectSetInteger(0,n,OBJPROP_FONTSIZE,9); ObjectSetString(0,n,OBJPROP_TEXT,text); ObjectSetInteger(0,n,OBJPROP_STATE,false); ObjectSetInteger(0,n,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,n,OBJPROP_HIDDEN,true);
}
void DrawButtons()
{
   MakeButton(BTN_LONG,armed==1?"LONG: click chart":"LONG",10,30,armed==1?120:70,armed==1?C'0,200,120':C'0,140,95');
   int sx=armed==1?140:84,sw=armed==2?125:70;
   MakeButton(BTN_SHORT,armed==2?"SHORT: click chart":"SHORT",sx,30,sw,armed==2?C'255,80,80':C'200,40,60');
   int x=sx+sw+8; MakeButton(BTN_CLEAR,"CLEAR",x,30,60,clrDimGray);
   if(g_isReplay) {
      string txt=g_pending>0?"RPL: syncing":(g_message!=""?"RPL: check Experts":(!g_ready?"RPL: pause/wait":(g_simActive?StringFormat("RPL: $%.2f",g_simBalance):"RPL: Ready")));
      MakeButton(LBL_RPL,txt,x+68,30,145,g_ready?C'20,90,110':C'130,65,35');
      ObjectSetString(0,LBL_RPL,OBJPROP_TOOLTIP,g_message==""?"Replay simulation; pause and wait for sync":g_message);
   }
}
void SetArmed(int a) { armed=a; armed_tick=GetTickCount(); DrawButtons(); ChartRedraw(0); }
void ApplyTool(int i)
{
   if(i<0 || i>=ArraySize(tools)) return;
   Tool t=tools[i]; string b=Base(t); BuildObjects(t);
   datetime tl=t.t1<t.t2?t.t1:t.t2,tr=t.t1<t.t2?t.t2:t.t1;
   SetT(b+"TP",0,t.t1); SetT(b+"TP",1,t.t2); SetP(b+"TP",0,t.entry); SetP(b+"TP",1,t.tp);
   SetT(b+"SL",0,t.t1); SetT(b+"SL",1,t.t2); SetP(b+"SL",0,t.entry); SetP(b+"SL",1,t.sl);
   SetT(b+"LN",0,tl); SetT(b+"LN",1,tr); SetP(b+"LN",0,t.entry); SetP(b+"LN",1,t.entry);
   double tpd=t.is_long?t.tp-t.entry:t.entry-t.tp,sld=t.is_long?t.entry-t.sl:t.sl-t.entry;
   double pip=PipSize(),lots=(g_isReplay && t.simLots>0)?t.simLots:CalcLots(MathAbs(sld)),reward=Money(tpd,lots),risk=Money(g_isReplay?sld:MathAbs(sld),lots),rr=sld>0?tpd/sld:0;
   double pct_tp=t.entry>0?tpd/t.entry*100.0:0,pct_sl=t.entry>0?sld/t.entry*100.0:0;
   string cur=g_isReplay?"USD":AccountInfoString(ACCOUNT_CURRENCY);
   string tpt=StringFormat("TARGET %s  |  %+.1f pips (%+.0f pts)  |  %+.2f%%",DoubleToString(t.tp,_Digits),tpd/pip,tpd/_Point,pct_tp);
   if(lots>0) tpt+=StringFormat("  |  %+.2f %s",reward,cur);
   string slt=StringFormat("STOP %s  |  %+.1f pips (%+.0f pts)  |  %+.2f%%",DoubleToString(t.sl,_Digits),-sld/pip,-sld/_Point,-pct_sl);
   if(lots>0) slt+=StringFormat("  |  %+.2f %s",-risk,cur);
   if(g_isReplay && t.simStatus=="OPEN" && t.slActive && MathAbs(sld)<=_Point*0.5) slt="STOP BREAK EVEN "+DoubleToString(t.sl,_Digits);
   if(g_isReplay && t.simStatus=="OPEN" && !t.slActive) slt="STOP OFF (drag edge to enable)";
   if(g_isReplay && t.simStatus=="OPEN" && !t.tpActive) tpt="TARGET OFF (drag edge to enable)";
   string ent=(g_isReplay && t.simStatus=="OPEN" && sld<=_Point*0.5) ? StringFormat("%s %s  |  R:R n/a",t.is_long?"LONG":"SHORT",DoubleToString(t.entry,_Digits)) : StringFormat("%s %s  |  R:R %.2f",t.is_long?"LONG":"SHORT",DoubleToString(t.entry,_Digits),rr);
   if(lots>0) ent+=StringFormat("  |  %.2f lots",lots);
   if(g_isReplay && t.simStatus=="CLOSED") ent+=StringFormat("  |  %s %+.2f",t.simReason,t.simPnl);
   else if(g_isReplay && t.simStatus!="") ent+="  |  "+t.simStatus;
   ObjectSetString(0,b+"TPT",OBJPROP_TEXT,tpt); SetT(b+"TPT",0,tl); SetP(b+"TPT",0,t.tp); ObjectSetInteger(0,b+"TPT",OBJPROP_ANCHOR,t.tp>=t.entry?ANCHOR_LEFT_LOWER:ANCHOR_LEFT_UPPER);
   ObjectSetString(0,b+"SLT",OBJPROP_TEXT,slt); SetT(b+"SLT",0,tl); SetP(b+"SLT",0,t.sl); ObjectSetInteger(0,b+"SLT",OBJPROP_ANCHOR,t.sl<=t.entry?ANCHOR_LEFT_UPPER:ANCHOR_LEFT_LOWER);
   ObjectSetString(0,b+"ENT",OBJPROP_TEXT,ent); SetT(b+"ENT",0,tr); SetP(b+"ENT",0,t.entry); ObjectSetInteger(0,b+"ENT",OBJPROP_ANCHOR,ANCHOR_LEFT);
}
void DeleteToolObjects(const Tool &t)
{
   string b=Base(t); string parts[6]={"TP","SL","LN","TPT","SLT","ENT"};
   for(int j=0;j<6;j++) if(ObjectFind(0,b+parts[j])>=0) ObjectDelete(0,b+parts[j]);
}
void RemoveLocal(int i)
{
   if(i<0 || i>=ArraySize(tools)) return;
   Tool t=tools[i]; for(int j=i;j<ArraySize(tools)-1;j++) tools[j]=tools[j+1]; ArrayResize(tools,ArraySize(tools)-1); DeleteToolObjects(t);
}
// Keep a hidden, non-rendered drawing snapshot so rewinding past a deletion
// can restore the drawing along with its simulated trade, even after reload.
void ArchiveTool(int idx)
{
   Tool t=tools[idx]; string n=PFX+"ARCH_"+ToolKey(t);
   if(ObjectFind(0,n)<0) ObjectCreate(0,n,OBJ_TEXT,0,t.t1,t.entry);
   ObjectSetInteger(0,n,OBJPROP_TIMEFRAMES,OBJ_NO_PERIODS);
   ObjectSetInteger(0,n,OBJPROP_HIDDEN,true); ObjectSetInteger(0,n,OBJPROP_SELECTABLE,false);
   ObjectSetString(0,n,OBJPROP_TEXT,DoubleToString(t.entry,_Digits)+";"+DoubleToString(t.tp,_Digits)+";"+DoubleToString(t.sl,_Digits)+";"+IntegerToString((long)t.t1)+";"+IntegerToString((long)t.t2));
}
int RestoreArchived(const string key)
{
   string n=PFX+"ARCH_"+key; if(ObjectFind(0,n)<0 || StringLen(key)<2) return -1;
   string p[]; if(StringSplit(ObjectGetString(0,n,OBJPROP_TEXT),';',p)!=5) return -1;
   Tool t; t.id=(int)StringToInteger(StringSubstr(key,1)); t.is_long=(StringSubstr(key,0,1)=="L");
   t.entry=StringToDouble(p[0]); t.tp=StringToDouble(p[1]); t.sl=StringToDouble(p[2]);
   t.t1=(datetime)StringToInteger(p[3]); t.t2=(datetime)StringToInteger(p[4]);
   t.simStatus="UNLINKED"; t.simPnl=0; t.simReason=""; t.sentSL=t.sl; t.sentTP=t.tp; t.sentEntry=t.entry; t.simLots=0; t.slActive=true; t.tpActive=true;
   int k=ArraySize(tools); ArrayResize(tools,k+1); tools[k]=t; ObjectDelete(0,n); return k;
}
// Read the existing append-only file so indicator reloads never reuse a sequence.
void ReadLastSequence()
{
   int f=FileOpen(g_cmdFile,FILE_READ|FILE_TXT|FILE_ANSI|FILE_COMMON|FILE_SHARE_READ|FILE_SHARE_WRITE,0,CP_UTF8);
   if(f==INVALID_HANDLE) return;
   while(!FileIsEnding(f)) {
      string line=FileReadString(f); string p[]; int n=StringSplit(line,';',p);
      if(n>=3) { long v=StringToInteger(p[0]);
         if(v>g_cmdSeq) { g_cmdSeq=v; g_pending=v; g_pendingAction=p[1]; g_pendingId=(int)StringToInteger(StringSubstr(p[2],1)); }
      }
   }
   FileClose(f);
}
bool CanSend()
{
   if(!g_isReplay) return false;
   if(!g_ready || g_pending>0 || GetTickCount()-g_lastState>3000) { g_message="Pause replay and wait for chart sync"; Print("LongShortTool: ",g_message); return false; }
   return true;
}
void RemoveCommandStage(const string &tmp)
{
   if(FileIsExist(tmp,FILE_COMMON) && !FileDelete(tmp,FILE_COMMON))
      Print("LongShortTool: cannot remove command staging file ",GetLastError());
}
bool StageCommandFile(const string &line)
{
   string tmp=g_cmdFile+".tmp";
   if(FileIsExist(g_cmdFile,FILE_COMMON)) {
      ResetLastError();
      if(!FileCopy(g_cmdFile,FILE_COMMON,tmp,FILE_COMMON|FILE_REWRITE)) {
         int err=GetLastError(); RemoveCommandStage(tmp);
         Print("LongShortTool: cannot stage command file ",err); return false;
      }
   } else {
      int empty=FileOpen(tmp,FILE_WRITE|FILE_BIN|FILE_COMMON,0,CP_UTF8);
      if(empty==INVALID_HANDLE) {
         Print("LongShortTool: cannot create command staging file ",GetLastError()); return false;
      }
      FileClose(empty);
   }
   int f=FileOpen(tmp,FILE_READ|FILE_WRITE|FILE_BIN|FILE_ANSI|FILE_COMMON|FILE_SHARE_READ,0,CP_UTF8);
   if(f==INVALID_HANDLE) {
      int err=GetLastError(); RemoveCommandStage(tmp);
      Print("LongShortTool: cannot open command staging file ",err); return false;
   }
   FileSeek(f,0,SEEK_END);
   uint expected=(uint)StringLen(line),wrote=FileWriteString(f,line,StringLen(line));
   if(wrote!=expected) {
      FileFlush(f); FileClose(f); RemoveCommandStage(tmp);
      Print("LongShortTool: incomplete command staging write; original journal unchanged"); return false;
   }
   FileFlush(f); FileClose(f);
   ResetLastError();
   if(!FileMove(tmp,FILE_COMMON,g_cmdFile,FILE_COMMON|FILE_REWRITE)) {
      int err=GetLastError(); RemoveCommandStage(tmp);
      Print("LongShortTool: cannot commit command file ",err); return false;
   }
   return true;
}
bool ReplayAppendCmd(string act,const Tool &t,double lots)
{
   if(!CanSend()) return false;
   FolderCreate("MoneyPrinterReplay",FILE_COMMON);
   long seq=g_cmdSeq+1;
   double sendSL=t.sl,sendTP=t.tp;
   if(act=="MODIFY") {
      if(!t.slActive && MathAbs(t.sl-t.sentSL)<=_Point*0.5) sendSL=0;
      if(!t.tpActive && MathAbs(t.tp-t.sentTP)<=_Point*0.5) sendTP=0;
   }
   string line=IntegerToString(seq)+";"+act+";"+ToolKey(t)+";"+(t.is_long?"BUY":"SELL")+";"+DoubleToString(lots,8)+";"+DoubleToString(sendSL,_Digits)+";"+DoubleToString(sendTP,_Digits)+";"+g_stream+";"+IntegerToString(g_replaySeq)+";"+IntegerToString(g_cursor)+";"+g_token+";"+IntegerToString(g_stamp)+";"+DoubleToString(t.entry,_Digits)+"\r\n";
   if(!StageCommandFile(line)) return false;
   g_cmdSeq=seq; g_pending=seq; g_pendingId=t.id; g_pendingAction=act; g_message=""; DrawButtons(); return true;
}
void ReplayReadState()
{
   if(!g_isReplay || !FileIsExist(g_stateFile,FILE_COMMON)) return;
   int f=FileOpen(g_stateFile,FILE_READ|FILE_TXT|FILE_ANSI|FILE_COMMON|FILE_SHARE_READ|FILE_SHARE_WRITE,0,CP_UTF8);
   if(f==INVALID_HANDLE) return;
   bool seen[]; ArrayResize(seen,ArraySize(tools)); for(int z=0;z<ArraySize(seen);z++) seen[z]=false;
   bool gotStatus=false; long ack=0; string result="",msg="";
   while(!FileIsEnding(f))
   {
      string line=FileReadString(f); string p[]; StringTrimRight(line); int cnt=StringSplit(line,';',p);
      if(cnt>=7 && p[0]=="SESSION") {
         g_simActive=(StringToInteger(p[1])==1); g_simBalance=StringToDouble(p[2]); g_simEquity=StringToDouble(p[3]); g_simBid=StringToDouble(p[5]); g_simSpread=StringToDouble(p[6]);
      } else if(cnt>=6 && p[0]=="SPEC") {
         g_tickSize=StringToDouble(p[1]); g_tickValue=StringToDouble(p[2]); g_volumeMin=StringToDouble(p[3]); g_volumeMax=StringToDouble(p[4]); g_volumeStep=StringToDouble(p[5]);
      } else if(cnt>=11 && p[0]=="STATUS") {
         if(cnt<12 || p[11]!="3") { g_ready=false; g_message="Update and restart the local replay monitor"; DrawButtons(); continue; }
         if(g_message=="Update and restart the local replay monitor") g_message="";
         g_stream=p[1]; g_replaySeq=StringToInteger(p[2]); g_cursor=StringToInteger(p[3]); g_token=p[5]; g_ready=(StringToInteger(p[6])==1);
         ack=StringToInteger(p[7]); result=p[8]; msg=p[9]; g_stamp=StringToInteger(p[10]); gotStatus=true;
         if(ack>g_cmdSeq) g_cmdSeq=ack;
         if(g_pending>0 && ack>=g_pending) {
            int idx=FindTool(g_pendingId);
            if(result!="OK") {
               g_message=msg; Print("LongShortTool: ",msg); g_clearing=false;
               if(idx>=0 && g_pendingAction=="CREATE") tools[idx].simStatus="REJECTED";
            } else if(idx>=0 && g_pendingAction=="DELETE") { ArchiveTool(idx); RemoveLocal(idx); ArrayResize(seen,ArraySize(tools)); for(int z=0;z<ArraySize(seen);z++) seen[z]=false; }
            g_pending=0; g_pendingId=0; g_pendingAction="";
         }
      } else if(cnt>=10 && p[0]=="ORDER") {
         bool exists=false; for(int j=0;j<ArraySize(tools);j++) if(ToolKey(tools[j])==p[1]) { exists=true; break; }
         if(!exists && (p[4]=="OPEN" || p[4]=="PENDING")) {
            if(RestoreArchived(p[1])>=0) { int old=ArraySize(seen); ArrayResize(seen,ArraySize(tools)); for(int j=old;j<ArraySize(seen);j++) seen[j]=false; }
         }
         for(int i=0;i<ArraySize(tools);i++) {
            if(ToolKey(tools[i])!=p[1]) continue;
            seen[i]=true;
            tools[i].simStatus=p[4]; tools[i].simPnl=StringToDouble(p[8]); tools[i].simReason=p[9]; if(cnt>=11) tools[i].simLots=StringToDouble(p[10]);
            if(!g_dragging && !(g_pending>0 && g_pendingId==tools[i].id)) {
               double entry=StringToDouble(p[5]),sl=StringToDouble(p[6]),tp=StringToDouble(p[7]);
               if(entry>0) tools[i].entry=Norm(entry);
               tools[i].slActive=(sl>0); tools[i].tpActive=(tp>0);
               if(sl>0) tools[i].sl=Norm(sl);
               if(tp>0) tools[i].tp=Norm(tp);
               tools[i].sentSL=tools[i].sl; tools[i].sentTP=tools[i].tp; tools[i].sentEntry=tools[i].entry;
               ApplyTool(i);
            }
            break;
         }
      }
   }
   FileClose(f);
   if(gotStatus) {
      g_lastState=GetTickCount();
      for(int i=0;i<ArraySize(tools);i++) {
         if(!seen[i] && !(g_pending>0 && g_pendingId==tools[i].id) && (tools[i].simStatus=="OPEN" || tools[i].simStatus=="PENDING")) {
            tools[i].simStatus="REWOUND / UNLINKED"; ApplyTool(i);
         } else if(!seen[i] && tools[i].simStatus=="REJECTED") ApplyTool(i);
      }
      DrawButtons(); ChartRedraw(0);
   }
}
bool SyncTool(int i,bool commit)
{
   if(i<0 || i>=ArraySize(tools)) return false;
   string b=Base(tools[i]),tpn=b+"TP",sln=b+"SL";
   if(ObjectFind(0,tpn)<0 || ObjectFind(0,sln)<0) return false;
   double eps=_Point*0.5;
   double tp0=ObjectGetDouble(0,tpn,OBJPROP_PRICE,0),tp1=ObjectGetDouble(0,tpn,OBJPROP_PRICE,1);
   double sl0=ObjectGetDouble(0,sln,OBJPROP_PRICE,0),sl1=ObjectGetDouble(0,sln,OBJPROP_PRICE,1);
   datetime tt0=(datetime)ObjectGetInteger(0,tpn,OBJPROP_TIME,0),tt1=(datetime)ObjectGetInteger(0,tpn,OBJPROP_TIME,1);
   datetime st0=(datetime)ObjectGetInteger(0,sln,OBJPROP_TIME,0),st1=(datetime)ObjectGetInteger(0,sln,OBJPROP_TIME,1);
   double ent=tools[i].entry,tgt=tools[i].tp,stp=tools[i].sl; datetime left=tools[i].t1,right=tools[i].t2;
   bool te=MathAbs(tp0-ent)>eps,tx=MathAbs(tp1-tgt)>eps,se=MathAbs(sl0-ent)>eps,sx=MathAbs(sl1-stp)>eps;
   if(te && tx) { double shift=tp0-ent; ent=tp0; tgt=tp1; stp+=shift; }
   else if(se && sx) { double shift=sl0-ent; ent=sl0; stp=sl1; tgt+=shift; }
   else { if(te) ent=tp0; else if(se) ent=sl0; if(tx) tgt=tp1; if(sx) stp=sl1; }
   if(tt0!=left || tt1!=right) { left=tt0; right=tt1; }
   else if(st0!=left || st1!=right) { left=st0; right=st1; }
   if(commit) { ent=Norm(ent); tgt=Norm(tgt); stp=Norm(stp); }
   bool changed=MathAbs(ent-tools[i].entry)>_Point*0.01 || MathAbs(tgt-tools[i].tp)>_Point*0.01 || MathAbs(stp-tools[i].sl)>_Point*0.01 || left!=tools[i].t1 || right!=tools[i].t2;
   tools[i].entry=ent; tools[i].tp=tgt; tools[i].sl=stp; tools[i].t1=left; tools[i].t2=right;
   if(commit && g_isReplay && tools[i].simStatus=="OPEN") tools[i].entry=tools[i].sentEntry;
   if(changed || commit) ApplyTool(i);
   if(commit && g_isReplay && (tools[i].simStatus=="OPEN" || tools[i].simStatus=="PENDING") && (MathAbs(stp-tools[i].sentSL)>eps || MathAbs(tgt-tools[i].sentTP)>eps || (tools[i].simStatus=="PENDING" && MathAbs(ent-tools[i].sentEntry)>eps))) {
      if(!ReplayAppendCmd("MODIFY",tools[i],0)) { tools[i].entry=tools[i].sentEntry; tools[i].sl=tools[i].sentSL; tools[i].tp=tools[i].sentTP; ApplyTool(i); }
   }
   return changed;
}
void SyncAll(bool commit)
{
   bool any=false; for(int i=0;i<ArraySize(tools);i++) if(SyncTool(i,commit)) any=true;
   if(any) ChartRedraw(0);
}
void RemoveTool(int idx)
{
   if(idx<0 || idx>=ArraySize(tools)) return;
   if(g_isReplay && g_pending>0) { Print("LongShortTool: wait for the pending command"); ApplyTool(idx); return; }
   if(g_isReplay && (tools[idx].simStatus=="OPEN" || tools[idx].simStatus=="PENDING")) {
      if(!ReplayAppendCmd("DELETE",tools[idx],0)) ApplyTool(idx); // restore deleted rectangle on refusal
      else ApplyTool(idx); // keep drawing until confirmed
   } else RemoveLocal(idx);
}
void ClearStep()
{
   if(!g_clearing || g_pending>0) return;
   if(ArraySize(tools)==0) { g_clearing=false; return; }
   int before=ArraySize(tools); RemoveTool(before-1);
   if(g_pending==0 && ArraySize(tools)==before) g_clearing=false;
}
void ClearTools()
{
   if(!g_isReplay) { while(ArraySize(tools)>0) RemoveLocal(ArraySize(tools)-1); ObjectsDeleteAll(0,PFX); return; }
   if(g_pending>0) { Print("LongShortTool: wait for the pending command"); return; }
   g_clearing=true; ClearStep();
}
void CreateTool(bool is_long,datetime at_time,double at_price)
{
   if(g_isReplay && !CanSend()) return;
   double hi=ChartGetDouble(0,CHART_PRICE_MAX),lo=ChartGetDouble(0,CHART_PRICE_MIN);
   double sld=MathMax((hi-lo)*DefaultStopPct/100.0,_Point*10),tpd=sld*MathMax(0.1,DefaultRR);
   Tool t; t.id=next_id++; t.is_long=is_long;
   string idkey="MP_LST_ID_"+IntegerToString(ChartID()); GlobalVariableSet(idkey,(double)next_id);
   // The middle line is the requested entry, not an automatic market fill.
   double entry=at_price;
   t.entry=Norm(entry); t.sl=Norm(is_long?entry-sld:entry+sld); t.tp=Norm(is_long?entry+tpd:entry-tpd);
   t.t1=at_time; t.t2=at_time+(datetime)((long)PeriodSeconds()*MathMax(2,DefaultWidthBars));
   t.simStatus=g_isReplay?"SUBMITTING":""; t.simPnl=0; t.simReason=""; t.sentSL=t.sl; t.sentTP=t.tp; t.sentEntry=t.entry; t.simLots=0; t.slActive=true; t.tpActive=true;
   for(int i=0;i<ArraySize(tools);i++) { string ob=Base(tools[i]); ObjectSetInteger(0,ob+"TP",OBJPROP_SELECTED,false); ObjectSetInteger(0,ob+"SL",OBJPROP_SELECTED,false); }
   int k=ArraySize(tools); ArrayResize(tools,k+1); tools[k]=t; BuildObjects(t);
   string b=Base(t); ObjectSetInteger(0,b+"TP",OBJPROP_SELECTED,true); ObjectSetInteger(0,b+"SL",OBJPROP_SELECTED,true); ApplyTool(k);
   if(g_isReplay && !ReplayAppendCmd("CREATE",t,CalcLots(MathAbs(t.entry-t.sl)))) { tools[k].simStatus="REJECTED"; ApplyTool(k); }
   ChartRedraw(0);
}
void LoadTools()
{
   ArrayResize(tools,0); next_id=1;
   for(int i=ObjectsTotal(0,0,OBJ_RECTANGLE)-1;i>=0;i--) {
      string n=ObjectName(0,i,0,OBJ_RECTANGLE); bool il=false; int tid=0; string part="";
      if(!ParseName(n,il,tid,part) || part!="TP") continue;
      string b=PFX+(il?"L":"S")+IntegerToString(tid)+"_";
      if(ObjectFind(0,b+"SL")<0) { ObjectDelete(0,n); continue; }
      Tool t; t.id=tid; t.is_long=il; t.entry=ObjectGetDouble(0,n,OBJPROP_PRICE,0); t.tp=ObjectGetDouble(0,n,OBJPROP_PRICE,1);
      t.sl=ObjectGetDouble(0,b+"SL",OBJPROP_PRICE,1); t.t1=(datetime)ObjectGetInteger(0,n,OBJPROP_TIME,0); t.t2=(datetime)ObjectGetInteger(0,n,OBJPROP_TIME,1);
      t.simStatus=g_isReplay?"UNLINKED":""; t.simPnl=0; t.simReason=""; t.sentSL=t.sl; t.sentTP=t.tp; t.sentEntry=t.entry; t.simLots=0; t.slActive=true; t.tpActive=true;
      int k=ArraySize(tools); ArrayResize(tools,k+1); tools[k]=t; if(tid>=next_id) next_id=tid+1; ApplyTool(k);
   }
   string key="MP_LST_ID_"+IntegerToString(ChartID());
   if(GlobalVariableCheck(key)) next_id=(int)MathMax(next_id,GlobalVariableGet(key));
   GlobalVariableSet(key,(double)next_id);
}
int OnInit()
{
   g_isReplay=(StringFind(_Symbol,"RPL_")==0 && (bool)SymbolInfoInteger(_Symbol,SYMBOL_CUSTOM));
   g_cmdFile="MoneyPrinterReplay\\lst3_cmd_"+IntegerToString(ChartID())+".csv"; g_stateFile="MoneyPrinterReplay\\lst_state_"+IntegerToString(ChartID())+".txt";
   prev_mouse_evt=(bool)ChartGetInteger(0,CHART_EVENT_MOUSE_MOVE); ChartSetInteger(0,CHART_EVENT_MOUSE_MOVE,true); ChartSetInteger(0,CHART_EVENT_OBJECT_DELETE,true);
   armed=0; DrawButtons(); LoadTools();
   if(g_isReplay) { ReadLastSequence(); EventSetMillisecondTimer(500); ReplayReadState(); }
   ChartRedraw(0); Print("LongShortTool ready",g_isReplay?" (local RPL simulation; pause replay to trade)":""); return INIT_SUCCEEDED;
}
void OnTimer() { ReplayReadState(); if(g_isReplay) ClearStep(); }
void OnDeinit(const int reason)
{
   // Explicit indicator removal is a durable neutral-close request. Do not send
   // this on timeframe/input changes, recompile, terminal shutdown or reattach.
   if(reason==REASON_REMOVE && g_isReplay && (g_simActive || g_pendingAction=="CREATE" || g_token!="NONE")) {
      FolderCreate("MoneyPrinterReplay",FILE_COMMON);
      long seq=g_cmdSeq+1;
      string line=IntegerToString(seq)+";REMOVE;L0;BUY;0;0;0;"+g_stream+";"+IntegerToString(g_replaySeq)+";"+IntegerToString(g_cursor)+";"+g_token+";"+IntegerToString(g_stamp)+";0\r\n";
      if(!StageCommandFile(line)) Print("LongShortTool: indicator removal could not be recorded; check simulated open trades in the journal.");
   }
   if(g_isReplay) EventKillTimer(); ChartSetInteger(0,CHART_EVENT_MOUSE_MOVE,prev_mouse_evt);
   ObjectDelete(0,BTN_LONG); ObjectDelete(0,BTN_SHORT); ObjectDelete(0,BTN_CLEAR); ObjectDelete(0,LBL_RPL);
   // Preserve replay drawings; the durable REMOVE command closes linked trades.
   if(reason==REASON_REMOVE && !g_isReplay) ObjectsDeleteAll(0,PFX);
   ChartRedraw(0);
}
int OnCalculate(const int rates_total,const int prev_calculated,const datetime &time[],const double &open[],const double &high[],const double &low[],const double &close[],const long &tick_volume[],const long &volume[],const int &spread[]) { return rates_total; }
void OnChartEvent(const int id,const long &lparam,const double &dparam,const string &sparam)
{
   if(id==CHARTEVENT_MOUSE_MOVE) {
      bool down=(((int)StringToInteger(sparam))&1)!=0,was=g_dragging; g_dragging=down;
      if(down) SyncAll(false); else if(was) SyncAll(true);
      return;
   }
   if(id==CHARTEVENT_OBJECT_CLICK) {
      if(sparam==BTN_LONG) SetArmed(armed==1?0:1); else if(sparam==BTN_SHORT) SetArmed(armed==2?0:2); else if(sparam==BTN_CLEAR) { ClearTools(); SetArmed(0); }
      return;
   }
   if(id==CHARTEVENT_CLICK) {
      if(armed==0 || GetTickCount()-armed_tick<300) return;
      int sub=0; datetime tm=0; double px=0; if(!ChartXYToTimePrice(0,(int)lparam,(int)dparam,sub,tm,px) || sub!=0) return;
      CreateTool(armed==1,tm,px); SetArmed(0); return;
   }
   bool il=false; int tid=0; string part=""; if(!ParseName(sparam,il,tid,part)) return;
   int idx=FindTool(tid); if(idx<0) return;
   if(id==CHARTEVENT_OBJECT_DELETE) { if(part=="TP" || part=="SL") { RemoveTool(idx); ChartRedraw(0); } return; }
   if(id==CHARTEVENT_OBJECT_DRAG || id==CHARTEVENT_OBJECT_CHANGE) { SyncTool(idx,!g_dragging); ChartRedraw(0); }
}
