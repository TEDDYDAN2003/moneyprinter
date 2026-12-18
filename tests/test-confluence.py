"""Source wiring and native intersection test: not MQL or MT5 execution."""
from pathlib import Path
import subprocess, tempfile, re, sys
m=Path('monitoring-bridge/MoneyPrinter_SNR_MonitorBridge.mq5').read_text()
replay=Path(sys.argv[1]) if len(sys.argv)>1 else None
r=replay.read_text() if replay else None
c=Path('monitoring-bridge/snr_confluence.mqh').read_text()
if replay: assert c==(replay.parent/'snr_confluence.mqh').read_text()
controller=(replay.parent/'ReplayController_SNR.mq5').read_text() if replay else ''
def body(s,name):
 x=re.search(r'\b'+name+r'\s*\([^;{}]*\)\s*\{',s); assert x,name
 i=x.end();depth=1
 while depth: depth+=(s[i]=='{')-(s[i]=='}');i+=1
 return s[x.start():i]
for s in ([m,r] if replay else [m]):
 assert '#include "snr_confluence.mqh"' in s
 assert 'CFRender(tick.bid)' in body(s,'Render')
 assert '!g_showLabels || price<=0' in body(s,'HLine')
 assert '!VisiblePlan() || !g_showLabels' in body(s,'DrawPlan')
 if s==m: assert 'TouchedValidate()' in body(s,'Render')
 assert 'ProcessAlerts(tick)' in s and 'UpdateAutoTrends()' in body(s,'Render')
 assert 'AutoTrendObject("BUY_"+tf,buyTrends[i],col,st,showBuy)' in body(s,'Render')
 assert 'AutoTrendObject("SELL_"+tf,sellTrends[i],col,st,showSell)' in body(s,'Render')
 assert 'i==0?CFH1Color:(i==1?CFH4Color:TrendDailyColor)' in body(s,'Render')
 assert 'CFHandleEvent(id,lparam,dparam,sparam)' in s
if replay:
 assert 'CHARTEVENT_CLICK && cfDrawing' in controller and 'CHARTEVENT_OBJECT_DRAG' in controller and 'sparam==CFRectName()' in controller
 assert 'CFReset(); ClearComputed(); DeleteOwned()' in body(r,'SNR_Invalidate')
assert 'CFDeleteLines(); CFReset()' in body(c,'CFRender')
assert 'OBJPROP_TIMEFRAMES,cfRectVisible?OBJ_ALL_PERIODS:OBJ_NO_PERIODS' in c
assert 'CFClip(' in body(c,'CFRegionMatch')
assert 'MathMax((double)left,(double)t0)' in body(c,'CFClip')
assert 'OBJPROP_RAY_RIGHT,false' in body(c,'CFRender') and 'OBJPROP_RAY_LEFT,false' in body(c,'CFRender')
assert 'from,pFrom,to,pTo' in body(c,'CFRender')
assert 'bars[i].time+sec<=now' in body(c,'CFScan')
assert 'if(!rectangle)' in body(c,'CFRender')
assert 'CFAnyExistingIntersects(left,right,low,high)' in body(c,'CFRender')
assert 'CFExistingIntersects(tr,side,left,right,low,high)' in body(c,'CFDuplicatesExisting')
assert 'CFMaxDistanceATR' not in body(c,'CFScan') and 'CFMaxDistanceATR' not in body(c,'CFRegionMatch')
assert 'buyLevels[' not in body(c,'CFRegionMatch') and 'sellLevels[' not in body(c,'CFRegionMatch')
assert 'b+SwingRight>=broken' in body(c,'CFScan') and 'cfReclaimRejected++; continue;' in body(c,'CFScan')
assert 'contacts<CFMinContacts' in body(c,'CFScan') and 'kind=2;' in body(c,'CFScan')
assert 'TrendMinContacts' not in body(c,'CFScan')
assert 'input int CFMinContacts=2;' in c
assert 'cfVisibleCount>0 || CFAnyExistingIntersects' in body(c,'CFRender')
assert 'objectCreateFailed=' in body(c,'CFRender')
assert 'TrendOriginLookback' in body(c,'CFScan') and 'TrendOriginMoveATR' in body(c,'CFScan')
assert 'STYLE_SOLID:(c.kind==1?STYLE_DASH:STYLE_DOT)' in c
assert 'c.tf==4?CFH4Color:CFH1Color' in c
assert 'g_showLabels' not in body(c,'CFScan')
fn='bool '+body(c,'CFIntersects')
program='''#include <algorithm>\n#include <cassert>\n#include <iostream>\nusing datetime=long long;\ndouble MathMax(double a,double b){return std::max(a,b);} double MathMin(double a,double b){return std::min(a,b);}\n'''+fn+'''\nint main(){
 assert(CFIntersects(10,100,1,12,15,103,104));
 assert(CFIntersects(10,100,-1,12,15,95,98));
 assert(CFIntersects(10,100,0,12,15,99,101));
 assert(!CFIntersects(10,100,1,12,13,104,105));
 assert(!CFIntersects(10,100,1,14,13,104,105));
 assert(!CFIntersects(10,100,1,12,15,105,104));
 std::cout << "PASS: finite time-price intersection (native translation)\\n"; }'''
