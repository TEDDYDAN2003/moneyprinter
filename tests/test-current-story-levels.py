"""Static checks and native tests of extracted MQL level selection; not MT5."""
from pathlib import Path
import re, subprocess, tempfile, sys

def body(src,name):
    m=re.search(r'\b'+name+r'\s*\([^;{}]*\)\s*\{',src); assert m,name
    i=m.end(); depth=1
    while depth:
        depth+=(src[i]=='{')-(src[i]=='}'); i+=1
    return src[m.start():i]

files=[Path('monitoring-bridge/MoneyPrinter_SNR_MonitorBridge.mq5')]+[Path(p) for p in sys.argv[1:]]
for p in files:
    s=p.read_text(); b=body(s,'BuildFlipStory'); f=body(s,'RefreshStoryPriceLevels'); sel=body(s,'SelectStoryLevels')
    assert 'dailyStoryLevels[c]=levels[c]' in b and 'weeklyStoryLevels[c]=levels[c]' in b
    assert 'levels[j].direction>0 && p<=reference' in sel
    assert 'levels[j].direction<0 && p>=reference' in sel
    assert 'st.support=0; st.resistance=0;' in sel
    assert 'SelectStoryLevels(weekState,weeklyStoryLevels,false,asiaSnapshot,bid)' in f
    assert 'SelectStoryLevels(dayState,dailyStoryLevels,true,asiaSnapshot,bid)' in f
    assert 'manual<=bid' in f
    assert 'weekState=BuildFlipStory(w,cachedD1,PeriodSeconds(PERIOD_W1),PeriodSeconds(PERIOD_D1),false' in s
    assert 'dayState=BuildFlipStory(cachedD1,cachedH4,PeriodSeconds(PERIOD_D1),PeriodSeconds(PERIOD_H4),true' in s
    assert 'W_EVIDENCE' in s and '" | D1 "+weekState.breakType' in s
    if 'Replay_Engine' in p.name:
        assert 'RefreshStoryPriceLevels(tick.bid)' in body(s,'SNR_Evaluate')
    else:
        tick=body(s,'OnTick'); assert tick.index('ProcessAlerts(t)')<tick.index('RefreshStoryPriceLevels(t.bid)')
        assert 'StoryTickCurrent(t)' in tick

s=files[0].read_text()
def cpp(name,ret):
    return ret+' '+body(s,name).replace('const FlipLevel &levels[]','const std::vector<FlipLevel> &levels')
program=r'''
#include <vector>
#include <string>
#include <cassert>
#include <cfloat>
#include <cmath>
#include <iostream>
using datetime=long long;
struct FlipLevel { double price; int direction; bool flipped; datetime formed,flippedAt,lastReject,origin; std::string kind; };
struct Story { int direction; bool review; double basis,support,resistance; datetime supportReject,resistanceReject,supportFlipped,resistanceFlipped,supportOrigin,resistanceOrigin; bool supportBasis,resistanceBasis; std::string supportKind,resistanceKind; };
static bool RecentDailyStructure=true; static double tickSize=1;
template<class T> int ArraySize(const std::vector<T> &v){return (int)v.size();}
double MathAbs(double x){return std::abs(x);}
''' + cpp('LatestDailyAnchor','int')+'\n'+cpp('IsSupersededDaily','bool')+'\n'+cpp('SelectStoryLevels','void')+r'''
int main(){
 std::vector<FlipLevel> a={{90,1,false,1,0,4,1,"TURN"},{95,1,false,2,0,5,2,"TURN"},
 {105,-1,false,3,0,6,3,"TURN"},{110,-1,false,4,0,7,4,"TURN"}};
 Story st={};
 SelectStoryLevels(st,a,false,20,100); assert(st.support==95 && st.resistance==110);
 // Crossing hides the old level, without changing its polarity.
 SelectStoryLevels(st,a,false,20,94); assert(st.support==90 && st.resistance==110);
 assert(a[1].direction==1);
 SelectStoryLevels(st,a,false,20,80); assert(st.support==0 && st.resistance==110);
 SelectStoryLevels(st,a,false,20,120); assert(st.support==95 && st.resistance==0);
 SelectStoryLevels(st,a,false,20,90); assert(st.support==90 && st.resistance==110);
 SelectStoryLevels(st,a,false,20,100); assert(st.support==95 && st.resistance==110); // return restores eligible candidate
 SelectStoryLevels(st,a,true,20,94); assert(st.support==90 && st.resistance>=94);
 SelectStoryLevels(st,a,true,20,0); assert(st.support==0 && st.resistance==0);
 std::cout<<"PASS: actual translated level selector: price sides, crossing, return, missing, equality, daily filter.\n";
}
'''
with tempfile.TemporaryDirectory() as d:
    cppfile=Path(d)/'test.cpp'; exe=Path(d)/'test';cppfile.write_text(program)
    subprocess.run(['g++','-std=c++17','-Wall','-Wextra','-Werror',str(cppfile),'-o',str(exe)],check=True)
    subprocess.run([str(exe)],check=True)
print(f'PASS: {len(files)} source wiring checks incl. W1→D1 and D1→H4. No MQL or MT5 run.')
