// Discovery heartbeat only. It does not publish orders or connect to a broker.
// Replay bars are not yet exported for execution; do not use this as an engine.
string replayDiscoveryFile="";
uint replayDiscoveryLast=0;
string replayStreamName="";
long replayStreamSeq=0;
bool replayStreamOk=true;
bool ReplayStreamAppend(const string kind,const MqlRates &bars[],const int count,const datetime target=0)
{
   if(!replayStreamOk || replayStreamName=="") return false;
   string file="MoneyPrinterReplay\\"+replayStreamName+".csv";
   ResetLastError();
   int f=FileOpen(file,FILE_READ|FILE_WRITE|FILE_CSV|FILE_ANSI|FILE_COMMON|FILE_SHARE_READ,';');
   if(f==INVALID_HANDLE) { replayStreamOk=false; Print("Replay bar journal unavailable: ",GetLastError()); return false; }
   FileSeek(f,0,SEEK_END); int digits=(int)SymbolInfoInteger(dest,SYMBOL_DIGITS);
   if(kind=="R")
   {
      replayStreamSeq++;
      if(FileWrite(f,IntegerToString(replayStreamSeq),kind,IntegerToString((long)target),"0","0","0","0")==0) replayStreamOk=false;
   }
   else for(int i=0;i<count && replayStreamOk;i++)
   {
      replayStreamSeq++;
      if(FileWrite(f,IntegerToString(replayStreamSeq),"B",IntegerToString((long)bars[i].time),
         DoubleToString(bars[i].open,digits),DoubleToString(bars[i].high,digits),
         DoubleToString(bars[i].low,digits),DoubleToString(bars[i].close,digits))==0) replayStreamOk=false;
   }
   FileFlush(f); FileClose(f);
   if(!replayStreamOk) Print("Replay event journal failed; stop simulation and restart replay.");
   return replayStreamOk;
}

uint ReplayDiscoveryHash(const string value)
{
   uint h=2166136261;
   for(int i=0;i<StringLen(value);i++) h=(h^(uint)StringGetCharacter(value,i))*16777619;
   return h;
}
string ReplayDiscoveryQuote(const string value)
{
   string out="\"";
   for(int i=0;i<StringLen(value);i++)
   {
      ushort c=StringGetCharacter(value,i);
      if(c=='\\' || c=='\"') out+="\\"+ShortToString(c);
      else if(c>=32) out+=ShortToString(c);
   }
   return out+"\"";
}
void ReplayDiscoveryInit()
{
   FolderCreate("MoneyPrinterReplay",FILE_COMMON);
   uint scope=ReplayDiscoveryHash(TerminalInfoString(TERMINAL_DATA_PATH));
   replayDiscoveryFile="MoneyPrinterReplay\\replay_"+IntegerToString((long)scope)+"_"+IntegerToString(ChartID())+".json";
   replayDiscoveryLast=0;
   replayStreamName="stream_"+IntegerToString((long)scope)+"_"+IntegerToString(ChartID())+"_"+IntegerToString((long)TimeLocal())+"_"+IntegerToString((long)GetTickCount());
   replayStreamSeq=0; replayStreamOk=true;
}
void ReplayDiscoveryPublish(const bool force=false)
{
   if(replayDiscoveryFile=="") return;
   uint now=GetTickCount(); if(!force && now-replayDiscoveryLast<1000) return;
   replayDiscoveryLast=now;
   MqlRates r[]; ArraySetAsSeries(r,false);
   int n=CopyRates(dest,PERIOD_M1,cursor,1,r);
   if(n!=1 || r[0].time!=cursor || r[0].close<=0) return;
   double tick=SymbolInfoDouble(src,SYMBOL_TRADE_TICK_SIZE);
   double value=SymbolInfoDouble(src,SYMBOL_TRADE_TICK_VALUE);
   double minimum=SymbolInfoDouble(src,SYMBOL_VOLUME_MIN);
   double maximum=SymbolInfoDouble(src,SYMBOL_VOLUME_MAX);
   double step=SymbolInfoDouble(src,SYMBOL_VOLUME_STEP);
   string json="{\"version\":1,\"type\":\"replay-discovery\",\"chartId\":"+ReplayDiscoveryQuote(IntegerToString(ChartID()))+
      ",\"source\":"+ReplayDiscoveryQuote(src)+",\"replaySymbol\":"+ReplayDiscoveryQuote(dest)+
      ",\"stream\":"+ReplayDiscoveryQuote(replayStreamName)+",\"sequence\":"+IntegerToString(replayStreamSeq)+",\"streamOk\":"+(replayStreamOk?"true":"false")+",\"cursor\":"+IntegerToString((long)cursor)+",\"bid\":"+DoubleToString(r[0].close,(int)SymbolInfoInteger(dest,SYMBOL_DIGITS))+
      ",\"playing\":"+(playing?"true":"false")+",\"snrEnabled\":"+(snrEnabled?"true":"false")+
      ",\"tickSize\":"+DoubleToString(tick,10)+",\"tickValue\":"+DoubleToString(value,10)+
      ",\"volumeMin\":"+DoubleToString(minimum,8)+",\"volumeMax\":"+DoubleToString(maximum,8)+",\"volumeStep\":"+DoubleToString(step,8)+
      ",\"accountCurrency\":"+ReplayDiscoveryQuote(AccountInfoString(ACCOUNT_CURRENCY))+"}";
   string tmp=replayDiscoveryFile+".tmp";
   int f=FileOpen(tmp,FILE_WRITE|FILE_TXT|FILE_ANSI|FILE_COMMON|FILE_SHARE_READ,0,CP_UTF8);
   if(f==INVALID_HANDLE) { Print("Replay discovery open failed: ",GetLastError()); return; }
   FileWriteString(f,json); FileFlush(f); FileClose(f);
   if(!FileMove(tmp,FILE_COMMON,replayDiscoveryFile,FILE_COMMON|FILE_REWRITE)) Print("Replay discovery replace failed: ",GetLastError());
}
void ReplayDiscoveryShutdown()
{
   if(replayDiscoveryFile!="") FileDelete(replayDiscoveryFile,FILE_COMMON);
}
