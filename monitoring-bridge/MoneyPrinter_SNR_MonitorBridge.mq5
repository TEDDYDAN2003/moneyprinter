//+------------------------------------------------------------------+
//| MoneyPrinter_SNR_Signals.mq5                                      |
//| Signal-only study EA. No order, position or trade functions.     |
//| Mechanical approximation of the MoneyPrinter / MR.R SNR lessons. |
//+------------------------------------------------------------------+
#property strict
#property version "1.32"
#property description "SNR v1.32 with local Monitoring, touched levels and key alerts. No trades."

input group "Mechanical structure (all closes, no future bars)"
input int    SwingLeft             = 2;     // older candles either side of swing
input int    SwingRight            = 2;     // newer closed candles to confirm swing
input int    ParentHistory         = 220;   // weekly and daily candles to examine
input int    ZoneHistory           = 180;   // H4 closed candles to examine
input int    MaxH1History          = 1600;  // H1 bars for latest H4 confirmation
input int    H4OCLLookback         = 128;   // deprecated; retained for saved-input compatibility; not used for storyline breaks
input double ParentWickToleranceTicks = 1.0; // tick tolerance at the candle body/wick boundary
input bool   RecentDailyStructure = true; // experimental: suppress superseded nearer old D1 structures
input group "Zone and invalidation"
input double ZoneATRMultiplier     = 0.12;  // symmetric H4 zone half-width as ATR fraction
input int    ATRPeriod             = 14;
input double MinZoneTicks          = 2.0;   // minimum half-width in symbol tick sizes
input double StopATRBuffer         = 0.10;  // buffer beyond rejected H4 candle / zone
input double MinimumRewardRisk     = 1.0;   // suppress plans with smaller nearest-level R:R
input double PipSizeOverride       = 0.0;   // price units per pip; 0 = generic digit rule
input int    MaxQuoteAgeSeconds    = 120;   // stale ticks suppress signal plans
input group "RayTools confluence"
input bool   ReadUserRays          = true;  // RT_RAY_ only; read-only and optional
input double RayDistanceATR        = 0.25;  // current ray price near planned zone
input bool   RequireRayConfluence  = false; // confluence is discretionary, default optional
input bool   ValidateRaysOnH4      = false; // false = H1 closes; true = H4 closes
input bool   RefineEntryOnH1       = true;  // use a nearby H1 close pivot within H4 zone
input group "Automatic trend-line candidates"
input bool   AutoTrendlines       = true;  // independent of manual RayTools
input bool   TrendlinesForAreas   = true;  // also show for daily-bias H4 area while waiting
input int    TrendLookbackBars    = 1000;  // bars per timeframe, subject to available history
input double TrendConfluenceATR   = 0.35;  // max line-to-key distance now, fraction of H4 ATR
input double TrendBreakTicks      = 1.0;   // tolerance for close crossing the line, symbol ticks
input double BrokerUTCOffsetHours = 999.0; // 999 = auto; otherwise broker UTC offset, e.g. 2 or 3
input int    TrendMinContacts     = 3;     // includes two anchors; independent pivot contacts
input int    TrendOriginLookback  = 20;    // earlier candles used to assess the first anchor
input double TrendOriginMoveATR   = 0.75;  // minimum departure from origin before second anchor, H4 ATR
input bool   MarkTrendOrigins     = true;  // marker at actual anchor (may be off-screen)
input int    KeyLevelLookback     = 400;   // candles, capped by available H1/H4 history
input double KeyTouchATR          = 0.04;  // reaction/contact tolerance, fraction of H4 ATR
input int    KeyFreshRetests      = 2;     // maximum touches since most recent break/flip
input int    ExtraLevelReactions  = 2;     // extra displayed candidate minimum previous reactions
input double ExtraLevelGapATR     = 0.06;  // minimum separation from other displayed levels
input double ExtraMaxScoreGap     = 100.0; // max score gap from H4-first reference
input color  TrendH1Color         = C'20,110,185';
input color  TrendH4Color         = C'120,70,165';
input color  TrendDailyColor      = C'185,115,25';
input group "Display and alerts"
input bool   PopupAlerts           = true;  // MT5 desktop alerts
input bool   PushAlerts            = true;  // requires MT5 notifications enabled
input bool   AlertLiveTouches      = true;  // candidate/plan touch or cross, all market hours
input bool   AlertLiveRejections   = true;  // candidate/plan intrabar movement away
input double LiveRejectionATR      = 0.05;  // fraction of completed H4 ATR, no candle close
input int    LiveRejectionMaxMinutes = 0;  // 0=no time expiry while the watched level remains valid
input bool   AlertH1CloseCrosses   = true;  // completed H1 crossing, not higher-TF confirmation
input bool   AlertTrendConfluence  = true;
input bool   AlertManualRays       = true;  // RT_RAY_ in session, near a displayed key level
input double AlertTouchTicks       = 2.0;   // touch band in symbol trade ticks
input double ManualDailySupport    = 0.0;  // optional user price; 0 = experimental auto
input datetime ManualSupportOrigin = 0;    // broker-time source candle; 0 = midnight placeholder
input bool   ShowObstacleEntries   = false; // initial state; toggle counter-daily ideas in header
input int    TimerSeconds          = 2;
input color  TouchedLevelColor     = C'205,0,120'; // touched key line and label
input color  SupportColor          = C'20,125,85';  // H4 buy area
input color  ResistanceColor       = C'190,55,60'; // H4 sell area
input color  WeeklyLevelColor      = C'105,65,180'; // W1 support and resistance
input color  DailyLevelColor       = C'180,105,10'; // D1 support and resistance
input bool   LevelsFromOrigin      = true;          // horizontal rays from source candles
input bool   ShowChartLevelLabels  = true;          // initial state; toggle on chart
input bool   ShowTrendlinePriceLabels = false;      // chart TL NOW text only; lines/alerts unchanged
input bool   ShowDailyStoryLabel = true;            // bottom-centre D1 storyline badge
input int    DailyStoryOffsetX = 0;                 // move badge from chart centre, pixels
input int    DailyStoryOffsetY = 0;                 // from bottom position; positive moves down
input int    LabelLeftPadding      = 10;            // far-left level labels
input int    LabelTopReserve       = 55;            // leave room for other tools/buttons
input int    LabelRowHeight        = 17;            // minimum spacing between labels
input int    LabelGuideStart       = 230;           // pixels from left; guides end a little farther right
input color  PanelTextColor        = clrWhite;
input color  PanelBackground       = C'25,32,44'; // dashboard background on light charts
input bool   DashboardStartExpanded = false; // show only compact controls at startup
input int    PanelWidth            = 620;
input int    PanelRight            = 16;
input int    PanelTop              = 20;
input int    WarnWeeklyAgeDays     = 180; // review warning only; does not expire a storyline
input int    WarnDailyAgeDays      = 21;
input group "Local MoneyPrinter monitoring (read-only)"
input bool   PublishLocalMonitoring = true; // writes only to MT5 Common Files
input double MonitoringClusterATR = 0.25;  // adjacent candidate gap, H4 ATR fraction
input double MonitoringEntrySpreadMultiplier = 1.0; // additional entry distance, multiples of spread
input int    MonitoringEntryTicks = 1; // entry buffer in trade ticks
input double MonitoringStopSpreadMultiplier = 1.0; // protective-point buffer, multiples of spread
input int    MonitoringStopTicks = 2; // protective-point buffer in trade ticks
input double MonitoringStopATR = 0.05;     // advisory minimum stop distance, H4 ATR fraction
input int    MonitoringPotentialTTLSeconds = 1800; // expire potential, 0 disables expiry
input int    MonitoringMaxQuoteAgeSeconds = 15; // wall-clock time since chart received a tick
input int    MonitoringPublishMs = 1000;   // price heartbeat; state changes write immediately

#define MP "MP_SNR_EA_"
#define RAY "RT_RAY_"

struct Zone { bool valid; int direction; double price; datetime formed; int index; };
struct Story { int direction; datetime confirmed; double support; double resistance; bool enough; int changes; bool review; bool reviewData; bool intradayReviewBreak; double basis; datetime rejectionStart; datetime breakClose; string breakType; datetime basisFormed; datetime basisFlipped; datetime supportReject; datetime supportFlipped; datetime resistanceReject; datetime resistanceFlipped; bool supportBasis; bool resistanceBasis; datetime supportOrigin; datetime resistanceOrigin; string supportKind; string resistanceKind; string basisKind; };
struct FlipLevel { double price; int direction; bool flipped; datetime formed; datetime flippedAt; datetime lastReject; datetime origin; string kind; };
struct Setup { bool valid; int direction; datetime signalClose; datetime expires; double entry; double stop; double target; double rr; datetime entryOrigin; datetime stopOrigin; datetime targetOrigin; string stopSource; string category; string reason; bool ray; };
// Candidate caches contain only levels established by the last parent snapshot.
FlipLevel dailyStoryLevels[], weeklyStoryLevels[];
Story weekState, dayState;
Zone nearSupport, nearResistance;
Setup setup;
double currentATR=0, halfWidth=0, tickSize=0;
string diagnostic="Starting", rayText="not checked", lastAlertKey="";
int lastRayCount=0;
datetime lastH4=0, lastDay=0, lastWeek=0, lastAsiaSnapshot=0;
datetime asiaSnapshot=0, asiaReferenceTime=0; double asiaReferencePrice=0;
MqlRates cachedH4[], cachedH1[], cachedD1[];
bool historyReady=false;
bool g_panelExpanded=false, g_showLabels=false, g_showAutoTL=false, g_showObstacles=false;
datetime lastH1=0;
struct TrendCandidate { bool valid; datetime t0; datetime t1; double p0; double p1; double projected; double reference; int contacts; int breaks; datetime crossing; double score; };
struct KeyCandidate { bool valid; double price; datetime formed; datetime origin; string kind; string tf; int reactions; int retests; double score; };
KeyCandidate buyLevels[3], sellLevels[3];
TrendCandidate buyTrends[3], sellTrends[3]; // H1, H4, D1
bool candidateCacheValid=false;
KeyCandidate confirmedCache[3]; datetime confirmedCacheTime=0;
int confirmedCacheSide=0; double confirmedCacheZone=0;
datetime candidateBar=0, candidateSignal=0, candidateSessionEnd=0;
double candidateSupport=0,candidateResistance=0; int candidateSide=0;
// Session geometry helpers are defined below; manual-ray confluence also uses them.
bool SessionWindow(datetime &start,datetime &end,string &status);
bool SessionBandMatch(const datetime t0,const double p0,const double slope,const double reference,const double tolerance,const datetime start,const datetime end);


// Display filter only: all decisions use the EA's current mechanical daily state.
// Unknown daily state does not guess a counter-daily side; plans remain suppressed
// by the pre-existing strategy rule, while unconfirmed level context is visible.
bool SideVisible(const int dir)
{
   return g_showObstacles || dayState.direction==0 || dayState.review || dir==dayState.direction;
}
bool VisiblePlan()
{
   return historyReady && setup.valid && SideVisible(setup.direction);
}
string Direction(const int d) { return d>0 ? "BULLISH" : (d<0 ? "BEARISH" : "UNKNOWN"); }
string StoryDirection(const Story &s) { return Direction(s.direction)+(s.review?(s.reviewData?" / REVIEW DATA":" / REVIEW"):(s.intradayReviewBreak?" / H4 REVIEW BREAK":"")); }
string P(const double n) { return DoubleToString(n,_Digits); }
double RoundPrice(const double p) { return NormalizeDouble(MathRound(p/tickSize)*tickSize,_Digits); }
double PipSize() { return PipSizeOverride>0 ? PipSizeOverride : ((_Digits==3 || _Digits==5) ? 10.0*_Point : _Point); }
bool GoodData(const MqlRates &a[], const int need) { return ArraySize(a)>=need; }

