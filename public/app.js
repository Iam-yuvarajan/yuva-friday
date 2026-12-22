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
el('voice').onchange=e=>{try{localStorage.setItem('friday.voice',String(e.target.checked))}catch{}if(!e.target.checked)window.speechSynthesis?.cancel()};
function speakText(text){
 if(!el('voice')?.checked||!window.speechSynthesis)return;
 try{
  speechSynthesis.cancel();
  const clean=String(text).replace(/[*_`#>]/g,'').replace(/https?:\/\/\S+/g,'link').replace(/\s+/g,' ').trim().slice(0,500);
  if(!clean)return;
  const v=new SpeechSynthesisUtterance(clean);
  v.lang=el('language').value==='Tamil'||/[\u0B80-\u0BFF]/.test(clean)?'ta-IN':'en-IN';
  v.rate=el('language').value==='Tanglish'?0.95:1;
  speechSynthesis.speak(v);
 }catch{}
}
let greeted=false;
function greetCreator(){
 if(greeted||role!=='creator')return;greeted=true;
 const g='Hi Sir, Friday online. Sollunga Sir, enna panna vendum?';
 say(g);speakText(g);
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
function clearChat(){turns=[];chat.replaceChildren();el('start').hidden=false;studio.resetFile();box.value='';window.speechSynthesis?.cancel()}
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
  if(window.speechSynthesis)button('Read aloud',()=>{speechSynthesis.cancel();const v=new SpeechSynthesisUtterance(text);v.lang=/[\u0B80-\u0BFF]/.test(text)?'ta-IN':'en-IN';speechSynthesis.speak(v)});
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
 busy=true;el('send').disabled=true;box.value='';say(q,true);let pending;
 try{
  const payload=studio.payload();
  const text=local(q);
  if(text){say(text);speakText(text);return}

  if(device&&!loaded){el('start').hidden=false;el('hint').textContent='Start device AI above, then send your message again.';box.value=q;chat.lastChild?.remove();el('start').scrollIntoView();return}
  pending=say('Thinking…');
  const isolated=payload.privateMode||payload.web;
  const args={...payload,question:q,turns:isolated?[]:turns.slice(-12),notes:isolated||role==='guest'?'':store.notes.join('\n').slice(-2000)};
  const data=device?await generate(args):await api(args,txt=>{if(pending)pending.textContent=txt});
  if(!privateMode())turns.push({role:'user',content:q},{role:'assistant',content:data.reply});
  say(data.reply);speakText(data.reply);studio.resetFile();
 }catch(err){say(err.message);box.value=q}finally{pending?.remove();busy=false;el('send').disabled=false}
};
box.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();el('compose').requestSubmit()}};
for(const btn of document.querySelectorAll('[data-q]'))btn.onclick=()=>{box.value=btn.dataset.q;box.focus();if(box.value==='show tasks')el('compose').requestSubmit()};
el('new').onclick=()=>{if(!busy)clearChat()};
el('private').onchange=()=>{if(busy){el('private').checked=!privateMode();return}clearChat();document.querySelector('.suggest').hidden=privateMode();el('notice').textContent=privateMode()?'Single requests only. Notes and history excluded. Device mode runs locally.':'Keep this tab open for reminders.'};
el('print').onclick=()=>window.print();
el('mic').onclick=()=>{
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Speech)return say('Voice input is unavailable in this browser.');
 const mic=new Speech();mic.lang=el('language').value==='Tamil'?'ta-IN':'en-IN';
 mic.onresult=e=>{box.value=e.results[0][0].transcript;box.focus()};
 mic.onerror=()=>say('Check microphone access and try again.');
 mic.onend=()=>el('mic').textContent='Mic';mic.start();el('mic').textContent='Listening…';
};
