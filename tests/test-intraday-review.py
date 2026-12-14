"""Native tests of mechanically translated MQL review resolver, not MT5."""
from pathlib import Path
import re, subprocess, tempfile, sys

def body(src,name):
    m=re.search(r'\b'+name+r'\s*\([^;{}]*\)\s*\{',src); assert m,name
    i=m.end();depth=1
    while depth: depth+=(src[i]=='{')-(src[i]=='}');i+=1
    return src[m.start():i]

files=[Path('monitoring-bridge/MoneyPrinter_SNR_MonitorBridge.mq5')]+[Path(p) for p in sys.argv[1:]]
for p in files:
    s=p.read_text();r=body(s,'ApplyDailyReviewBreak');build=body(s,'BuildFlipStory')
    assert 'if(!st.review || st.reviewData) return false;' in r
    assert 'CompleteDailyH4(h4,begin,cap)' in r
    assert 'StoryLatestSwingBreak(h4,begin,cap,sec,1,up)' in r and 'StoryLatestSwingBreak(h4,begin,cap,sec,-1,down)' in r
    assert 'st.basis=0;' in r and 'st.intradayReviewBreak=true' in r
    assert 'if(daily) ApplyDailyReviewBreak(st,lower,begin,end);' in build
    assert 'st.reviewData=true;' in build and 'st.reviewData=false; st.intradayReviewBreak=false;' in build
    assert 'H4 REVIEW BREAK' in s and 'INTRADAY REVIEW resolved' in s
    if 'Replay_Engine' in p.name:
        ev=body(s,'SNR_Evaluate');assert 'ApplyDailyReviewBreak(dayState,cachedH4,asiaSnapshot,ReplayNow())' in ev
    else:
        ev=body(s,'Evaluate');assert 'ApplyDailyReviewBreak(dayState,cachedH4,asiaSnapshot,TimeCurrent())' in ev
        if 'MonitorBridge' in p.name:
            tick=body(s,'OnTick');assert 'opened!=lastH4) Evaluate()' in tick and 'MonitorPublish(t,changed||storyChanged)' in tick
s=files[0].read_text()
def cpp(name,ret):
    return ret+' '+body(s,name).replace('const MqlRates &a[]','const std::vector<MqlRates> &a').replace('const MqlRates &lower[]','const std::vector<MqlRates> &lower').replace('const MqlRates &h4[]','const std::vector<MqlRates> &h4')
program=r'''
#include <vector>
#include <string>
#include <cassert>
#include <algorithm>
#include <iostream>
using datetime=long long;
struct MqlRates {datetime time; double open,high,low,close;};
struct Story {int direction=0; datetime confirmed=0; bool review=false,reviewData=false,intradayReviewBreak=false; int changes=0; double basis=0; std::string basisKind,breakType; datetime basisFormed=0,basisFlipped=0,rejectionStart=0,breakClose=0;};
int SwingLeft=2,SwingRight=2; const int PERIOD_H4=4;
int PeriodSeconds(int){return 4;} double MathMin(double a,double b){return std::min(a,b);}
template<class T> int ArraySize(const std::vector<T>& a){return (int)a.size();}
'''+'\n'.join(cpp(n,'bool') for n in ['IsStructurePivot','StorySwingBreak','StoryLatestSwingBreak','CompleteDailyH4','ApplyDailyReviewBreak'])+r'''
int main(){
 std::vector<MqlRates> a={{0,9,10,8,9},{4,9,11,8,10},{8,10,15,9,12},{12,12,11,8,10},
 {16,10,10,7,10},{20,10,14.5,9,14},{24,14,17,13,16},{28,16,17,15,16}};
 Story st; st.direction=-1;st.review=true;st.basis=99;st.basisKind="TURN";st.rejectionStart=12;
 assert(!ApplyDailyReviewBreak(st,a,16,27)); // bar not closed
 assert(st.review && st.direction==-1);
 assert(ApplyDailyReviewBreak(st,a,16,28));
 assert(!st.review && st.direction==1 && st.confirmed==28 && st.intradayReviewBreak);
 assert(st.basis==0 && st.rejectionStart==0 && st.breakType=="SWING");
 assert(!ApplyDailyReviewBreak(st,a,16,28)); // no changes when no longer in review
 Story blocked;blocked.direction=-1;blocked.review=true;blocked.reviewData=true;
 assert(!ApplyDailyReviewBreak(blocked,a,16,28) && blocked.review);
 Story gap;gap.direction=-1;gap.review=true;auto missing=a;missing.erase(missing.begin()+5);
 assert(!ApplyDailyReviewBreak(gap,missing,16,28) && gap.review);
 Story oldGap;oldGap.direction=-1;oldGap.review=true;auto olderMissing=a;olderMissing.erase(olderMissing.begin()+3);
 assert(!ApplyDailyReviewBreak(oldGap,olderMissing,16,28) && oldGap.review); // gap before midnight in pivot context
 Story noFuture;noFuture.direction=-1;noFuture.review=true;auto last=a;last.pop_back();
 assert(!ApplyDailyReviewBreak(noFuture,last,16,28)); // no subsequent bar => can't use last
 auto bear=a;for(auto &x:bear){auto hi=x.high,lo=x.low;x.high=-lo;x.low=-hi;x.open=-x.open;x.close=-x.close;}
 Story down;down.direction=1;down.review=true;
 assert(ApplyDailyReviewBreak(down,bear,16,28) && down.direction==-1);
 Story rewind;rewind.direction=-1;rewind.review=true;
 assert(ApplyDailyReviewBreak(rewind,a,16,28)); // rebuilding historical interval reproduces the event
 // On a day that started in review, reconstruction follows the most recent
 // qualifying break, including an opposite break later the same broker day.
 std::vector<MqlRates> multi={{0,100,104,95,103},{4,103,110,103,110},{8,110,113,109,109},
 {12,109,111,104,105},{16,105,112,101,110},{20,110,116,108,112},{24,112,118,111,116},
 {28,116,116,112,114},{32,114,119,107,108},{36,108,109,97,100},{40,100,103,93,93}};
 Story early;early.review=true;early.direction=-1;
 assert(ApplyDailyReviewBreak(early,multi,16,28) && early.direction==1 && early.breakClose==28);
 Story late;late.review=true;late.direction=-1;
 assert(ApplyDailyReviewBreak(late,multi,16,40) && late.direction==-1 && late.breakClose==40);
 Story ocl;ocl.review=true;ocl.direction=-1;
 std::vector<MqlRates> o={{0,110,112,99,100},{4,100,101,89,90},{8,90,96,88,95},{12,95,102,94,101},
 {16,101,103,93,95},{20,95,97,89,91},{24,91,93,84,88},{28,88,102,87,101},{32,101,102,100,101}};
 assert(!ApplyDailyReviewBreak(ocl,o,8,32) && ocl.review); // OCL cross alone is insufficient
 std::cout<<"PASS: translated review resolver: closed swing, both directions, data review, gaps, no lookahead, rebuild and OCL-only.\n";
}
'''
with tempfile.TemporaryDirectory() as d:
    c=Path(d)/'test.cpp';exe=Path(d)/'test';c.write_text(program)
    subprocess.run(['g++','-std=c++17','-Wall','-Wextra','-Werror',str(c),'-o',str(exe)],check=True)
    subprocess.run([str(exe)],check=True)
print(f'PASS: review resolution wiring for {len(files)} files. Not an MQL/MT5 execution.')