// Rates are in ascending time order, including the current, unfinished bar.
bool LoadRates(const ENUM_TIMEFRAMES tf,const int count,MqlRates &rates[])
{
   ArraySetAsSeries(rates,false);
   int got=CopyRates(_Symbol,tf,0,count,rates);
   return got>0;
}
// A close-based peak/trough is valid only after SwingRight later closes.
bool IsClosePivot(const MqlRates &a[],const int k,const int lastClosed,const int dir)
{
   if(k<SwingLeft || k+SwingRight>lastClosed) return false;
   for(int j=1;j<=SwingLeft;j++)
      if(dir>0 ? a[k].close>=a[k-j].close : a[k].close<=a[k-j].close) return false;
   for(int j=1;j<=SwingRight;j++)
      if(dir>0 ? a[k].close>=a[k+j].close : a[k].close<=a[k+j].close) return false;
   return true; // dir +1 = support trough; dir -1 = resistance peak
}
// Conservative parent A/V approximation: the close pivot itself must be a
// bullish-to-bearish turn (A) or bearish-to-bullish turn (V).
bool IsDailyTurn(const MqlRates &a[],const int k,const int lastClosed,const int dir)
{
   if(k+1>lastClosed || !IsClosePivot(a,k,lastClosed,dir)) return false;
   if(dir<0) return a[k].close>a[k].open && a[k+1].close<a[k+1].open;
   return a[k].close<a[k].open && a[k+1].close>a[k+1].open;
}
// Structural pivots use highs/lows, confirmed before the breakout candle opens.
bool IsStructurePivot(const MqlRates &a[],const int k,const int lastClosed,const int dir)
{
   if(k<SwingLeft || k+SwingRight>lastClosed) return false;
   for(int j=1;j<=SwingLeft;j++)
      if(dir>0 ? a[k].high<=a[k-j].high : a[k].low>=a[k-j].low) return false;
   for(int j=1;j<=SwingRight;j++)
      if(dir>0 ? a[k].high<=a[k+j].high : a[k].low>=a[k+j].low) return false;
   return true; // dir +1 = swing high; -1 = swing low
}
// First fully completed structural close-cross of an already confirmed swing.
bool StorySwingBreak(const MqlRates &lower[],const datetime begin,const datetime end,const int sec,const int dir,datetime &breakClose)
{
   int total=ArraySize(lower);
   for(int i=1;i<total-1;i++)
   {
      if(lower[i].time<begin || lower[i].time+sec>end) continue;
      int pivot=-1;
      for(int k=i-SwingRight-1;k>=SwingLeft;k--)
         if(IsStructurePivot(lower,k,i-1,dir)) { pivot=k; break; }
      if(pivot<0) continue;
      double l=dir>0?lower[pivot].high:lower[pivot].low;
      if((dir>0 && lower[i-1].close<=l && lower[i].close>l) ||
         (dir<0 && lower[i-1].close>=l && lower[i].close<l))
      { breakClose=lower[i].time+sec; return true; }
   }
   return false;
}
// Latest completed close-cross of a confirmed swing. Require contiguous H4
// bars from the pivot's left context through the break's next bar; a gap in
// the structural evidence is not silently treated as a valid intraday break.
bool StoryLatestSwingBreak(const MqlRates &lower[],const datetime begin,const datetime end,const int sec,const int dir,datetime &breakClose)
{
   breakClose=0; int total=ArraySize(lower);
   for(int i=1;i<total-1;i++)
   {
      if(lower[i].time<begin || lower[i].time+sec>end) continue;
      int pivot=-1;
      for(int k=i-SwingRight-1;k>=SwingLeft;k--)
         if(IsStructurePivot(lower,k,i-1,dir)) { pivot=k; break; }
      if(pivot<0) continue;
      bool continuous=true;
      for(int j=pivot-SwingLeft+1;j<=i+1;j++)
         if(lower[j].time!=lower[j-1].time+sec) { continuous=false; break; }
      if(!continuous) continue;
      double level=dir>0?lower[pivot].high:lower[pivot].low;
      if((dir>0 && lower[i-1].close<=level && lower[i].close>level) ||
         (dir<0 && lower[i-1].close>=level && lower[i].close<level))
         breakClose=lower[i].time+sec;
   }
   return breakClose>0;
}
// Require a complete aligned 24h run of closed H4 bars for daily evidence.
// Session gaps fail conservatively; they are not invented or silently filled.
bool CompleteDailyH4(const MqlRates &h4[],const datetime begin,const datetime end)
{
   int sec=PeriodSeconds(PERIOD_H4), index=0, total=ArraySize(h4);
   for(datetime t=begin;t+sec<=end;t+=sec)
   {
      while(index<total && h4[index].time<t) index++;
      if(index>=total-1 || h4[index].time!=t) return false;
   }
   return true;
}
// Resolve only an existing non-data daily REVIEW. The latest completed swing
// break in this broker-day interval determines the current bias. Applying
// this chronologically gives the same answer on rebuild, restart and rewind.
// No unfinished H4 bar, OCL, incomplete/gapped interval or future bar counts.
bool ApplyDailyReviewBreak(Story &st,const MqlRates &h4[],const datetime begin,const datetime through)
{
   if(!st.review || st.reviewData) return false;
   int total=ArraySize(h4), sec=PeriodSeconds(PERIOD_H4);
   if(total<2 || sec<=0 || through<begin+sec || h4[0].time>begin) return false;
   datetime cap=(datetime)MathMin((double)through,(double)h4[total-1].time);
   cap=(datetime)(begin+((long)(cap-begin)/sec)*sec);
   if(cap<begin+sec || !CompleteDailyH4(h4,begin,cap)) return false;
   datetime up=0,down=0;
   bool bull=StoryLatestSwingBreak(h4,begin,cap,sec,1,up);
   bool bear=StoryLatestSwingBreak(h4,begin,cap,sec,-1,down);
   if(!bull && !bear) return false;
   if(bull && bear && up==down) return false; // incompatible simultaneous evidence
   bool chooseBull=bull && (!bear || up>down);
   st.direction=chooseBull?1:-1; st.confirmed=chooseBull?up:down;
   st.review=false; st.reviewData=false; st.intradayReviewBreak=true; st.changes++;
   // This is NOT a completed D1 rejection. Do not attach an old opposite
   // parent level as the basis, or claim the daily candle has closed.
   st.basis=0; st.basisKind=""; st.basisFormed=0; st.basisFlipped=0;
   st.rejectionStart=0; st.breakClose=st.confirmed; st.breakType="SWING";
   return true;
}
// D1 supersession approximation: locate the latest formed, already rejected,
// still-flipped structure for each side. Older prices in the direction of the
// market (above a support or below a resistance) are intermediate context,
// not promoted over that anchor. Older deeper levels remain eligible. Records
// are retained and may become eligible again after a polarity change. This is
// a conservative mechanical model, not a universal definition of structure.
int LatestDailyAnchor(const FlipLevel &levels[],const int dir,const datetime asof,const double reference,const bool useReference)
{
   int best=-1;
   for(int j=0;j<ArraySize(levels);j++)
   {
      if(levels[j].direction!=dir || levels[j].lastReject<=0 ||
         levels[j].lastReject>asof || levels[j].formed>asof || levels[j].flippedAt>asof) continue;
      if(useReference && ((dir>0 && levels[j].price>reference) || (dir<0 && levels[j].price<reference))) continue;
      if(best<0 || levels[j].formed>levels[best].formed ||
         (levels[j].formed==levels[best].formed && levels[j].lastReject>levels[best].lastReject)) best=j;
   }
   return best;
}
bool IsSupersededDaily(const FlipLevel &levels[],const int j,const int anchor)
{
   if(anchor<0 || j==anchor || levels[j].direction!=levels[anchor].direction ||
      levels[j].formed>=levels[anchor].formed) return false;
   // A deeper old support / higher old resistance is not removed.
   if(levels[j].direction>0) return levels[j].price>=levels[anchor].price-tickSize*0.5;
   return levels[j].price<=levels[anchor].price+tickSize*0.5;
}
void SelectStoryLevels(Story &st,const FlipLevel &levels[],const bool daily,const datetime cutoff,const double reference)
{
   st.support=0; st.resistance=0; st.supportReject=0; st.resistanceReject=0;
   st.supportFlipped=0; st.resistanceFlipped=0; st.supportBasis=false; st.resistanceBasis=false;
   st.supportOrigin=0; st.resistanceOrigin=0; st.supportKind=""; st.resistanceKind="";
   if(reference<=0) return;
   // Select only previously eligible, completed-snapshot candidates on the
   // appropriate side of the current Bid; never infer a flip from a quote.
   // Prefer the most recent completed wick rejection. The bias basis and price
   // proximity are tie-breakers, not a reason to ignore a more recent rejection.
   double supDist=DBL_MAX,resDist=DBL_MAX; datetime supFormed=0,resFormed=0;
   int snapSup=-1,snapRes=-1;
   if(daily && RecentDailyStructure)
   {
      snapSup=LatestDailyAnchor(levels,1,cutoff,reference,true);
      snapRes=LatestDailyAnchor(levels,-1,cutoff,reference,true);
   }
   for(int j=0;j<ArraySize(levels);j++) if(levels[j].lastReject>0)
   {
      if(daily && RecentDailyStructure && IsSupersededDaily(levels,j,levels[j].direction>0?snapSup:snapRes)) continue;
      double p=levels[j].price;
      bool basis=!st.review && st.direction==levels[j].direction && st.basis>0 && MathAbs(st.basis-p)<=tickSize*0.5;
      if(levels[j].direction>0 && p<=reference)
      {
         double distance=reference-p;
         bool choose=st.support<=0 || levels[j].lastReject>st.supportReject ||
                     (levels[j].lastReject==st.supportReject && basis && !st.supportBasis) ||
                     (levels[j].lastReject==st.supportReject && basis==st.supportBasis && levels[j].formed>supFormed) ||
                     (levels[j].lastReject==st.supportReject && basis==st.supportBasis && levels[j].formed==supFormed && distance<supDist);
         if(choose) { st.support=p; supDist=distance; supFormed=levels[j].formed; st.supportReject=levels[j].lastReject; st.supportFlipped=levels[j].flippedAt; st.supportBasis=basis; st.supportOrigin=levels[j].origin; st.supportKind=levels[j].kind; }
      }
      if(levels[j].direction<0 && p>=reference)
      {
         double distance=p-reference;
         bool choose=st.resistance<=0 || levels[j].lastReject>st.resistanceReject ||
                     (levels[j].lastReject==st.resistanceReject && basis && !st.resistanceBasis) ||
                     (levels[j].lastReject==st.resistanceReject && basis==st.resistanceBasis && levels[j].formed>resFormed) ||
                     (levels[j].lastReject==st.resistanceReject && basis==st.resistanceBasis && levels[j].formed==resFormed && distance<resDist);
         if(choose) { st.resistance=p; resDist=distance; resFormed=levels[j].formed; st.resistanceReject=levels[j].lastReject; st.resistanceFlipped=levels[j].flippedAt; st.resistanceBasis=basis; st.resistanceOrigin=levels[j].origin; st.resistanceKind=levels[j].kind; }
      }
   }
}
// Parent S/R candidates: confirmed turn/pivot and same-direction two-candle
// OCL (first close). An OCL is known only after its second candle closes and
// requires a later completed wick rejection. Pivots may seed a wick rejection
// from their right-side confirming candles, but are not available for storyline
// evidence until pivot confirmation. Polarity flips happen after rejection.
Story BuildFlipStory(const MqlRates &parent[],const MqlRates &lower[],const int parentSec,const int lowerSec,const bool daily,const datetime cutoff,const double reference)
{
   Story st; st.direction=0; st.confirmed=0; st.support=0; st.resistance=0; st.enough=false; st.changes=0;
   st.review=false; st.reviewData=false; st.intradayReviewBreak=false; st.basis=0; st.rejectionStart=0; st.breakClose=0; st.breakType=""; st.basisFormed=0; st.basisFlipped=0;
   st.supportReject=0; st.supportFlipped=0; st.resistanceReject=0; st.resistanceFlipped=0; st.supportBasis=false; st.resistanceBasis=false; st.supportOrigin=0; st.resistanceOrigin=0; st.supportKind=""; st.resistanceKind=""; st.basisKind="";
   FlipLevel levels[];
   if(daily) ArrayResize(dailyStoryLevels,0); else ArrayResize(weeklyStoryLevels,0);
   int n=ArraySize(parent), ln=ArraySize(lower); if(n<15 || ln<15 || reference<=0) return st;
   int pendingBull=-1, pendingBear=-1; datetime pendingBullStart=0, pendingBearStart=0;
   for(int i=0;i<n-1;i++)
   {
      datetime begin=parent[i].time, end=begin+parentSec;
      if(end>cutoff) break;
      // Reject uncertain parent-boundary data rather than extending a gap into
      // another day. A missing future bar is not used as a completed candle.
      if(parent[i+1].time<end) continue;
      // Reconstruct earlier intraday review resolutions before the parent
      // candle closes; a later valid D1 confirmation may supersede them.
      if(daily) ApplyDailyReviewBreak(st,lower,begin,end);
      int bs=-1,br=-1; double ds=DBL_MAX,dr=DBL_MAX;
      // Only evidence available BEFORE this candle may define supersession.
      int supportAnchor=-1,resistanceAnchor=-1;
      if(daily && RecentDailyStructure)
      {
         supportAnchor=LatestDailyAnchor(levels,1,begin,0,false);
         resistanceAnchor=LatestDailyAnchor(levels,-1,begin,0,false);
      }
      double bodyLow=MathMin(parent[i].open,parent[i].close), bodyHigh=MathMax(parent[i].open,parent[i].close);
      double wickTol=tickSize*ParentWickToleranceTicks;
      for(int j=0;j<ArraySize(levels);j++) if(levels[j].formed<=begin && levels[j].flippedAt<=begin)
      {
         if(daily && RecentDailyStructure && IsSupersededDaily(levels,j,levels[j].direction>0?supportAnchor:resistanceAnchor)) continue;
         double p=levels[j].price;
         // A level merely crossed inside the candle BODY is not counted as the
         // wick-rejected zone. Candle colour is irrelevant. These are completed
         // parent candles only; intraday quotes never provide this evidence.
         bool buyWick=levels[j].direction>0 && parent[i].low<=p && p<=bodyLow+wickTol && parent[i].close>p;
         bool sellWick=levels[j].direction<0 && parent[i].high>=p && p>=bodyHigh-wickTol && parent[i].close<p;
         if(buyWick && p-parent[i].low<ds) { bs=j; ds=p-parent[i].low; }
         if(sellWick && parent[i].high-p<dr) { br=j; dr=parent[i].high-p; }
      }
      // One wick can cross many levels. Record only the selected closest-to-
      // extreme candidate as this candle's rejection, not every crossed level.
      // This is still a mechanical approximation of a discretionary rejection.
      if(bs>=0) { levels[bs].lastReject=end; pendingBull=bs; pendingBullStart=begin; }
      if(br>=0) { levels[br].lastReject=end; pendingBear=br; pendingBearStart=begin; }
      // A prior confirmed bias is carried, but a close through its source level
      // requests review; it is not an automatic reversal.
      if(st.direction>0 && st.basis>0 && parent[i].close<st.basis) st.review=true;
      if(st.direction<0 && st.basis>0 && parent[i].close>st.basis) st.review=true;
      bool lowerCovered=begin>=lower[0].time && end<=lower[ln-1].time;
      if(daily && ((lowerCovered && !CompleteDailyH4(lower,begin,end)) ||
                   (!lowerCovered && begin>=lower[0].time)))
      { if(st.direction!=0) { st.review=true; st.reviewData=true; } lowerCovered=false; }
      if(lowerCovered)
      {
         st.enough=true;
         datetime sb=0,rb=0;
         // Storyline breaks require a completed close across a confirmed swing.
         // An H4 OCL cross is not evidence, a signal, or a fallback.
         bool bull=pendingBull>=0 && StorySwingBreak(lower,begin,end,lowerSec,1,sb);
         bool bear=pendingBear>=0 && StorySwingBreak(lower,begin,end,lowerSec,-1,rb);
         if(bull && bear) st.review=true;
         else if(bull || bear)
         {
            int j=bull?pendingBull:pendingBear; st.direction=bull?1:-1; st.confirmed=end; st.changes++; st.review=false; st.reviewData=false; st.intradayReviewBreak=false;
            st.basis=levels[j].price; st.basisFormed=levels[j].formed; st.basisFlipped=levels[j].flippedAt; st.basisKind=levels[j].kind; st.rejectionStart=bull?pendingBullStart:pendingBearStart;
            st.breakClose=bull?sb:rb; st.breakType="SWING";
            if(bull) pendingBull=-1; else pendingBear=-1;
         }
      }
      // Completed parent closes break levels and flip their polarity. Intraday
      // price/wicks alone never flip a parent-timeframe level.
      for(int j=0;j<ArraySize(levels);j++)
      {
         if((levels[j].direction>0 && parent[i].close<levels[j].price) || (levels[j].direction<0 && parent[i].close>levels[j].price))
         {
            levels[j].direction=-levels[j].direction; levels[j].flipped=true; levels[j].flippedAt=end; levels[j].lastReject=0;
            if(j==pendingBull) pendingBull=-1;
            if(j==pendingBear) pendingBear=-1;
         }
      }
      int k=i-SwingRight;
      if(k>=SwingLeft)
      {
         for(int dir=-1;dir<=1;dir+=2) if(daily ? IsDailyTurn(parent,k,i,dir) : IsClosePivot(parent,k,i,dir))
         {
            int count=ArraySize(levels); ArrayResize(levels,count+1);
            levels[count].price=parent[k].close; levels[count].direction=dir;
            levels[count].origin=parent[k].time; levels[count].flipped=false; levels[count].formed=end; levels[count].flippedAt=0; levels[count].lastReject=0; levels[count].kind="TURN";
            // Confirmation candles can reveal the turn's initial rejection.
            // We only publish it now, when the pivot is fully confirmed. Never
            // backdate a storyline using this retrospective recognition.
            double p=levels[count].price, tol=tickSize*ParentWickToleranceTicks;
            for(int r=k+1;r<=i;r++)
            {
               double lo=MathMin(parent[r].open,parent[r].close), hi=MathMax(parent[r].open,parent[r].close);
               bool rejected=(dir>0 ? parent[r].low<=p && p<=lo+tol && parent[r].close>p : parent[r].high>=p && p>=hi-tol && parent[r].close<p);
               if(rejected) levels[count].lastReject=parent[r].time+parentSec;
            }
         }
      }
      // Two completed same-colour candles: the first close is the OCL. The
      // second must finish on the expected side; dojis and gap-invalidated
      // pairs are not candidates. No rejection on either forming bar counts.
      if(i>=1 && parent[i-1].time+parentSec<=begin)
      {
         int oclDir=0; double p=parent[i-1].close;
         if(parent[i-1].close>parent[i-1].open && parent[i].close>parent[i].open && parent[i].close>p) oclDir=1;
         if(parent[i-1].close<parent[i-1].open && parent[i].close<parent[i].open && parent[i].close<p) oclDir=-1;
         if(oclDir!=0 && p>0)
         {
            int count=ArraySize(levels); ArrayResize(levels,count+1);
            levels[count].price=p; levels[count].direction=oclDir; levels[count].origin=parent[i-1].time;
            levels[count].flipped=false; levels[count].formed=end; levels[count].flippedAt=0; levels[count].lastReject=0; levels[count].kind="OCL";
         }
      }
   }
   // Cache only completed-snapshot levels; price-side selection is independent
   // of storyline direction and does not modify level polarity or bias.
   if(daily)
   {
      ArrayResize(dailyStoryLevels,ArraySize(levels));
      for(int c=0;c<ArraySize(levels);c++) dailyStoryLevels[c]=levels[c];
   }
   else
   {
      ArrayResize(weeklyStoryLevels,ArraySize(levels));
      for(int c=0;c<ArraySize(levels);c++) weeklyStoryLevels[c]=levels[c];
   }
   SelectStoryLevels(st,levels,daily,cutoff,reference);
   return st;
}
// Reselect display/alert levels from the last completed snapshot using Bid.
// It never changes the confirmed story, basis, historical candle or polarity.
bool RefreshStoryPriceLevels(const double bid)
{
   double ws=weekState.support, wr=weekState.resistance, ds=dayState.support, dr=dayState.resistance;
   datetime wso=weekState.supportOrigin, wro=weekState.resistanceOrigin, dso=dayState.supportOrigin, dro=dayState.resistanceOrigin;
   SelectStoryLevels(weekState,weeklyStoryLevels,false,asiaSnapshot,bid);
   SelectStoryLevels(dayState,dailyStoryLevels,true,asiaSnapshot,bid);
   // An explicit manual support is hidden when on the wrong side, not flipped.
   if(ManualDailySupport>0)
   {
      dayState.support=0; dayState.supportOrigin=0; dayState.supportReject=0;
      dayState.supportFlipped=0; dayState.supportBasis=false; dayState.supportKind="";
      double manual=RoundPrice(ManualDailySupport);
      if(bid>0 && manual<=bid) { dayState.support=manual; dayState.supportOrigin=ManualSupportOrigin>0?ManualSupportOrigin:asiaSnapshot; dayState.supportKind="MANUAL"; }
   }
   return ws!=weekState.support || wr!=weekState.resistance || ds!=dayState.support || dr!=dayState.resistance ||
          wso!=weekState.supportOrigin || wro!=weekState.resistanceOrigin || dso!=dayState.supportOrigin || dro!=dayState.resistanceOrigin;
}
bool SnapshotReference(const MqlRates &h1[],const datetime snapshot,double &price,datetime &barClose)
{
   price=0; barClose=0; int sec=PeriodSeconds(PERIOD_H1);
   for(int i=0;i<ArraySize(h1)-1;i++) if(h1[i].time+sec<=snapshot) { price=h1[i].close; barClose=h1[i].time+sec; }
   return price>0 && barClose>0 && snapshot-barClose<=96*3600;
}
double ATR(const MqlRates &a[],const int at,const int period)
{
   if(at<period || at>=ArraySize(a)) return 0;
   double sum=0;
   for(int i=at-period+1;i<=at;i++)
      sum+=MathMax(a[i].high-a[i].low,MathMax(MathAbs(a[i].high-a[i-1].close),MathAbs(a[i].low-a[i-1].close)));
   return sum/period;
}
// H4 support or resistance remains a candidate while no later completed H4
// candle has closed beyond the outer boundary. A wick alone doesn't invalidate.
// asOfClosed permits confirmation to reference zones that existed BEFORE its candle.
Zone NearestZone(const MqlRates &h4[],const int asOfClosed,const int direction,const double reference,const double width)
{
   Zone best; best.valid=false; best.direction=direction; best.price=0; best.formed=0; best.index=-1;
   if(asOfClosed<SwingLeft+SwingRight || width<=0) return best;
   int start=MathMax(SwingLeft,asOfClosed-ZoneHistory+1);
   double distance=DBL_MAX;
   for(int k=asOfClosed-SwingRight;k>=start;k--)
   {
      if(!IsClosePivot(h4,k,asOfClosed,direction)) continue;
      double level=h4[k].close;
      if(direction>0 && level>reference) continue;
      if(direction<0 && level<reference) continue;
      bool intact=true;
      // A level only becomes known after its confirming candles close.
      for(int j=k+SwingRight+1;j<=asOfClosed;j++)
      {
         if(direction>0 && h4[j].close<level-width) { intact=false; break; }
         if(direction<0 && h4[j].close>level+width) { intact=false; break; }
      }
      double d=MathAbs(reference-level);
      if(intact && d<distance) { distance=d; best.valid=true; best.price=level; best.index=k; best.formed=h4[k+SwingRight].time+PeriodSeconds(PERIOD_H4); }
   }
   return best;
}
// H1 entry confirmation may use an open-close boundary OR a swing break.
// Only bars completely closed during the rejecting H4 candle can qualify.
bool H1EntryBreak(const MqlRates &h1[],const datetime start,const datetime end,const int dir)
{
   int n=ArraySize(h1), sec=PeriodSeconds(PERIOD_H1);
   for(int i=1;i<n-1;i++)
   {
      if(h1[i].time<start || h1[i].time+sec>end) continue;
      int p=-1;
      for(int k=i-SwingRight-1;k>=SwingLeft;k--)
         if(IsStructurePivot(h1,k,i-1,dir)) { p=k; break; }
      if(p>=0)
      {
         double l=dir>0 ? h1[p].high : h1[p].low;
         if(dir>0 && h1[i-1].close<=l && h1[i].close>l) return true;
         if(dir<0 && h1[i-1].close>=l && h1[i].close<l) return true;
      }
      // Most recent same-direction candle close BEFORE the breakout candle.
      // This is a transparent proxy for the taught open-close level, not a QM.
      int oc=-1;
      for(int j=i-1;j>=0 && j>=i-32;j--)
      {
         if(dir>0 && h1[j].close>h1[j].open) { oc=j; break; }
         if(dir<0 && h1[j].close<h1[j].open) { oc=j; break; }
      }
      if(oc>=0)
      {
         double l=h1[oc].close;
         if(dir>0 && h1[i-1].close<=l && h1[i].close>l) return true;
         if(dir<0 && h1[i-1].close>=l && h1[i].close<l) return true;
      }
   }
   return false;
}
// Only user-created angled RayTools rays are considered. Their source timeframe
// is not encoded by RayTools; a 2-anchor ray is not proof of structural validity.
bool HasNearbyRay(const int direction,const double level,const double atr,const datetime now,const MqlRates &bars[],const int seconds)
{
   if(!ReadUserRays || atr<=0) return false;
   datetime windowStart=0,windowEnd=0; string status="";
   if(!SessionWindow(windowStart,windowEnd,status)) return false;
   for(int i=ObjectsTotal(0,0,OBJ_TREND)-1;i>=0;i--)
   {
      string name=ObjectName(0,i,0,OBJ_TREND);
      if(StringFind(name,RAY)!=0) continue;
      datetime t0=(datetime)ObjectGetInteger(0,name,OBJPROP_TIME,0), t1=(datetime)ObjectGetInteger(0,name,OBJPROP_TIME,1);
      double p0=ObjectGetDouble(0,name,OBJPROP_PRICE,0), p1=ObjectGetDouble(0,name,OBJPROP_PRICE,1);
      if(t0==t1 || p0==p1) continue;
      datetime anchor=(datetime)MathMax(t0,t1);
      if(now<anchor || ArraySize(bars)<2 || bars[0].time>anchor) continue;
      double slope=(p1-p0)/(double)(t1-t0);
      if(direction>0 && slope<=0) continue;
      if(direction<0 && slope>=0) continue;
      double projected=p0+slope*(double)(now-t0);
      if(MathAbs(projected-level)>atr*RayDistanceATR) continue;
      // Original check above is at the signal close. Require present proximity
      // and overlap with the remaining London-to-NY window as well.
      double live=p0+slope*(double)(TimeCurrent()-t0);
      if(MathAbs(live-level)>atr*RayDistanceATR ||
         !SessionBandMatch(t0,p0,slope,level,atr*RayDistanceATR,windowStart,windowEnd)) continue;
      bool unbroken=true;
      for(int j=0;j<ArraySize(bars)-1;j++)
      {
         datetime closed=bars[j].time+seconds;
         if(bars[j].time<anchor || closed>now) continue;
         double linePrice=p0+slope*(double)(closed-t0);
         if((direction>0 && bars[j].close<linePrice) || (direction<0 && bars[j].close>linePrice)) { unbroken=false; break; }
      }
      if(unbroken) return true;
   }
   return false;
}
int CountUserRays()
{
   if(!ReadUserRays) return 0;
   int n=0;
   for(int i=ObjectsTotal(0,0,OBJ_TREND)-1;i>=0;i--)
      if(StringFind(ObjectName(0,i,0,OBJ_TREND),RAY)==0) n++;
   return n;
}
// Rank key levels within the H4 context area; no order or prediction is implied.
// Reaction and retest counts are separated episodes rather than consecutive bars.
void OfferLevel(const MqlRates &bars[],const int periodSec,const int end,const int k,const int originDir,const int wanted,const string tf,const string kind,const double level,const datetime origin,const Zone &area,KeyCandidate &best[])
{
   if(!area.valid || level<=0 || MathAbs(level-area.price)>halfWidth) return;
   double tolerance=MathMax(tickSize*2,currentATR*KeyTouchATR);
   int direction=originDir, flips=0, reactions=0, retests=0;
   bool touching=false;
   for(int j=k+1;j<=end;j++)
   {
      bool flipped=(direction>0 && bars[j].close<level-tolerance) || (direction<0 && bars[j].close>level+tolerance);
      if(flipped) { direction=-direction; flips++; retests=0; touching=false; continue; }
      bool touches=bars[j].low<=level+tolerance && bars[j].high>=level-tolerance;
      bool rejected=touches && (direction>0 ? bars[j].close>level+tolerance : bars[j].close<level-tolerance);
      if(touches && !touching) { retests++; if(rejected) reactions++; }
      touching=touches;
   }
   if(direction!=wanted || retests>KeyFreshRetests) return;
   string actual=kind;
   if(flips>0) actual=(wanted>0 ? "RBS" : "SBR")+" ("+kind+")";
   KeyCandidate c; c.valid=true; c.price=RoundPrice(level); c.formed=bars[k].time+periodSec;
   c.origin=origin; c.kind=actual; c.tf=tf; c.reactions=reactions; c.retests=retests;
   // Transparent heuristic, not an estimate of probability: previous reactions,
   // fewer recent tests and H4 timeframe receive preference; recency breaks ties.
   c.score=MathMin(reactions,5)*100.0-retests*35.0+(tf=="H4"?20.0:0.0)+(double)k/MathMax(1,end)*10.0;
   for(int i=0;i<3;i++)
   {
      if(best[i].valid && MathAbs(best[i].price-c.price)<=tolerance)
      { if(c.score>best[i].score) best[i]=c; return; }
   }
   for(int i=0;i<3;i++) if(!best[i].valid || c.score>best[i].score)
   { for(int j=2;j>i;j--) best[j]=best[j-1]; best[i]=c; return; }
}
void RankLevels(const Zone &area,const int dir,const datetime cutoff,KeyCandidate &best[],const int tfFilter=0)
{
   for(int i=0;i<3;i++) best[i].valid=false;
   if(!area.valid || currentATR<=0) return;
   for(int tf=0;tf<2;tf++)
   {
      if((tfFilter==4 && tf!=0) || (tfFilter==1 && tf!=1)) continue;
      MqlRates bars[];
      if(tf==0) ArrayCopy(bars,cachedH4); else ArrayCopy(bars,cachedH1);
      int sec=tf==0?PeriodSeconds(PERIOD_H4):PeriodSeconds(PERIOD_H1);
      string label=tf==0?"H4":"H1"; int end=-1;
      for(int i=0;i<ArraySize(bars)-1;i++) if(bars[i].time+sec<=cutoff) end=i;
      int lower=MathMax(SwingLeft,end-KeyLevelLookback+1);
      for(int k=lower;k<=end-SwingRight;k++)
      {
         for(int side=-1;side<=1;side+=2)
            if(IsClosePivot(bars,k,end,side)) OfferLevel(bars,sec,end,k+SwingRight,side,dir,label,"SNR",bars[k].close,bars[k].time,area,best);
      }
      for(int k=MathMax(1,lower);k<end;k++)
      {
         int side=0;
         if(bars[k].close>bars[k].open && bars[k+1].close>bars[k+1].open) side=1;
         if(bars[k].close<bars[k].open && bars[k+1].close<bars[k+1].open) side=-1;
         if(side!=0) OfferLevel(bars,sec,end,k+1,side,dir,label,"OCL",bars[k].close,bars[k].time,area,best);
      }
   }
   // Re-sort after duplicate replacements.
   for(int i=0;i<3;i++) for(int j=i+1;j<3;j++)
      if(best[j].valid && (!best[i].valid || best[j].score>best[i].score)) { KeyCandidate tmp=best[i]; best[i]=best[j]; best[j]=tmp; }
}
// Display one H4-based level by default. Extras must be distinct and have
// independent reaction evidence. This display filter does not change the plan.
void RankDisplayLevels(const Zone &area,const int dir,const datetime cutoff,KeyCandidate &out[])
{
   KeyCandidate h4[3], all[3];
   RankLevels(area,dir,cutoff,h4,4); RankLevels(area,dir,cutoff,all);
   for(int i=0;i<3;i++) out[i].valid=false;
   if(h4[0].valid) out[0]=h4[0]; else if(all[0].valid) out[0]=all[0]; else return;
   int count=1;
   double gap=MathMax(currentATR*ExtraLevelGapATR,tickSize*2);
   // Pick the highest-scoring distinct alternative each round.
   while(count<3)
   {
      KeyCandidate choice; choice.valid=false;
      for(int pass=0;pass<2;pass++) for(int i=0;i<3;i++)
      {
         KeyCandidate c; if(pass==0) c=h4[i]; else c=all[i];
         if(!c.valid || c.reactions<ExtraLevelReactions || c.score<out[0].score-ExtraMaxScoreGap) continue;
         bool distinct=true; for(int j=0;j<count;j++) if(MathAbs(c.price-out[j].price)<gap) distinct=false;
         if(distinct && (!choice.valid || c.score>choice.score)) choice=c;
      }
      if(!choice.valid) break;
      out[count]=choice; count++;
   }
}
// Invisible session boundaries: 08:00 Europe/London to 17:00 America/New_York.
// UK/US civil DST rules, Gregorian calendar, on the same London trading date.
// Weekend sessions and holidays are not fabricated. Holidays are not modelled.
int LastSunday(const int year,const int month)
{
   MqlDateTime d={}; d.year=year; d.mon=month+1; d.day=1;
   datetime last=StructToTime(d)-86400; MqlDateTime x={}; TimeToStruct(last,x);
   return x.day-x.day_of_week;
}
int NthSunday(const int year,const int month,const int nth)
{
   MqlDateTime d={}; d.year=year; d.mon=month; d.day=1;
   MqlDateTime x={}; TimeToStruct(StructToTime(d),x);
   return 1+(7-x.day_of_week)%7+7*(nth-1);
}
datetime CivilTime(const int year,const int month,const int day,const int hour)
{
   MqlDateTime d={}; d.year=year; d.mon=month; d.day=day; d.hour=hour;
   return StructToTime(d);
}
bool LondonSummerUTC(const datetime utc)
{
   MqlDateTime d={}; TimeToStruct(utc,d);
   datetime begin=CivilTime(d.year,3,LastSunday(d.year,3),1);
   datetime end=CivilTime(d.year,10,LastSunday(d.year,10),1);
   return utc>=begin && utc<end;
}
bool NewYorkSummerAtClose(const int y,const int m,const int day)
{
   if(m<3 || m>11) return false;
   if(m>3 && m<11) return true;
   if(m==3) return day>=NthSunday(y,3,2);
   return day<NthSunday(y,11,1);
}
// Server time in MT5 is a broker-local clock. Auto offset uses the terminal PC's
// UTC clock and recent server time. Override supports tester and bad PC clocks.
bool CurrentUTC(datetime &utc,int &serverOffset,string &problem)
{
   datetime server=TimeCurrent();
   if(server<=0) { problem="No broker server time"; return false; }
   if(BrokerUTCOffsetHours!=999.0)
   {
      serverOffset=(int)MathRound(BrokerUTCOffsetHours*3600.0);
      utc=server-serverOffset; return true;
   }
   if((bool)MQLInfoInteger(MQL_TESTER)) { problem="Tester: set broker UTC offset input"; return false; }
   datetime gmt=TimeGMT(); if(gmt<=0) { problem="No terminal UTC clock"; return false; }
   long delta=(long)server-(long)gmt;
   long rounded=(long)MathRound((double)delta/900.0)*900;
   if(rounded < -12*3600 || rounded > 14*3600 || MathAbs((double)(delta-rounded))>120)
   { problem="Check PC UTC clock / broker UTC offset input"; return false; }
   serverOffset=(int)rounded; utc=gmt; return true;
}
// Closed interval for price-band matching; trading window is [open, close).
// Before open preview today; after close and on weekends show no TLs.
bool SessionWindow(datetime &start,datetime &end,string &status)
{
   start=0; end=0; datetime utc=0; int offset=0; string error="";
   if(!CurrentUTC(utc,offset,error)) { status=error; return false; }
   datetime londonNow=utc+(LondonSummerUTC(utc)?3600:0);
   MqlDateTime ld={}; TimeToStruct(londonNow,ld);
   if(ld.day_of_week==0 || ld.day_of_week==6) { status="Weekend: no London/NY preview"; return false; }
   // At 08:00 local the clock change (on Sunday) has already happened.
   datetime noonUTC=CivilTime(ld.year,ld.mon,ld.day,12);
   int londonOffset=LondonSummerUTC(noonUTC)?3600:0;
   int nyOffset=NewYorkSummerAtClose(ld.year,ld.mon,ld.day)?-4*3600:-5*3600;
   datetime openUTC=CivilTime(ld.year,ld.mon,ld.day,8)-londonOffset;
   datetime closeUTC=CivilTime(ld.year,ld.mon,ld.day,17)-nyOffset;
   if(utc>=closeUTC) { status="NY closed: wait for next London trading day"; return false; }
   datetime first=utc<openUTC?openUTC:utc;
   start=first+offset; end=closeUTC+offset;
   status=(utc<openUTC?"Preview ":"Remaining ")+TimeToString(start,TIME_DATE|TIME_MINUTES)+" to "+TimeToString(end,TIME_DATE|TIME_MINUTES)+" server";
   return start<end;
}
bool SessionBandMatch(const datetime t0,const double p0,const double slope,const double reference,const double tolerance,const datetime start,const datetime end)
{
   if(end<=start) return false;
   double a=p0+slope*(double)(start-t0), b=p0+slope*(double)((end-1)-t0);
   return reference>=MathMin(a,b)-tolerance && reference<=MathMax(a,b)+tolerance;
}
// Used while rendering and when checking cached candidates as the window shrinks.
bool TrendNearNow(const TrendCandidate &tr)
{
   if(!tr.valid || tr.t0==tr.t1 || currentATR<=0 || tr.reference<=0) return false;
   datetime start=0,end=0; string status="";
   if(!SessionWindow(start,end,status)) return false;
   double slope=(tr.p1-tr.p0)/(double)(tr.t1-tr.t0);
   double tolerance=MathMax(currentATR*TrendConfluenceATR,tickSize*TrendBreakTicks);
   double now=tr.p0+slope*(double)(TimeCurrent()-tr.t0);
   if(MathAbs(now-tr.reference)>tolerance) return false;
   return SessionBandMatch(tr.t0,tr.p0,slope,tr.reference,tolerance,start,end);
}
// Search meaningful historic pivot contacts, not only the latest pair or the
// nearest projection at the present. Both slopes are permitted for review.
TrendCandidate SelectContextTrend(const MqlRates &bars[],const int sec,const datetime cutoff,const int dir,const KeyCandidate &key)
{
   TrendCandidate best; best.valid=false; best.score=-DBL_MAX; best.contacts=0; best.breaks=0; best.crossing=0; best.projected=0;
   if(!key.valid || currentATR<=0) return best;
   int last=-1;
   for(int i=0;i<ArraySize(bars)-1;i++) if(bars[i].time+sec<=cutoff) last=i;
   int lower=MathMax(SwingLeft,last-TrendLookbackBars+1);
   if(last<lower+SwingRight+2 || last<TrendOriginLookback+SwingRight+2) return best;
   double tolerance=MathMax(currentATR*TrendConfluenceATR,tickSize*TrendBreakTicks);
   double touch=MathMax(currentATR*KeyTouchATR,tickSize*2);
   datetime now=TimeCurrent(), windowStart=0, windowEnd=0; string sessionStatus="";
   if(!SessionWindow(windowStart,windowEnd,sessionStatus)) return best;
   // Bounded candidate count, spread across the full available lookback rather
   // than clipping to the most recent 16 pivots.
   int piv[];
   for(int i=lower;i<=last-SwingRight;i++)
      if(IsClosePivot(bars,i,last,dir)) { int n=ArraySize(piv); ArrayResize(piv,n+1); piv[n]=i; }
   if(ArraySize(piv)>64)
   {
      int sampled[]; ArrayResize(sampled,64); int n=ArraySize(piv);
      for(int x=0;x<64;x++) sampled[x]=piv[(int)MathFloor((double)x*(n-1)/63.0)];
      ArrayCopy(piv,sampled); ArrayResize(piv,64);
   }
   for(int ai=0;ai<ArraySize(piv)-1;ai++) for(int bi=ai+1;bi<ArraySize(piv);bi++)
   {
      int a=piv[ai],b=piv[bi];
      // The first anchor must be an origin-like confirmed closing swing relative
      // to preceding bars, not a random pivot halfway through a move.
      if(a<TrendOriginLookback) continue;
      bool isOrigin=true;
      for(int q=a-TrendOriginLookback;q<a;q++)
         if((dir>0 && bars[q].close<bars[a].close) || (dir<0 && bars[q].close>bars[a].close)) { isOrigin=false; break; }
      if(!isOrigin) continue;
      double slope=(bars[b].close-bars[a].close)/(double)(bars[b].time-bars[a].time);
      if(MathAbs(slope)<1e-12) continue;
      double atNow=bars[a].close+slope*(double)(now-bars[a].time);

      // A possible distant future intersection alone is not enough. The line
      // must already be close to the key level at the evaluation time.
      if(MathAbs(atNow-key.price)>tolerance) continue;
      if(!SessionBandMatch(bars[a].time,bars[a].close,slope,key.price,tolerance,windowStart,windowEnd)) continue;
      double excursion=0;
      for(int j=a+1;j<=b;j++)
      {
         double move=(dir>0 ? bars[j].close-bars[a].close : bars[a].close-bars[j].close);
         if(move>excursion) excursion=move;
      }
      if(excursion<currentATR*TrendOriginMoveATR) continue;
      double crossingD=(double)bars[a].time+(key.price-bars[a].close)/slope;
      datetime cross=(datetime)MathMax((double)windowStart,MathMin((double)(windowEnd-1),crossingD));
      int contacts=0,breaks=0; bool wrong=false;
      // Count close-pivot contacts beyond the anchors, and close-break episodes.
      for(int pi=ai;pi<ArraySize(piv);pi++)
      {
         int j=piv[pi]; double line=bars[a].close+slope*(double)(bars[j].time-bars[a].time);
         if(MathAbs(bars[j].close-line)<=touch) contacts++;
      }
      if(contacts<TrendMinContacts) continue;
      for(int j=a+1;j<=last;j++)
      {
         double line=bars[a].close+slope*(double)(bars[j].time-bars[a].time);
         bool broken=(dir>0 ? bars[j].close<line-tickSize*TrendBreakTicks : bars[j].close>line+tickSize*TrendBreakTicks);
         if(broken && !wrong) breaks++;
         wrong=broken;
      }
      // Prefer independently respected, longer-lived lines; breaks are shown,
      // not an automatic invalidation. User assesses continuation vs reversal.
      double score=contacts*100.0+MathMin((double)(bars[b].time-bars[a].time)/sec,500.0)*0.1-breaks*10.0;
      if(!best.valid || score>best.score)
      { best.valid=true; best.t0=bars[a].time; best.t1=bars[b].time; best.p0=bars[a].close; best.p1=bars[b].close; best.projected=atNow; best.reference=key.price; best.contacts=contacts; best.breaks=breaks; best.crossing=cross; best.score=score; }
   }
   return best;
}
void UpdateAutoTrends()
{
   if(!historyReady) { candidateCacheValid=false; for(int i=0;i<3;i++) { buyLevels[i].valid=false; sellLevels[i].valid=false; buyTrends[i].valid=false; sellTrends[i].valid=false; } return; }
   datetime h1=iTime(_Symbol,PERIOD_H1,0), sig=setup.valid?setup.signalClose:0;
   int side=setup.valid?setup.direction:0;
   double sup=nearSupport.valid?nearSupport.price:0, res=nearResistance.valid?nearResistance.price:0;
   datetime ws=0,we=0; string sessionStatus="";
   if(!SessionWindow(ws,we,sessionStatus)) we=0;
   bool expiredCandidate=false;
   if(candidateCacheValid) for(int i=0;i<3;i++)
      if((buyTrends[i].valid && !TrendNearNow(buyTrends[i])) || (sellTrends[i].valid && !TrendNearNow(sellTrends[i]))) expiredCandidate=true;
   if(candidateCacheValid && !expiredCandidate && candidateBar==h1 && candidateSignal==sig && candidateSide==side && candidateSupport==sup && candidateResistance==res && candidateSessionEnd==we) return;
   candidateBar=h1; candidateSignal=sig; candidateSide=side; candidateSupport=sup; candidateResistance=res; candidateSessionEnd=we; candidateCacheValid=true;
   datetime cutoff=TimeCurrent();
   RankDisplayLevels(nearSupport,1,cutoff,buyLevels); RankDisplayLevels(nearResistance,-1,cutoff,sellLevels);
   for(int i=0;i<3;i++) { buyTrends[i].valid=false; sellTrends[i].valid=false; }
   if(!TrendlinesForAreas && !setup.valid) return;
   // In the active direction use the actual confirmed plan entry. Else associate
   // context lines with the top-ranked independent level in each area.
   KeyCandidate bk=buyLevels[0],sk=sellLevels[0];
   if(setup.valid && setup.direction>0) { bk.valid=true; bk.price=setup.entry; }
   if(setup.valid && setup.direction<0) { sk.valid=true; sk.price=setup.entry; }
   datetime bcut=setup.valid && setup.direction>0?setup.signalClose:cutoff;
   datetime scut=setup.valid && setup.direction<0?setup.signalClose:cutoff;
   buyTrends[0]=SelectContextTrend(cachedH1,PeriodSeconds(PERIOD_H1),bcut,1,bk);
   buyTrends[1]=SelectContextTrend(cachedH4,PeriodSeconds(PERIOD_H4),bcut,1,bk);
   buyTrends[2]=SelectContextTrend(cachedD1,PeriodSeconds(PERIOD_D1),bcut,1,bk);
   sellTrends[0]=SelectContextTrend(cachedH1,PeriodSeconds(PERIOD_H1),scut,-1,sk);
   sellTrends[1]=SelectContextTrend(cachedH4,PeriodSeconds(PERIOD_H4),scut,-1,sk);
   sellTrends[2]=SelectContextTrend(cachedD1,PeriodSeconds(PERIOD_D1),scut,-1,sk);
}
void AutoTrendObject(const string tag,const TrendCandidate &tr,const color col,const ENUM_LINE_STYLE style,const bool sideVisible)
{
   string name=MP+"AUTO_TL_"+tag, origin=MP+"AUTO_TL_ORIGIN_"+tag;
   if(!g_showAutoTL || !sideVisible || !TrendNearNow(tr)) { ObjectDelete(0,name); ObjectDelete(0,origin); return; }
   if(ObjectFind(0,name)<0) ObjectCreate(0,name,OBJ_TREND,0,tr.t0,tr.p0,tr.t1,tr.p1);
   ObjectMove(0,name,0,tr.t0,tr.p0); ObjectMove(0,name,1,tr.t1,tr.p1);
   ObjectSetInteger(0,name,OBJPROP_RAY_RIGHT,true); ObjectSetInteger(0,name,OBJPROP_RAY_LEFT,false);
   ObjectSetInteger(0,name,OBJPROP_COLOR,col); ObjectSetInteger(0,name,OBJPROP_STYLE,style); ObjectSetInteger(0,name,OBJPROP_WIDTH,1);
   ObjectSetInteger(0,name,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,name,OBJPROP_HIDDEN,true);
   ObjectSetString(0,name,OBJPROP_TOOLTIP,tag+" candidate | origin "+TimeToString(tr.t0,TIME_DATE|TIME_MINUTES)+" | review manually");
   if(!MarkTrendOrigins) { ObjectDelete(0,origin); return; }
   if(ObjectFind(0,origin)<0) ObjectCreate(0,origin,OBJ_ARROW,0,tr.t0,tr.p0);
   ObjectMove(0,origin,0,tr.t0,tr.p0); ObjectSetInteger(0,origin,OBJPROP_ARROWCODE,159);
   ObjectSetInteger(0,origin,OBJPROP_COLOR,col); ObjectSetInteger(0,origin,OBJPROP_WIDTH,1);
   ObjectSetInteger(0,origin,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,origin,OBJPROP_HIDDEN,true);
   ObjectSetString(0,origin,OBJPROP_TOOLTIP,tag+" trend origin (first selected anchor)");
}
string LevelDetails(const KeyCandidate &a[])
{
   string t=""; for(int i=0;i<3;i++) if(a[i].valid) t+=(t==""?"":" | ")+IntegerToString(i+1)+" "+a[i].tf+" "+a[i].kind+" "+P(a[i].price)+" R"+IntegerToString(a[i].reactions)+" T"+IntegerToString(a[i].retests);
   return t==""?"none within zone":t;
}
string TrendDetails(const TrendCandidate &a[])
{
   string r=""; datetime start=0,end=0; string status="";
   if(!SessionWindow(start,end,status)) return "session closed / unavailable";
   for(int i=0;i<3;i++) if(TrendNearNow(a[i]))
   {
      datetime near=(datetime)MathMax((double)start,MathMin((double)(end-1),(double)a[i].crossing));
      r+=(r==""?"":" | ")+(i==0?"H1":(i==1?"H4":"D1"))+" C"+IntegerToString(a[i].contacts)+" B"+IntegerToString(a[i].breaks)+" near "+TimeToString(near,TIME_DATE|TIME_MINUTES);
   }
   return r==""?"none found":r;
}
void ResetSetup()
{
   setup.valid=false; setup.direction=0; setup.signalClose=0; setup.expires=0;
   setup.entry=0; setup.stop=0; setup.target=0; setup.rr=0; setup.entryOrigin=0; setup.stopOrigin=0; setup.targetOrigin=0; setup.stopSource=""; setup.category=""; setup.reason="No confirmed setup"; setup.ray=false;
}
// Evaluate latest completed H4. No orders are placed and no actual fills inferred.
void BuildSetup(const MqlRates &h4[],const MqlRates &h1[],const MqlTick &tick)
{
   ResetSetup();
   int n=ArraySize(h4); int k=n-2;
   if(k<SwingLeft+SwingRight+2 || currentATR<=0) { setup.reason="Insufficient H4 bars"; return; }
   datetime start=h4[k].time, closeTime=start+PeriodSeconds(PERIOD_H4);
   // If the next bar opened after a market gap, an old signal must not be restarted.
   if(h4[k+1].time!=closeTime) { setup.reason="Market gap / H4 boundary mismatch; wait"; return; }
   if(TimeCurrent()<closeTime || TimeCurrent()>=closeTime+PeriodSeconds(PERIOD_H4)) { setup.reason="Previous H4 signal window expired"; return; }
   if(dayState.direction==0) { setup.reason="Daily storyline unknown; no direction signal"; return; }
   if(dayState.review) { setup.reason="Daily storyline needs review; no plan"; return; }
   // Compare with zones known before the rejection candle opened.
   // Select nearest potential support to the candle low and resistance to its high.
   Zone support=NearestZone(h4,k-1,1,h4[k].close,halfWidth);
   Zone resistance=NearestZone(h4,k-1,-1,h4[k].close,halfWidth);
   bool bullReject=support.valid && h4[k].low<=support.price+halfWidth && h4[k].close>support.price;
   bool bearReject=resistance.valid && h4[k].high>=resistance.price-halfWidth && h4[k].close<resistance.price;
   bool bull=bullReject && H1EntryBreak(h1,start,closeTime,1);
   bool bear=bearReject && H1EntryBreak(h1,start,closeTime,-1);
   if(bull && bear) { setup.reason="Both directions confirmed: ambiguous; wait"; return; }
   if(!bull && !bear)
   {
      if(bullReject || bearReject) setup.reason="H4 rejection; no matching same-H4 H1 break";
      else setup.reason="No eligible H4 rejection on last close";
      return;
   }
   int dir=bull ? 1 : -1; Zone z=bull ? support : resistance;
   double entry=z.price;
   KeyCandidate confirmed[3];
   if(confirmedCacheTime!=closeTime || confirmedCacheSide!=dir || confirmedCacheZone!=z.price)
   {
      RankLevels(z,dir,closeTime,confirmedCache);
      confirmedCacheTime=closeTime; confirmedCacheSide=dir; confirmedCacheZone=z.price;
   }
   for(int ci=0;ci<3;ci++) confirmed[ci]=confirmedCache[ci];
   int chosen=-1;
   for(int ci=0;ci<3;ci++)
      if(confirmed[ci].valid && (RefineEntryOnH1 || confirmed[ci].tf!="H1")) { chosen=ci; break; }
   bool refined=chosen>=0;
   if(refined) entry=confirmed[chosen].price;
   entry=RoundPrice(entry);
   bool stopFromWick=dir>0 ? h4[k].low<=z.price-halfWidth : h4[k].high>=z.price+halfWidth;
   double stop=dir>0 ? RoundPrice(MathMin(h4[k].low,z.price-halfWidth)-currentATR*StopATRBuffer) : RoundPrice(MathMax(h4[k].high,z.price+halfWidth)+currentATR*StopATRBuffer);
   // Determine first opposing H4 level as known at the close, not a fixed RR.
   Zone target=NearestZone(h4,k,-dir,entry,halfWidth);
   if(!target.valid) { setup.reason="No valid opposing H4 target"; return; }
   // Aim at the near edge of the opposing zone.
   double tp=RoundPrice(target.price-dir*halfWidth);
   double risk=dir*(entry-stop), reward=dir*(tp-entry);
   if(risk<=tickSize || reward<=0) { setup.reason="Invalid stop or target geometry"; return; }
   double rr=reward/risk;
   if(rr<MinimumRewardRisk) { setup.reason="Nearest opposing zone offers insufficient R:R"; return; }
   bool ray=false;
   if(ValidateRaysOnH4) ray=HasNearbyRay(dir,entry,currentATR,closeTime,h4,PeriodSeconds(PERIOD_H4));
   else ray=HasNearbyRay(dir,entry,currentATR,closeTime,h1,PeriodSeconds(PERIOD_H1));
   if(RequireRayConfluence && !ray) { setup.reason="No matching user ray near zone"; return; }
   setup.valid=true; setup.direction=dir; setup.signalClose=closeTime; setup.expires=closeTime+PeriodSeconds(PERIOD_H4);
   setup.entry=entry; setup.stop=stop; setup.target=tp; setup.rr=rr; setup.ray=ray;
   setup.entryOrigin=refined?confirmed[chosen].origin:h4[z.index].time;
   setup.stopOrigin=stopFromWick?h4[k].time:h4[z.index].time;
   setup.stopSource=stopFromWick?"H4 rejection wick + buffer":"H4 zone edge + buffer";
   setup.targetOrigin=h4[target.index].time;
   setup.category=(dir==dayState.direction ? "DAILY-ALIGNED" : "COUNTER-DAILY OBSTACLE / HIGHER RISK");
   setup.reason=refined ? "Confirmed H4/H1; entry at ranked "+confirmed[chosen].tf+" "+confirmed[chosen].kind : "Confirmed H4/H1; no ranked candidate, H4 pivot fallback";
   // If price has moved through stop/target, the hypothetical idea is stale.
   if((dir>0 && (tick.bid<=stop || tick.bid>=tp || h4[k+1].low<=stop || h4[k+1].high>=tp)) ||
      (dir<0 && (tick.ask>=stop || tick.ask<=tp || h4[k+1].high>=stop || h4[k+1].low<=tp)))
   { ResetSetup(); setup.reason="Plan invalidated / target passed; wait for new setup"; return; }
   // A bar's bid low/high cannot prove an executable buy/short fill; only warn.
   if((dir>0 && h4[k+1].low<=entry) || (dir<0 && h4[k+1].high>=entry))
      setup.reason+=" | possible touch; verify bid/ask";
}
void DeleteOwned() { ObjectsDeleteAll(0,MP); }
int DashboardY() { return PanelTop+82; }
void PanelBackgroundBox()
{
   string n=MP+"PANEL";
   if(!g_panelExpanded) { ObjectDelete(0,n); return; }
   if(ObjectFind(0,n)<0) ObjectCreate(0,n,OBJ_RECTANGLE_LABEL,0,0,0);
   int chartWidth=(int)ChartGetInteger(0,CHART_WIDTH_IN_PIXELS,0);
   int width=PanelWidth;
   if(chartWidth>0 && width>chartWidth-PanelRight-2) width=MathMax(100,chartWidth-PanelRight-2);
   ObjectSetInteger(0,n,OBJPROP_CORNER,CORNER_RIGHT_UPPER);
   ObjectSetInteger(0,n,OBJPROP_XDISTANCE,PanelRight);
   ObjectSetInteger(0,n,OBJPROP_YDISTANCE,DashboardY()-6);
   ObjectSetInteger(0,n,OBJPROP_XSIZE,width);
   ObjectSetInteger(0,n,OBJPROP_YSIZE,710);
   ObjectSetInteger(0,n,OBJPROP_BGCOLOR,PanelBackground);
   ObjectSetInteger(0,n,OBJPROP_BORDER_TYPE,BORDER_FLAT);
   ObjectSetInteger(0,n,OBJPROP_COLOR,C'80,90,105');
   ObjectSetInteger(0,n,OBJPROP_BACK,false);
   ObjectSetInteger(0,n,OBJPROP_SELECTABLE,false);
   ObjectSetInteger(0,n,OBJPROP_HIDDEN,true);
   ObjectSetInteger(0,n,OBJPROP_ZORDER,0);
}
void TextLabel(const string name,const string text,const int y,const color col)
{
   string n=MP+name;
   if(!g_panelExpanded) { ObjectDelete(0,n); return; }
   if(ObjectFind(0,n)<0) ObjectCreate(0,n,OBJ_LABEL,0,0,0);
   ObjectSetInteger(0,n,OBJPROP_CORNER,CORNER_RIGHT_UPPER);
   ObjectSetInteger(0,n,OBJPROP_ANCHOR,ANCHOR_RIGHT_UPPER);
   ObjectSetInteger(0,n,OBJPROP_XDISTANCE,PanelRight+8);
   ObjectSetInteger(0,n,OBJPROP_YDISTANCE,y);
   ObjectSetInteger(0,n,OBJPROP_COLOR,col);
   ObjectSetInteger(0,n,OBJPROP_FONTSIZE,9);
   ObjectSetInteger(0,n,OBJPROP_HIDDEN,true);
   ObjectSetInteger(0,n,OBJPROP_SELECTABLE,false);
   ObjectSetInteger(0,n,OBJPROP_ZORDER,10);
   ObjectSetString(0,n,OBJPROP_FONT,"Consolas"); ObjectSetString(0,n,OBJPROP_TEXT,text);
}
// Independent of the expanded log and the chart-level label toggle. The badge
// reports the same computed storyline as the dashboard, not candle colour.
void DrawDailyStoryCentre()
{
   string box=MP+"DAILY_STORY_CENTRE_BG", label=MP+"DAILY_STORY_CENTRE";
   if(!ShowDailyStoryLabel) { ObjectDelete(0,box); ObjectDelete(0,label); return; }
   int w=(int)ChartGetInteger(0,CHART_WIDTH_IN_PIXELS,0);
   int h=(int)ChartGetInteger(0,CHART_HEIGHT_IN_PIXELS,0);
   if(w<120 || h<60) { ObjectDelete(0,box); ObjectDelete(0,label); return; }
   int bw=(int)MathMin(260,w-8), bh=24;
   int cx=(int)MathMax(bw/2,MathMin(w-bw/2,(double)w/2+DailyStoryOffsetX));
   int cy=(int)MathMax(bh/2,MathMin(h-bh/2,(double)h-30-bh/2+DailyStoryOffsetY));
   string state=historyReady ? StoryDirection(dayState) : "UNKNOWN / NO DATA";
   color text=(!historyReady || dayState.direction==0 || dayState.review) ? clrWhite : (dayState.direction>0 ? clrPaleGreen : clrSalmon);
   if(ObjectFind(0,box)<0) ObjectCreate(0,box,OBJ_RECTANGLE_LABEL,0,0,0);
   ObjectSetInteger(0,box,OBJPROP_CORNER,CORNER_LEFT_UPPER);
   ObjectSetInteger(0,box,OBJPROP_XDISTANCE,cx-bw/2); ObjectSetInteger(0,box,OBJPROP_YDISTANCE,cy-bh/2);
   ObjectSetInteger(0,box,OBJPROP_XSIZE,bw); ObjectSetInteger(0,box,OBJPROP_YSIZE,bh);
   ObjectSetInteger(0,box,OBJPROP_BGCOLOR,C'25,32,44'); ObjectSetInteger(0,box,OBJPROP_COLOR,C'100,115,135');
   ObjectSetInteger(0,box,OBJPROP_BORDER_TYPE,BORDER_FLAT); ObjectSetInteger(0,box,OBJPROP_BACK,false);
   ObjectSetInteger(0,box,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,box,OBJPROP_HIDDEN,true);
   if(ObjectFind(0,label)<0) ObjectCreate(0,label,OBJ_LABEL,0,0,0);
   ObjectSetInteger(0,label,OBJPROP_CORNER,CORNER_LEFT_UPPER); ObjectSetInteger(0,label,OBJPROP_ANCHOR,ANCHOR_CENTER);
   ObjectSetInteger(0,label,OBJPROP_XDISTANCE,cx); ObjectSetInteger(0,label,OBJPROP_YDISTANCE,cy);
   ObjectSetInteger(0,label,OBJPROP_COLOR,text); ObjectSetInteger(0,label,OBJPROP_FONTSIZE,9);
   ObjectSetInteger(0,label,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,label,OBJPROP_HIDDEN,true);
   ObjectSetString(0,label,OBJPROP_FONT,"Arial");
   ObjectSetString(0,label,OBJPROP_TEXT,"DAILY STORY: "+state);
   ObjectSetString(0,label,OBJPROP_TOOLTIP,"Computed D1 storyline; not the current candle colour or an entry signal.");
}
// Horizontal price ray begins at the actual source candle, not at the
// confirmation time. It is a present-day visual and is NOT a past signal.
void HLine(const string tag,const double price,const color col,const ENUM_LINE_STYLE style,const datetime origin)
{
   string n=MP+tag;
   if(!g_showLabels || price<=0 || (LevelsFromOrigin && origin<=0)) { ObjectDelete(0,n); return; }
   ENUM_OBJECT wanted=LevelsFromOrigin?OBJ_TREND:OBJ_HLINE;
   int spacing=(int)MathMax(60,PeriodSeconds((ENUM_TIMEFRAMES)_Period));
   if(ObjectFind(0,n)>=0 && (ENUM_OBJECT)ObjectGetInteger(0,n,OBJPROP_TYPE)!=wanted) ObjectDelete(0,n);
   if(ObjectFind(0,n)<0)
   {
      if(wanted==OBJ_TREND) ObjectCreate(0,n,OBJ_TREND,0,origin,price,origin+spacing,price);
      else ObjectCreate(0,n,OBJ_HLINE,0,0,price);
   }
   if(wanted==OBJ_TREND)
   {
      // At least one displayed-chart period apart avoids both anchor points
      // collapsing onto one D1/W1 chart bar at common zoom levels.
      ObjectMove(0,n,0,origin,price); ObjectMove(0,n,1,origin+spacing,price);
      ObjectSetInteger(0,n,OBJPROP_RAY_LEFT,false); ObjectSetInteger(0,n,OBJPROP_RAY_RIGHT,true);
   }
   else ObjectSetDouble(0,n,OBJPROP_PRICE,price);
   ObjectSetInteger(0,n,OBJPROP_COLOR,col); ObjectSetInteger(0,n,OBJPROP_STYLE,style);
   ObjectSetInteger(0,n,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,n,OBJPROP_HIDDEN,true);
   ObjectSetInteger(0,n,OBJPROP_TIMEFRAMES,OBJ_ALL_PERIODS);
   ObjectSetString(0,n,OBJPROP_TOOLTIP,tag+" | source candle "+TimeToString(origin,TIME_DATE|TIME_MINUTES)+" | displayed now, not a historical signal");
}
void ZoneRect(const string tag,const Zone &z,const double width,const color col,const datetime until)
{
   string n=MP+tag;
   if(!z.valid) { ObjectDelete(0,n); return; }
   if(ObjectFind(0,n)<0) ObjectCreate(0,n,OBJ_RECTANGLE,0,z.formed,z.price+width,until,z.price-width);
   ObjectMove(0,n,0,z.formed,z.price+width); ObjectMove(0,n,1,until,z.price-width);
   ObjectSetInteger(0,n,OBJPROP_COLOR,col); ObjectSetInteger(0,n,OBJPROP_FILL,false);
   ObjectSetInteger(0,n,OBJPROP_BACK,true); ObjectSetInteger(0,n,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,n,OBJPROP_HIDDEN,true);
}
// Left-column label queue. Price labels are separated vertically, with short
// colour-matched leaders pointing to their true price height. Trend labels show
// the ray's price at current time; a horizontal leader would misrepresent a ray.
struct LabelRequest { string tag; string caption; double level; color col; int trueY; bool trend; datetime origin; };
LabelRequest labelQueue[];
void BeginChartLabels() { ArrayResize(labelQueue,0); }
void ChartLevelLabel(const string tag,const string caption,const double level,const color col,const int lane,const datetime origin=0)
{
   string n=MP+"CHART_LABEL_"+tag, guide=MP+"LABEL_GUIDE_"+tag;
   if(!g_showLabels || level<=0 || caption=="") { ObjectDelete(0,n); ObjectDelete(0,guide); return; }
   int width=(int)ChartGetInteger(0,CHART_WIDTH_IN_PIXELS,0), height=(int)ChartGetInteger(0,CHART_HEIGHT_IN_PIXELS,0);
   if(width<250 || height<80) { ObjectDelete(0,n); ObjectDelete(0,guide); return; }
   int sub=0, xx=0, yy=0; datetime visibleTime=0; double unused=0;
   if(!ChartXYToTimePrice(0,20,height/2,sub,visibleTime,unused) || sub!=0 ||
      !ChartTimePriceToXY(0,0,visibleTime,level,xx,yy) || yy<0 || yy>=height)
   { ObjectDelete(0,n); ObjectDelete(0,guide); return; }
   int k=ArraySize(labelQueue); ArrayResize(labelQueue,k+1);
   labelQueue[k].tag=tag; labelQueue[k].caption=caption; labelQueue[k].level=level;
   labelQueue[k].col=col; labelQueue[k].trueY=yy; labelQueue[k].trend=(StringFind(tag,"AUTO_")==0); labelQueue[k].origin=origin;
}
void FlushChartLabels()
{
   int n=ArraySize(labelQueue), height=(int)ChartGetInteger(0,CHART_HEIGHT_IN_PIXELS,0), width=(int)ChartGetInteger(0,CHART_WIDTH_IN_PIXELS,0);
   if(n==0 || !g_showLabels) return;
   for(int i=0;i<n;i++) for(int j=i+1;j<n;j++)
      if(labelQueue[j].trueY<labelQueue[i].trueY) { LabelRequest temp=labelQueue[i]; labelQueue[i]=labelQueue[j]; labelQueue[j]=temp; }
   int row=LabelRowHeight, top=LabelTopReserve, bottom=height-row-2;
   int capacity=bottom>=top ? (bottom-top)/row+1 : 0;
   int shown=MathMin(n,capacity);
   // Remove overflow labels if the chart is too short; see the log for all.
   for(int i=shown;i<n;i++) { ObjectDelete(0,MP+"CHART_LABEL_"+labelQueue[i].tag); ObjectDelete(0,MP+"LABEL_GUIDE_"+labelQueue[i].tag); }
   if(shown<=0) return;
   int positions[]; ArrayResize(positions,shown);
   for(int i=0;i<shown;i++)
   {
      positions[i]=MathMax(top,labelQueue[i].trueY-row/2);
      if(i>0) positions[i]=MathMax(positions[i],positions[i-1]+row);
   }
   if(positions[shown-1]>bottom)
   {
      positions[shown-1]=bottom;
      for(int i=shown-2;i>=0;i--) positions[i]=MathMin(positions[i],positions[i+1]-row);
   }
   for(int i=0;i<shown;i++)
   {
      string name=MP+"CHART_LABEL_"+labelQueue[i].tag;
      if(ObjectFind(0,name)<0) ObjectCreate(0,name,OBJ_LABEL,0,0,0);
      ObjectSetInteger(0,name,OBJPROP_CORNER,CORNER_LEFT_UPPER); ObjectSetInteger(0,name,OBJPROP_ANCHOR,ANCHOR_LEFT_UPPER);
      ObjectSetInteger(0,name,OBJPROP_XDISTANCE,LabelLeftPadding); ObjectSetInteger(0,name,OBJPROP_YDISTANCE,positions[i]);
      ObjectSetInteger(0,name,OBJPROP_COLOR,labelQueue[i].col); ObjectSetInteger(0,name,OBJPROP_FONTSIZE,8);
      ObjectSetInteger(0,name,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,name,OBJPROP_HIDDEN,true); ObjectSetInteger(0,name,OBJPROP_ZORDER,9);
      ObjectSetString(0,name,OBJPROP_FONT,"Arial Bold"); ObjectSetString(0,name,OBJPROP_TEXT,labelQueue[i].caption+" "+P(labelQueue[i].level));
      string guide=MP+"LABEL_GUIDE_"+labelQueue[i].tag;
      if(labelQueue[i].trend || width<LabelGuideStart+50) { ObjectDelete(0,guide); continue; }
      int sub1=0,sub2=0; datetime t1=0,t2=0; double p1=0,p2=0;
      if(!ChartXYToTimePrice(0,LabelGuideStart,positions[i]+row/2,sub1,t1,p1) ||
         !ChartXYToTimePrice(0,LabelGuideStart+35,labelQueue[i].trueY,sub2,t2,p2) || sub1!=0 || sub2!=0 || t1==t2)
      { ObjectDelete(0,guide); continue; }
      // Do not point a short leader to empty space before a ray begins.
      if(LevelsFromOrigin && labelQueue[i].origin>0 && t2<labelQueue[i].origin) { ObjectDelete(0,guide); continue; }
      if(ObjectFind(0,guide)<0) ObjectCreate(0,guide,OBJ_TREND,0,t1,p1,t2,labelQueue[i].level);
      ObjectMove(0,guide,0,t1,p1); ObjectMove(0,guide,1,t2,labelQueue[i].level);
      ObjectSetInteger(0,guide,OBJPROP_RAY_RIGHT,false); ObjectSetInteger(0,guide,OBJPROP_RAY_LEFT,false);
      ObjectSetInteger(0,guide,OBJPROP_COLOR,labelQueue[i].col); ObjectSetInteger(0,guide,OBJPROP_STYLE,STYLE_DOT);
      ObjectSetInteger(0,guide,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,guide,OBJPROP_HIDDEN,true);
   }
}
// Compact, independently clickable controls remain visible when the detailed
// dashboard and/or price labels are hidden. They do not change signal logic.
void ControlButton(const string tag,const string caption,const int right,const int width,const int yOffset=0)
{
   string n=MP+tag;
   if(ObjectFind(0,n)<0) ObjectCreate(0,n,OBJ_BUTTON,0,0,0);
   int chartWidth=(int)ChartGetInteger(0,CHART_WIDTH_IN_PIXELS,0);
   int xpos=MathMax(0,chartWidth-right-width);
   ObjectSetInteger(0,n,OBJPROP_CORNER,CORNER_LEFT_UPPER);
   ObjectSetInteger(0,n,OBJPROP_XDISTANCE,xpos);
   ObjectSetInteger(0,n,OBJPROP_YDISTANCE,PanelTop+yOffset);
   ObjectSetInteger(0,n,OBJPROP_XSIZE,width);
   ObjectSetInteger(0,n,OBJPROP_YSIZE,22);
   ObjectSetInteger(0,n,OBJPROP_COLOR,clrWhite);
   ObjectSetInteger(0,n,OBJPROP_BGCOLOR,C'35,45,60');
   ObjectSetInteger(0,n,OBJPROP_BORDER_COLOR,C'100,115,135');
   ObjectSetInteger(0,n,OBJPROP_FONTSIZE,8);
   ObjectSetInteger(0,n,OBJPROP_SELECTABLE,false);
   ObjectSetInteger(0,n,OBJPROP_HIDDEN,true);
   ObjectSetInteger(0,n,OBJPROP_STATE,false);
   ObjectSetInteger(0,n,OBJPROP_ZORDER,100);
   ObjectSetString(0,n,OBJPROP_TEXT,caption);
}
#define CF_CHART 0
#define CF_NOW TimeCurrent()
#include "snr_confluence.mqh"
#include "asian_liquidity.mqh"
#include "auto_zones.mqh"

