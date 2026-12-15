"""Static checks and native tests of mechanically translated MQL swing functions.
Native tests exercise the extracted functions, not MetaTrader or the full EA.
Optional additional .mq5/.mqh paths can be passed to verify standalone/replay.
"""
from pathlib import Path
import re, subprocess, tempfile, sys

def body(src,name):
    m=re.search(r'\b'+name+r'\s*\([^;{}]*\)\s*\{',src)
    assert m,name
    i=m.end(); depth=1
    while depth:
        depth+=(src[i]=='{')-(src[i]=='}'); i+=1
    return src[m.start():i]

files=[Path('monitoring-bridge/MoneyPrinter_SNR_MonitorBridge.mq5')]+[Path(p) for p in sys.argv[1:]]
sources=[p.read_text() for p in files]
for p,s in zip(files,sources):
    f=body(s,'BuildFlipStory')
    assert 'StoryH4OCLBreak' not in s, p
    assert 'bool bull=pendingBull>=0 && StorySwingBreak(lower,begin,end,lowerSec,1,sb);' in f,p
    assert 'bool bear=pendingBear>=0 && StorySwingBreak(lower,begin,end,lowerSec,-1,rb);' in f,p
    assert 'st.breakClose=bull?sb:rb; st.breakType="SWING";' in f,p
    assert 'if(bull && bear) st.review=true;' in f,p
    assert 'CompleteDailyH4(lower,begin,end)' in f,p
    assert not re.search(r'\bboc\b|\broc\b|StoryH4OCLBreak',f),p
    assert 'H4OCLLookback' not in body(s,'BuildFlipStory')
    assert s.count('H4OCLLookback')==1 # ignored retained input

s=sources[0]
pivot=body(s,'IsStructurePivot').replace('const MqlRates &a[]','const std::vector<MqlRates> &a')
swing=body(s,'StorySwingBreak').replace('const MqlRates &lower[]','const std::vector<MqlRates> &lower')
program=r'''
#include <vector>
#include <cassert>
#include <iostream>
using datetime=long long;
struct MqlRates { datetime time; double open,high,low,close; };
int SwingLeft=2, SwingRight=2;
template<class T> int ArraySize(const std::vector<T>& a){return (int)a.size();}
''' + 'bool '+pivot+'\n'+'bool '+swing+r'''
int main(){
 std::vector<MqlRates> a={{0,9,10,8,9},{4,9,11,8,10},{8,10,15,9,12},{12,12,11,8,10},
 {16,10,10,7,10},{20,10,14.5,9,14},{24,14,17,13,16},{28,16,17,15,16}};
 datetime close=0;
 assert(StorySwingBreak(a,24,28,4,1,close) && close==28);
 assert(!StorySwingBreak(a,24,27,4,1,close)); // breakout does not close in relevant period
 assert(!StorySwingBreak(a,28,32,4,1,close)); // newest bar excluded
 auto wick=a; wick[6].close=14.9; assert(!StorySwingBreak(wick,24,28,4,1,close));
 auto no_cross=a; no_cross[5].close=16; assert(!StorySwingBreak(no_cross,24,28,4,1,close));
 auto insufficient=a; insufficient.erase(insufficient.begin()+7); assert(!StorySwingBreak(insufficient,24,28,4,1,close));
 // A valid OCL close-cross, without a swing close-break, must not confirm.
 std::vector<MqlRates> ocl={{0,110,112,99,100},{4,100,101,89,90},{8,90,96,88,95},
 {12,95,102,94,101},{16,101,103,93,95},{20,95,97,89,91},
 {24,91,93,84,88},{28,88,102,87,101},{32,101,102,100,101}};
 assert(ocl[0].close<ocl[0].open && ocl[1].close<ocl[1].open);
 assert(ocl[2].close<=ocl[0].close && ocl[3].close>ocl[0].close);
 assert(!StorySwingBreak(ocl,8,32,4,1,close));
 auto bear=a; for(auto &x:bear){auto hi=x.high,lo=x.low;x.high=-lo;x.low=-hi;x.open=-x.open;x.close=-x.close;}
 assert(StorySwingBreak(bear,24,28,4,-1,close) && close==28);
 std::cout << "PASS: extracted swing checks: bullish/bearish, wick-only, cross, time window, unfinished bar, OCL-only rejection.\n";
}
'''
with tempfile.TemporaryDirectory() as d:
    cpp=Path(d)/'test.cpp';exe=Path(d)/'test';cpp.write_text(program)
    subprocess.run(['g++','-std=c++17','-Wall','-Wextra','-Werror',str(cpp),'-o',str(exe)],check=True)
    subprocess.run([str(exe)],check=True)
print(f'PASS: swing-only source checks for {len(files)} EA/engine file(s). No MQL compilation or broker data tested.')
