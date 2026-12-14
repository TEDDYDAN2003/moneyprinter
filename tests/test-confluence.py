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
 assert 'AutoTrendObject("BUY_"+tf,buyTrends[i],col,st,false)' in body(s,'Render')
 assert 'CFHandleEvent(id,lparam,dparam,sparam)' in s
if replay:
 assert 'CHARTEVENT_CLICK && cfDrawing' in controller and 'CHARTEVENT_OBJECT_DRAG' in controller and 'sparam==CFRectName()' in controller
 assert 'CFReset(); ClearComputed(); DeleteOwned()' in body(r,'SNR_Invalidate')
assert 'CFDeleteLines(); CFReset()' in body(c,'CFRender')
assert 'OBJPROP_TIMEFRAMES,cfRectVisible?OBJ_ALL_PERIODS:OBJ_NO_PERIODS' in c
assert 'MathMax((double)left,(double)t0)' in body(c,'CFRegionMatch')
assert 'bars[i].time+sec<=now' in body(c,'CFScan')
assert 'b+SwingRight>=broken' in body(c,'CFScan')
assert 'if(invalid) continue' in body(c,'CFScan') and 'if(retested) kind=2' in body(c,'CFScan')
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

# Translate the actual close-pivot and scanning functions to a tiny C++ harness.
scan='void '+body(c,'CFScan')
scan=scan.replace('const MqlRates &bars[]','const std::vector<MqlRates> &bars').replace('int piv[];', 'std::vector<int> piv;').replace('int sampled[];', 'std::vector<int> sampled;')
pivot='bool '+body(m,'IsClosePivot').replace('const MqlRates &a[]','const std::vector<MqlRates> &a')
harness=r"""
#include <vector>
#include <algorithm>
#include <cmath>
#include <cassert>
#include <iostream>
using datetime=long long;
struct MqlRates{ datetime time; double close,high,low; };
struct CFLine{datetime t0,t1; double p0,p1,atNow,score; int tf,kind,contacts,regions;};
std::vector<CFLine> lines;
int SwingLeft=1,SwingRight=1,TrendLookbackBars=100,TrendMinContacts=2,TrendBreakTicks=0;
double tickSize=0.01,currentATR=10,KeyTouchATR=0.01,CFMaxDistanceATR=10;
double MathAbs(double a){return std::abs(a);} double MathMax(double a,double b){return std::max(a,b);} double MathMin(double a,double b){return std::min(a,b);} double MathFloor(double a){return std::floor(a);}
template<typename T> int ArraySize(const std::vector<T>& x){return x.size();}
template<typename T> void ArrayResize(std::vector<T>& x,int n){x.resize(n);}
template<typename T> void ArrayCopy(std::vector<T>& a,const std::vector<T>& b){a=b;}
int CFRegionMatch(datetime,double,double,datetime,double){return 1;}
void CFAdd(CFLine &c){lines.push_back(c);}
"""+pivot+'\n'+scan+r"""
int main(){
 // Two ascending troughs and their confirmed right bars.
 std::vector<MqlRates> a; double c[]={12,10,13,11,14,15,16};
 for(int i=0;i<7;i++) a.push_back({i*10,c[i],c[i]+0.1,c[i]-0.1});
 CFScan(a,10,1,1,60,14); assert(!lines.empty()); assert(lines[0].kind==0);
 // At time 60, bar 5 completed but bar 6 is unfinished and may not break it.
 lines.clear(); a[6].close=1; a[6].low=1; CFScan(a,10,1,1,60,14); assert(!lines.empty() && lines[0].kind==0);
 // Reveal a close under support, still awaiting a retest.
 a[6]={60,10,10.1,9.9}; a.push_back({70,9,9.1,8.9}); lines.clear();
 CFScan(a,10,1,1,70,12); assert(!lines.empty() && lines[0].kind==1);
 // Wick reaches the line from below while close remains below: retest.
 a[7]={70,12,14.1,11.9}; a.push_back({80,11,11.1,10.9}); lines.clear();
 CFScan(a,10,1,1,80,12); assert(!lines.empty() && lines[0].kind==2);
 // Closing back over the line invalidates the broken candidate.
 a[7]={70,20,20.1,19.9}; lines.clear(); CFScan(a,10,1,1,80,12); for(const auto &x:lines) assert(!(x.t0==10 && x.t1==30));
 std::cout << "PASS: translated intact, break, retest, reclaim and unfinished-bar behavior\\n";
}
"""
with tempfile.TemporaryDirectory() as d:
 q=Path(d)/'scan.cpp';q.write_text(harness)
 subprocess.run(['g++','-std=c++17','-Wall','-Wextra','-Werror',str(q),'-o',d+'/scan'],check=True)
 subprocess.run([d+'/scan'],check=True)

print('PASS: confluence source wiring and state checks; not MQL execution')