void DrawControls()
{
   ControlButton("BTN_LOG",g_panelExpanded ? "HIDE LOG" : "SHOW LOG",PanelRight,88);
   ControlButton("BTN_LABELS",g_showLabels ? "HIDE LABELS" : "SHOW LABELS",PanelRight+94,110);
   string status=!historyReady ? "NO DATA 1.32" : (!VisiblePlan() ? "WAIT 1.32" : (setup.direction>0 ? "BUY 1.32" : "SELL 1.32"));
   ControlButton("BADGE",status,PanelRight+210,100);
   // A second compact row keeps the additional controls away from the badge.
   ControlButton("BTN_AUTO_TL",g_showAutoTL ? "HIDE TRENDLINES" : "SHOW TRENDLINES",PanelRight,145,26);
   ControlButton("BTN_OBSTACLES",g_showObstacles ? "HIDE OBSTACLE ENTRIES" : "SHOW OBSTACLE ENTRIES",PanelRight+151,185,26);
   ControlButton("BTN_RECT",cfDrawing ? "CANCEL RECT" : "RECTANGLE",PanelRight,145,52);
   ControlButton("BTN_RECT_VIS",cfRectVisible ? "HIDE RECTANGLE" : "SHOW RECTANGLE",PanelRight+151,145,52);
   color bg=!historyReady || !VisiblePlan() ? C'80,85,95' : (setup.direction>0 ? C'0,115,75' : C'170,50,60');
   ObjectSetInteger(0,MP+"BADGE",OBJPROP_BGCOLOR,bg);
}
void DrawPlan()
{
   HLine("ENTRY",VisiblePlan()?setup.entry:0,clrDodgerBlue,STYLE_SOLID,setup.entryOrigin);
   HLine("STOP",VisiblePlan()?setup.stop:0,clrTomato,STYLE_DASH,setup.stopOrigin);
   HLine("TARGET",VisiblePlan()?setup.target:0,clrMediumSeaGreen,STYLE_DASH,setup.targetOrigin);
   string profit=MP+"PLAN_PROFIT", loss=MP+"PLAN_LOSS";
   if(!VisiblePlan() || !g_showLabels) { ObjectDelete(0,profit); ObjectDelete(0,loss); return; }
   datetime right=setup.expires;
   if(ObjectFind(0,profit)<0) ObjectCreate(0,profit,OBJ_RECTANGLE,0,setup.signalClose,setup.entry,right,setup.target);
   if(ObjectFind(0,loss)<0) ObjectCreate(0,loss,OBJ_RECTANGLE,0,setup.signalClose,setup.entry,right,setup.stop);
   ObjectMove(0,profit,0,setup.signalClose,setup.entry); ObjectMove(0,profit,1,right,setup.target);
   ObjectMove(0,loss,0,setup.signalClose,setup.entry); ObjectMove(0,loss,1,right,setup.stop);
   ObjectSetInteger(0,profit,OBJPROP_COLOR,C'130,185,165'); ObjectSetInteger(0,loss,OBJPROP_COLOR,C'210,145,150');
   ObjectSetInteger(0,profit,OBJPROP_FILL,false); ObjectSetInteger(0,loss,OBJPROP_FILL,false);
   ObjectSetInteger(0,profit,OBJPROP_BACK,true); ObjectSetInteger(0,loss,OBJPROP_BACK,true);
   ObjectSetInteger(0,profit,OBJPROP_SELECTABLE,false); ObjectSetInteger(0,loss,OBJPROP_SELECTABLE,false);
   ObjectSetInteger(0,profit,OBJPROP_HIDDEN,true); ObjectSetInteger(0,loss,OBJPROP_HIDDEN,true);
}
#include "touched_levels.mqh"
#include "key_alarm.mqh"

