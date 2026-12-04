const fs=require('fs'), vm=require('vm');
function env(seed,paired,now0){
  const store={}; if(seed) store.studylock_economy_v1=JSON.stringify(seed);
  let now=now0; const toasts=[]; const attrs={}; const handlers=[];
  const win={ StudyLockEvents:{h:{},on(t,f){(this.h[t]=this.h[t]||[]).push(f);},emit(t,d){(this.h[t]||[]).forEach(f=>f(d));}},
    StudyLockNativeHooks:{showToast:t=>toasts.push(t)},
    StudyLockParentDirect:{getState:()=>JSON.stringify({pairingCode:paired?'123456':''})},
    StudyLockAds:{rewardedAvailable:()=>true, showRewarded:()=>true}};
  const root={innerHTML:''};
  const doc={documentElement:{setAttribute:(k,v)=>attrs[k]=v,removeAttribute:k=>delete attrs[k]},readyState:'complete',
    getElementById:id=>id==='economyRoot'?root:null, addEventListener:(t,f)=>handlers.push(f)};
  const RealDate=Date; class FD extends RealDate{ constructor(...a){ if(a.length) super(...a); else super(now);} static now(){return now;} }
  const ctx={window:win,document:doc,localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=String(v)},Date:FD,JSON,Math,Number,String,Object,Array,console,setTimeout:()=>{},setInterval:()=>{}};
  vm.createContext(ctx); vm.runInContext(fs.readFileSync('app/src/main/assets/studylock-economy.js','utf8'),ctx);
  const click=(act,id)=>handlers.forEach(h=>h({target:{closest:()=>({getAttribute:k=>k==='data-act'?act:id})}}));
  return {win,toasts,attrs,store,root,click,setNow:ms=>{now=ms;},emit:(t,d)=>win.StudyLockEvents.emit(t,d),coins:()=>win.StudyLockEconomy.coins(),econ:()=>win.StudyLockEconomy,data:()=>JSON.parse(store.studylock_economy_v1)};
}
let fails=0; const eq=(n,a,b)=>{ if(JSON.stringify(a)!==JSON.stringify(b)){fails++;console.log('FAIL',n,'got',JSON.stringify(a),'want',JSON.stringify(b));} else console.log('ok  ',n); };
const T=new Date(2026,11,3,12).getTime();
const seed=(o)=>Object.assign({v:1,coins:0,lifetime:0,day:'',earnedToday:0,quizzesPaid:0,adsToday:0,owned:{},theme:'default',goldFrame:false,freezes:0,dayStreak:0,bestStreak:0,lastStudyDay:'',sessions:0,quizzes:0,perfect:0,ach:{},voucher:{minutes:0,week:'',used:0,shopWeek:''},lastSeenMs:0},o);