with tempfile.TemporaryDirectory() as d:
 p=Path(d)/'test.cpp';p.write_text(program)
 subprocess.run(['g++','-std=c++17','-Wall','-Wextra','-Werror',str(p),'-o',d+'/a'],check=True)
 subprocess.run([d+'/a'],check=True)

# Exercise the real rectangle/key-line matching and deduplication logic.
matching='\n'.join((ret+' '+body(c,name)) for ret,name in [
 ('bool','CFIntersects'),('bool','CFClip'),('int','CFRegionMatch'),('bool','CFExistingVisible'),
 ('bool','CFExistingIntersects'),('bool','CFAnyExistingIntersects'),('bool','CFDuplicatesExisting')])
matching=matching.replace('datetime &left,datetime &right,double &low,double &high','datetime &left,datetime &right,double &low,double &high')
match_harness=r"""
#include <algorithm>
#include <cmath>
#include <cassert>
#include <iostream>
using datetime=long long;
double MathMax(double a,double b){return std::max(a,b);} double MathMin(double a,double b){return std::min(a,b);} double MathAbs(double a){return std::abs(a);} double MathCeil(double x){return std::ceil(x);} double MathFloor(double x){return std::floor(x);}
struct TrendCandidate{ bool valid=false; datetime t0=0,t1=0; double p0=0,p1=0; };
struct CFLine{ datetime t0,t1; double p0,p1,atNow,score; int tf,dir,kind,contacts,regions; };
TrendCandidate buyTrends[3],sellTrends[3]; double tickSize=0.01; bool rectangle=true,showSide=true;
bool CFRect(datetime &l,datetime &r,double &lo,double &hi){l=20;r=30;lo=110;hi=120;return rectangle;}
bool SideVisible(int){return showSide;} bool TrendNearNow(const TrendCandidate &x){return x.valid;}
"""+matching+r"""
int main(){
 datetime from,to; double pf,pt;
 assert(CFClip(0,90,1,10,40,110,120,from,to,pf,pt) && from==20 && to==30 && pf==110 && pt==120);
 assert(CFClip(0,140,-1,10,40,110,120,from,to,pf,pt) && from==20 && to==30 && pf==120 && pt==110);
 assert(CFClip(0,115,0,10,40,110,120,from,to,pf,pt) && from==10 && to==40);
 assert(!CFClip(0,109,0,10,40,110,120,from,to,pf,pt));
 assert(!CFClip(0,90,1,10,20,110,120,from,to,pf,pt)); // single point only
 assert(CFClip(25,115,0,10,40,110,120,from,to,pf,pt) && from==25 && to==40); // no ray before anchor
 assert(CFClip(0,90,0.7,10,80,110,120,from,to,pf,pt) && from==29 && to==42 && pf>=110 && pt<=120);
 assert(CFRegionMatch(10,100,1,100,999)==1); // any price distance, bounded intersection
 assert(CFRegionMatch(10,100,1,100,0)==1); // independent of Bid
 assert(CFRegionMatch(10,100,0.5,100,0)==0); // only touches corner, no visible segment
 assert(CFRegionMatch(10,100,0.4,100,0)==0); // misses price
 assert(CFRegionMatch(40,100,1,100,0)==0); // time outside ray start
 assert(!CFAnyExistingIntersects(20,30,110,120));
 buyTrends[0]={true,10,20,100,110};
 assert(CFAnyExistingIntersects(20,30,110,120));
 CFLine c{10,20,100,110,190,0,1,1,0,2,1};
 assert(CFDuplicatesExisting(c,100));
 // An almost-identical displayed line missing the rectangle must not suppress
 // a genuinely intersecting rectangle candidate.
 buyTrends[0]={true,10,20,99.99,109.99};
 assert(!CFAnyExistingIntersects(20,20,110,110));
 showSide=false; assert(!CFAnyExistingIntersects(20,30,110,120));
 rectangle=false; assert(CFRegionMatch(10,100,1,100,0)==0);
 std::cout << "PASS: actual rectangle matching and existing-line checks\n";
}
"""
with tempfile.TemporaryDirectory() as d:
 q=Path(d)/'match.cpp';q.write_text(match_harness)
 subprocess.run(['g++','-std=c++17','-Wall','-Wextra','-Wno-unused-parameter','-Werror',str(q),'-o',d+'/match'],check=True)
 subprocess.run([d+'/match'],check=True)