void Render(const MqlTick &tick)
{
   datetime now=TimeCurrent(), right=now+PeriodSeconds(PERIOD_H4)*12;
   bool showBuy=SideVisible(1), showSell=SideVisible(-1), showPlan=VisiblePlan();
   bool hiddenPlan=historyReady && setup.valid && !showPlan;
   // W1: purple dotted. D1: orange dash-dot. H4: green/red outlined zones.
   HLine("W_SUPPORT",weekState.support,WeeklyLevelColor,STYLE_DOT,weekState.supportOrigin);
   HLine("W_RESIST",weekState.resistance,WeeklyLevelColor,STYLE_DOT,weekState.resistanceOrigin);
   HLine("D_SUPPORT",dayState.support,DailyLevelColor,STYLE_DASHDOT,dayState.supportOrigin);
   HLine("D_RESIST",dayState.resistance,DailyLevelColor,STYLE_DASHDOT,dayState.resistanceOrigin);
   // Replace broad zone boxes with ranked key-level guides. Zones remain the
   // internal context for rejection and ranking; guides are not entry signals.
   ObjectDelete(0,MP+"H4_SUPPORT"); ObjectDelete(0,MP+"H4_RESIST");
   ObjectDelete(0,MP+"H4_BUY_CENTER"); ObjectDelete(0,MP+"H4_SELL_CENTER");
   DrawPlan();
   UpdateAutoTrends();
   CFRender(tick.bid);
   AsianLiquidityRender();
   AutoZoneRender();
   TouchedValidate();
   KeyAlarmValidate();
   BeginChartLabels();
   for(int i=0;i<3;i++)
   {
      string num=IntegerToString(i+1);
      color buyCol=TouchedColor(1,buyLevels[i],SupportColor), sellCol=TouchedColor(-1,sellLevels[i],ResistanceColor);
      HLine("BUY_KEY_"+num,ShowAutoZoneRectangles?0:(showBuy && buyLevels[i].valid?buyLevels[i].price:0),buyCol,STYLE_DOT,buyLevels[i].origin);
      HLine("SELL_KEY_"+num,ShowAutoZoneRectangles?0:(showSell && sellLevels[i].valid?sellLevels[i].price:0),sellCol,STYLE_DOT,sellLevels[i].origin);
      ChartLevelLabel("BUY_KEY_"+num,"BUY CAND "+num+" "+buyLevels[i].tf+" "+buyLevels[i].kind+(TouchedIs(1,buyLevels[i])?" / TOUCHED":""),showBuy && buyLevels[i].valid?buyLevels[i].price:0,buyCol,2,buyLevels[i].origin);
      ChartLevelLabel("SELL_KEY_"+num,"SELL CAND "+num+" "+sellLevels[i].tf+" "+sellLevels[i].kind+(TouchedIs(-1,sellLevels[i])?" / TOUCHED":""),showSell && sellLevels[i].valid?sellLevels[i].price:0,sellCol,2,sellLevels[i].origin);
      string tf=i==0?"H1":(i==1?"H4":"D1");
      color col=i==0?CFH1Color:(i==1?CFH4Color:TrendDailyColor);
      ENUM_LINE_STYLE st=i==0?STYLE_SOLID:(i==1?STYLE_DASH:STYLE_DASHDOT);
      AutoTrendObject("BUY_"+tf,buyTrends[i],col,st,showBuy);
      AutoTrendObject("SELL_"+tf,sellTrends[i],col,st,showSell);
      double bp=0,sp=0;
      if(g_showAutoTL && showBuy && TrendNearNow(buyTrends[i]))
         bp=buyTrends[i].p0+(buyTrends[i].p1-buyTrends[i].p0)*(double)(now-buyTrends[i].t0)/(double)(buyTrends[i].t1-buyTrends[i].t0);
      if(g_showAutoTL && showSell && TrendNearNow(sellTrends[i]))
         sp=sellTrends[i].p0+(sellTrends[i].p1-sellTrends[i].p0)*(double)(now-sellTrends[i].t0)/(double)(sellTrends[i].t1-sellTrends[i].t0);
      // Passing zero removes any old TL label/guide. AutoTrendObject and alert
      // monitoring above/below are intentionally independent of this input.
      ChartLevelLabel("AUTO_BUY_"+tf,"BUY "+tf+" TL NOW",ShowTrendlinePriceLabels?bp:0,col,0);
      ChartLevelLabel("AUTO_SELL_"+tf,"SELL "+tf+" TL NOW",ShowTrendlinePriceLabels?sp:0,col,0);
   }
   TouchedDrawExtra();
   ObjectDelete(0,MP+"AUTO_TL_H1"); ObjectDelete(0,MP+"AUTO_TL_H4"); ObjectDelete(0,MP+"AUTO_TL_D1");
   ChartLevelLabel("AUTO_H1","",0,TrendH1Color,4); ChartLevelLabel("AUTO_H4","",0,TrendH4Color,4); ChartLevelLabel("AUTO_D1","",0,TrendDailyColor,4);
   ChartLevelLabel("W_SUP",tick.bid<weekState.support?"W1 support / PRICE BELOW":"W1 SUPPORT",weekState.support,WeeklyLevelColor,0,weekState.supportOrigin);
   ChartLevelLabel("W_RES",tick.bid>weekState.resistance?"W1 resistance / PRICE ABOVE":"W1 RESISTANCE",weekState.resistance,WeeklyLevelColor,0,weekState.resistanceOrigin);
   ChartLevelLabel("D_SUP",ManualDailySupport>0 ? "MANUAL D1 SUPPORT" : (tick.bid<dayState.support?"D1 support / PRICE BELOW":"D1 SUPPORT"),dayState.support,DailyLevelColor,1,dayState.supportOrigin);
   ChartLevelLabel("D_RES",tick.bid>dayState.resistance?"D1 resistance / PRICE ABOVE":"D1 RESISTANCE",dayState.resistance,DailyLevelColor,1,dayState.resistanceOrigin);
   ChartLevelLabel("H4_SUP","",0,SupportColor,2);
   ChartLevelLabel("H4_RES","",0,ResistanceColor,2);
   ChartLevelLabel("ENTRY","PLAN ENTRY",showPlan?setup.entry:0,clrDodgerBlue,3,setup.entryOrigin);
   ChartLevelLabel("STOP","PLAN STOP",showPlan?setup.stop:0,clrFireBrick,3,setup.stopOrigin);
   ChartLevelLabel("TARGET","PLAN TARGET",showPlan?setup.target:0,clrForestGreen,3,setup.targetOrigin);
   FlushChartLabels();
   PanelBackgroundBox();
   DrawControls();
   TextLabel("HEAD","MONEYPRINTER SNR v1.32  |  LEVELS AND CONFIRMATION",DashboardY(),clrGold);
   TextLabel("W","WEEKLY STORYLINE: "+StoryDirection(weekState),DashboardY()+18,clrWhite);
   TextLabel("WL","W1 support: "+(weekState.support>0?P(weekState.support):"not found")+"   W1 resistance: "+(weekState.resistance>0?P(weekState.resistance):"not found")+"  [purple dotted]",DashboardY()+36,C'205,185,255');
   TextLabel("D","DAILY STORYLINE: "+StoryDirection(dayState),DashboardY()+54,clrWhite);
   TextLabel("DL",(ManualDailySupport>0?"MANUAL D1 support: ":"D1 support: ")+(dayState.support>0?P(dayState.support):"not found")+"   D1 resistance: "+(dayState.resistance>0?P(dayState.resistance):"not found")+"  [orange dash-dot]",DashboardY()+72,C'255,205,140');
   string buyArea=!showBuy ? "hidden (counter-daily)" : (nearSupport.valid ? P(nearSupport.price-halfWidth)+" - "+P(nearSupport.price+halfWidth)+"  (centre "+P(nearSupport.price)+")" : "not found");
   string sellArea=!showSell ? "hidden (counter-daily)" : (nearResistance.valid ? P(nearResistance.price-halfWidth)+" - "+P(nearResistance.price+halfWidth)+"  (centre "+P(nearResistance.price)+")" : "not found");
   TextLabel("H4BUY","H4 POTENTIAL BUY AREA:  "+buyArea,DashboardY()+90,clrPaleGreen);
   TextLabel("H4SELL","H4 POTENTIAL SELL AREA: "+sellArea,DashboardY()+108,clrSalmon);
   TextLabel("EXPLAIN","Areas are not entries. Wait for H4 rejection + H1 break.",DashboardY()+126,clrSilver);
   bool atSupport=showBuy && nearSupport.valid && tick.bid>=nearSupport.price-halfWidth && tick.bid<=nearSupport.price+halfWidth;
   bool atResistance=showSell && nearResistance.valid && tick.ask>=nearResistance.price-halfWidth && tick.ask<=nearResistance.price+halfWidth;
   string touches=(atSupport && atResistance ? "both areas / ambiguous" : (atSupport ? "H4 BUY area" : (atResistance ? "H4 SELL area" : "outside nearest H4 areas")));
   TextLabel("TOUCH","Price currently: "+touches,DashboardY()+144,PanelTextColor);
   string header=hiddenPlan ? "COUNTER-DAILY PLAN HIDDEN" : (showPlan ? (setup.direction>0?"EA CONFIRMATION: BUY ":"EA CONFIRMATION: SELL ")+setup.category : "NO CONFIRMED PLAN / NO ENTRY, SL OR TP");
   TextLabel("SIGNAL",header,DashboardY()+162,showPlan ? (setup.direction>0?clrPaleGreen:clrSalmon) : clrSilver);
   TextLabel("STATUS",!historyReady ? diagnostic : (hiddenPlan ? "Obstacle entries hidden; use SHOW OBSTACLE ENTRIES" : setup.reason),DashboardY()+180,historyReady ? PanelTextColor : clrOrange);
   string plan=showPlan ? "ENTRY "+P(setup.entry)+"   STOP "+P(setup.stop)+"   TARGET "+P(setup.target)+"   R 1:"+DoubleToString(setup.rr,2) : "";
   TextLabel("PLAN",plan,DashboardY()+198,PanelTextColor);
   string distances=showPlan ? "Stop "+DoubleToString(MathAbs(setup.entry-setup.stop)/PipSize(),1)+" pips | Target "+DoubleToString(MathAbs(setup.target-setup.entry)/PipSize(),1)+" pips | pip="+P(PipSize()) : "";
   TextLabel("PIPS",distances,DashboardY()+216,clrSilver);
   string expiry=showPlan ? "Expires "+TimeToString(setup.expires,TIME_DATE|TIME_MINUTES)+" server time; no fill assumed" : "";
   TextLabel("EXP",expiry,DashboardY()+234,clrSilver);
   rayText=!ReadUserRays ? "off" : (showPlan ? (setup.ray?"unbroken near plan; review":"none near plan") : "manual review");
   TextLabel("RAYS","User rays: "+IntegerToString(CountUserRays())+" | "+rayText+" | spread "+P(tick.ask-tick.bid),DashboardY()+252,clrSilver);
   TextLabel("WCLOSE","W1 last confirmation: "+(weekState.confirmed>0?TimeToString(weekState.confirmed,TIME_DATE|TIME_MINUTES):"unknown"),DashboardY()+270,clrSilver);
   TextLabel("DCLOSE","D1 last update: "+(dayState.confirmed>0?TimeToString(dayState.confirmed,TIME_DATE|TIME_MINUTES):"unknown"),DashboardY()+288,clrSilver);
   bool oldW=weekState.confirmed>0 && now-weekState.confirmed>(long)WarnWeeklyAgeDays*86400;
   bool oldD=dayState.confirmed>0 && now-dayState.confirmed>(long)WarnDailyAgeDays*86400;
   string age="Review feed and levels; this EA does not trade.";
   if(oldW && oldD) age="W1 and D1 confirmation old: review history.";
   else if(oldW) age="W1 confirmation old: review history (not an expiry).";
   else if(oldD) age="D1 confirmation old: review history (not an expiry).";
   TextLabel("AGE",age,DashboardY()+306,oldW||oldD?clrOrange:clrSilver);
   for(int li=0;li<3;li++)
   {
      string num=IntegerToString(li+1);
      string bt=!showBuy ? "hidden (counter-daily)" : (buyLevels[li].valid ? buyLevels[li].tf+" "+buyLevels[li].kind+" "+P(buyLevels[li].price)+" R"+IntegerToString(buyLevels[li].reactions)+" T"+IntegerToString(buyLevels[li].retests) : "--");
      string st=!showSell ? "hidden (counter-daily)" : (sellLevels[li].valid ? sellLevels[li].tf+" "+sellLevels[li].kind+" "+P(sellLevels[li].price)+" R"+IntegerToString(sellLevels[li].reactions)+" T"+IntegerToString(sellLevels[li].retests) : "--");
      TextLabel("KEYBUY"+num,"BUY candidate "+num+": "+bt,DashboardY()+324+li*18,clrPaleGreen);
      TextLabel("KEYSELL"+num,"SELL candidate "+num+": "+st,DashboardY()+378+li*18,clrSalmon);
   }
   TextLabel("TLBUY","BUY TL C=contacts B=breaks: "+(showBuy ? TrendDetails(buyTrends) : "hidden (counter-daily)"),DashboardY()+432,clrSilver);
   TextLabel("TLSELL","SELL TL C=contacts B=breaks: "+(showSell ? TrendDetails(sellTrends) : "hidden (counter-daily)"),DashboardY()+450,clrSilver);
   datetime sessionStart=0,sessionEnd=0; string sessionText="";
   SessionWindow(sessionStart,sessionEnd,sessionText);
   TextLabel("AUTOTL","TL session: "+sessionText,DashboardY()+468,clrSilver);
   TextLabel("SNAPSHOT","Broker midnight: "+TimeToString(asiaSnapshot,TIME_DATE|TIME_MINUTES)+" | H1 reference "+P(asiaReferencePrice)+" at "+TimeToString(asiaReferenceTime,TIME_DATE|TIME_MINUTES),DashboardY()+486,clrSilver);
   string evidence=dayState.intradayReviewBreak ? "INTRADAY REVIEW resolved | H4 SWING close "+TimeToString(dayState.breakClose,TIME_DATE|TIME_MINUTES)+" | D1 candle not required" : dayState.confirmed>0 ? "D1 "+(dayState.direction>0?"support":"resistance")+" "+P(dayState.basis)+" ("+dayState.basisKind+")"+" | rejection "+TimeToString(dayState.rejectionStart,TIME_DATE|TIME_MINUTES)+" | H4 "+dayState.breakType+" close "+TimeToString(dayState.breakClose,TIME_DATE|TIME_MINUTES) : "D1 evidence: no complete matching event in history";
   TextLabel("D_EVIDENCE",evidence,DashboardY()+504,clrSilver);
   TextLabel("D_ORIGIN",dayState.intradayReviewBreak ? "Intraday H4 review-break basis; no completed D1 rejection asserted." : dayState.confirmed>0 ? "D1 basis known "+TimeToString(dayState.basisFormed,TIME_DATE|TIME_MINUTES)+" | flip "+(dayState.basisFlipped>0?TimeToString(dayState.basisFlipped,TIME_DATE|TIME_MINUTES):"none")+" | close "+TimeToString(dayState.confirmed,TIME_DATE|TIME_MINUTES) : "",DashboardY()+522,clrSilver);
   TextLabel("D_NOTICE",dayState.review?(dayState.reviewData?"D1 REVIEW DATA: missing H4 history; no plan":"D1 REVIEW: bias carried; waiting for H4 swing break"):(dayState.intradayReviewBreak?"D1 bias updated from H4 review break; not a completed D1 rejection":"Levels follow Bid; D1 story uses completed snapshot."),DashboardY()+540,dayState.review?clrOrange:clrSilver);
   string supTrace=ManualDailySupport>0 ? (dayState.support>0 ? "MANUAL support "+P(dayState.support)+" | not validated; does not change daily bias" : "MANUAL support not displayed: above Bid") : (dayState.support>0 ? "D1 support "+P(dayState.support)+" ("+dayState.supportKind+") | flip "+(dayState.supportFlipped>0?TimeToString(dayState.supportFlipped,TIME_DATE|TIME_MINUTES):"none")+" | rejected "+TimeToString(dayState.supportReject,TIME_DATE|TIME_MINUTES)+(dayState.supportBasis?" | bias basis":"") : "D1 support: no eligible level at or below Bid");
   string resTrace=dayState.resistance>0 ? "D1 resistance "+P(dayState.resistance)+" ("+dayState.resistanceKind+") | flip "+(dayState.resistanceFlipped>0?TimeToString(dayState.resistanceFlipped,TIME_DATE|TIME_MINUTES):"none")+" | rejected "+TimeToString(dayState.resistanceReject,TIME_DATE|TIME_MINUTES)+(dayState.resistanceBasis?" | bias basis":"") : "D1 resistance: no eligible level at or above Bid";
   TextLabel("D_SUP_TRACE",supTrace,DashboardY()+558,clrSilver);
   TextLabel("D_RES_TRACE",resTrace,DashboardY()+576,clrSilver);
   TextLabel("D_ORIGINS","D1 source candles: support "+(dayState.supportOrigin>0?TimeToString(dayState.supportOrigin,TIME_DATE|TIME_MINUTES):"--")+" | resistance "+(dayState.resistanceOrigin>0?TimeToString(dayState.resistanceOrigin,TIME_DATE|TIME_MINUTES):"--"),DashboardY()+594,clrSilver);
   string pOrigins=showPlan ? "Plan source candles: entry "+TimeToString(setup.entryOrigin,TIME_DATE|TIME_MINUTES)+" | target "+TimeToString(setup.targetOrigin,TIME_DATE|TIME_MINUTES) : "";
   TextLabel("PLAN_ORIGINS",pOrigins,DashboardY()+612,clrSilver);
   TextLabel("STOP_ORIGIN",showPlan ? "Stop basis: "+setup.stopSource+" | source "+TimeToString(setup.stopOrigin,TIME_DATE|TIME_MINUTES) : "",DashboardY()+630,clrSilver);
   string weekEvidence=weekState.confirmed>0 ? "W1 "+(weekState.direction>0?"support":"resistance")+" "+P(weekState.basis)+" | rejection "+TimeToString(weekState.rejectionStart,TIME_DATE|TIME_MINUTES)+" | D1 "+weekState.breakType+" close "+TimeToString(weekState.breakClose,TIME_DATE|TIME_MINUTES) : "W1 evidence: no complete matching event in history";
   TextLabel("W_EVIDENCE",weekEvidence,DashboardY()+648,clrSilver);
   DrawDailyStoryCentre();
   ChartRedraw();
}
void ClearLiveLevelWatches();
void ClearComputed()
{
   ArrayResize(dailyStoryLevels,0); ArrayResize(weeklyStoryLevels,0);
   ClearLiveLevelWatches();
   weekState.direction=0; weekState.support=0; weekState.resistance=0; weekState.confirmed=0; weekState.enough=false; weekState.review=false; weekState.reviewData=false; weekState.intradayReviewBreak=false; weekState.supportOrigin=0; weekState.resistanceOrigin=0;
   asiaReferencePrice=0; asiaReferenceTime=0;
   dayState.direction=0; dayState.support=0; dayState.resistance=0; dayState.confirmed=0; dayState.enough=false; dayState.review=false; dayState.reviewData=false; dayState.intradayReviewBreak=false; dayState.supportOrigin=0; dayState.resistanceOrigin=0;
   nearSupport.valid=false; nearResistance.valid=false; halfWidth=0;
   ResetSetup();
}
// Cross-watch slots. Price samples use bid; quote-side/execution is not inferred.
#define WATCH_COUNT 32
struct AlertWatch { string signature; double lastDiff; int lastSide; bool sampled; bool inBand; datetime watchSince; datetime lastBarSeen; };
AlertWatch watches[WATCH_COUNT];
#define LIVE_LEVEL_WATCH_COUNT 7
struct LiveLevelWatch { string signature; bool sampled; bool inBand; int lastSide; bool armed; datetime armedAt; };
LiveLevelWatch liveLevelWatches[LIVE_LEVEL_WATCH_COUNT];
void ClearLiveLevelWatch(const int slot)
{
   if(slot<0 || slot>=LIVE_LEVEL_WATCH_COUNT) return;
   liveLevelWatches[slot].signature=""; liveLevelWatches[slot].sampled=false;
   liveLevelWatches[slot].inBand=false; liveLevelWatches[slot].lastSide=0;
   liveLevelWatches[slot].armed=false; liveLevelWatches[slot].armedAt=0;
}
void ClearLiveLevelWatches()
{
   for(int i=0;i<LIVE_LEVEL_WATCH_COUNT;i++) ClearLiveLevelWatch(i);
}
bool g_priceAlertSession=false, g_priceSessionKnown=false;
string pendingPush[];
int pushRetries=0;
string confluenceSeen[6], manualConfluenceSeen[13];
void InitAlertState()
{
   for(int i=0;i<WATCH_COUNT;i++) { watches[i].signature=""; watches[i].sampled=false; watches[i].inBand=false; watches[i].lastSide=0; watches[i].watchSince=0; watches[i].lastBarSeen=0; }
   g_priceAlertSession=false; g_priceSessionKnown=false;
   ClearLiveLevelWatches();
   for(int i=0;i<6;i++) confluenceSeen[i]="";
   for(int i=0;i<13;i++) manualConfluenceSeen[i]="";
   ArrayResize(pendingPush,0); pushRetries=0; lastAlertKey="";
}
void AlertEvent(const string detail)
{
   string msg=_Symbol+" "+TimeToString(TimeCurrent(),TIME_MINUTES)+" server | "+detail;
   if(StringLen(msg)>240) msg=StringSubstr(msg,0,240);
   Print("MP SNR alert: ",msg);
   if(PopupAlerts) Alert(msg);
   if(PushAlerts && !(bool)MQLInfoInteger(MQL_TESTER))
   {
      int count=ArraySize(pendingPush);
      if(count>=50) { Print("MP SNR push queue full; event not queued."); return; }
      ArrayResize(pendingPush,count+1); pendingPush[count]=msg;
   }
}
void RemoveFirstPush()
{
   int n=ArraySize(pendingPush); if(n<=0) return;
   for(int i=1;i<n;i++) pendingPush[i-1]=pendingPush[i];
   ArrayResize(pendingPush,n-1); pushRetries=0;
}
void FlushPushQueue()
{
   if(!PushAlerts || ArraySize(pendingPush)==0 || (bool)MQLInfoInteger(MQL_TESTER)) return;
   if(!TerminalInfoInteger(TERMINAL_NOTIFICATIONS_ENABLED))
   { Print("MP SNR push disabled in MT5 Options > Notifications; queued event dropped."); RemoveFirstPush(); return; }
   // Shared across instances of this EA in the same terminal: at most one send
   // attempt every 12 seconds. Other EAs can still use the global MT5 quota.
   string lock="MP_SNR_LAST_PUSH_v1";
   if(!GlobalVariableCheck(lock)) GlobalVariableSet(lock,0.0);
   double previous=GlobalVariableGet(lock), now=(double)TimeLocal();
   if(now-previous<12.0 || !GlobalVariableSetOnCondition(lock,now,previous)) return;
   ResetLastError(); bool ok=SendNotification(pendingPush[0]);
   if(ok) { Print("MP SNR push accepted by terminal (delivery not guaranteed)."); RemoveFirstPush(); return; }
   int err=GetLastError(); pushRetries++; Print("MP SNR push failed, error ",err," attempt ",pushRetries);
   if(err==4516 || err==4517 || pushRetries>=3) { Print("MP SNR push event dropped after error."); RemoveFirstPush(); }
}
double RayValue(const datetime t0,const double p0,const datetime t1,const double p1,const datetime at)
{
   return t0==t1?0:p0+(p1-p0)*(double)(at-t0)/(double)(t1-t0);
}
void WatchLine(const int slot,const string identity,const string name,const double liveLine,const datetime t0,const double p0,const datetime t1,const double p1,const bool sloped,const MqlTick &tick,const bool active,const string nextStep,const bool allowLive=true)
{
   if(slot<0 || slot>=WATCH_COUNT) return;
   if(!active || liveLine<=0 || !historyReady) { watches[slot].signature=""; watches[slot].sampled=false; return; }
   double diff=tick.bid-liveLine, band=MathMax(tickSize*AlertTouchTicks,0.0);
   datetime currentBar=iTime(_Symbol,PERIOD_H1,0);
   if(watches[slot].signature!=identity)
   {
      watches[slot].signature=identity; watches[slot].lastDiff=diff; watches[slot].sampled=true;
      watches[slot].inBand=MathAbs(diff)<=band; watches[slot].lastSide=diff>0?1:(diff<0?-1:0); watches[slot].watchSince=TimeCurrent();
      watches[slot].lastBarSeen=currentBar; return;
   }
   // Each fresh band entry or sign-changing cross is an event; there is no
   // elapsed-time cooldown. Preserve last nonzero side across exact equality.
   int side=diff>0?1:(diff<0?-1:0);
   bool inside=MathAbs(diff)<=band;
   bool crossed=side!=0 && watches[slot].lastSide!=0 && side!=watches[slot].lastSide;
   if(allowLive && g_priceAlertSession && AlertLiveTouches && watches[slot].sampled && ((!watches[slot].inBand && inside) || crossed))
      AlertEvent("BID touch/cross "+name+" @ "+P(liveLine)+"; bid "+P(tick.bid)+"; "+nextStep);
   watches[slot].lastDiff=diff; watches[slot].inBand=inside; watches[slot].sampled=true;
   if(side!=0) watches[slot].lastSide=side;
   if(!g_priceAlertSession || !AlertH1CloseCrosses || currentBar<=0 || currentBar==watches[slot].lastBarSeen) return;
   watches[slot].lastBarSeen=currentBar;
   datetime prevBar=iTime(_Symbol,PERIOD_H1,1), priorBar=iTime(_Symbol,PERIOD_H1,2);
   int sec=PeriodSeconds(PERIOD_H1);
   // Do not infer across gaps or backdate a level created during that bar.
   if(prevBar<=0 || priorBar+sec!=prevBar || prevBar+sec!=currentBar || prevBar<watches[slot].watchSince) return;
   double prev=iClose(_Symbol,PERIOD_H1,1), prior=iClose(_Symbol,PERIOD_H1,2);
   if(prev<=0 || prior<=0) return;
   double levelPrev=sloped?RayValue(t0,p0,t1,p1,prevBar+sec):liveLine;
   double levelPrior=sloped?RayValue(t0,p0,t1,p1,priorBar+sec):liveLine;
   if(levelPrev<=0 || levelPrior<=0) return;
   bool up=prior<=levelPrior && prev>levelPrev, down=prior>=levelPrior && prev<levelPrev;
   if(up||down)
      AlertEvent("H1 BID close "+(up?"above ":"below ")+name+" @ "+P(levelPrev)+"; close "+P(prev)+"; "+nextStep);
}
string HorizontalId(const string tag,const double price,const datetime origin)
{ return tag+"|"+P(price)+"|"+IntegerToString((long)origin); }
string TrendId(const string tag,const datetime t0,const double p0,const datetime t1,const double p1)
{ return tag+"|"+IntegerToString((long)t0)+"|"+P(p0)+"|"+IntegerToString((long)t1)+"|"+P(p1); }
void HorizontalWatch(const int slot,const string tag,const string label,const double level,const datetime origin,const MqlTick &tick,const bool active,const string next,const bool allowLive=true)
{ WatchLine(slot,HorizontalId(tag,level,origin),label,level,0,0,0,0,false,tick,active,next,allowLive); }
void AutoTrendWatch(const int slot,const int index,const string label,const TrendCandidate &tr,const MqlTick &tick,const bool active)
{
   double value=tr.valid?RayValue(tr.t0,tr.p0,tr.t1,tr.p1,tick.time):0;
   string id=tr.valid?TrendId(label,tr.t0,tr.p0,tr.t1,tr.p1):"";
   bool on=active && g_showAutoTL && TrendNearNow(tr);
   WatchLine(slot,id,label,value,tr.t0,tr.p0,tr.t1,tr.p1,true,tick,on,"WAIT; review key level and H4/H1 confirmation");
   if(AlertTrendConfluence && on && index>=0 && index<6)
   {
      datetime ws=0,we=0; string info="";
      if(SessionWindow(ws,we,info))
      {
         string key=id+"|"+P(tr.reference)+"|"+IntegerToString((long)we);
         if(confluenceSeen[index]!=key)
         {
            confluenceSeen[index]=key;
            AlertEvent(label+" near key "+P(tr.reference)+" (band); line "+P(value)+"; WAIT: assess confluence, not an entry");
         }
      }
   }
}
void WatchManualRays(const MqlTick &tick)
{
   int slot=19; datetime ws=0,we=0; string status="";
   bool active=AlertManualRays && ReadUserRays && SessionWindow(ws,we,status);
   for(int i=0;i<ObjectsTotal(0,0,OBJ_TREND) && slot<WATCH_COUNT;i++)
   {
      string name=ObjectName(0,i,0,OBJ_TREND); if(StringFind(name,RAY)!=0) continue;
      datetime t0=(datetime)ObjectGetInteger(0,name,OBJPROP_TIME,0), t1=(datetime)ObjectGetInteger(0,name,OBJPROP_TIME,1);
      double p0=ObjectGetDouble(0,name,OBJPROP_PRICE,0), p1=ObjectGetDouble(0,name,OBJPROP_PRICE,1);
      bool valid=active && t0>0 && t1>0 && t0!=t1 && p0!=p1 && tick.time>=MathMax(t0,t1);
      double slope=valid?(p1-p0)/(double)(t1-t0):0, value=valid?RayValue(t0,p0,t1,p1,tick.time):0;
      double ref=0; int side=slope>0?1:-1;
      if(valid && SideVisible(side))
      {
         if(setup.valid && setup.direction==side) ref=setup.entry;
         else if(side>0 && buyLevels[0].valid) ref=buyLevels[0].price;
         else if(side<0 && sellLevels[0].valid) ref=sellLevels[0].price;
      }
      bool related=valid && ref>0 && MathAbs(value-ref)<=currentATR*RayDistanceATR && SessionBandMatch(t0,p0,slope,ref,currentATR*RayDistanceATR,ws,we);
      string rayId=TrendId(name,t0,p0,t1,p1);
      WatchLine(slot,rayId,"manual ray "+name,value,t0,p0,t1,p1,true,tick,related,"WAIT; review manual ray and confirmation");
      if(AlertTrendConfluence && related)
      {
         int ci=slot-19; string key=rayId+"|"+P(ref)+"|"+IntegerToString((long)we);
         if(manualConfluenceSeen[ci]!=key)
         { manualConfluenceSeen[ci]=key; AlertEvent("Manual ray "+name+" near key "+P(ref)+" (band); WAIT: review, not an entry"); }
      }
      slot++;
   }
   for(int j=slot;j<WATCH_COUNT;j++) { watches[j].signature=""; watches[j].sampled=false; }
}
// Candidate/plan monitors are independent of London-NY session. They sample
// Bid ticks, not trade fills. A return above a buy level or below a sell level
// by the configured distance is a mechanical intrabar reaction, not proof of
// completed H4/H1 confirmation. No elapsed-time cooldown is used.
void WatchLiveLevel(const int slot,const string identity,const string label,const int dir,const double level,const bool active,const MqlTick &tick)
{
   if(slot<0 || slot>=LIVE_LEVEL_WATCH_COUNT) return;
   if(!active || level<=0 || !historyReady || currentATR<=0 || tickSize<=0)
   { ClearLiveLevelWatch(slot); return; }
   double diff=tick.bid-level;
   double band=MathMax(tickSize*AlertTouchTicks,0.0);
   double distance=MathMax(currentATR*LiveRejectionATR,band+tickSize);
   int side=diff>0?1:(diff<0?-1:0);
   bool inside=MathAbs(diff)<=band;
   if(!liveLevelWatches[slot].sampled || liveLevelWatches[slot].signature!=identity)
   {
      ClearLiveLevelWatch(slot);
      liveLevelWatches[slot].signature=identity; liveLevelWatches[slot].sampled=true;
      liveLevelWatches[slot].lastSide=side; liveLevelWatches[slot].inBand=inside;
      // If monitoring starts in the band, report the current position without
      // inventing an earlier cross; an intrabar rejection can follow later.
      if(inside)
      {
         liveLevelWatches[slot].armed=true; liveLevelWatches[slot].armedAt=tick.time;
         if(AlertLiveTouches) AlertEvent(label+" ALREADY AT "+P(level)+"; bid "+P(tick.bid)+"; WAIT for rejection before entry; no order");
      }
      return;
   }
   if(LiveRejectionMaxMinutes>0 && liveLevelWatches[slot].armed &&
      tick.time-liveLevelWatches[slot].armedAt>(long)LiveRejectionMaxMinutes*60)
   { liveLevelWatches[slot].armed=false; liveLevelWatches[slot].armedAt=0; }
   bool wasArmed=liveLevelWatches[slot].armed;
   bool crossed=side!=0 && liveLevelWatches[slot].lastSide!=0 && side!=liveLevelWatches[slot].lastSide;
   bool touched=!liveLevelWatches[slot].inBand && inside;
   if(crossed || touched)
   {
      liveLevelWatches[slot].armed=true; liveLevelWatches[slot].armedAt=tick.time;
      if(AlertLiveTouches) AlertEvent(label+(crossed?" CROSS ":" TOUCH ")+P(level)+"; bid "+P(tick.bid)+"; WAIT for rejection before entry; no order");
   }
   // Only a previously armed touch/cross can trigger rejection; a single
   // tick jumping across the entire band is not falsely called a rejection.
   bool rejected=wasArmed && (dir>0 ? diff>=distance : diff<=-distance);
   if(rejected)
   {
      if(AlertLiveRejections) AlertEvent(label+" LIVE REJECTION @ "+P(level)+"; bid "+P(tick.bid)+"; intrabar reaction, not H4/H1 confirmation; no order");
      liveLevelWatches[slot].armed=false; liveLevelWatches[slot].armedAt=0;
   }
   liveLevelWatches[slot].inBand=inside;
   if(side!=0) liveLevelWatches[slot].lastSide=side;
}
bool LivePlanEligible(const MqlTick &tick)
{
   if(!VisiblePlan() || TimeCurrent()>=setup.expires) return false;
   if(setup.direction>0 && (tick.bid<=setup.stop || tick.bid>=setup.target)) return false;
   if(setup.direction<0 && (tick.ask>=setup.stop || tick.ask<=setup.target)) return false;
   double lo=iLow(_Symbol,PERIOD_H4,0),hi=iHigh(_Symbol,PERIOD_H4,0);
   if(lo<=0 || hi<=0) return false;
   if(setup.direction>0 && (lo<=setup.stop || hi>=setup.target)) return false;
   if(setup.direction<0 && (hi>=setup.stop || lo<=setup.target)) return false;
   return true;
}
void WatchBuySellLevels(const MqlTick &tick)
{
   bool plan=LivePlanEligible(tick);
   // When a candidate is exactly the same side/price as the plan, the plan
   // owns that price so one interaction does not emit duplicate live alerts.
   for(int i=0;i<3;i++)
   {
      string number=IntegerToString(i+1);
      bool buy=buyLevels[i].valid && SideVisible(1);
      bool sell=sellLevels[i].valid && SideVisible(-1);
      if(plan && setup.direction>0 && MathAbs(buyLevels[i].price-setup.entry)<tickSize*0.5) buy=false;
      if(plan && setup.direction<0 && MathAbs(sellLevels[i].price-setup.entry)<tickSize*0.5) sell=false;
      WatchLiveLevel(i,HorizontalId("BUY"+number,buyLevels[i].price,buyLevels[i].origin),"BUY candidate "+number,1,buyLevels[i].price,buy,tick);
      WatchLiveLevel(3+i,HorizontalId("SELL"+number,sellLevels[i].price,sellLevels[i].origin),"SELL candidate "+number,-1,sellLevels[i].price,sell,tick);
   }
   string label=setup.direction>0?"BUY plan entry":"SELL plan entry";
   string identity=HorizontalId("PLAN"+IntegerToString(setup.direction),setup.entry,setup.entryOrigin)+"|"+IntegerToString((long)setup.signalClose);
   WatchLiveLevel(6,identity,label,setup.direction,setup.entry,plan,tick);
}
void ProcessAlerts(const MqlTick &tick)
{
   if(!historyReady || !TerminalInfoInteger(TERMINAL_CONNECTED) || tick.bid<=0 || tick.ask<=0 || TimeCurrent()-tick.time>MaxQuoteAgeSeconds)
   { ClearLiveLevelWatches(); return; }
   // Never send based on cached state from a previous H1/H4/day boundary.
   datetime midnight=(datetime)(((long)TimeCurrent()/86400)*86400);
   if(iTime(_Symbol,PERIOD_H1,0)!=lastH1 || iTime(_Symbol,PERIOD_H4,0)!=lastH4 || iTime(_Symbol,PERIOD_D1,0)!=lastDay || iTime(_Symbol,PERIOD_W1,0)!=lastWeek || midnight!=lastAsiaSnapshot)
   { ClearLiveLevelWatches(); return; }
   if(!PopupAlerts && !PushAlerts) { ClearLiveLevelWatches(); return; }
   WatchBuySellLevels(tick); // all market hours; independent of trendline session
   // SessionWindow also supports pre-open previews; those are NOT live alert
   // hours. Use its Remaining status to distinguish real open from preview.
   datetime priceStart=0,priceEnd=0; string priceStatus="";
   bool sessionOpen=SessionWindow(priceStart,priceEnd,priceStatus) && StringFind(priceStatus,"Remaining ")==0;
   if(!g_priceSessionKnown || sessionOpen!=g_priceAlertSession)
   {
      // Arm from the first sample after each boundary; never infer a cross
      // from an overnight gap or from a previously unwatched line.
      for(int q=0;q<WATCH_COUNT;q++) { watches[q].signature=""; watches[q].sampled=false; }
      g_priceAlertSession=sessionOpen; g_priceSessionKnown=true;
   }
   string wait="WAIT; review level and H4/H1 confirmation";
   HorizontalWatch(0,"WS","W1 support",weekState.support,weekState.supportOrigin,tick,weekState.support>0,wait);
   HorizontalWatch(1,"WR","W1 resistance",weekState.resistance,weekState.resistanceOrigin,tick,weekState.resistance>0,wait);
   HorizontalWatch(2,"DS",ManualDailySupport>0?"MANUAL D1 support":"D1 support (review)",dayState.support,dayState.supportOrigin,tick,dayState.support>0,wait);
   HorizontalWatch(3,"DR","D1 resistance (review)",dayState.resistance,dayState.resistanceOrigin,tick,dayState.resistance>0,wait);
   for(int i=0;i<3;i++)
   {
      string num=IntegerToString(i+1);
      HorizontalWatch(4+i,"BUY"+num,"BUY candidate "+num,buyLevels[i].price,buyLevels[i].origin,tick,!ShowAutoZoneRectangles && buyLevels[i].valid && SideVisible(1),wait,false);
      HorizontalWatch(7+i,"SELL"+num,"SELL candidate "+num,sellLevels[i].price,sellLevels[i].origin,tick,!ShowAutoZoneRectangles && sellLevels[i].valid && SideVisible(-1),wait,false);
      string tf=i==0?"H1":(i==1?"H4":"D1");
      AutoTrendWatch(10+i,i,"BUY "+tf+" TL",buyTrends[i],tick,SideVisible(1));
      AutoTrendWatch(13+i,3+i,"SELL "+tf+" TL",sellTrends[i],tick,SideVisible(-1));
   }
   bool plan=VisiblePlan();
   HorizontalWatch(16,"ENTRY","plan entry",setup.entry,setup.entryOrigin,tick,plan,"Verify bid/ask and fill; no order placed",false);
   HorizontalWatch(17,"STOP","plan stop",setup.stop,setup.stopOrigin,tick,plan,"Review risk/exit; stop is not an order");
   HorizontalWatch(18,"TARGET","plan target",setup.target,setup.targetOrigin,tick,plan,"Review target/exit; no fill assumed");
   WatchManualRays(tick);
   if(ShowAutoZoneRectangles) AutoZoneWatchAlerts(tick);
   if(plan)
   {
      string key=TimeToString(setup.signalClose,TIME_DATE|TIME_MINUTES)+"_"+IntegerToString(setup.direction);
      if(key!=lastAlertKey)
      {
         lastAlertKey=key;
         AlertEvent((setup.direction>0?"BUY":"SELL")+" confirmed setup "+setup.category+" E "+P(setup.entry)+" SL "+P(setup.stop)+" TP "+P(setup.target)+"; review; no order placed");
      }
   }
}
#include "monitoring_export.mqh"

