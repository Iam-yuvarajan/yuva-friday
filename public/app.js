'use strict';
const el=id=>document.getElementById(id), chat=el('chat'), box=el('question'), modal=document.querySelector('dialog');
const ctx=document.querySelector('canvas').getContext('2d');
ctx.translate(300,170);
ctx.globalCompositeOperation='lighter';
for(let n=0;n<95;n++){
 const t=n/94;
 ctx.beginPath();
 for(let i=0;i<=360;i++){
  const a=i*Math.PI/180,r=109+18*Math.sin(3*a+4*t)+11*Math.cos(2*a+8*t);
  ctx.lineTo(Math.cos(a)*r*(.84+t*.4)+30*Math.sin(t*6),Math.sin(a)*r+18*Math.cos(6*t+a));
 }
 ctx.strokeStyle='hsla('+(182+100*t)+',95%,70%,.48)';ctx.lineWidth=1.15;ctx.stroke();
}
let role='guest', turns=[], store, busy=false;
const privateMode=()=>el('private').checked;
const empty=()=>({tasks:[],notes:[],alarms:[]});
function load(){
 store=empty();
 if(role==='creator')try{store=JSON.parse(localStorage.getItem('friday.local'))||empty()}catch{}
 el('notice').textContent=role==='creator'?'Tasks and notes saved on this browser. Keep the tab open for reminders.':'Session only. Keep this tab open for reminders.';
}
function save(){if(role==='creator')localStorage.setItem('friday.local',JSON.stringify(store))}
try{const vs=localStorage.getItem('friday.voice');if(vs!==null)el('voice').checked=vs==='true'}catch{}
el('voice').onchange=e=>{try{localStorage.setItem('friday.voice',String(e.target.checked))}catch{}if(!e.target.checked)stopVoice()};
let voiceSeq=0,googleAudios=[];
function stopVoice(){voiceSeq++;for(const a of googleAudios){try{a.pause()}catch{}}googleAudios=[];window.speechSynthesis?.cancel()}
try{const ml=localStorage.getItem('friday.micLang');if(ml)el('micLang').value=ml}catch{}
el('micLang').onchange=e=>{try{localStorage.setItem('friday.micLang',e.target.value)}catch{}};
function recoLang(){const v=el('micLang')?.value||'auto';return v==='ta'?'ta-IN':'en-IN'}
if(window.speechSynthesis)speechSynthesis.onvoiceschanged=()=>speechSynthesis.getVoices();
function pickFemaleVoice(lang){
 const vs=window.speechSynthesis?.getVoices()||[];if(!vs.length)return null;
 const norm=v=>(v.lang||'').toLowerCase().replace('_','-');
 const score=v=>{
  let s=0;const n=norm(v),name=v.name||'';
  if(n===lang)s+=50;else if(n.startsWith(lang.split('-')[0]))s+=30;else if(n.startsWith('en-in'))s+=18;
  if(/female|zira|neerja|payal|heera|ananya|kalpana|swara|veena|aria|samantha|karen|priya|aditi/i.test(name))s+=20;
  if(/google/i.test(name))s+=16;else if(/natural|online|neural/i.test(name))s+=12;
  if(/david|male|daniel|alex/i.test(name)&&!/female/i.test(name))s-=25;
  if(/zira|samantha|karen|vicki|fred|tessa/i.test(name))s-=10; // classic robotic voices last resort
  return s;
 };
 return [...vs].sort((a,b)=>score(b)-score(a))[0]||null;
}
const TA_WORDS={sir:'சார்',friday:'பிரைடே',online:'ஆன்லைன்',hi:'ஹாய்',hello:'ஹலோ',ok:'ஓகே',weather:'வெதர்',check:'செக்',wait:'வெயிட்',light:'லைட்',water:'வாட்டர்',phone:'போன்',laptop:'லேப்டாப்',computer:'கம்ப்யூட்டர்',tomorrow:'டுமாரோ',today:'டுடே',music:'மியூசிக்',video:'வீடியோ',super:'சூப்பர்',superb:'சூப்பர்',sollunga:'சொல்லுங்க',sollu:'சொல்லு',epdi:'எப்படி',eppdi:'எப்படி',iruku:'இருக்கு',irukku:'இருக்கு',enna:'என்ன',panna:'பண்ண',vendam:'வேண்டாம்',vanakkam:'வணக்கம்',nandri:'நன்றி',puriyala:'புரியல',konjam:'கொஞ்சம்',romba:'ரொம்ப',semma:'செம்ம',aama:'ஆமா',ama:'ஆமா',illa:'இல்ல',illai:'இல்லை',eppa:'எப்ப',enga:'எங்க',yaar:'யார்',edhu:'எது',adhuku:'அதுக்கு',idhuku:'இதுக்கு',enaku:'எனக்கு',unakku:'உனக்கு',epdi:'எப்படி',eppadi:'எப்படி',eppo:'எப்போ',inge:'இங்கே',anga:'அங்கே',sari:'சரி',seri:'சரி',paaru:'பாரு',kelu:'கேளு',vaanga:'வாங்க',po:'போ',vaa:'வா'};
function romanToTamil(w){
 const cons=[['zh','ழ'],['ng','ங'],['nj','ஞ'],['ch','ச'],['sh','ஷ'],['th','த'],['dh','த'],['kh','க'],['gh','க'],['ph','ப'],['bh','ப'],['k','க'],['g','க'],['q','க'],['c','ச'],['j','ஜ'],['z','ஜ'],['t','ட'],['d','ட'],['n','ந'],['p','ப'],['b','ப'],['f','ப'],['m','ம'],['y','ய'],['r','ர'],['l','ல'],['v','வ'],['w','வ'],['s','ச'],['h','ஹ']];
 const vows=[['aa','ா'],['ee','ீ'],['ii','ீ'],['oo','ோ'],['uu','ூ'],['ae','ே'],['ea','ே'],['ai','ை'],['au','ௌ'],['oa','ோ'],['e','ெ'],['i','ி'],['o','ொ'],['u','ு'],['a','']];
 const indep={a:'அ',aa:'ஆ',e:'எ',ae:'ஏ',i:'இ',ee:'ஈ',u:'உ',oo:'ஊ',o:'ஒ',oa:'ஓ',ai:'ஐ',au:'ஔ'};
 let out='',i=0;
 while(i<w.length){
  const c=cons.find(([s])=>w.startsWith(s,i));
  if(!c){const v=vows.find(([s])=>w.startsWith(s,i));if(v){out+=indep[v[0]]||'';i+=v[0].length}else i++;continue}
  const after=i+c[0].length,v=vows.find(([s])=>w.startsWith(s,after));
  if(v){out+=c[1]+v[1];i=after+v[0].length}else{out+=c[1]+'்';i=after}
 }
 return out;
}
function tanglishToTamil(text){return text.replace(/[A-Za-z]+/g,w=>{const lw=w.toLowerCase();return TA_WORDS[lw]||romanToTamil(lw)})}
async function speakGoogle(text,tl,seq){
 const chunks=(text.match(/[^.!?\n]{1,190}(?:[.!?\n]+|$)/g)||[text.slice(0,190)]).filter(c=>c.trim());
 const mk=q=>{const a=new Audio('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl='+tl+'&q='+encodeURIComponent(q.trim()));a.playbackRate=1;a.preload='auto';return a};
 let next=chunks.length?mk(chunks[0]):null;
 for(let idx=0;idx<chunks.length;idx++){
  if(seq!==voiceSeq||!next)return;
  const a=next;next=idx+1<chunks.length?mk(chunks[idx+1]):null;
  googleAudios=[a];if(next)googleAudios.push(next);
  await new Promise(done=>{a.onended=done;a.onerror=done;a.play().catch(done)});
 }
 if(seq===voiceSeq)googleAudios=[];
}
function speakText(text,force=false,onDone,forceEnglish=false){
 if(!force&&!el('voice')?.checked)return;
 const clean=String(text).replace(/[*_`#>]/g,'').replace(/https?:\/\/\S+/g,'link').replace(/\s+/g,' ').trim().slice(0,500);
 if(!clean)return;
 const seq=++voiceSeq;window.speechSynthesis?.cancel();for(const a of googleAudios){try{a.pause()}catch{}}googleAudios=[];
 const mode=forceEnglish?'English':(el('language')?.value||'Auto');
 const hasTamil=/[\u0B80-\u0BFF]/.test(clean);
 const spoken=mode==='Tanglish'?tanglishToTamil(clean):clean;
 const wantTamil=mode==='Tamil'||mode==='Tanglish'||hasTamil;
 try{
  if(wantTamil){
   const v=pickFemaleVoice('ta-in');
   const norm=v?(v.lang||'').toLowerCase().replace('_','-'):'';
   if(v&&norm.startsWith('ta')&&window.speechSynthesis){const u=new SpeechSynthesisUtterance(spoken);u.voice=v;u.lang=v.lang;u.rate=1;u.pitch=1;let called=false;const fin=()=>{if(!called){called=true;onDone?.()}};u.onend=fin;u.onerror=fin;speechSynthesis.speak(u)}
   else speakGoogle(spoken,'ta',seq).then(()=>onDone?.());
   return;
  }
  if(window.speechSynthesis){
   const v=pickFemaleVoice('en-IE')||pickFemaleVoice('en-GB')||pickFemaleVoice('en-in')||pickFemaleVoice('en');
   const u=new SpeechSynthesisUtterance(spoken);if(v)u.voice=v;u.lang=v?v.lang:'en-GB';u.rate=0.98;u.pitch=0.98;let called=false;const fin=()=>{if(!called){called=true;onDone?.()}};u.onend=fin;u.onerror=fin;speechSynthesis.speak(u);
  }
 }catch{onDone?.()}
}
let greeted=false;
function greetCreator(){
 if(greeted||role!=='creator')return;greeted=true;
 const g='Hello Sir, Friday is online and at your service. How may I assist you?';
 say(g);speakText(g,false,()=>afterSpeak(),true);
 el('status').textContent='FRIDAY · CREATOR';el('hint').textContent='Welcome back, Sir. Ask anything.';
}
async function api(body,onToken){
 const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(onToken?{...body,stream:true}:body)});
 if(onToken&&r.headers.get('content-type')?.includes('text/event-stream')){
  const reader=r.body.getReader(),decoder=new TextDecoder();let buf='',acc='',err='';
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   buf+=decoder.decode(value,{stream:true});
   let i;while((i=buf.indexOf('\n'))>=0){
    const line=buf.slice(0,i).trim();buf=buf.slice(i+1);
    if(!line.startsWith('data:'))continue;
    const p=line.slice(5).trim();if(p==='[DONE]')continue;
    try{const d=JSON.parse(p);if(d.e)err=d.e;else if(d.t){acc+=d.t;onToken(acc)}}catch{}
   }
  }
  if(err)throw Error(err);
  return {reply:acc||'No response from model.'};
 }
 if(!r.headers.get('content-type')?.includes('json'))throw Error('Service unavailable. Please retry.');
 const data=await r.json();if(!r.ok)throw Error(data.reply);return data;
}
function clearChat(){turns=[];chat.replaceChildren();el('start').hidden=false;studio.resetFile();box.value='';stopVoice();if(listening){try{reco.stop()}catch{}}}
let device=false,worker,loaded=false;
function generate(data){
 return new Promise((resolve,reject)=>{
  if(!worker)worker=new Worker('/engine.js',{type:'module'});
  worker.onerror=()=>{worker.terminate();worker=null;reject(Error('Model runtime unavailable. Try desktop Chrome.'))};
  worker.onmessage=({data:r})=>{
   if(r.progress){el('loadAI').textContent='Loading '+r.progress;return}
   if(r.error){worker.terminate();worker=null;reject(Error(r.error));return}
   resolve(r);
  };
  worker.postMessage(data);
 });
}
el('loadAI').onclick=async()=>{
 if(busy)return;
 busy=true;el('loadAI').disabled=true;el('loadAI').textContent='Starting…';
 try{
  await generate({init:true});loaded=true;el('loadAI').hidden=true;
  el('status').textContent='DEVICE AI · READY';el('hint').textContent='Your messages stay on this device. English works best.';box.focus();
 }catch(e){el('hint').textContent='Could not load model. '+e.message;el('loadAI').textContent='Retry device AI'}
 finally{busy=false;el('loadAI').disabled=false}
};
function showRole(user,ready,loginEnabled=true){
 device=!ready&&user==='guest';
 el('loadAI').hidden=!device||loaded;
 el('login').hidden=!loginEnabled;
 el('web').parentElement.hidden=user==='guest';
 el('upload').accept='.pdf,.txt,.csv,.tsv,.md,.json,.html,.htm,.xml,.log,.yaml,.yml,.js,.ts,.jsx,.tsx,.py,.java,.c,.h,.cpp,.css,.sql,.rtf,.jpg,.jpeg,.png,.webp,.gif,.docx,.xlsx,.pptx,.mp3,.wav,.m4a';
 role=user;clearChat();load();greetCreator();
 el('login').textContent=user==='guest'?'Sign in':'Sign out';
 el('status').textContent=user==='guest'?(ready?'FRIDAY · AI CHAT':'LOCAL TOOLS'):'FRIDAY · '+role.toUpperCase();
 el('hint').textContent=user!=='guest'?'Ask in English, Tamil or Tanglish.':ready?'Ask in English, Tamil or Tanglish.':'Run Friday locally. Use Wi-Fi for the first download.';
}
api({action:'status'}).then(d=>showRole(d.role,d.ready,d.loginEnabled)).catch(()=>showRole('guest',false));
el('login').onclick=async()=>{
 if(busy)return;
 if(role==='guest'){modal.showModal();return}
 try{await api({action:'logout'});location.reload()}catch(e){say(e.message)}
};
el('cancel').onclick=()=>modal.close();
el('signin').onsubmit=async e=>{
 e.preventDefault();
 try{const data=await api({action:'login',password:el('password').value});showRole(data.role,true);modal.close();el('error').textContent=''}
 catch(err){el('error').textContent=err.message}finally{el('password').value=''}
};
function say(text,user=false){
 el('start').hidden=!(device&&!loaded);
 const row=document.createElement('article');row.textContent=text;
 if(user)row.className='user';
 else{
  const actions=document.createElement('div');
  function button(name,fn){const b=document.createElement('button');b.textContent=name;b.onclick=fn;actions.append(b)}
  button('Copy',()=>navigator.clipboard.writeText(text));
  button('Read aloud',()=>speakText(text,true));
  row.append(actions);
 }
 chat.append(row);row.scrollIntoView({block:'end'});return row;
}
function list(a){return a.map((v,i)=>(i+1)+'. '+v).join('\n')||'Nothing saved yet.'}
function local(q){
 if(/^(time|what time is it\??|date|today)$/i.test(q))return new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST';
 if(privateMode())return;
 let m=q.match(/^(?:task |add task |\/task )(.+)/i);
 if(m){store.tasks.push(m[1]);save();return 'Task added.\n'+list(store.tasks)+'\nType “done 1” to complete task 1.'}
 if(/^(show |my |list )?tasks$/i.test(q))return list(store.tasks);
 m=q.match(/^(done|forget) (\d+)$/i);
 if(m){const a=m[1].toLowerCase()==='done'?store.tasks:store.notes;if(!a[+m[2]-1])return 'Number not found.';const [item]=a.splice(+m[2]-1,1);save();return 'Removed “'+item+'”.'}
 if(isRememberCommand(q)){
 const note=isContextRememberCommand(q)?turns.filter(t=>t.role==='user').at(-1)?.content:extractMemory(q);
 if(!note)return 'Type “remember that …” followed by your note.';
 if(!store.notes.includes(note))store.notes.push(note);save();return 'Saved. Type “show notes” to review or “forget 1” to remove note 1.';
 }
 if(/^(show |my |list )?(notes|memories)$/i.test(q))return list(store.notes);
 m=q.match(/^remind me in (\d+) (seconds?|minutes?|hours?) to (.+)/i);
 if(m){const ms=Number(m[1])*({s:1000,m:60000,h:3600000})[m[2][0].toLowerCase()];if(ms<1000||ms>604800000)return 'Choose 1 second to 7 days.';store.alarms.push({at:Date.now()+ms,text:m[3]});save();return 'Reminder set for '+new Date(Date.now()+ms).toLocaleString()+'. Keep this tab open.'}
}
setInterval(()=>{
 if(privateMode()||!store)return;
 const due=store.alarms.filter(a=>a.at<=Date.now());
 if(due.length){store.alarms=store.alarms.filter(a=>a.at>Date.now());save();for(const a of due)say('Reminder — '+a.text)}
},1000);
el('compose').onsubmit=async e=>{
 e.preventDefault();const q=box.value.trim();if(!q||busy||studio.busy)return;
 if(listening){try{reco.stop()}catch{}}
 busy=true;el('send').disabled=true;box.value='';say(q,true);let pending;
 try{
  const payload=studio.payload();
  const text=local(q);
  if(text){say(text);speakText(text,false,()=>afterSpeak());return}

  if(device&&!loaded){el('start').hidden=false;el('hint').textContent='Start device AI above, then send your message again.';box.value=q;chat.lastChild?.remove();el('start').scrollIntoView();return}
  pending=say('Thinking…');
  const isolated=payload.privateMode||payload.web;
  const args={...payload,question:q,turns:isolated?[]:turns.slice(-12),notes:isolated||role==='guest'?'':store.notes.join('\n').slice(-2000)};
  const data=device?await generate(args):await api(args,txt=>{if(pending)pending.textContent=txt});
  if(!privateMode())turns.push({role:'user',content:q},{role:'assistant',content:data.reply});
  say(data.reply);speakText(data.reply,false,()=>afterSpeak());studio.resetFile();
 }catch(err){say(err.message);box.value=q}finally{pending?.remove();busy=false;el('send').disabled=false}
};
box.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();el('compose').requestSubmit()}};
for(const btn of document.querySelectorAll('[data-q]'))btn.onclick=()=>{box.value=btn.dataset.q;box.focus();if(box.value==='show tasks')el('compose').requestSubmit()};
el('new').onclick=()=>{if(!busy)clearChat()};
el('private').onchange=()=>{if(busy){el('private').checked=!privateMode();return}clearChat();document.querySelector('.suggest').hidden=privateMode();el('notice').textContent=privateMode()?'Single requests only. Notes and history excluded. Device mode runs locally.':'Keep this tab open for reminders.'};
el('print').onclick=()=>window.print();
let reco=null,listening=false,userTyped=false;
box.addEventListener('input',()=>{if(listening)userTyped=true});
function startListening(autoSend=false){
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Speech){el('hint').textContent='Voice input is unavailable in this browser. Type pannunga Sir.';return}
 if(listening){try{reco.stop()}catch{}return}
 if(wakeReco){try{wakeReco.abort()}catch{}wakeReco=null}
 try{
  reco=new Speech();
  reco.lang=recoLang();
  reco.interimResults=true;reco.maxAlternatives=1;
  userTyped=false;
  reco.onresult=e=>{
   let txt='',final=false;
   for(let i=0;i<e.results.length;i++){txt+=e.results[i][0].transcript;if(e.results[i].isFinal)final=true}
   txt=txt.trim();if(!txt)return;
   if(userTyped&&box.value.trim())return;
   box.value=txt;box.focus();
   if(!final){el('hint').textContent='Kekuren Sir... (live)';return}
   if(autoSend){el('hint').textContent='Kettaen Sir, anuppuren...';setTimeout(()=>{if(!busy&&box.value.trim())el('compose').requestSubmit()},200)}
   else el('hint').textContent='Kettaen Sir. Send pannunga, illana type panni edit pannunga.';
  };
  reco.onerror=e=>{
   listening=false;el('mic').textContent='Mic';
   if(e.error==='not-allowed'||e.error==='service-not-allowed')el('hint').textContent='Mic permission vendum Sir — Mic button tap panni allow pannunga, illana type pannunga.';
  };
  reco.onend=()=>{listening=false;el('mic').textContent='Mic'};
  listening=true;el('mic').textContent='Listening…';
  el('hint').textContent='Kekuren Sir... pesunga, illana type pannunga. Mic tap panna off aagum.';
  reco.start();
 }catch{listening=false;el('mic').textContent='Mic'}
}
el('mic').onclick=()=>startListening();
let wakeOn=false,wakeReco=null,wakeTimer=null;
function beep(){
 try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;const ctx=new AC();ctx.resume();const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=880;g.gain.value=0.07;o.connect(g);g.connect(ctx.destination);o.start();o.stop(ctx.currentTime+0.15)}catch{}
}
function afterSpeak(){
 if(wakeOn){startWake();return}
 if(el('voice')?.checked)startListening();
}
function wakeUI(){el('wakeBtn').textContent=wakeOn?'Hey Friday: ON':'Hey Friday: OFF';el('wakeBtn').style.fontWeight=wakeOn?'700':''}
function stopWake(restart=false){
 wakeOn=false;wakeUI();
 if(wakeTimer){clearTimeout(wakeTimer);wakeTimer=null}
 if(wakeReco){try{wakeReco.abort()}catch{}wakeReco=null}
}
function startWake(){
 if(!wakeOn||wakeReco)return;
 if(window.speechSynthesis?.speaking){wakeTimer=setTimeout(startWake,500);return}
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Speech){el('hint').textContent='Hey Friday-ku intha browser-la voice recognition illa. Chrome desktop/Android use pannunga.';stopWake();return}
 try{
  wakeReco=new Speech();
  wakeReco.lang='en-IN'; // wake phrase English la dhaan ketkum, command mic dhaan Tamil-first
  wakeReco.interimResults=true;wakeReco.continuous=true;wakeReco.maxAlternatives=1;
  wakeReco.onresult=e=>{
   let heard='';
   for(let i=e.resultIndex;i<e.results.length;i++)heard+=e.results[i][0].transcript+' ';
   if(/hey\s*friday|hi\s*friday|ok\s*friday|friday|ஹே\s*பிரைடே|ஹாய்\s*பிரைடே|பிரைடே/i.test(heard)){
    try{wakeReco.abort()}catch{}wakeReco=null;
    beep();
    el('hint').textContent='Hey Friday kettuchen Sir, sollunga...';
    setTimeout(()=>startListening(true),250);
   }
  };
  wakeReco.onerror=e=>{
   if(e.error==='not-allowed'||e.error==='service-not-allowed'){el('hint').textContent='Mic permission vendum Sir — Hey Friday button tap panni Allow pannunga.';stopWake()}
  };
  wakeReco.onend=()=>{
   wakeReco=null;
   if(wakeOn&&!listening){wakeTimer=setTimeout(startWake,350)}
  };
  wakeReco.start();
  el('hint').textContent='Hey Friday mode ON Sir. "Hey Friday" sollunga, illana type pannunga.';
 }catch{wakeReco=null}
}
el('wakeBtn').onclick=()=>{
 if(wakeOn){stopWake();el('hint').textContent='Hey Friday OFF. Type pannunga illa Mic tap pannunga.';return}
 wakeOn=true;wakeUI();
 if(listening){try{reco.stop()}catch{}}
 startWake();
};
