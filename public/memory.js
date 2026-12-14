(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const enc=new TextEncoder(), dec=new TextDecoder();
 const prefix='orbang.vault.r1.';
 const ms=180000;
 let active=null, timer=null, seq=0, pending=false, latest=null;
 const idOK=id=>/^[a-z0-9][a-z0-9_-]{5,31}$/.test(id);
 const raw=b=>Uint8Array.from(atob(b),x=>x.charCodeAt(0));
 const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
 const random=n=>crypto.getRandomValues(new Uint8Array(n));
 const clean=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u0008\u000b-\u001f]/g,'').trim().slice(0,n):'';
 function info(msg){$('memoryStatus').textContent=msg;}
 function panel(on){
  $('memoryLocked').hidden=on;$('memoryUnlocked').hidden=!on;
  const staff=Boolean(on&&active?.data.mode==='work');
  $('memoryWorkflowHistory').hidden=!staff;
  $('memoryLabel').textContent=staff?'검증된 업무 절차·예외·다음 개선':'다음 대화에 쓸 메모';
  $('memoryNotes').maxLength=staff?900:400;
  $('memoryDisplayName').value=on?active.data.name:'';
  $('memoryNotes').value=on?active.data.notes:'';
  $('memoryHistoryText').textContent=staff&&active.data.versions?.length?
   active.data.versions.map(x=>x.at+' · '+x.notes).join('\n\n'):'이전 버전 없음';
 }
 async function keyFrom(pass,salt){
  const k=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }
 const aad=id=>enc.encode(prefix+id);
 async function seal(a,data){
  const iv=random(12);
  const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(a.id)},a.key,enc.encode(JSON.stringify(data)));
  return JSON.stringify({v:1,s:b64(a.salt),n:b64(iv),b:b64(bytes)});
 }
 async function openVault(box,id,pass){
  if(!box||box.v!==1||typeof box.b!=='string'||box.b.length>48000)throw Error('invalid record');
  const salt=raw(box.s),iv=raw(box.n);
  if(salt.length!==16||iv.length!==12)throw Error('invalid record');
  const key=await keyFrom(pass,salt);
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad(id)},key,raw(box.b));
  const d=JSON.parse(dec.decode(clear)), mode=d.mode==='work'?'work':'personal';
  return {id,salt,key,data:{mode,name:clean(d.name,30),notes:clean(d.notes,mode==='work'?900:400),versions:mode==='work'&&Array.isArray(d.versions)?d.versions.slice(0,6).map(x=>({at:clean(x.at,25),notes:clean(x.notes,900)})):[]}};
 }
 function touch(){
  if(!active)return;clearTimeout(timer);timer=setTimeout(()=>lock('자리 비움으로 기억을 잠갔어요.'),ms);
 }
 function clearConversation(){ window.dispatchEvent(new CustomEvent('orbang-memory-isolation')); }
 function lock(msg='기억을 잠갔어요.'){
  seq++; clearTimeout(timer); const wasActive=Boolean(active); active=null;latest=null;
  $('memoryPass').value='';$('memoryConsent').checked=false;
  panel(false);if(wasActive)clearConversation();info(msg);
 }
 async function access(create){
  if(pending)return; pending=true; const serial=++seq;
  try{
   const id=$('memoryId').value.trim().toLowerCase(),pass=$('memoryPass').value;
   $('memoryPass').value='';
   if(!idOK(id))return info('기억 ID는 영문·숫자로 시작하는 6~32자의 영문, 숫자, -, _로 정해 주세요. 이름이나 전화번호는 넣지 마세요.');
   if(pass.length<10||pass.length>128)return info('개인 암호는 10~128자로 입력해 주세요. 매장 접속 암호와 다르게 정해 주세요.');
   if(!window.isSecureContext||!crypto?.subtle)return info('이 브라우저에서는 안전하게 기억을 저장할 수 없어요.');
   const old=localStorage.getItem(prefix+id);
   let a;
   if(create){
    if(!$('memoryConsent').checked)return info('저장 위치와 사용 범위를 읽고 동의해 주세요.');
    if(old)return info('이미 같은 기억 ID가 있어요. 개인 암호로 열거나 다른 ID를 골라 주세요.');
    const salt=random(16),key=await keyFrom(pass,salt);
    const mode=$('memoryMode').value==='work'?'work':'personal';
    a={id,salt,key,data:{mode,name:'',notes:'',versions:[]}};
    const sealed=await seal(a,a.data);
    if(serial!==seq||document.hidden)return;
    if(localStorage.getItem(prefix+id))return info('다른 탭에서 같은 ID를 만들었어요. 다른 ID를 골라 주세요.');
    localStorage.setItem(prefix+id,sealed);
   }else{
    if(!old)return info('이 브라우저에서 그 기억 ID를 찾지 못했어요.');
    a=await openVault(JSON.parse(old),id,pass);
   }
   if(serial!==seq||document.hidden)return;
   clearConversation();latest=null;active=a;panel(true);touch();info('기억을 열었어요. 이름이나 메모를 수정하면 저장을 눌러 주세요.');
  }catch{info('개인 암호가 맞지 않거나 이 브라우저의 저장소를 열 수 없어요.');}
  finally{pending=false;}
 }
 function sensitive(s){return /(?:\bsk-[A-Za-z0-9_-]{10,}|(?:비밀번호|계좌번호|주민등록번호|카드번호|API\s*키)\s*[:=]\s*\S+|\b\d{6}[- ]?\d{7}\b|\b01[016789][- ]?\d{3,4}[- ]?\d{4}\b|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/iu.test(s);}
 async function save(){
  const a=active;if(!a||pending)return;pending=true;
  try{
   const name=clean($('memoryDisplayName').value,30),notes=clean($('memoryNotes').value,a.data.mode==='work'?900:400);
   if(sensitive(name+'\n'+notes))return info('연락처·비밀번호·키·민감정보는 기억에 저장하지 마세요.');
   const versions=a.data.mode==='work'&&a.data.notes&&a.data.notes!==notes&&notes?
    [{at:new Date().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}),notes:a.data.notes},...a.data.versions].slice(0,6):notes?a.data.versions:[];
   const latestData={...a.data,name,notes,versions};
   const sealed=await seal(a,latestData);if(active!==a||document.hidden)return;
   if(!localStorage.getItem(prefix+a.id)){lock('다른 탭에서 기억이 삭제됐어요.');return;}
   localStorage.setItem(prefix+a.id,sealed);
   a.data=latestData;panel(true);clearConversation();latest=null;touch();info('암호화해 저장했어요. 새 질문부터 이 기억을 사용합니다.');
  }catch{info('저장하지 못했어요. 계속하기 전에 브라우저 저장 공간을 확인해 주세요.');}
  finally{pending=false;}
 }
 async function suggest(){
  const a=active,x=latest;if(!a||pending)return;
  if(!x?.question||!x?.answer)return info('대화 한 번을 끝낸 뒤 다시 눌러 주세요.');
  if(sensitive(x.question+'\n'+x.answer))return info('최근 대화에 민감할 수 있는 내용이 있어 자동으로 요약하지 않았어요. 필요한 부분만 직접 적어 주세요.');
  pending=true;touch();info('최근 한 문답에서 기억할 후보만 찾는 중…');
  try{
   const current=clean($('memoryNotes').value,a.data.mode==='work'?900:400);
   const r=await fetch('/api/memory/suggest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:a.data.mode,current,question:x.question,answer:x.answer}),signal:AbortSignal.timeout(18000)});
   const d=await r.json();
   if(active!==a||document.hidden)return;
   if(!r.ok)throw Error('suggest unavailable');
   const note=clean(d.draft,a.data.mode==='work'?900:400);
   if(!note||note==='KEEP')return info('추가할 만한 확인된 기억이 없어요.');
   if(sensitive(note))return info('민감정보일 수 있어 후보를 표시하지 않았어요.');
   $('memoryNotes').value=note;info('아직 저장하지 않았어요. 후보가 맞는지 읽고 수정한 뒤 저장을 눌러 주세요.');
  }catch{if(active===a)info('후보를 만들지 못했어요. 필요한 내용만 입력할 수 있어요.');}
  finally{pending=false;}
 }
 $('memoryOpen').addEventListener('click',()=>access(false));
 $('memoryCreate').addEventListener('click',()=>access(true));
 $('memorySave').addEventListener('click',save);
 $('memoryLock').addEventListener('click',()=>lock());
 $('memorySuggest').addEventListener('click',suggest);
 $('memoryDelete').addEventListener('click',()=>{
  if(!active||pending||!confirm('이 브라우저에 저장한 이 기억과 업무 버전을 모두 삭제할까요? 복구할 수 없어요.'))return;
  try{localStorage.removeItem(prefix+active.id);lock('이 브라우저에서 기억을 삭제했어요.');}
  catch{info('삭제하지 못했어요. 브라우저 저장 권한을 확인해 주세요.');}
 });
 for(const ev of ['pointerdown','keydown'])document.addEventListener(ev,touch,{passive:true});
 window.addEventListener('pagehide',()=>lock());
 document.addEventListener('visibilitychange',()=>{if(document.hidden)lock();});
 window.addEventListener('storage',e=>{if(active&&e.key===prefix+active.id&&e.newValue===null)lock('다른 탭에서 기억이 삭제됐어요.');});
 panel(false);
 window.orbangMemory={
  context(){ return active&&(active.data.name||active.data.notes)?{mode:active.data.mode,name:active.data.name,notes:active.data.notes}:null; },
  active:()=>Boolean(active),touch,lock,
  clearRecent(){latest=null;},
  record(q,a){if(active&&q&&a){latest={question:clean(q,300),answer:clean(a,600)};touch();}}
 };
})();