let e=env(seed({coins:140}),false,T);
e.click('buy','theme:ocean'); eq('cannot buy ocean with 140',e.data().coins,140); eq('ocean not owned',!!e.data().owned['theme:ocean'],false);
e=env(seed({coins:400}),false,T);
e.click('buy','theme:ocean'); eq('buy ocean: coins',e.data().coins,250); eq('ocean applied',e.attrs['data-theme'],'ocean');
e.click('buy','theme:ocean'); eq('no double charge',e.data().coins,250);
e.click('equip','theme:default'); eq('equip default removes theme attr',e.attrs['data-theme'],undefined);
e.click('equip','theme:ocean'); eq('re-equip owned ocean',e.attrs['data-theme'],'ocean');
e.click('equip','theme:berry'); eq('cannot equip unowned',e.data().theme,'ocean');
e.click('buy','frame:gold'); eq('gold frame applied',e.attrs['data-frame'],'gold');
{ const f=env(seed({coins:1000}),false,T); f.click('buy','freeze'); f.click('buy','freeze'); f.click('buy','freeze'); eq('freeze capped at 2',f.data().freezes,2); eq('third freeze not charged',f.data().coins,600); }
e=env(seed({coins:600}),false,T);
e.click('buy','voucher10'); eq('voucher bought: +10 min',e.data().voucher.minutes,10);
e.click('buy','voucher10'); eq('second voucher same week refused',e.data().voucher.minutes,10); eq('coins charged once',e.data().coins,350);
// vouchers vs parent policy
e=env(seed({voucher:{minutes:30,week:'',used:0,shopWeek:''}}),false,T);
eq('solo: voucher offer 30',e.econ().voucherOffer(),{minutes:30});
e=env(seed({voucher:{minutes:30,week:'',used:0,shopWeek:''}}),true,T);
eq('paired default policy cap 30',e.econ().voucherOffer(),{minutes:30});
e.econ().setVoucherPolicy({enabled:false,weeklyCap:30}); eq('parent turns vouchers off',e.econ().voucherOffer(),null);
e.econ().setVoucherPolicy({enabled:true,weeklyCap:15}); eq('parent caps at 15',e.econ().voucherOffer(),{minutes:15});
eq('use voucher returns 15',e.econ().useVoucher(),15); eq('used this week',e.econ().snapshot().voucherUsedThisWeek,15);
eq('cap exhausted',e.econ().voucherOffer(),null); eq('balance left 15',e.econ().snapshot().voucherMinutes,15);
// rewarded ads
e=env(seed({}),false,T);
for(let i=0;i<5;i++) e.econ().onRewardedResult(true);
eq('ads capped at 3/day = 15 coins',e.data().coins,15);
e.econ().onRewardedResult(false); eq('no coins when ad abandoned',e.data().coins,15);
// freeze saves a missed day
e=env(seed({freezes:1,dayStreak:5,bestStreak:5,lastStudyDay:'2026-12-01',day:'2026-12-03',lastSeenMs:T}),false,T);
e.win.StudyLockEvents.emit('session_complete',{minutes:25}); eq('freeze keeps streak alive (5->6)',e.data().dayStreak,6); eq('freeze consumed',e.data().freezes,0);
// render produces markup
e=env(seed({coins:50}),false,T); e.econ().render(); eq('render has shop',/Shop/.test(e.root.innerHTML),true); eq('render shows coins',/>50</.test(e.root.innerHTML),true);

// ---- earning rules ----
{
  const D=(y,m,d)=>new Date(y,m-1,d,12).getTime();
  let x=env(seed({}),false,D(2026,12,3));
  x.emit('session_complete',{minutes:10}); eq('short session: only the first-session achievement (20)',x.coins(),20);
  x.emit('session_complete',{minutes:25}); eq('25 min session = 10',x.coins(),30);
  x.emit('session_complete',{minutes:75}); eq('75 min session = 20',x.coins(),50);
  x=env(seed({}),false,D(2026,12,3));
  x.emit('quiz_results',{score:3,total:4}); eq('quiz under 5 questions pays nothing',x.coins(),0);
  x.emit('quiz_results',{score:6,total:10}); eq('below 70% pays nothing',x.coins(),0);
  x.emit('quiz_results',{score:8,total:10}); eq('70%+ quiz = 8',x.coins(),8);
  x.emit('quiz_results',{score:10,total:10}); eq('perfect quiz = 15 + perfect-score achievement 40',x.coins(),63);
  x=env(seed({}),false,D(2026,12,1));
  for(let d=1;d<=7;d++){ x.setNow(D(2026,12,d)); x.emit('session_complete',{minutes:25}); }
  eq('7-day streak',x.econ().snapshot().dayStreak,7); eq('7-day streak grants a 30 min voucher',x.econ().snapshot().voucherMinutes,30);
  x.setNow(D(2026,12,11)); x.emit('session_complete',{minutes:25}); eq('missed days reset the streak',x.econ().snapshot().dayStreak,1);
  x=env(seed({}),false,D(2026,12,3)); x.emit('session_complete',{minutes:25}); const before=x.coins();
  x.setNow(D(2026,11,1)); x.emit('session_complete',{minutes:25}); eq('clock moved back earns nothing',x.coins(),before);
  x=env(seed({}),false,D(2026,12,3));
  for(let i=0;i<9;i++) x.emit('quiz_results',{score:10,total:10});
  for(let i=0;i<9;i++) x.emit('session_complete',{minutes:200});
  eq('capped earnings never exceed 120 a day',x.data().earnedToday<=120,true);
}
console.log(fails?('FAILURES '+fails):'ECONOMY CHECKS PASSED'); process.exit(fails?1:0);