void Evaluate()
{
   MqlTick tick;
   if(!SymbolInfoTick(_Symbol,tick) || tick.bid<=0 || tick.ask<=0)
   { diagnostic="Waiting for symbol prices"; historyReady=false; ClearComputed(); MqlTick empty={}; Render(empty); return; }
   if(!TerminalInfoInteger(TERMINAL_CONNECTED) || (TimeCurrent()-tick.time)>MaxQuoteAgeSeconds)
   { diagnostic="Disconnected / stale quote; no signal"; historyReady=false; ClearComputed(); Render(tick); return; }
   datetime h4open=iTime(_Symbol,PERIOD_H4,0), dopen=iTime(_Symbol,PERIOD_D1,0), wopen=iTime(_Symbol,PERIOD_W1,0);
   datetime midnight=(datetime)(((long)TimeCurrent()/86400)*86400);
   if(!historyReady || h4open!=lastH4 || dopen!=lastDay || wopen!=lastWeek || midnight!=lastAsiaSnapshot)
   {
      MqlRates w[];
      bool ok=LoadRates(PERIOD_W1,ParentHistory,w) && LoadRates(PERIOD_D1,ParentHistory*7+100,cachedD1) && LoadRates(PERIOD_H4,ZoneHistory*8+300,cachedH4) && LoadRates(PERIOD_H1,MaxH1History,cachedH1);
      if(!ok || !GoodData(w,20) || !GoodData(cachedD1,60) || !GoodData(cachedH4,100) || !GoodData(cachedH1,80))
      { diagnostic="Waiting for W1/D1/H4/H1 history to load"; historyReady=false; ClearComputed(); Render(tick); return; }
      // The last bar must actually be the current, unfinished bar before it is
      // excluded from confirmation. Retry rather than silently caching stale data.
      datetime h1open=iTime(_Symbol,PERIOD_H1,0);
      if(h4open<=0 || dopen<=0 || wopen<=0 || h1open<=0 ||
         cachedH4[ArraySize(cachedH4)-1].time!=h4open || cachedH1[ArraySize(cachedH1)-1].time!=h1open ||
         cachedD1[ArraySize(cachedD1)-1].time!=dopen || w[ArraySize(w)-1].time!=wopen || h1open<h4open)
      { diagnostic="Waiting for synchronized timeframe bars"; historyReady=false; ClearComputed(); Render(tick); return; }
      tickSize=SymbolInfoDouble(_Symbol,SYMBOL_TRADE_TICK_SIZE); if(tickSize<=0) tickSize=_Point;
      asiaSnapshot=midnight;
      if(!SnapshotReference(cachedH1,asiaSnapshot,asiaReferencePrice,asiaReferenceTime))
      { diagnostic="Missing H1 reference before broker midnight"; historyReady=false; ClearComputed(); Render(tick); return; }
      weekState=BuildFlipStory(w,cachedD1,PeriodSeconds(PERIOD_W1),PeriodSeconds(PERIOD_D1),false,asiaSnapshot,asiaReferencePrice);
      dayState=BuildFlipStory(cachedD1,cachedH4,PeriodSeconds(PERIOD_D1),PeriodSeconds(PERIOD_H4),true,asiaSnapshot,asiaReferencePrice);
      ApplyDailyReviewBreak(dayState,cachedH4,asiaSnapshot,TimeCurrent());
      // Snapshot diagnostics are in Experts; dates are broker-server times.
      if(midnight!=lastAsiaSnapshot || !historyReady)
         Print("MP SNR 1.32 D1 snapshot ",TimeToString(asiaSnapshot,TIME_DATE|TIME_MINUTES),
               " support=",P(dayState.support)," origin=",TimeToString(dayState.supportOrigin,TIME_DATE|TIME_MINUTES),
               " kind=",dayState.supportKind," flip=",(dayState.supportFlipped>0?TimeToString(dayState.supportFlipped,TIME_DATE|TIME_MINUTES):"none"),
               " rejection-end=",TimeToString(dayState.supportReject,TIME_DATE|TIME_MINUTES),
               " bias=",StoryDirection(dayState)," basis=",P(dayState.basis),
               " recent-rule=",(RecentDailyStructure?"on":"off"));
      int k=ArraySize(cachedH4)-2;
      currentATR=ATR(cachedH4,k,ATRPeriod);
      if(!weekState.enough || !dayState.enough || currentATR<=0)
      { diagnostic="Insufficient aligned history / ATR; no signal"; historyReady=false; ClearComputed(); Render(tick); return; }
      halfWidth=MathMax(currentATR*ZoneATRMultiplier,tickSize*MinZoneTicks);
      historyReady=true; lastH4=h4open; lastDay=dopen; lastWeek=wopen; lastH1=h1open; lastAsiaSnapshot=midnight;
   }
   // Refresh H1 at each H1 boundary for live auto-TL candidates while waiting.
   // Confirmed setup evaluation still excludes candles after the signal close.
   datetime currentH1=iTime(_Symbol,PERIOD_H1,0);
   if(currentH1<=0) { diagnostic="Waiting for H1 history"; historyReady=false; ClearComputed(); Render(tick); return; }
   if(currentH1!=lastH1)
   {
      if(!LoadRates(PERIOD_H1,MaxH1History,cachedH1) || !GoodData(cachedH1,80) || cachedH1[ArraySize(cachedH1)-1].time!=currentH1)
      { diagnostic="Waiting for updated H1 history"; historyReady=false; ClearComputed(); Render(tick); return; }
      lastH1=currentH1;
   }
   RefreshStoryPriceLevels(tick.bid);
   // Refresh the current incomplete H4 bar for possible-touch status; its OHLC is
   // never used for storyline or confirmation.
   int last=ArraySize(cachedH4)-1;
   if(last>=0) { cachedH4[last].low=iLow(_Symbol,PERIOD_H4,0); cachedH4[last].high=iHigh(_Symbol,PERIOD_H4,0); }
   int k=ArraySize(cachedH4)-2;
   nearSupport=NearestZone(cachedH4,k,1,tick.bid,halfWidth); nearResistance=NearestZone(cachedH4,k,-1,tick.ask,halfWidth);
   diagnostic="Ready";
   BuildSetup(cachedH4,cachedH1,tick); Render(tick);
   ProcessAlerts(tick);
   FlushPushQueue();
}
int OnInit()
{
   if(CFMinContacts<2 || CFMinContacts>64 || CFMaxDistanceATR<=0 || CFMaxDistanceATR>20 || CFKeyHorizonHours<=0 || CFKeyHorizonHours>168 || CFMaxLines<1 || CFMaxLines>30 || MonitoringClusterATR<=0 || MonitoringStopATR<=0 || MonitoringEntrySpreadMultiplier<0 || MonitoringEntryTicks<1 || MonitoringStopSpreadMultiplier<0 || MonitoringStopTicks<1 || MonitoringPotentialTTLSeconds<0 || MonitoringMaxQuoteAgeSeconds<1 || MonitoringMaxQuoteAgeSeconds>3600 || MonitoringPublishMs<250 || SwingLeft<1 || SwingRight<1 || SwingLeft>10 || SwingRight>10 || ParentHistory<50 || ZoneHistory<30 || MaxH1History<100 || ManualDailySupport<0 || ManualSupportOrigin<0 || AlertTouchTicks<0 || LiveRejectionATR<=0 || LiveRejectionMaxMinutes<0 || ParentWickToleranceTicks<0 || ParentWickToleranceTicks>100 || ATRPeriod<2 || ZoneATRMultiplier<=0 || MinZoneTicks<=0 || StopATRBuffer<0 || MinimumRewardRisk<0 || PipSizeOverride<0 || MaxQuoteAgeSeconds<1 || RayDistanceATR<0 || TrendLookbackBars<20 || TrendLookbackBars>5000 || TrendConfluenceATR<=0 || TrendBreakTicks<0 || (BrokerUTCOffsetHours!=999.0 && (BrokerUTCOffsetHours< -12 || BrokerUTCOffsetHours>14)) || TrendMinContacts<2 || TrendMinContacts>64 || TrendOriginLookback<2 || TrendOriginLookback>500 || TrendOriginMoveATR<=0 || KeyLevelLookback<20 || KeyLevelLookback>2000 || KeyTouchATR<=0 || KeyFreshRetests<0 || ExtraLevelReactions<1 || ExtraLevelGapATR<=0 || ExtraMaxScoreGap<0 || LabelLeftPadding<0 || LabelTopReserve<0 || LabelRowHeight<14 || LabelRowHeight>50 || LabelGuideStart<80 || TimerSeconds<1 || PanelWidth<200 || PanelRight<0 || PanelTop<6 || WarnWeeklyAgeDays<1 || WarnDailyAgeDays<1 || (RequireRayConfluence && !ReadUserRays))
   { Print("MoneyPrinter SNR: invalid inputs"); return INIT_PARAMETERS_INCORRECT; }
   ResetSetup(); tickSize=_Point; InitAlertState(); TouchedInit(); KeyAlarmInit();
   g_panelExpanded=DashboardStartExpanded; g_showLabels=ShowChartLevelLabels; g_showAutoTL=AutoTrendlines; g_showObstacles=ShowObstacleEntries; candidateCacheValid=false; confirmedCacheTime=0;
   CFInit();
   AutoZoneInit();
   MonitorInit(); EventSetTimer(TimerSeconds); Evaluate();
   MqlTick startTick={}; SymbolInfoTick(_Symbol,startTick); if(historyReady) MonitorGroups(startTick); MonitorPublish(startTick,true);
   Print("MoneyPrinter SNR signal-only EA started. No trading operations are implemented.");
   return INIT_SUCCEEDED;
}
void OnDeinit(const int reason) { EventKillTimer(); MonitorShutdown(); DeleteOwned(); ChartRedraw(); }
void OnTimer()
{
   Evaluate(); MqlTick tick={}; SymbolInfoTick(_Symbol,tick);
   if(MonitorDataCurrent(tick)) MonitorGroups(tick); else ArrayResize(mgroups,0);
   MonitorPublish(tick,true);
}
// Avoid publishing levels from a prior bar or stale/disconnected quote.
bool StoryTickCurrent(const MqlTick &t)
{
   if(!historyReady || !TerminalInfoInteger(TERMINAL_CONNECTED) || t.bid<=0 || t.ask<=0 || TimeCurrent()-t.time>MaxQuoteAgeSeconds) return false;
   datetime midnight=(datetime)(((long)TimeCurrent()/86400)*86400);
   return iTime(_Symbol,PERIOD_H1,0)==lastH1 && iTime(_Symbol,PERIOD_H4,0)==lastH4 &&
          iTime(_Symbol,PERIOD_D1,0)==lastDay && iTime(_Symbol,PERIOD_W1,0)==lastWeek && midnight==lastAsiaSnapshot;
}
void OnTick()
{
   // Cross/touch sampling uses actual ticks; the strategy state is refreshed by timer.
   MqlTick t;
   if(SymbolInfoTick(_Symbol,t))
   {
      MonitorTickArrived();
      // At the first tick of a new H4, recalculate without waiting for the
      // timer; if series are not ready, the existing timer retries safely.
      string oldStory=StoryDirection(dayState);
      datetime opened=iTime(_Symbol,PERIOD_H4,0);
      if(historyReady && opened>0 && opened!=lastH4) Evaluate();
      bool storyChanged=oldStory!=StoryDirection(dayState);
      TouchedTick(t);
      if(historyReady) { ProcessAlerts(t); if(StoryTickCurrent(t) && RefreshStoryPriceLevels(t.bid)) Render(t); }
      bool changed=MonitorAdvance(t); MonitorPublish(t,changed||storyChanged);
   }
}
void OnChartEvent(const int id,const long &lparam,const double &dparam,const string &sparam)
{
   if(CFHandleEvent(id,lparam,dparam,sparam)) { Evaluate(); return; }
   if(AutoZoneHandleEvent(id,sparam)) { Evaluate(); return; }
   if(id==CHARTEVENT_OBJECT_CLICK && sparam==MP+"BTN_LOG")
   {
      g_panelExpanded=!g_panelExpanded;
      ObjectSetInteger(0,sparam,OBJPROP_STATE,false);
      Evaluate(); return;
   }
   if(id==CHARTEVENT_OBJECT_CLICK && sparam==MP+"BTN_LABELS")
   {
      g_showLabels=!g_showLabels;
      ObjectSetInteger(0,sparam,OBJPROP_STATE,false);
      Evaluate(); return;
   }
   if(id==CHARTEVENT_OBJECT_CLICK && sparam==MP+"BTN_AUTO_TL")
   {
      g_showAutoTL=!g_showAutoTL;
      ObjectSetInteger(0,sparam,OBJPROP_STATE,false);
      Evaluate(); return;
   }
   if(id==CHARTEVENT_OBJECT_CLICK && sparam==MP+"BTN_OBSTACLES")
   {
      g_showObstacles=!g_showObstacles;
      ObjectSetInteger(0,sparam,OBJPROP_STATE,false);
      Evaluate(); return;
   }
   if(id==CHARTEVENT_OBJECT_DRAG || id==CHARTEVENT_OBJECT_CHANGE || id==CHARTEVENT_OBJECT_DELETE || id==CHARTEVENT_CHART_CHANGE) Evaluate();
}
//+------------------------------------------------------------------+
