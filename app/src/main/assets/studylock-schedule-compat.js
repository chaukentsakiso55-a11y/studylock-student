(() => {
  if (window.__studyLockScheduleCompatAttached) return;
  window.__studyLockScheduleCompatAttached = true;
  const OLD='studylock_parent_auto_v2', NEW='studylock_parent_schedule_v3';
  let last='';
  function sync(){
    let raw=''; try{raw=localStorage.getItem(OLD)||'';}catch(_){return;}
    if(raw===last) return; last=raw;
    let s; try{s=JSON.parse(raw||'{}');}catch(_){s={};}
    const start=Number(s.startMinuteOfDay ?? -1), mins=Math.max(25,Math.min(300,Number(s.minutes||60)));
    const valid=Number.isFinite(start)&&start>=0&&start<=1439;
    const next={enabled:!!s.enabled&&valid,startMinute:valid?start:0,endMinute:valid?(start+mins)%1440:mins,defaultMinutes:mins};
    try{localStorage.setItem(NEW,JSON.stringify(next));}catch(_){}
    try{window.StudyLockTerm3System?.applyRemoteControl?.({schedule:next});}catch(_){}
  }
  window.addEventListener('storage',e=>{if(e.key===OLD)sync();});
  document.addEventListener('studylock:parent-command',sync);
  sync(); setInterval(sync,3000);
})();
