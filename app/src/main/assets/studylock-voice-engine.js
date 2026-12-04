(() => {
  if (window.__studyLockVoiceEngineAttached) return;
  window.__studyLockVoiceEngineAttached = true;
  let cancelled=false, queue=[];
  const clean=t=>String(t||'').replace(/```[\s\S]*?```/g,' code block ').replace(/[`*_>#~-]/g,' ').replace(/\s+/g,' ').trim();
  const chunks=t=>{const s=clean(t); const out=[]; let rest=s; while(rest.length>220){let i=rest.lastIndexOf('. ',220); if(i<80)i=rest.lastIndexOf(' ',220); if(i<60)i=220; out.push(rest.slice(0,i+1));rest=rest.slice(i+1).trim();} if(rest)out.push(rest); return out;};
  function nativeSpeak(text){
    const candidates=[window.StudyLockTTS,window.StudyLockNative,window.Android];
    for(const c of candidates){
      if(!c)continue;
      for(const m of ['speakText','speak','ttsSpeak']){
        try{if(typeof c[m]==='function'){c[m](text);return true;}}catch(_){}
      }
    }
    return false;
  }
  function nativeStop(){
    for(const c of [window.StudyLockTTS,window.StudyLockNative,window.Android]){
      if(!c)continue; for(const m of ['stopSpeaking','stopTts','ttsStop']){try{if(typeof c[m]==='function')c[m]();}catch(_){}}
    }
  }
  function pickVoice(){
    try{const v=speechSynthesis.getVoices(); return v.find(x=>/^en-ZA/i.test(x.lang))||v.find(x=>/^en-GB/i.test(x.lang))||v.find(x=>/^en/i.test(x.lang))||v[0]||null;}catch(_){return null;}
  }
  function webSpeak(text,onStart,onEnd){
    if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window))return false;
    cancelled=false; queue=chunks(text); speechSynthesis.cancel(); try{speechSynthesis.resume();}catch(_){}
    const next=()=>{
      if(cancelled||!queue.length){onEnd?.();return;}
      const u=new SpeechSynthesisUtterance(queue.shift()); const v=pickVoice(); if(v)u.voice=v;
      u.lang=v?.lang||'en-ZA'; u.rate=0.96; u.pitch=1.0; u.volume=1.0;
      u.onstart=()=>onStart?.(); u.onend=()=>setTimeout(next,20); u.onerror=()=>setTimeout(next,20);
      try{speechSynthesis.speak(u);}catch(_){onEnd?.();}
    };
    next(); return true;
  }
  const oldStop=window.stopSpeaking;
  window.stopSpeaking=function(){cancelled=true;queue=[];nativeStop();try{speechSynthesis?.cancel?.();}catch(_){};try{oldStop?.();}catch(_){};document.getElementById('tutorVoiceToggleBtn')?.classList.remove('speaking');};
  window.speakTutorReply=function(text){
    try{if(typeof voiceOutputEnabled!=='undefined'&&!voiceOutputEnabled)return;}catch(_){}
    window.stopSpeaking();
    const btn=document.getElementById('tutorVoiceToggleBtn');
    if(nativeSpeak(clean(text))){btn?.classList.add('speaking');setTimeout(()=>btn?.classList.remove('speaking'),Math.min(30000,Math.max(1500,clean(text).length*55)));return;}
    const ok=webSpeak(text,()=>btn?.classList.add('speaking'),()=>btn?.classList.remove('speaking'));
    if(!ok) window.StudyLockNativeHooks?.showToast?.('No text-to-speech engine is available on this device.');
  };
  try{speechSynthesis?.getVoices?.();}catch(_){}
})();