# Translate the actual close-pivot and scanning functions to a tiny C++ harness.
scan='void '+body(c,'CFScan')
scan=scan.replace('const MqlRates &bars[]','const std::vector<MqlRates> &bars').replace('int piv[];', 'std::vector<int> piv;').replace('bool originOk[];', 'std::vector<bool> originOk;')
pivot='bool '+body(m,'IsClosePivot').replace('const MqlRates &a[]','const std::vector<MqlRates> &a')+'\nbool '+body(m,'IsDailyTurn').replace('const MqlRates &a[]','const std::vector<MqlRates> &a')
harness=r"""
#include <vector>
#include <algorithm>
#include <cmath>
#include <cassert>
#include <iostream>
using datetime=long long;
struct MqlRates{ datetime time; double open,close,high,low; };
struct CFLine{datetime t0,t1; double p0,p1,atNow,score; int tf,dir,kind,contacts,regions;};
std::vector<CFLine> lines;
int SwingLeft=1,SwingRight=1,TrendLookbackBars=100,TrendMinContacts=3,CFMinContacts=2,TrendBreakTicks=0,TrendOriginLookback=1;
int cfPivH1=0,cfPivH4=0,cfOriginRejected=0,cfRegionRejected=0,cfExcursionRejected=0,cfEarlyBreakRejected=0,cfContactsRejected=0,cfReclaimRejected=0,cfQualified=0,cfDuplicate=0;
double tickSize=0.01,currentATR=10,KeyTouchATR=0.01,TrendOriginMoveATR=0;
double MathAbs(double a){return std::abs(a);} double MathMax(double a,double b){return std::max(a,b);} double MathMin(double a,double b){return std::min(a,b);} double MathFloor(double a){return std::floor(a);}
template<typename T> int ArraySize(const std::vector<T>& x){return x.size();}
template<typename T> void ArrayResize(std::vector<T>& x,int n){x.resize(n);}
template<typename T> void ArrayCopy(std::vector<T>& a,const std::vector<T>& b){a=b;}
int CFRegionMatch(datetime,double,double,datetime,double){return 1;}
bool CFRect(datetime&,datetime&,double&,double&){return false;}
bool CFDuplicatesExisting(const CFLine&,datetime){return false;}
void CFAdd(CFLine &c){lines.push_back(c);}
"""+pivot+'\n'+scan+r"""
int main(){
 // Exactly two confirmed troughs; legacy requires three but rectangle requires two.
 std::vector<MqlRates> a; double c[]={12,10,13,11,14,15,16};
 for(int i=0;i<7;i++) a.push_back({i*10,c[i]+(i%2?0.05:-0.05),c[i],c[i]+0.1,c[i]-0.1});
 CFScan(a,10,1,1,60,14); assert(!lines.empty()); assert(lines[0].kind==0);
 // At time 60, bar 5 completed but bar 6 is unfinished and may not break it.
 lines.clear(); a[6].close=1; a[6].low=1; CFScan(a,10,1,1,60,14); assert(!lines.empty() && lines[0].kind==0);
 // Reveal a close under support, still awaiting a retest.
 a[6]={60,10.05,10,10.1,9.9}; a.push_back({70,9.05,9,9.1,8.9}); lines.clear();
 CFScan(a,10,1,1,70,12); assert(!lines.empty() && lines[0].kind==1);
 // Wick reaches the line from below while close remains below: retest.
 a[7]={70,12.05,12,14.1,11.9}; a.push_back({80,11.05,11,11.1,10.9}); lines.clear();
 CFScan(a,10,1,1,80,12); assert(!lines.empty() && lines[0].kind==2);
 // A closing reclaim invalidates the old break candidate instead of resetting it.
 a[7]={70,20.05,20,20.1,19.9}; lines.clear(); CFScan(a,10,1,1,80,12); for(const auto &x:lines) assert(!(x.t0==10 && x.t1==30));
 // A close through between anchors prevents a later anchor from rescuing it.
 auto interrupted=a; interrupted[2]={20,9.05,9,9.1,8.9}; interrupted[7]={70,9.05,9,9.1,8.9};
 lines.clear(); CFScan(interrupted,10,1,1,80,12); for(const auto &x:lines) assert(!(x.t0==10 && x.t1==30));
 // A third required contact cannot come from after the break.
 CFMinContacts=3; a[7]={70,12.05,12,14.1,11.9}; lines.clear(); CFScan(a,10,1,1,80,12); for(const auto &x:lines) assert(!(x.t0==10 && x.t1==30));
 // Mirror support data to check the same states for resistance.
 CFMinContacts=2; auto resistance=a;
 for(auto &x:resistance){double h=x.high,l=x.low; x.open=-x.open; x.close=-x.close; x.high=-l; x.low=-h;}
 lines.clear(); CFScan(resistance,10,-1,4,80,-12); bool r=false;
 for(const auto &x:lines) { if(x.t0==10 && x.t1==30){r=true; assert(x.kind==2);} }
 assert(r);
 resistance[7]={70,-20.05,-20,-19.9,-20.1}; lines.clear(); CFScan(resistance,10,-1,4,80,-12);
 for(const auto &x:lines) assert(!(x.t0==10 && x.t1==30));
 std::cout << "PASS: translated intact, break, retest, reclaim and unfinished-bar behavior\n";
}
"""
with tempfile.TemporaryDirectory() as d:
 q=Path(d)/'scan.cpp';q.write_text(harness)
 subprocess.run(['g++','-std=c++17','-Wall','-Wextra','-Werror',str(q),'-o',d+'/scan'],check=True)
 subprocess.run([d+'/scan'],check=True)

render=body(c,'CFRender')
assert 'ObjectCreate(CF_CHART,n,OBJ_TREND,0,from,pFrom,to,pTo)' in render
assert 'OBJPROP_RAY_RIGHT,false' in render and 'OBJPROP_RAY_LEFT,false' in render
assert 'CHARTEVENT_OBJECT_CHANGE' in body(c,'CFHandleEvent') and 'CHARTEVENT_OBJECT_CHANGE' in body(m,'OnChartEvent')
assert 'originOk[' in body(c,'CFScan') and 'MathMax(tickSize*TrendBreakTicks,touch*0.5)' in body(c,'CFScan')
print('PASS: confluence source wiring checks; C++ execution skipped if g++ unavailable')
