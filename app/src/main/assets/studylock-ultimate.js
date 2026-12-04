(()=>{
  'use strict';
  if(window.__studyLockUltimateAttached) return;
  window.__studyLockUltimateAttached = true;

  const $=(s,r=document)=>r.querySelector(s);
  const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
  const store={
    get(k,f){try{const v=localStorage.getItem(k);return v===null?f:JSON.parse(v)}catch(e){return f}},
    set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
  };
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const today=()=>new Date().toISOString().slice(0,10);
  const fmtDate=x=>{try{return new Date(x+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})}catch(e){return x}};
  const toast=(msg)=>{
    const t=$('#toast');
    if(t){t.textContent=msg;t.classList.add('show');clearTimeout(window.__slUltToast);window.__slUltToast=setTimeout(()=>t.classList.remove('show'),2200)}
  };

  const style=document.createElement('style');
  style.textContent=`
  .ult-card{background:var(--glass-fill);border:1px solid var(--glass-border);border-radius:18px;padding:15px;box-shadow:0 10px 28px var(--shadow-soft);backdrop-filter:blur(18px) saturate(135%);-webkit-backdrop-filter:blur(18px) saturate(135%)}
  .ult-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}.ult-title{font-size:14px;font-weight:800;color:var(--text-0)}.ult-sub{font-size:11.5px;color:var(--text-2);line-height:1.45}.ult-row{display:flex;gap:8px;flex-wrap:wrap}.ult-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ult-btn{border:1px solid var(--glass-border);background:var(--input-bg);color:var(--text-0);border-radius:12px;padding:10px 12px;font:700 12px var(--display-font);cursor:pointer}.ult-btn.primary{background:linear-gradient(135deg,#ffd199,var(--amber));color:white;border:none}.ult-btn.danger{color:var(--red);background:var(--red-soft)}.ult-input,.ult-textarea,.ult-select{width:100%;border:1px solid var(--glass-border);border-radius:12px;background:var(--input-bg);padding:10px 11px;color:var(--text-0);font:500 12.5px var(--display-font);outline:none}.ult-textarea{min-height:90px;resize:vertical}.ult-list{display:grid;gap:8px}.ult-item{background:var(--surface-soft);border:1px solid var(--glass-border);border-radius:13px;padding:10px}.ult-item-title{font-size:12.5px;font-weight:800;color:var(--text-0)}.ult-item-sub{font-size:11px;color:var(--text-2);margin-top:3px;line-height:1.4}.ult-pill{display:inline-flex;align-items:center;gap:5px;padding:5px 8px;border-radius:999px;background:var(--amber-soft);color:var(--amber);font-size:10px;font-weight:800}.ult-meter{height:7px;background:var(--surface-soft-strong);border-radius:999px;overflow:hidden;margin-top:7px}.ult-meter>i{display:block;height:100%;background:linear-gradient(90deg,var(--amber),var(--cyan));border-radius:999px}.ult-empty{text-align:center;color:var(--text-2);font-size:12px;padding:20px 8px}.ult-section-label{font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:var(--text-2);font-weight:800;margin:4px 0 8px}
  .wb-shell{display:grid;gap:12px}.wb-toolbar{display:flex;gap:7px;align-items:center;overflow-x:auto;padding-bottom:2px}.wb-tool{flex:0 0 auto}.wb-tool.active{background:var(--amber-soft);border-color:var(--amber);color:var(--amber)}.wb-canvas-wrap{position:relative;width:100%;aspect-ratio:4/3;background:white;border-radius:16px;overflow:hidden;border:1px solid var(--glass-border);box-shadow:inset 0 0 0 1px rgba(0,0,0,.03)}#studylockWhiteboard{width:100%;height:100%;display:block;touch-action:none}.wb-color{width:34px;height:34px;border-radius:50%;border:2px solid white;box-shadow:0 0 0 1px var(--glass-border);padding:0}.wb-size{width:110px;accent-color:var(--amber)}
  .flashcard{min-height:150px;display:grid;place-items:center;text-align:center;padding:22px;border-radius:17px;background:linear-gradient(145deg,var(--glass-fill-strong),var(--surface-soft));border:1px solid var(--glass-border);cursor:pointer}.flash-front{font-size:18px;font-weight:850}.flash-back{font-size:14px;line-height:1.5;color:var(--text-1)}
  .ult-tabs{display:flex;gap:7px;overflow:auto}.ult-mini-tab{white-space:nowrap}.ult-mini-tab.active{background:var(--amber-soft);color:var(--amber);border-color:var(--amber)}.ult-panel{display:none}.ult-panel.active{display:grid;gap:12px}
  @media(max-width:390px){.ult-grid{grid-template-columns:1fr}}
  `;
  document.head.appendChild(style);

  function activateTab(btn,view){
    $$('.tab-nav .tab-btn').forEach(b=>b.classList.remove('active'));
    $$('.view').forEach(v=>v.classList.remove('active'));
    btn.classList.add('active'); view.classList.add('active');
    if(typeof window.stopSpeaking==='function') try{window.stopSpeaking()}catch(e){}
    window.scrollTo({top:0,behavior:'smooth'});
  }

  const nav=$('.tab-nav');
  const app=$('.app');
  if(!nav||!app) return;

  // ---------- WHITEBOARD ----------
  const wbBtn=document.createElement('button');
  wbBtn.className='tab-btn'; wbBtn.id='tabWhiteboard';
  wbBtn.innerHTML=`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="14" rx="2"/><path d="M8 21h8M12 17v4M7 8h10M7 12h6"/></svg>Whiteboard`;
  nav.appendChild(wbBtn);
  const wbView=document.createElement('div'); wbView.className='view'; wbView.id='viewWhiteboard';
  wbView.innerHTML=`
    <div class="ult-card wb-shell">
      <div class="ult-head"><div><div class="ult-title">Whiteboard</div><div class="ult-sub">Draw diagrams, work through maths, sketch mind maps, or explain a topic visually.</div></div><span class="ult-pill">Offline</span></div>
      <div class="wb-toolbar">
        <button class="ult-btn wb-tool active" data-wbtool="pen">✏️ Pen</button>
        <button class="ult-btn wb-tool" data-wbtool="highlighter">🖍️ Highlighter</button>
        <button class="ult-btn wb-tool" data-wbtool="eraser">⌫ Eraser</button>
        <input class="wb-color" id="wbColor" type="color" value="#ff7a1f" aria-label="Pen colour">
        <input class="wb-size" id="wbSize" type="range" min="1" max="28" value="4" aria-label="Stroke size">
        <button class="ult-btn" id="wbUndo">↶ Undo</button>
        <button class="ult-btn" id="wbRedo">↷ Redo</button>
      </div>
      <div class="wb-canvas-wrap"><canvas id="studylockWhiteboard"></canvas></div>
      <div class="ult-row">
        <button class="ult-btn primary" id="wbSave">Save board</button>
        <button class="ult-btn" id="wbLoad">Load saved</button>
        <button class="ult-btn" id="wbExport">Export PNG</button>
        <button class="ult-btn danger" id="wbClear">Clear</button>
      </div>
      <div class="ult-sub">Tip: turn the phone sideways for more drawing space. Boards are stored locally unless you export/share them.</div>
    </div>`;
  app.appendChild(wbView); wbBtn.onclick=()=>{activateTab(wbBtn,wbView);resizeCanvas(false)};

  const canvas=$('#studylockWhiteboard'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  let drawing=false,last=null,tool='pen',history=[],redo=[];
  function canvasSnapshot(){return canvas.toDataURL('image/png')}
  function restoreData(url){return new Promise(res=>{const im=new Image();im.onload=()=>{ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);const r=canvas.getBoundingClientRect();ctx.drawImage(im,0,0,r.width,r.height);res()};im.src=url})}
  function pushHistory(){try{history.push(canvasSnapshot());if(history.length>25)history.shift();redo=[]}catch(e){}}
  function resizeCanvas(preserve=true){
    const rect=canvas.getBoundingClientRect(); if(!rect.width||!rect.height)return;
    const old=preserve&&canvas.width?canvasSnapshot():null,dpr=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,rect.width,rect.height);
    if(old){const im=new Image();im.onload=()=>ctx.drawImage(im,0,0,rect.width,rect.height);im.src=old}
  }
  function point(e){const r=canvas.getBoundingClientRect(),p=e.touches?.[0]||e;return{x:p.clientX-r.left,y:p.clientY-r.top}}
  function start(e){e.preventDefault();drawing=true;last=point(e);pushHistory()}
  function move(e){if(!drawing)return;e.preventDefault();const p=point(e);ctx.save();ctx.lineCap='round';ctx.lineJoin='round';const size=Number($('#wbSize').value||4);if(tool==='eraser'){ctx.globalCompositeOperation='source-over';ctx.strokeStyle='#ffffff';ctx.lineWidth=Math.max(10,size*2.2);ctx.globalAlpha=1}else{ctx.globalCompositeOperation='source-over';ctx.strokeStyle=$('#wbColor').value;ctx.lineWidth=tool==='highlighter'?Math.max(10,size*3):size;ctx.globalAlpha=tool==='highlighter'?.22:1}ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(p.x,p.y);ctx.stroke();ctx.restore();last=p}
  function end(){drawing=false;last=null}
  ['pointerdown'].forEach(n=>canvas.addEventListener(n,start,{passive:false}));canvas.addEventListener('pointermove',move,{passive:false});canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);canvas.addEventListener('pointerleave',end);
  $$('.wb-tool').forEach(b=>b.onclick=()=>{$$('.wb-tool').forEach(x=>x.classList.remove('active'));b.classList.add('active');tool=b.dataset.wbtool});
  $('#wbUndo').onclick=async()=>{if(!history.length)return;redo.push(canvasSnapshot());await restoreData(history.pop())};
  $('#wbRedo').onclick=async()=>{if(!redo.length)return;history.push(canvasSnapshot());await restoreData(redo.pop())};
  $('#wbClear').onclick=()=>{pushHistory();const r=canvas.getBoundingClientRect();ctx.clearRect(0,0,r.width,r.height);ctx.fillStyle='#fff';ctx.fillRect(0,0,r.width,r.height);toast('Whiteboard cleared')};
  $('#wbSave').onclick=()=>{store.set('studylock_whiteboard_saved',{png:canvasSnapshot(),savedAt:Date.now()});toast('Whiteboard saved on this device')};
  $('#wbLoad').onclick=async()=>{const s=store.get('studylock_whiteboard_saved',null);if(!s?.png)return toast('No saved whiteboard yet');pushHistory();await restoreData(s.png);toast('Saved whiteboard loaded')};
  $('#wbExport').onclick=()=>{try{const a=document.createElement('a');a.href=canvasSnapshot();a.download='StudyLock-Whiteboard-'+today()+'.png';document.body.appendChild(a);a.click();a.remove();toast('Whiteboard exported')}catch(e){toast('Export is not supported on this device')}};
  window.addEventListener('resize',()=>{if(wbView.classList.contains('active'))resizeCanvas(true)});
  setTimeout(()=>resizeCanvas(false),250);

  // ---------- TOOLKIT / ULTIMATE FEATURES ----------
  const toolsBtn=document.createElement('button');toolsBtn.className='tab-btn';toolsBtn.id='tabToolkit';toolsBtn.innerHTML=`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="9"/></svg>Toolkit`;nav.appendChild(toolsBtn);
  const toolsView=document.createElement('div');toolsView.className='view';toolsView.id='viewToolkit';
  toolsView.innerHTML=`
  <div class="ult-card">
    <div class="ult-head"><div><div class="ult-title">StudyLock Ultimate Toolkit</div><div class="ult-sub">Planner intelligence, revision, flashcards, mistakes, goals, exams, reading and learning tools.</div></div><span class="ult-pill">Ultimate</span></div>
    <div class="ult-tabs" id="ultMiniTabs">
      <button class="ult-btn ult-mini-tab active" data-p="dashboard">Dashboard</button>
      <button class="ult-btn ult-mini-tab" data-p="planner">Smart Planner</button>
      <button class="ult-btn ult-mini-tab" data-p="flashcards">Flashcards</button>
      <button class="ult-btn ult-mini-tab" data-p="mistakes">Mistakes</button>
      <button class="ult-btn ult-mini-tab" data-p="goals">Goals</button>
      <button class="ult-btn ult-mini-tab" data-p="exams">Exams</button>
      <button class="ult-btn ult-mini-tab" data-p="mastery">Mastery</button>
      <button class="ult-btn ult-mini-tab" data-p="reader">Read Aloud</button>
    </div>
  </div>
  <div class="ult-panel active" data-panel="dashboard">
    <div class="ult-grid">
      <div class="ult-card"><div class="ult-title">Daily briefing</div><div class="ult-sub" id="ultBriefing">Building your briefing…</div></div>
      <div class="ult-card"><div class="ult-title">Revision Radar</div><div class="ult-sub" id="ultRadar">No exam dates yet.</div></div>
      <div class="ult-card"><div class="ult-title">Guardian Score</div><div style="font-size:30px;font-weight:900;color:var(--amber)" id="ultGuardianScore">—</div><div class="ult-sub">Based on your own consistency and completion — not comparison with other students.</div></div>
      <div class="ult-card"><div class="ult-title">Quick modes</div><div class="ult-row" style="margin-top:9px"><button class="ult-btn" data-focusmins="10">Quick 10m</button><button class="ult-btn" data-focusmins="25">Pomodoro 25m</button><button class="ult-btn" data-focusmins="60">Deep 60m</button><button class="ult-btn" data-focusmins="90">Exam 90m</button></div></div>
    </div>
    <div class="ult-card"><div class="ult-title">Search everything</div><div class="ult-row" style="margin-top:9px"><input class="ult-input" id="ultSearch" placeholder="Search notes, tasks, mistakes, goals, exams…" style="flex:1;min-width:190px"><button class="ult-btn primary" id="ultSearchBtn">Search</button></div><div class="ult-list" id="ultSearchResults" style="margin-top:10px"></div></div>
  </div>
  <div class="ult-panel" data-panel="planner">
    <div class="ult-card"><div class="ult-title">Smart Study Planner</div><div class="ult-sub">Create balanced study blocks. StudyLock keeps sessions practical rather than packing the entire day.</div><div class="ult-grid" style="margin-top:10px"><input class="ult-input" id="spSubjects" placeholder="Subjects, comma separated"><input class="ult-input" id="spMinutes" type="number" min="20" max="360" value="90" placeholder="Minutes available"></div><button class="ult-btn primary" id="spGenerate" style="margin-top:9px">Build plan</button><div class="ult-list" id="spPlan" style="margin-top:10px"></div></div>
  </div>
  <div class="ult-panel" data-panel="flashcards">
    <div class="ult-card"><div class="ult-title">Flashcards</div><div class="ult-sub">Enter one card per line as <b>term : explanation</b>.</div><textarea class="ult-textarea" id="fcSource" placeholder="Mitosis : Cell division that produces two genetically identical cells\nPhotosynthesis : Process plants use to make glucose using light"></textarea><div class="ult-row" style="margin-top:8px"><button class="ult-btn primary" id="fcBuild">Create deck</button><button class="ult-btn" id="fcShuffle">Shuffle</button></div></div>
    <div class="ult-card"><div class="flashcard" id="flashcard"><div class="ult-sub">Create a deck first.</div></div><div class="ult-row" style="justify-content:center;margin-top:10px"><button class="ult-btn" id="fcPrev">Previous</button><button class="ult-btn" id="fcFlip">Flip</button><button class="ult-btn" id="fcNext">Next</button></div><div class="ult-sub" id="fcCounter" style="text-align:center;margin-top:7px">0 / 0</div></div>
  </div>
  <div class="ult-panel" data-panel="mistakes">
    <div class="ult-card"><div class="ult-title">Mistake Notebook</div><div class="ult-grid" style="margin-top:9px"><input class="ult-input" id="mkSubject" placeholder="Subject"><input class="ult-input" id="mkTopic" placeholder="Topic"></div><textarea class="ult-textarea" id="mkQuestion" placeholder="What did you get wrong?"></textarea><textarea class="ult-textarea" id="mkLesson" placeholder="What is the correct idea / lesson?"></textarea><button class="ult-btn primary" id="mkAdd">Save mistake</button></div><div class="ult-list" id="mkList"></div>
  </div>
  <div class="ult-panel" data-panel="goals">
    <div class="ult-card"><div class="ult-title">Study Goals</div><div class="ult-row" style="margin-top:9px"><input class="ult-input" id="goalText" placeholder="e.g. Complete 3 algebra exercises" style="flex:1;min-width:180px"><button class="ult-btn primary" id="goalAdd">Add</button></div></div><div class="ult-list" id="goalList"></div>
  </div>
  <div class="ult-panel" data-panel="exams">
    <div class="ult-card"><div class="ult-title">Exam Countdown</div><div class="ult-grid" style="margin-top:9px"><input class="ult-input" id="examName" placeholder="Exam / test"><input class="ult-input" id="examDate" type="date"></div><button class="ult-btn primary" id="examAdd" style="margin-top:9px">Add exam</button></div><div class="ult-list" id="examList"></div>
  </div>
  <div class="ult-panel" data-panel="mastery">
    <div class="ult-card"><div class="ult-title">Topic Mastery</div><div class="ult-grid" style="margin-top:9px"><input class="ult-input" id="masteryTopic" placeholder="Topic"><input class="ult-input" id="masteryPct" type="number" min="0" max="100" value="50" placeholder="Mastery %"></div><button class="ult-btn primary" id="masteryAdd" style="margin-top:9px">Save mastery</button></div><div class="ult-list" id="masteryList"></div>
  </div>
  <div class="ult-panel" data-panel="reader">
    <div class="ult-card"><div class="ult-title">Read Aloud</div><div class="ult-sub">Paste notes and StudyLock will read them with the device speech engine.</div><textarea class="ult-textarea" id="readerText" placeholder="Paste or type study notes here..."></textarea><div class="ult-row"><button class="ult-btn primary" id="readerSpeak">▶ Read</button><button class="ult-btn" id="readerPause">Pause / Resume</button><button class="ult-btn danger" id="readerStop">Stop</button></div></div>
  </div>`;
  app.appendChild(toolsView); toolsBtn.onclick=()=>{activateTab(toolsBtn,toolsView);renderAll()};

  $$('.ult-mini-tab').forEach(b=>b.onclick=()=>{$$('.ult-mini-tab').forEach(x=>x.classList.toggle('active',x===b));$$('.ult-panel').forEach(p=>p.classList.toggle('active',p.dataset.panel===b.dataset.p));renderAll()});

  // quick focus modes integrate with the existing Focus preset buttons when possible
  $$('[data-focusmins]').forEach(b=>b.onclick=()=>{const mins=Number(b.dataset.focusmins);const existing=$(`#presets [data-mins="${mins}"]`);if(existing){existing.click();const focus=$('#tabFocus');if(focus)focus.click();toast(`${mins}-minute focus mode selected`)}else{try{localStorage.setItem('studylock_ultimate_requested_minutes',String(mins));toast(`${mins}-minute mode saved. Open Focus to start.`)}catch(e){}}});

  // Smart planner
  $('#spGenerate').onclick=()=>{const subjects=$('#spSubjects').value.split(',').map(x=>x.trim()).filter(Boolean);let mins=Math.max(20,Math.min(360,Number($('#spMinutes').value)||90));if(!subjects.length)return toast('Enter at least one subject');const blocks=[];let i=0;while(mins>=20){const block=Math.min(mins>=50?25:20,mins);blocks.push({subject:subjects[i%subjects.length],minutes:block});mins-=block;i++;if(mins>=10){blocks.push({break:true,minutes:5});mins-=5}}store.set('studylock_smart_plan',{date:today(),blocks});renderSmartPlan();toast('Study plan created')};
  function renderSmartPlan(){const p=store.get('studylock_smart_plan',null),el=$('#spPlan');if(!p?.blocks?.length)return el.innerHTML='<div class="ult-empty">No smart plan yet.</div>';el.innerHTML=p.blocks.map((b,i)=>b.break?`<div class="ult-item"><div class="ult-item-title">Break · ${b.minutes} min</div><div class="ult-item-sub">Stand up, drink water, reset.</div></div>`:`<div class="ult-item"><div class="ult-item-title">${i+1}. ${esc(b.subject)} · ${b.minutes} min</div><div class="ult-item-sub">Focus on one clear topic or task during this block.</div></div>`).join('')}

  // Flashcards
  let deck=store.get('studylock_flashcards',[]),fcIndex=0,fcBack=false;
  function renderFc(){const el=$('#flashcard');if(!deck.length){el.innerHTML='<div class="ult-sub">Create a deck first.</div>';$('#fcCounter').textContent='0 / 0';return}fcIndex=(fcIndex+deck.length)%deck.length;const c=deck[fcIndex];el.innerHTML=fcBack?`<div class="flash-back">${esc(c.back)}</div>`:`<div class="flash-front">${esc(c.front)}</div>`;$('#fcCounter').textContent=`${fcIndex+1} / ${deck.length}`}
  $('#fcBuild').onclick=()=>{deck=$('#fcSource').value.split(/\n+/).map(l=>{const i=l.indexOf(':');return i>0?{front:l.slice(0,i).trim(),back:l.slice(i+1).trim()}:null}).filter(Boolean);store.set('studylock_flashcards',deck);fcIndex=0;fcBack=false;renderFc();toast(`${deck.length} flashcards created`)};
  $('#fcShuffle').onclick=()=>{deck=[...deck].sort(()=>Math.random()-.5);store.set('studylock_flashcards',deck);fcIndex=0;fcBack=false;renderFc()};$('#fcPrev').onclick=()=>{fcIndex--;fcBack=false;renderFc()};$('#fcNext').onclick=()=>{fcIndex++;fcBack=false;renderFc()};$('#fcFlip').onclick=()=>{fcBack=!fcBack;renderFc()};$('#flashcard').onclick=()=>{fcBack=!fcBack;renderFc()};

  // Mistakes
  function mistakes(){return store.get('studylock_mistakes',[])}
  $('#mkAdd').onclick=()=>{const q=$('#mkQuestion').value.trim();if(!q)return toast('Add the question or mistake');const a=mistakes();a.unshift({id:Date.now(),subject:$('#mkSubject').value.trim(),topic:$('#mkTopic').value.trim(),question:q,lesson:$('#mkLesson').value.trim(),mastered:false,date:today()});store.set('studylock_mistakes',a);$('#mkQuestion').value='';$('#mkLesson').value='';renderMistakes();toast('Mistake saved for revision')};
  function renderMistakes(){const a=mistakes(),el=$('#mkList');if(!a.length)return el.innerHTML='<div class="ult-empty">Mistakes you save will become your personal revision list.</div>';el.innerHTML=a.map(x=>`<div class="ult-item"><div class="ult-row" style="justify-content:space-between"><div><div class="ult-item-title">${esc(x.subject||'Study')} · ${esc(x.topic||'General')}</div><div class="ult-item-sub">${esc(x.question)}</div>${x.lesson?`<div class="ult-item-sub"><b>Lesson:</b> ${esc(x.lesson)}</div>`:''}</div><button class="ult-btn" data-mastermistake="${x.id}">${x.mastered?'✓ Mastered':'Mark mastered'}</button></div></div>`).join('');$$('[data-mastermistake]',el).forEach(b=>b.onclick=()=>{const a=mistakes(),x=a.find(v=>v.id==b.dataset.mastermistake);if(x)x.mastered=!x.mastered;store.set('studylock_mistakes',a);renderMistakes();renderDashboard()})}

  // Goals
  function goals(){return store.get('studylock_ultimate_goals',[])}
  $('#goalAdd').onclick=()=>{const text=$('#goalText').value.trim();if(!text)return;const a=goals();a.unshift({id:Date.now(),text,done:false,date:today()});store.set('studylock_ultimate_goals',a);$('#goalText').value='';renderGoals()};
  function renderGoals(){const a=goals(),el=$('#goalList');if(!a.length)return el.innerHTML='<div class="ult-empty">No personal goals yet.</div>';el.innerHTML=a.map(x=>`<div class="ult-item"><div class="ult-row" style="justify-content:space-between;align-items:center"><div class="ult-item-title" style="${x.done?'text-decoration:line-through;opacity:.55':''}">${esc(x.text)}</div><div class="ult-row"><button class="ult-btn" data-goaldone="${x.id}">${x.done?'Undo':'Done'}</button><button class="ult-btn danger" data-goaldel="${x.id}">×</button></div></div></div>`).join('');$$('[data-goaldone]',el).forEach(b=>b.onclick=()=>{const a=goals(),x=a.find(v=>v.id==b.dataset.goaldone);if(x)x.done=!x.done;store.set('studylock_ultimate_goals',a);renderGoals();renderDashboard()});$$('[data-goaldel]',el).forEach(b=>b.onclick=()=>{store.set('studylock_ultimate_goals',goals().filter(v=>v.id!=b.dataset.goaldel));renderGoals()})}

  // Exams and radar
  function exams(){return store.get('studylock_exams',[])}
  $('#examAdd').onclick=()=>{const name=$('#examName').value.trim(),date=$('#examDate').value;if(!name||!date)return toast('Add the exam name and date');const a=exams();a.push({id:Date.now(),name,date});a.sort((x,y)=>x.date.localeCompare(y.date));store.set('studylock_exams',a);$('#examName').value='';renderExams();renderDashboard()};
  function daysUntil(date){return Math.ceil((new Date(date+'T23:59:59')-new Date())/86400000)}
  function renderExams(){const a=exams(),el=$('#examList');if(!a.length)return el.innerHTML='<div class="ult-empty">Add tests or exams to activate Revision Radar.</div>';el.innerHTML=a.map(x=>{const d=daysUntil(x.date);return`<div class="ult-item"><div class="ult-row" style="justify-content:space-between"><div><div class="ult-item-title">${esc(x.name)}</div><div class="ult-item-sub">${fmtDate(x.date)} · ${d<0?'Finished':d===0?'Today':d+' day'+(d===1?'':'s')+' left'}</div></div><button class="ult-btn danger" data-examdel="${x.id}">×</button></div></div>`}).join('');$$('[data-examdel]',el).forEach(b=>b.onclick=()=>{store.set('studylock_exams',exams().filter(v=>v.id!=b.dataset.examdel));renderExams();renderDashboard()})}

  // Mastery
  function mastery(){return store.get('studylock_mastery',[])}
  $('#masteryAdd').onclick=()=>{const topic=$('#masteryTopic').value.trim(),pct=Math.max(0,Math.min(100,Number($('#masteryPct').value)||0));if(!topic)return;const a=mastery(),old=a.find(x=>x.topic.toLowerCase()===topic.toLowerCase());if(old)old.pct=pct;else a.push({topic,pct,updated:today()});store.set('studylock_mastery',a);$('#masteryTopic').value='';renderMastery();renderDashboard()};
  function renderMastery(){const a=mastery().sort((x,y)=>x.pct-y.pct),el=$('#masteryList');if(!a.length)return el.innerHTML='<div class="ult-empty">Track mastery to make Revision Radar smarter.</div>';el.innerHTML=a.map(x=>`<div class="ult-item"><div class="ult-row" style="justify-content:space-between"><div class="ult-item-title">${esc(x.topic)}</div><b>${x.pct}%</b></div><div class="ult-meter"><i style="width:${x.pct}%"></i></div></div>`).join('')}

  // Read aloud
  $('#readerSpeak').onclick=()=>{const text=$('#readerText').value.trim();if(!text)return toast('Add some notes first');if(!('speechSynthesis'in window))return toast('Speech is not available on this device');speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=(navigator.language||'en-ZA');u.rate=.95;speechSynthesis.speak(u)};$('#readerPause').onclick=()=>{if(!speechSynthesis)return;if(speechSynthesis.paused)speechSynthesis.resume();else speechSynthesis.pause()};$('#readerStop').onclick=()=>speechSynthesis?.cancel();

  // Search across local StudyLock data
  $('#ultSearchBtn').onclick=()=>runSearch();$('#ultSearch').addEventListener('keydown',e=>{if(e.key==='Enter')runSearch()});
  function runSearch(){const q=$('#ultSearch').value.trim().toLowerCase(),out=[];if(!q)return;const sources=[['Mistake',mistakes(),x=>`${x.subject} ${x.topic} ${x.question} ${x.lesson}`],['Goal',goals(),x=>x.text],['Exam',exams(),x=>`${x.name} ${x.date}`],['Mastery',mastery(),x=>`${x.topic} ${x.pct}`],['Task',store.get('studylock_planner_tasks',[]),x=>JSON.stringify(x)],['Note',store.get('studylock_notes',[]),x=>JSON.stringify(x)]];sources.forEach(([kind,a,toText])=>(a||[]).forEach(x=>{if(String(toText(x)).toLowerCase().includes(q))out.push({kind,text:String(toText(x)).slice(0,180)})}));$('#ultSearchResults').innerHTML=out.length?out.slice(0,30).map(x=>`<div class="ult-item"><div class="ult-item-title">${esc(x.kind)}</div><div class="ult-item-sub">${esc(x.text)}</div></div>`).join(''):'<div class="ult-empty">No local StudyLock data matched that search.</div>'}

  function renderDashboard(){
    const g=goals(),done=g.filter(x=>x.done).length,ms=mastery(),weak=[...ms].sort((a,b)=>a.pct-b.pct)[0],ex=exams().filter(x=>daysUntil(x.date)>=0).sort((a,b)=>a.date.localeCompare(b.date))[0],mk=mistakes(),unmastered=mk.filter(x=>!x.mastered).length;
    const tasks=store.get('studylock_planner_tasks',[]),todayTasks=(tasks||[]).filter(x=>String(x.date||'')===today());
    $('#ultBriefing').innerHTML=`${todayTasks.length?`You have <b>${todayTasks.length}</b> planner task${todayTasks.length===1?'':'s'} today. `:''}${g.length?`${done}/${g.length} personal goals completed. `:''}${unmastered?`${unmastered} saved mistake${unmastered===1?'':'s'} still need revision.`:'Your mistake notebook is clear.'}`;
    if(ex){const d=daysUntil(ex.date);$('#ultRadar').innerHTML=`<b>${esc(ex.name)}</b> is ${d===0?'today':`in ${d} day${d===1?'':'s'}`}.${weak?` Weakest tracked topic: <b>${esc(weak.topic)} (${weak.pct}%)</b>.`:''}`}else $('#ultRadar').textContent=weak?`Weakest tracked topic: ${weak.topic} (${weak.pct}%). Add an exam date for countdown alerts.`:'Add exams and mastery levels to activate Revision Radar.';
    let score=55;score+=Math.min(20,done*4);score+=Math.min(15,ms.length?Math.round(ms.reduce((s,x)=>s+x.pct,0)/ms.length/7):0);score+=Math.min(10,mk.filter(x=>x.mastered).length*2);score=Math.max(0,Math.min(100,score));$('#ultGuardianScore').textContent=score+'%';
  }
  function renderAll(){renderSmartPlan();renderFc();renderMistakes();renderGoals();renderExams();renderMastery();renderDashboard()}
  renderAll();

  // Lightweight compatibility layer for the larger 200-feature ecosystem. It centralises feature flags
  // so native/Firebase modules can advertise capabilities without duplicating UI logic.
  window.StudyLockUltimate={
    version:'2.0-ultimate',
    capabilities:new Set([
      'smart-planner','voice-tutor','visual-learning','flashcards','mistake-notebook','revision-radar','focus-modes','pomodoro','deep-focus','exam-mode','homework-mode','reading-mode','research-mode','goals','calendar','exam-countdown','study-streaks','xp','badges','guardian-score','offline-tools','dictionary','study-guides','quiz-generator','step-by-step-tutor','socratic-tutor','mastery','read-aloud','whiteboard','search-everything','parent-controls','settings-autolock','sync-status'
    ]),
    has(name){return this.capabilities.has(name)},
    register(name){this.capabilities.add(name)}
  };
})();
