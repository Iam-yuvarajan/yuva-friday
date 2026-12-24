'use strict';
const el=id=>document.getElementById(id), chat=el('chat'), box=el('question'), modal=document.querySelector('dialog');
// FRIDAY-inspired amber holographic interface.
(()=>{
 const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let frame;
 function draw(time=0){
  const t=reduced.matches?0:time/1000;
  ctx.clearRect(0,0,600,340);
  ctx.save();ctx.translate(300,170);
  const glow=ctx.createRadialGradient(0,0,8,0,0,155);
  glow.addColorStop(0,'#ffdd8a55');glow.addColorStop(.5,'#f5982420');glow.addColorStop(1,'#ff880000');
  ctx.fillStyle=glow;ctx.fillRect(-170,-170,340,340);
  for(let ring=0;ring<7;ring++){
   const radius=55+ring*14;
   ctx.strokeStyle=ring%2?'#ffb343':'#ffe1a3';
   ctx.globalAlpha=.35+ring*.065;ctx.lineWidth=ring===2?3:1;
   for(let segment=0;segment<6;segment++){
    const angle=segment*Math.PI/3+t*(ring%2?-.16:.12)+ring*.33;
    ctx.beginPath();ctx.arc(0,0,radius,angle,angle+.68);ctx.stroke();
   }
  }
  ctx.globalAlpha=.8;
  for(let i=0;i<72;i++){
   const angle=i*Math.PI/36;
   const inner=i%6===0?142:148;
   ctx.beginPath();ctx.moveTo(Math.cos(angle)*inner,Math.sin(angle)*inner);
   ctx.lineTo(Math.cos(angle)*153,Math.sin(angle)*153);
   ctx.strokeStyle=i%6===0?'#ffe5b5':'#ad682c';ctx.lineWidth=1;ctx.stroke();
  }
  ctx.globalAlpha=1;
  ctx.shadowColor='#ff9b25';ctx.shadowBlur=16;
  ctx.fillStyle='#fff0ce';ctx.textAlign='center';
  ctx.font='500 18px system-ui';ctx.fillText('F R I D A Y',0,6);
  ctx.shadowBlur=0;ctx.fillStyle='#d9a565';ctx.font='8px system-ui';
  ctx.fillText('Y U V A   A I',0,25);
  ctx.restore();
  if(!reduced.matches&&!document.hidden)frame=requestAnimationFrame(draw);
 }
 function restart(){cancelAnimationFrame(frame);draw();}
 reduced.addEventListener('change',restart);
 document.addEventListener('visibilitychange',restart);
 draw();
})();
let role='guest', turns=[], store, busy=false,syncEnabled=false,syncMeta=null,syncTimer=null,syncRunning=false,syncAgain=false,syncChecking=false;
const syncMetaKey='friday.sync';
const privateMode=()=>el('private').checked;
const empty=()=>({tasks:[],notes:[],alarms:[],activity:[]});
function load(){
 syncEnabled=false;syncMeta=null;
 if(syncTimer)clearTimeout(syncTimer);
 store=empty();
 if(role==='creator')try{
  const saved=JSON.parse(localStorage.getItem('friday.local'))||{};
  store={tasks:Array.isArray(saved.tasks)?saved.tasks:[],notes:Array.isArray(saved.notes)?saved.notes:[],alarms:Array.isArray(saved.alarms)?saved.alarms:[],activity:Array.isArray(saved.activity)?saved.activity:[]};
 }catch{}
 el('notice').textContent=role==='creator'?'Tasks, notes and recent activity are stored locally. Reminders need an open tab.':'Session only. Keep this tab open for reminders.';
 if(role==='creator')void connectPersonalSync();
}
function readSyncMeta(){
 try{
  const saved=JSON.parse(localStorage.getItem(syncMetaKey));
  if(saved&&typeof saved.writerId==='string'&&Array.isArray(saved.records))return {writerId:saved.writerId,records:saved.records};
 }catch{}
 return {writerId:FridaySync.createWriterId(),records:[]};
}
function writeSyncMeta(){localStorage.setItem(syncMetaKey,JSON.stringify(syncMeta))}
function save(){
 if(role!=='creator')return;
 localStorage.setItem('friday.local',JSON.stringify(store));
 if(syncEnabled&&!privateMode()){
  syncMeta.records=FridaySync.reconcile(syncMeta.records,store,syncMeta.writerId);
  writeSyncMeta();schedulePersonalSync();
 }
}
async function connectPersonalSync(){
 if(syncChecking||role!=='creator'||privateMode())return;
 syncChecking=true;
 try{
  const status=await api({action:'personal-sync-status'});
  if(role!=='creator'||!status.enabled||privateMode())return;
  syncEnabled=true;
  syncMeta=readSyncMeta();
  syncMeta.records=FridaySync.reconcile(syncMeta.records,store,syncMeta.writerId);
  writeSyncMeta();schedulePersonalSync(0);
 }catch{
  if(role==='creator')el('notice').textContent='Cloud sync status unavailable. Local data is safe; it will retry when you return.';
 }finally{syncChecking=false}
}
function schedulePersonalSync(delay=700){
 if(syncTimer)clearTimeout(syncTimer);
 syncTimer=setTimeout(()=>void syncPersonalData(),delay);
}
async function syncPersonalData(){
 if(!syncEnabled||role!=='creator'||privateMode())return;
 if(syncRunning){syncAgain=true;return}
 syncRunning=true;
 try{
  syncMeta.records=FridaySync.reconcile(syncMeta.records,store,syncMeta.writerId);
  writeSyncMeta();
  const response=await api({action:'personal-sync',records:syncMeta.records});
  if(role!=='creator'||privateMode())return;
  syncMeta.records=FridaySync.merge(syncMeta.records,response.records);
  store=FridaySync.toStore(syncMeta.records);
  localStorage.setItem('friday.local',JSON.stringify(store));
  writeSyncMeta();
  el('notice').textContent='Tasks, notes and reminders synced securely. Reminders need this tab open.';
 }catch(error){
  el('notice').textContent='Cloud sync failed; local data is safe. '+error.message;
 }finally{
  syncRunning=false;
  if(syncAgain){syncAgain=false;schedulePersonalSync(0)}
 }
}
try{const vs=localStorage.getItem('friday.voice');if(vs!==null)el('voice').checked=vs==='true'}catch{}
el('voice').onchange=e=>{try{localStorage.setItem('friday.voice',String(e.target.checked))}catch{}if(!e.target.checked){stopVoice();scheduleMic()}};
let voiceSeq=0,googleAudios=[],azureRequest=null,azureReady=false;
function updateAzure(){
 const toggle=el('azureVoice');
 toggle.disabled=!azureReady||privateMode();
 let enabled=true;
 try{enabled=localStorage.getItem('friday.azureVoice')!=='false'}catch{}
 toggle.checked=!toggle.disabled&&enabled;
 el('azureStatus').textContent=privateMode()?'Azure is off in Private mode.':
  role!=='creator'?'Sign in as Creator to use Azure.':
  !azureReady?'Azure is not configured. Using browser voices.':
  toggle.checked?'Reply text goes to Microsoft for speech. Neerja for English, Pallavi for Tamil.':'Using browser voices.';
}
el('azureVoice').onchange=()=>{
 stopVoice();
 try{localStorage.setItem('friday.azureVoice',String(el('azureVoice').checked))}catch{}
 updateAzure();loadVoices();
};
async function playAzure(text,locale,controller){
 const signal=controller.signal;
 const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action:'speech',text,locale}),signal:AbortSignal.any([signal,AbortSignal.timeout(7500)])});
 if(!response.ok||!response.headers.get('content-type')?.startsWith('audio/'))throw Error('No Azure audio');
 const blob=await response.blob();
 signal.throwIfAborted();
 const url=URL.createObjectURL(blob);
 try{
  const audio=new Audio(url);
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{audio.pause();reject(Error('Playback timed out'))},90000);
   const finish=fn=>()=>{clearTimeout(timer);fn()};
   audio.onended=finish(resolve);audio.onerror=finish(reject);
   signal.addEventListener('abort',()=>{audio.pause();finish(resolve)()},{once:true});
   audio.play().catch(finish(reject));
  });
 }finally{URL.revokeObjectURL(url)}
}
function stopVoice(){voiceSeq++;azureRequest?.abort();azureRequest=null;for(const a of googleAudios){try{a.pause()}catch{}}googleAudios=[];window.speechSynthesis?.cancel()}
try{const ml=localStorage.getItem('friday.micLang');if(ml==='ta'||ml==='en')el('micLang').value=ml}catch{}
function recoLang(){const v=el('micLang')?.value||'auto';return v==='ta'?'ta-IN':'en-IN'}
window.speechSynthesis?.getVoices();
function pickFemaleVoice(lang){
 const vs=window.speechSynthesis?.getVoices()||[];if(!vs.length)return null;
 const norm=v=>(v.lang||'').toLowerCase().replace('_','-');
 lang=lang.toLowerCase();
 if(lang.startsWith('en')){
  const selected=vs.find(v=>norm(v).startsWith('en')&&v.voiceURI&&v.voiceURI===el('replyVoice').value);
  if(selected)return selected;
 }
 const score=v=>{
  let s=0;const n=norm(v),name=v.name||'';
  if(n===lang)s+=50;else if(n.startsWith(lang.split('-')[0]))s+=30;else if(n.startsWith('en-in'))s+=18;
  if(/female|zira|neerja|payal|heera|ananya|kalpana|swara|veena|aria|samantha|karen|priya|aditi/i.test(name)&&n.startsWith(lang.split('-')[0]))s+=70;
  if(n.startsWith(lang.split('-')[0])){
   if(/natural|neural|premium|enhanced/i.test(name))s+=65;
   if(/google.*(?:female|india|us english)/i.test(name))s+=85;
  }
  if(/david|male|daniel|alex|ravi|mark |prabhat|guy /i.test(name)&&!/female/i.test(name))s-=25;
  if(/zira|samantha|karen|vicki|fred|tessa/i.test(name))s-=10; // classic robotic voices last resort
  return s;
 };
 return [...vs].sort((a,b)=>score(b)-score(a))[0]||null;
}
function loadVoices(){
 const picker=el('replyVoice');
 const voices=window.speechSynthesis?.getVoices().filter(v=>/^en/i.test(v.lang))||[];
 let saved=picker.value;
 try{saved=localStorage.getItem('friday.replyVoice')||saved}catch{}
 picker.replaceChildren(new Option('Automatic',''));
 for(const voice of voices)picker.add(new Option(voice.name+' ('+voice.lang+')',voice.voiceURI));
 picker.value=voices.some(v=>v.voiceURI===saved)?saved:'';
 const current=pickFemaleVoice('en-IN');
 el('voiceInfo').textContent=current?'Using '+current.name+'. Online voices may send text to the browser?s speech provider.':'No English voices found yet. Check your browser?s speech settings.';
 el('previewVoice').disabled=!window.speechSynthesis&&!el('azureVoice').checked;
}
window.speechSynthesis?.addEventListener('voiceschanged',loadVoices);
el('replyVoice').onchange=()=>{
 stopVoice();
 try{localStorage.setItem('friday.replyVoice',el('replyVoice').value)}catch{}
 loadVoices();
};
el('previewTamil').onclick=()=>speakText('\u0bb5\u0ba3\u0b95\u0bcd\u0b95\u0bae\u0bcd! \u0b87\u0ba9\u0bcd\u0bb1\u0bc1 \u0b8e\u0ba9\u0bcd\u0ba9 \u0b89\u0ba4\u0bb5\u0bbf \u0bb5\u0bc7\u0ba3\u0bcd\u0b9f\u0bc1\u0bae\u0bcd?',true);
el('previewVoice').onclick=()=>speakText("Hi, I'm Friday. What would you like to work on today?",true,null,true);
loadVoices();
const TA_WORDS={boss:'\u0baa\u0bbe\u0bb8\u0bcd',sir:'சார்',friday:'பிரைடே',online:'ஆன்லைன்',hi:'ஹாய்',hello:'ஹலோ',ok:'ஓகே',weather:'வெதர்',check:'செக்',wait:'வெயிட்',light:'லைட்',water:'வாட்டர்',phone:'போன்',laptop:'லேப்டாப்',computer:'கம்ப்யூட்டர்',tomorrow:'டுமாரோ',today:'டுடே',music:'மியூசிக்',video:'வீடியோ',super:'சூப்பர்',superb:'சூப்பர்',sollunga:'சொல்லுங்க',sollu:'சொல்லு',epdi:'எப்படி',eppdi:'எப்படி',iruku:'இருக்கு',irukku:'இருக்கு',enna:'என்ன',panna:'பண்ண',vendam:'வேண்டாம்',vanakkam:'வணக்கம்',nandri:'நன்றி',puriyala:'புரியல',konjam:'கொஞ்சம்',romba:'ரொம்ப',semma:'செம்ம',aama:'ஆமா',ama:'ஆமா',illa:'இல்ல',illai:'இல்லை',eppa:'எப்ப',enga:'எங்க',yaar:'யார்',edhu:'எது',adhuku:'அதுக்கு',idhuku:'இதுக்கு',enaku:'எனக்கு',unakku:'உனக்கு',epdi:'எப்படி',eppadi:'எப்படி',eppo:'எப்போ',inge:'இங்கே',anga:'அங்கே',sari:'சரி',seri:'சரி',paaru:'பாரு',kelu:'கேளு',vaanga:'வாங்க',po:'போ',vaa:'வா'};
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
function stripLineReferences(text){
 // Keep code examples and link destinations intact.
 const range=String.raw`(?<![\w/#])(?:\d+†)?L[ \t]*\d+(?:[ \t]*[-–—][ \t]*|[ \t]+)L[ \t]*\d+\b`;
 const bracketed=String.raw`【[^】\n]*†[^】\n]*】|[【\[](?:\d+†)?L\d+(?:[ \t]*[-–—][ \t]*L?\d+)?[】\]](?!\()`;
 const preserve=/```[\s\S]*?```|`[^`\n]*`|https?:\/\/\S+/;
 const pattern=new RegExp(`${preserve.source}|[ \\t]?(?:${bracketed}|${range})[ \\t]*`,'g');
 return String(text).replace(pattern,
  (match,offset,source)=>{
   if(match.startsWith('`')||match.startsWith('http'))return match;
   const next=source[offset+match.length];
   return offset && next && !/\s/.test(source[offset-1]) && !/[.,!?;:\s]/.test(next)?' ':'';
  });
}
function speakText(text,force=false,onDone,forceEnglish=false,browserOnly=false){
 if(!pageActive()||(!force&&!el('voice')?.checked))return;
 const clean=stripLineReferences(text)
  .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g,'$1')
  .replace(/^\s*[-+?]\s+/gm,'')
  .replace(/([^\n.!?:])\n+/g,'$1. ')
  .replace(/ > /g,', then ')
  .replace(/&(?:ast|midast|#0*42|#x0*2a);/gi,'')
  .replace(/\\?[*＊∗﹡]|[_`#>]/g,'')
  .replace(/https?:\/\/\S+/g,'link').replace(/\s+/g,' ').replace(/ +([.,!?])/g,'$1').trim().slice(0,500);
 if(!clean){onDone?.();return}
 stopVoice();const seq=voiceSeq;
 const mode=forceEnglish?'English':(el('language')?.value||'Auto');
 const hasTamil=/[\u0B80-\u0BFF]/.test(clean);
 const spoken=mode==='Tanglish'?tanglishToTamil(clean):clean;
 const wantTamil=mode==='Tamil'||mode==='Tanglish'||hasTamil;
 if(!browserOnly&&azureReady&&el('azureVoice').checked&&!privateMode()){
  const controller=azureRequest=new AbortController();
  playAzure(spoken,wantTamil?'ta-IN':'en-IN',controller).then(()=>{
   if(seq!==voiceSeq)return;
   azureRequest=null;onDone?.();
  },()=>{
   if(seq!==voiceSeq)return;
   azureRequest=null;
   el('azureStatus').textContent='Azure playback unavailable. Using browser speech for this reply.';
   speakText(text,force,onDone,forceEnglish,true);
  });
  return;
 }
 try{
  if(wantTamil){
   const v=pickFemaleVoice('ta-in');
   const norm=v?(v.lang||'').toLowerCase().replace('_','-'):'';
   if(v&&norm.startsWith('ta')&&window.speechSynthesis){const u=new SpeechSynthesisUtterance(spoken);u.voice=v;u.lang=v.lang;u.rate=1;u.pitch=1;let called=false;const fin=()=>{if(!called){called=true;onDone?.()}};u.onend=fin;u.onerror=fin;speechSynthesis.speak(u)}
   else speakGoogle(spoken,'ta',seq).then(()=>onDone?.());
   return;
  }
  if(window.speechSynthesis){
   const v=pickFemaleVoice('en-IN')||pickFemaleVoice('en-GB')||pickFemaleVoice('en-IE')||pickFemaleVoice('en');
   const u=new SpeechSynthesisUtterance(spoken);if(v)u.voice=v;u.lang=v?v.lang:'en-IN';u.rate=1;u.pitch=1;let called=false;const fin=()=>{if(!called){called=true;onDone?.()}};u.onend=fin;u.onerror=fin;speechSynthesis.speak(u);
  }
 }catch{onDone?.()}
}
// Keep literal examples intact while removing direct address from routine replies.
function cleanAddress(text){
 return text.split(/(\x60{3}[\s\S]*?\x60{3}|\x60[^\x60\n]*\x60)/g).map((part,i)=>{
  if(i%2)return part;
  return part
   .replace(/(?:,[ \t]*|\b(hello|hi|yes|sure|okay|of course|welcome back)[ \t]+)(?:\*{0,2}(?:boss|sir)\*{0,2})(?:[ ,]+\*{0,2}(?:boss|sir)\*{0,2})*(?=[,.!?:]|[ \t]*$)/gim,(_,greeting)=>greeting||'')
   .replace(/^(?:\*{0,2}(?:boss|sir)\*{0,2})(?:[ ,]+\*{0,2}(?:boss|sir)\*{0,2})*(?:,[ \t]*|[ \t]+(?=how|what|would|can|here|I\b))/gim,'');
 }).join('');
}
let greeted=false;
function greetCreator(){
 if(greeted||role!=='creator')return;greeted=true;
 const title=Math.random()<0.5?'Sir':'Boss';
 const g='Hello '+title+', Friday is online and at your service. How may I assist you?';
 say(g);
 el('status').textContent='FRIDAY · CREATOR';el('hint').textContent='Ask anything.';
}
async function api(body,onToken){
 const r=await fetch('/api/chat',{signal:AbortSignal.timeout(body.action?12000:55000),method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(onToken?{...body,stream:true}:body)});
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
function clearChat(){turns=[];chat.replaceChildren();el('start').hidden=false;studio.resetFile();box.value='';stopVoice();detachMic();scheduleMic()}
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
function showRole(user,ready,loginEnabled=true,speech=false){
 device=!ready&&user==='guest';
 el('loadAI').hidden=!device||loaded;
 el('login').hidden=!loginEnabled;
 el('web').parentElement.hidden=user==='guest';
 el('upload').accept='.pdf,.txt,.csv,.tsv,.md,.json,.html,.htm,.xml,.log,.yaml,.yml,.js,.ts,.jsx,.tsx,.py,.java,.c,.h,.cpp,.css,.sql,.rtf,.jpg,.jpeg,.png,.webp,.gif,.docx,.xlsx,.pptx,.mp3,.wav,.m4a';
 role=user;azureReady=speech;updateAzure();loadVoices();inCall=false;clearChat();load();greetCreator();
 el('login').textContent=user==='guest'?'Sign in':'Sign out';
 el('status').textContent=user==='guest'?(ready?'FRIDAY · AI CHAT':'LOCAL TOOLS'):'FRIDAY · '+role.toUpperCase();
 el('hint').textContent=user!=='guest'?'Ask in English, Tamil or Tanglish.':ready?'Ask in English, Tamil or Tanglish.':'Run Friday locally. Use Wi-Fi for the first download.';
}
api({action:'status'}).then(d=>showRole(d.role,d.ready,d.loginEnabled,d.azureSpeech)).catch(()=>showRole('guest',false));
el('login').onclick=async()=>{
 if(busy)return;
 if(role==='guest'){detachMic();modal.showModal();return}
 try{await api({action:'logout'});location.reload()}catch(e){say(e.message)}
};
el('cancel').onclick=()=>modal.close();
el('signin').onsubmit=async e=>{
 e.preventDefault();
 try{const data=await api({action:'login',password:el('password').value});showRole(data.role,true,true,data.azureSpeech);modal.close();el('error').textContent=''}
 catch(err){el('error').textContent=err.message}finally{el('password').value=''}
};
function renderReply(row,text){
 row.classList.add('assistant');
 row.innerHTML=DOMPurify.sanitize(marked.parse(stripLineReferences(text),{gfm:true,breaks:true}),{
  ALLOWED_TAGS:['p','br','strong','em','del','h1','h2','h3','h4','h5','h6','ul','ol','li','blockquote','pre','code','hr','table','thead','tbody','tr','th','td','a'],
  ALLOWED_ATTR:['href','title','start','align']
 });
 for(const link of row.querySelectorAll('a')){
  if(!/^https?:/i.test(link.getAttribute('href')||''))link.removeAttribute('href');
  else {link.target='_blank';link.rel='noopener noreferrer'}
 }
 for(const table of row.querySelectorAll('table')){
  const wrapper=document.createElement('div');wrapper.className='table-scroll';
  wrapper.tabIndex=0;wrapper.setAttribute('role','region');wrapper.setAttribute('aria-label','Reply table');
  table.replaceWith(wrapper);wrapper.append(table);
 }
}
function say(text,user=false){
 el('start').hidden=!(device&&!loaded);
 const row=document.createElement('article');
 if(user)row.textContent=text;
 else{
  renderReply(row,text);
 }
 if(user)row.className='user';
 else{
  const actions=document.createElement('div');
  function button(name,fn){const b=document.createElement('button');b.textContent=name;b.onclick=fn;actions.append(b)}
  button('Copy',()=>navigator.clipboard.writeText(stripLineReferences(text)));
  button('Read aloud',()=>{detachMic();speakText(text,true,afterSpeak);scheduleMic()});
  row.append(actions);
 }
 chat.append(row);row.scrollIntoView({block:'end'});return row;
}
function list(a){return a.map((v,i)=>(i+1)+'. '+v).join('\n')||'Nothing saved yet.'}
const personalQueryPattern=/what do you know about me|how(?:'s| is) everything going|what should i do today|what are my pending tasks|pending tasks|my tasks|what was i working on yesterday|what have i been working on|anything important|my goals|my reminders|good morning(?: friday)?|daily briefing|என்னைப் பற்றி|என்னுடைய பணிகள்|நிலுவையில் உள்ள பணிகள்|நேற்று என்ன வேலை/i;
const weatherQuestionPattern=/\b(?:weather|forecast|rain|raining|temperature|temp|humidity|wind)\b|வானிலை|மழை|வெப்பநிலை|காற்று/i;
const currentPlacePattern=/\b(?:here|my location|current location|where i am)\b|இங்கே|இங்க|என் இடம்|என் இருப்பிடம்|inga/i;
const deviceQuestionPattern=/\b(?:my pc|my computer|this computer|this pc|my device|device specs|system specs|computer specs|browser info|device info|how much ram|processor)\b/i;
function currentCoordinates(){
 if(!navigator.geolocation)return Promise.resolve(null);
 return new Promise(resolve=>navigator.geolocation.getCurrentPosition(
  position=>resolve({latitude:position.coords.latitude,longitude:position.coords.longitude}),
  ()=>resolve(null),
  {enableHighAccuracy:false,maximumAge:300000,timeout:6000}
 ));
}
function deviceInfoFor(q){
 if(privateMode()||!deviceQuestionPattern.test(q))return null;
 const info=navigator.userAgentData;
 return {platform:info?.platform||navigator.platform||'',logicalProcessors:navigator.hardwareConcurrency||null,memoryGiB:navigator.deviceMemory||null};
}
function indiaDay(timestamp){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(timestamp));
 const values=Object.fromEntries(parts.filter(part=>part.type!=='literal').map(part=>[part.type,part.value]));
 return values.year+'-'+values.month+'-'+values.day;
}
function previousIndiaDay(timestamp){
 const [year,month,day]=indiaDay(timestamp).split('-').map(Number);
 return new Date(Date.UTC(year,month-1,day-1)).toISOString().slice(0,10);
}
function personalContextFor(q){
 if(role!=='creator'||privateMode()||!personalQueryPattern.test(q))return '';
 const now=Date.now(),yesterday=previousIndiaDay(now),askingYesterday=/yesterday|நேற்று/i.test(q);
 const activity=(Array.isArray(store.activity)?store.activity:[]).filter(item=>item&&Number.isSafeInteger(item.at)&&item.at<=now&&now-item.at<30*86400000&&typeof item.question==='string'&&typeof item.answer==='string'&&(!askingYesterday||indiaDay(item.at)===yesterday)).slice(askingYesterday?-20:-8);
 return {
  savedNotes:(Array.isArray(store.notes)?store.notes:[]).filter(v=>typeof v==='string').slice(-30),
  pendingTasks:(Array.isArray(store.tasks)?store.tasks:[]).filter(v=>typeof v==='string').slice(-50),
  reminders:(Array.isArray(store.alarms)?store.alarms:[]).filter(a=>a&&Number.isSafeInteger(a.at)&&Math.abs(a.at)<=8640000000000000&&typeof a.text==='string').slice(-30).map(a=>({at:new Date(a.at).toISOString(),text:a.text})),
  recentActivity:activity.map(item=>({at:new Date(item.at).toISOString(),question:item.question,answer:item.answer}))
 };
}
function recordActivity(question,answer){
 if(role!=='creator'||privateMode())return;
 const now=Date.now(),activity=Array.isArray(store.activity)?store.activity:[];
 store.activity=activity.filter(item=>item&&Number.isSafeInteger(item.at)&&item.at<=now&&now-item.at<30*86400000).slice(-199);
 store.activity.push({at:now,question:String(question).slice(0,600),answer:String(answer).slice(0,600)});
 save();
}
function local(q){
 if(/^(time|what(?:'s| is) the time\??|what time is it\??|date|today)$/i.test(q))return new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST';
 if(privateMode())return;
 if(/^(?:forget|clear|delete) (?:my )?(?:recent )?(?:activity|chat history|conversation history)$/i.test(q)){store.activity=[];save();return 'Recent activity cleared.'}
 let m=q.match(/^(?:task |add task |\/task )(.+)/i);
 if(m){store.tasks.push(m[1]);save();return 'Task added.\n'+list(store.tasks)+'\nType “done 1” to complete task 1.'}
 if(/^(show |my |list )?tasks$/i.test(q))return list(store.tasks);
 if(/^(?:what are )?(?:my )?(?:pending )?tasks\??$/i.test(q))return list(store.tasks);
 if(/^(?:what are )?(?:my )?(?:upcoming )?reminders\??$/i.test(q))return store.alarms.map((a,i)=>(i+1)+'. '+a.text+' — '+new Date(a.at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})).join('\n')||'No reminders are saved.';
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
 detachMic();stopVoice();
 const replySeq=voiceSeq;
 busy=true;el('send').disabled=true;box.value='';say(q,true);let pending;
 try{
  const payload=studio.payload();
  const text=local(q);
  if(text){say(text);recordActivity(q,text);speakText(text,false,()=>afterSpeak());return}

  if(device&&!loaded){el('start').hidden=false;el('hint').textContent='Start device AI above, then send your message again.';if(!inCall)box.value=q;chat.lastChild?.remove();el('start').scrollIntoView();return}
  pending=say('Thinking…');
  const isolated=payload.privateMode||payload.web,personalContext=isolated?'':personalContextFor(q);
  const formatReply=role==='creator'?cleanAddress:text=>text;
  const args={...payload,voiceCall:inCall,question:q,turns:isolated?[]:turns.slice(-12),notes:isolated||role==='guest'||personalContext?'':store.notes.join('\n').slice(-2000),personalContext,deviceInfo:deviceInfoFor(q)};
  if(role==='creator'&&!payload.privateMode&&weatherQuestionPattern.test(q)&&currentPlacePattern.test(q))args.coordinates=await currentCoordinates();
  const data=device?await generate(args):await api(args,txt=>{if(pending)renderReply(pending,formatReply(txt))});
  data.reply=formatReply(data.reply);
  if(!privateMode())turns.push({role:'user',content:q},{role:'assistant',content:data.reply});
  recordActivity(q,data.reply);
  say(data.reply);
  if(replySeq===voiceSeq){detachMic();speakText(data.reply,false,afterSpeak)}
  studio.resetFile();
 }catch(err){say(err.name==='TimeoutError'?'Response timed out. Please try again.':err.message);if(!inCall&&replySeq===voiceSeq&&!box.value)box.value=q}finally{pending?.remove();busy=false;el('send').disabled=false;scheduleMic()}
};
box.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();el('compose').requestSubmit()}};
for(const btn of document.querySelectorAll('[data-q]'))btn.onclick=()=>{box.value=btn.dataset.q;box.focus();if(box.value==='show tasks')el('compose').requestSubmit()};
el('new').onclick=()=>{if(!busy)clearChat()};
el('private').onchange=()=>{if(busy){el('private').checked=!privateMode();return}clearChat();document.querySelector('.suggest').hidden=privateMode();el('notice').textContent=privateMode()?'Single requests only. Notes and history excluded. Device mode runs locally.':'Keep this tab open for reminders.';if(!privateMode()&&role==='creator'){if(syncEnabled)schedulePersonalSync(0);else void connectPersonalSync()}};
window.addEventListener('focus',()=>{if(role==='creator'&&!privateMode()){if(syncEnabled)schedulePersonalSync(0);else void connectPersonalSync()}});
el('print').onclick=()=>window.print();

const micSetup=el("micSetup");
let inCall=false,paused=false,reco=null,micTimer,failures=0;
const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
// Keep one listener per browser profile, including when Friday opens at sign-in.
let pageOpen=true,releaseMicLock=null,claiming=false;
function pageActive(){return pageOpen&&(!window.navigator?.locks||!!releaseMicLock)}
function claimMic(){
 if(claiming||!pageOpen||paused)return;
 claiming=true;
 window.navigator.locks.request('friday-voice',{ifAvailable:true},lock=>{
  if(!pageOpen||paused)return;
  if(!lock){
   micStatus('Another Friday window is listening');
   scheduleMic(2000);
   return;
  }
  return new Promise(resolve=>{
   releaseMicLock=resolve;
   scheduleMic(0);
  });
 }).catch(()=>micStatus('Voice unavailable. Reload Friday.')).finally(()=>{claiming=false});
}
function releaseMic(){
 detachMic();
 releaseMicLock?.();releaseMicLock=null;
}
function syncVoiceFocus(){
 if(!document.hidden&&pageOpen&&!reco)scheduleMic(0);
}
window.addEventListener('pagehide',()=>{
 pageOpen=false;releaseMic();stopVoice();inCall=false;
});
window.addEventListener('pageshow',e=>{if(e.persisted){pageOpen=true;scheduleMic()}});
window.addEventListener('focus',syncVoiceFocus);
document.addEventListener('visibilitychange',syncVoiceFocus);
el('micLang').onchange=e=>{
 try{localStorage.setItem('friday.micLang',e.target.value)}catch{}
 detachMic();scheduleMic(0);
};
const wake=/^(?:(?:hey|hi|ok|okay|hello|\u0bb9\u0bc7)[,\s]+)?(?:fri[ -]?day\b|fry day\b|(?:\u0baa\u0bbf|\u0baa\u0bcd|\u0b83\u0baa\u0bcd)\u0bb0\u0bc8\u0b9f\u0bc7)[\s,.:!?-]*/i;
let phraseTimer,phrase='',uncertain=false;
function clearPhrase(){
 clearTimeout(phraseTimer);phrase='';uncertain=false;
}
function submitPhrase(){
 const command=phrase,review=uncertain;
 clearPhrase();
 if(!command||busy||paused||!inCall||!pageActive()||modal.open||micSetup.open)return;
 if(box.value.trim()||studio.busy){
  micStatus('Live call - finish your draft first');scheduleMic();return;
 }
 detachMic();
 box.value=command;
 if(review){
  micStatus('Check what I heard, then edit or send');
  box.focus();return;
 }
 micStatus('Live call - replying');
 el('compose').requestSubmit();
 scheduleMic();
}
function bestTranscript(result,waiting){
 const first=result[0].transcript.trim();
 if(!waiting||wake.test(first))return first;
 // Only use an alternative for a wake word with a close match in the top result.
 if(!/^(?:(?:hey|hi|hello|okay|ok)[,\s]+)?(?:frid|fry|fried|free day|fright)/i.test(first))return first;
 return Array.from(result).slice(1).map(a=>a.transcript.trim()).find(t=>wake.test(t))||first;
}
function farewell(text){
 const words=text.toLowerCase().replace(/[.,!?:-]+/g,' ').trim().replace(/\s+/g,' ');
 return /^(?:(?:fine|ok|oky|okay) )?(?:friday )?(?:bye(?: bye)?|good ?bye|see (?:ya|you)|stop listening|go to sleep|\u0baa\u0bc8)(?: friday)?$/.test(words);
}
function micStatus(message){
 el('callStatus').textContent=message;
 el('callStatus').dataset.live=String(inCall);
 el('mic').textContent=inCall?'End call':'Call';
 el('pauseMic').textContent=paused?'Resume mic':'Pause mic';
}
function detachMic(){
 clearPhrase();
 clearTimeout(micTimer);
 const old=reco;reco=null;
 if(old){
  old.onstart=old.onend=old.onresult=old.onerror=null;
  try{old.abort()}catch{}
 }
}
function scheduleMic(delay=120){
 clearTimeout(micTimer);
 if(pageOpen&&!paused&&!modal.open&&!micSetup.open&&!reco)micTimer=setTimeout(startMic,delay);
}
function afterSpeak(){scheduleMic()}
function changeCall(active){
 detachMic();stopVoice();inCall=active;
 micStatus(active?'Live call':'Call ended');
 scheduleMic();
}
function micFailure(reason){
 detachMic();
 if(document.hidden&&['not-allowed','service-not-allowed'].includes(reason)){
  micStatus('Bring Friday to the front to resume listening');
  return;
 }
 if(['not-allowed','service-not-allowed','audio-capture'].includes(reason)){
  paused=true;releaseMic();
  micStatus('Check microphone access, then resume mic.');
  return;
 }
 if(reason==='no-speech'||reason==='aborted'){scheduleMic();return}
 micStatus('Reconnecting microphone...');
 scheduleMic(Math.min(8000,500*2**failures++));
}
function startMic(){
 if(!pageOpen||paused||modal.open||micSetup.open||reco)return;
 if(!pageActive()){claimMic();return}
 if(!Speech){micStatus('Voice unavailable in this browser');return}
 if(azureRequest||(busy&&!inCall)||window.speechSynthesis?.speaking||window.speechSynthesis?.pending||googleAudios.some(a=>!a.paused)){
  micStatus(inCall?'Live call - replying':'Waiting for reply');
  scheduleMic(200);return;
 }
 try{
  const mic=reco=new Speech();
  mic.lang=recoLang();
  mic.continuous=true;
  mic.interimResults=true;mic.maxAlternatives=4;
  let processed=0;
  mic.onstart=()=>micStatus(busy?'Live call - thinking':inCall?'Live call - listening':'Say Friday or Hey Friday');
  mic.onend=()=>{if(reco===mic){reco=null;if(phrase)submitPhrase();else scheduleMic()}};
  mic.onerror=e=>{if(reco!==mic)return;if(phrase&&e.error==='no-speech')submitPhrase();else micFailure(e.error)};
  mic.onresult=e=>{
   if(!pageActive()||reco!==mic||modal.open)return;
   let partial='';
   for(let i=Math.max(processed,e.resultIndex??0);i<e.results.length;i++){
    const result=e.results[i];
    const heard=bestTranscript(result,!inCall);
    if(!result.isFinal){partial+=heard+' ';continue}
    processed=i+1;
    if(!heard)continue;
    failures=0;
    if(!inCall&&!wake.test(heard))continue;
    if(!phrase&&farewell(heard)){changeCall(false);return}
    if(busy)continue;
    const command=phrase?heard:heard.replace(wake,'').trim();
    inCall=true;
    if(!command){micStatus('Live call - listening');continue}
    if(!phrase&&farewell(command)){changeCall(false);return}
    const confidence=result[0].confidence;
    if(confidence>0&&confidence<0.55)uncertain=true;
    phrase=(phrase+' '+command).trim();
   }
   if(!inCall||busy)return;
   const preview=(phrase+' '+partial).trim();
   if(preview)micStatus('Hearing: '+preview.slice(-90));
   if(phrase){
    clearTimeout(phraseTimer);
    phraseTimer=setTimeout(submitPhrase,partial?1800:350);
   }
  };
  mic.start();
 }catch{micFailure('start')}
}
el('mic').onclick=()=>{paused=false;changeCall(!inCall)};
el('pauseMic').onclick=()=>{
 paused=!paused;detachMic();
 if(paused){releaseMic();stopVoice();inCall=false;micStatus('Mic paused')}
 else scheduleMic(0);
};
modal.addEventListener('close',()=>scheduleMic());

el('micAccess').onclick=()=>{
 detachMic();
 updateAzure();loadVoices();micSetup.showModal();
 el('permissionStatus').textContent='';
};
micSetup.onclose=()=>{stopVoice();scheduleMic()};
el('requestMic').onclick=async()=>{
 const status=el('permissionStatus'),button=el('requestMic');
 if(!navigator.mediaDevices?.getUserMedia){
  status.textContent='Use HTTPS or localhost in a browser with microphone support.';
  return;
 }
 button.disabled=true;
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:true});
  for(const track of stream.getTracks())track.stop();
  if(!micSetup.open)return;
  paused=false;failures=0;
  micSetup.close();
 }catch(error){
  status.textContent=error.name==='NotAllowedError'?'Access was not granted. Check the site settings above.':'Check your microphone and system permissions, then try again.';
 }finally{button.disabled=false}
};
