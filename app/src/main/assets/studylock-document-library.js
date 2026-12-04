(()=>{
  if(window.__studyLockDocumentLibraryAttached)return;
  window.__studyLockDocumentLibraryAttached=true;
  const DB_NAME='studylock_local_documents_v1';
  const STORE='documents';
  const DB_VERSION=1;
  const MAX_FILE_BYTES=20*1024*1024;
  const STOP=new Set('the a an and or but if then else is are was were be been being to of in on at for from by with as into about this that these those it its their there they them you your we our can could should would may might will shall do does did done have has had not no yes what which who when where why how explain describe define give show tell help please using use than more most less very also'.split(' '));
  let dbPromise=null;

  function db(){
    if(dbPromise)return dbPromise;
    dbPromise=new Promise((resolve,reject)=>{
      const req=indexedDB.open(DB_NAME,DB_VERSION);
      req.onupgradeneeded=()=>{
        const d=req.result;
        if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE,{keyPath:'id'});
      };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error||new Error('Local document database unavailable'));
    });
    return dbPromise;
  }

  function tx(mode,fn){
    return db().then(d=>new Promise((resolve,reject)=>{
      const t=d.transaction(STORE,mode),s=t.objectStore(STORE);
      let out;
      try{out=fn(s)}catch(e){reject(e);return}
      t.oncomplete=()=>resolve(out);
      t.onerror=()=>reject(t.error||new Error('Local document database error'));
      t.onabort=()=>reject(t.error||new Error('Local document database transaction aborted'));
    }));
  }

  function all(){
    return db().then(d=>new Promise((resolve,reject)=>{
      const t=d.transaction(STORE,'readonly'),r=t.objectStore(STORE).getAll();
      r.onsuccess=()=>resolve(r.result||[]);
      r.onerror=()=>reject(r.error||new Error('Could not read imported documents'));
    }));
  }

  function put(doc){return tx('readwrite',s=>s.put(doc));}
  function remove(id){return tx('readwrite',s=>s.delete(id));}

  function cleanText(text){
    return String(text||'').replace(/\u0000/g,' ').replace(/[\t\f\v]+/g,' ').replace(/\r\n?/g,'\n').replace(/[ ]{2,}/g,' ').replace(/\n{3,}/g,'\n\n').trim();
  }

  function pdfString(value){
    let out='';
    for(let i=0;i<value.length;i++){
      const c=value[i];
      if(c!=='\\'){out+=c;continue}
      const n=value[++i];
      if(n===undefined)break;
      if(n==='n')out+='\n';
      else if(n==='r')out+='\r';
      else if(n==='t')out+='\t';
      else if(n==='b')out+='\b';
      else if(n==='f')out+='\f';
      else if(n==='\n'){}
      else if(n==='\r'){if(value[i+1]==='\n')i++;}
      else if(/[0-7]/.test(n)){
        let oct=n;
        for(let k=0;k<2&&/[0-7]/.test(value[i+1]||'');k++)oct+=value[++i];
        out+=String.fromCharCode(parseInt(oct,8));
      }else out+=n;
    }
    return out;
  }

  function pdfHex(value){
    const h=value.replace(/\s+/g,'');
    let out='';
    for(let i=0;i<h.length;i+=2){
      const p=h.slice(i,i+2).padEnd(2,'0'),n=parseInt(p,16);
      if(Number.isFinite(n))out+=String.fromCharCode(n);
    }
    return out;
  }

  function textFromPdfOps(src){
    const blocks=[];
    const re=/BT([\s\S]*?)ET/g;
    let m;
    while((m=re.exec(src))){
      const body=m[1],parts=[];
      const token=/\((?:\\.|[^\\)])*\)|<([0-9A-Fa-f\s]+)>/g;
      let t;
      while((t=token.exec(body))){
        const raw=t[0];
        if(raw[0]==='(')parts.push(pdfString(raw.slice(1,-1)));
        else if(raw[0]==='<'&&raw[1]!=='<')parts.push(pdfHex(raw.slice(1,-1)));
      }
      if(parts.length)blocks.push(parts.join(' '));
    }
    return cleanText(blocks.join('\n'));
  }

  async function inflate(bytes){
    if(typeof DecompressionStream==='undefined')return null;
    for(const kind of ['deflate','deflate-raw']){
      try{
        const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream(kind));
        return new Uint8Array(await new Response(stream).arrayBuffer());
      }catch(_){}
    }
    return null;
  }

  async function pdfText(buffer){
    const bytes=new Uint8Array(buffer);
    const dec=new TextDecoder('latin1');
    const source=dec.decode(bytes);
    const pieces=[];
    const base=textFromPdfOps(source);
    if(base)pieces.push(base);
    const re=/stream\r?\n/g;
    let m,count=0;
    while((m=re.exec(source))&&count<500){
      count++;
      const start=re.lastIndex,end=source.indexOf('endstream',start);
      if(end<0)break;
      let stop=end;
      while(stop>start&&(bytes[stop-1]===10||bytes[stop-1]===13))stop--;
      const dict=source.slice(Math.max(0,m.index-900),m.index);
      let body=bytes.slice(start,stop);
      if(/\/FlateDecode/.test(dict)){
        const unzipped=await inflate(body);
        if(unzipped)body=unzipped;else{re.lastIndex=end+9;continue}
      }
      const text=textFromPdfOps(dec.decode(body));
      if(text&&text.length>10)pieces.push(text);
      re.lastIndex=end+9;
    }
    const combined=cleanText(pieces.join('\n'));
    if(combined.length>=80)return combined;
    const printable=(source.match(/[A-Za-z0-9][A-Za-z0-9 ,.;:'"()\-\/]{18,}/g)||[]).join('\n');
    return cleanText(combined+'\n'+printable);
  }

  async function extract(file){
    if(file.size>MAX_FILE_BYTES)throw new Error('That file is larger than 20 MB. Use a smaller PDF or text file.');
    const name=(file.name||'document').toLowerCase();
    if(name.endsWith('.pdf')||file.type==='application/pdf'){
      const text=await pdfText(await file.arrayBuffer());
      if(text.length<40)throw new Error('StudyLock could not extract readable text from this PDF. Scanned-image PDFs need OCR before importing.');
      return text;
    }
    const text=cleanText(await file.text());
    if(text.length<20)throw new Error('The imported file does not contain enough readable text.');
    return text;
  }

  function chunks(text){
    const out=[],size=1300,overlap=180;
    for(let i=0;i<text.length;i+=size-overlap){
      const part=text.slice(i,i+size).trim();
      if(part.length>40)out.push(part);
      if(i+size>=text.length)break;
    }
    return out.slice(0,600);
  }

  function tokens(q){
    return [...new Set(String(q||'').toLowerCase().match(/[a-z0-9]{3,}/g)||[])].filter(x=>!STOP.has(x)).slice(0,24);
  }

  async function search(query,limit=4){
    const docs=await all(),terms=tokens(query),phrase=String(query||'').trim().toLowerCase();
    if(!terms.length&&!phrase)return[];
    const scored=[];
    for(const doc of docs){
      const list=Array.isArray(doc.chunks)?doc.chunks:chunks(doc.text||'');
      for(let i=0;i<list.length;i++){
        const c=list[i],low=c.toLowerCase();
        let score=0;
        if(phrase.length>5&&low.includes(phrase))score+=12;
        for(const term of terms){
          let pos=low.indexOf(term),hits=0;
          while(pos>=0&&hits<8){hits++;pos=low.indexOf(term,pos+term.length)}
          score+=hits*2;
          if(low.startsWith(term)||low.includes(' '+term+' '))score+=1;
        }
        if(score>0)scored.push({score,name:doc.name,id:doc.id,text:c,index:i});
      }
    }
    scored.sort((a,b)=>b.score-a.score);
    return scored.slice(0,limit);
  }

  function offlineAnswer(question,hits){
    if(!hits.length)return'';
    const selected=hits.slice(0,3).map((h,i)=>`**${h.name}**\n${h.text.slice(0,900)}`).join('\n\n');
    return `I found relevant information in your imported StudyLock files while offline.\n\n${selected}\n\nThis answer is based on locally imported material. Reconnect to the internet if you want the online tutor to explain or verify it further.`;
  }

  function latestQuestion(body){
    const messages=Array.isArray(body?.messages)?body.messages:[];
    for(let i=messages.length-1;i>=0;i--){
      if(messages[i]?.role!=='user')continue;
      const c=messages[i].content;
      if(typeof c==='string')return c;
      if(Array.isArray(c))return c.map(x=>typeof x==='string'?x:(x?.text||'')).join(' ');
    }
    return'';
  }

  function withContext(body,hits){
    let copy;
    try{copy=JSON.parse(JSON.stringify(body||{}));}catch(_){copy={...(body||{})}}
    const context=hits.slice(0,4).map((h,i)=>`[Imported file ${i+1}: ${h.name}]\n${h.text.slice(0,1200)}`).join('\n\n');
    const prefix='The student has imported local study material. Use it when it is relevant, do not invent facts outside it, and identify when an answer is based on an imported file.\n\n'+context;
    copy.system=prefix+'\n\n'+String(copy.system||'');
    return copy;
  }

  function wrapAI(){
    const current=window.studyLockNativeAI;
    if(typeof current!=='function'||current.__studylockDocWrapped)return false;
    const original=current;
    const wrapped=async function(body,overrideApiKey){
      const q=latestQuestion(body),hits=q?await search(q,4):[];
      const online=navigator.onLine!==false;
      if(online){
        try{return await original(hits.length?withContext(body,hits):body,overrideApiKey);}catch(e){
          if(hits.length)return offlineAnswer(q,hits);
          const local=window.StudyLockTerm3System?.offlineAnswer?.(q);
          if(local)return local;
          throw e;
        }
      }
      if(hits.length)return offlineAnswer(q,hits);
      try{return await original(body,overrideApiKey);}catch(e){
        const local=window.StudyLockTerm3System?.offlineAnswer?.(q);
        if(local)return local;
        throw e;
      }
    };
    wrapped.__studylockDocWrapped=true;
    wrapped.__studylockOriginal=original;
    window.studyLockNativeAI=wrapped;
    return true;
  }

  function showToast(message){
    if(window.StudyLockNativeHooks?.showToast){window.StudyLockNativeHooks.showToast(message);return}
    const toast=document.getElementById('toast');
    if(toast){toast.textContent=message;toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),3000)}
  }

  async function renderList(){
    const box=document.getElementById('studylockImportedFilesList');
    if(!box)return;
    let docs=[];
    try{docs=await all()}catch(_){}
    box.innerHTML=docs.length?docs.sort((a,b)=>(b.importedAt||0)-(a.importedAt||0)).map(d=>`<div class="settings-row" style="display:block"><div class="settings-row-label">${String(d.name||'Imported file').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</div><div class="settings-row-sub">${Math.round((d.textLength||0)/100)/10}k characters indexed</div><button class="settings-btn ghost" data-studylock-remove-doc="${d.id}" style="margin-top:8px">Remove</button></div>`).join(''):'<div class="settings-hint">No files imported yet.</div>';
    box.querySelectorAll('[data-studylock-remove-doc]').forEach(b=>b.onclick=async()=>{await remove(b.dataset.studylockRemoveDoc);await renderList();showToast('Imported file removed.');});
  }

  function ensureUI(){
    if(document.getElementById('studylockImportedFilesSection'))return;
    const content=document.getElementById('settingsContent')||document.querySelector('.settings-content');
    if(!content)return;
    const section=document.createElement('div');
    section.className='settings-section';
    section.id='studylockImportedFilesSection';
    section.innerHTML=`<div class="settings-label">Imported study files</div><div class="settings-hint">Import PDF or text study material. StudyLock indexes it on this device. Online questions can use the imported context; offline questions search these files before the built-in libraries.</div><input id="studylockDocumentInput" type="file" accept="application/pdf,.pdf,text/plain,.txt,.md,.csv,.json,.html,.htm" style="display:none"><button class="settings-btn primary" id="studylockImportDocumentBtn" style="margin-top:10px">Import PDF or study file</button><div id="studylockImportDocumentStatus" class="settings-hint" style="margin-top:8px"></div><div id="studylockImportedFilesList" style="margin-top:10px"></div>`;
    const offline=document.getElementById('offlineTutorLibrarySection');
    if(offline?.parentNode)offline.parentNode.insertBefore(section,offline);else content.appendChild(section);
    const input=section.querySelector('#studylockDocumentInput'),status=section.querySelector('#studylockImportDocumentStatus');
    section.querySelector('#studylockImportDocumentBtn').onclick=()=>input.click();
    input.onchange=async()=>{
      const file=input.files?.[0];
      if(!file)return;
      status.textContent='Reading and indexing '+file.name+'…';
      try{
        const text=await extract(file),id='doc_'+Date.now()+'_'+Math.random().toString(36).slice(2,8),parts=chunks(text);
        await put({id,name:file.name,type:file.type||'',size:file.size,importedAt:Date.now(),textLength:text.length,text,chunks:parts});
        status.textContent=`Imported ${file.name} · ${parts.length} searchable sections ready offline.`;
        await renderList();
        showToast(file.name+' is ready for offline StudyLock AI.');
      }catch(e){status.textContent=e?.message||'Could not import this file.'}
      input.value='';
    };
    renderList();
  }

  const obs=new MutationObserver(()=>ensureUI());
  obs.observe(document.documentElement,{childList:true,subtree:true});
  ensureUI();
  let attempts=0;
  const timer=setInterval(()=>{attempts++;if(wrapAI()||attempts>120)clearInterval(timer)},250);
  window.addEventListener('online',wrapAI);
  window.StudyLockDocumentLibrary={search,all,remove,extractPdf:pdfText,offlineAnswer};
})();
