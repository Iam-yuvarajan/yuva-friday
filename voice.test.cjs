const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function session(){
 const nodes=new Map(),el=id=>{if(!nodes.has(id))nodes.set(id,{dataset:{}});return nodes.get(id)};
 const instances=[],sent=[],box={value:'',focus(){}},speechSynthesis={};
 class Speech{constructor(){instances.push(this)}start(){this.onstart()}abort(){this.onend?.()}}
 let timer;
 el('compose').requestSubmit=()=>{sent.push(box.value);box.value=''};
 const context={el,document:{hidden:false,hasFocus:()=>true,addEventListener(){}},window:{SpeechRecognition:Speech,speechSynthesis,addEventListener(){}},modal:{addEventListener(){}},studio:{},
  setTimeout:f=>{timer=f},clearTimeout:()=>{timer=null},busy:false,azureRequest:null,updateAzure(){},loadVoices(){},googleAudios:[],stopVoice(){},box,recoLang:()=>'en-IN'};
 const source=fs.readFileSync('public/app.js','utf8');
 vm.runInNewContext(source.slice(source.indexOf('const micSetup='))+'\nscheduleMic()',context);
 function tick(){const run=timer;timer=null;run?.();return instances.at(-1)}
 function hear(transcript){
  const mic=tick(),results=[[{transcript}]];results[0].isFinal=true;
  mic.results??=[];mic.results.push(results[0]);
  mic.onresult({resultIndex:mic.results.length-1,results:mic.results});
  if(vm.runInContext('phrase',context))tick();
  return mic;
 }
 return {el,hear,tick,sent,context,speechSynthesis};
}
test('direct call survives silence, playback and recognition failures',()=>{
 const {hear,tick,sent,context,speechSynthesis}=session();
 hear('meeting on Friday');
 hear('Friday').onend?.();
 tick().onend();
 const first=hear('what time is it');
 assert.equal(first.onend,null);
 speechSynthesis.speaking=true;assert.equal(tick(),first);
 speechSynthesis.speaking=false;tick().onerror({error:'network'});
 hear('how do I say bye in Tamil');
 assert.deepEqual(sent,['what time is it','how do I say bye in Tamil']);
});
test('each farewell returns to standby without sending a chat',()=>{
 for(const phrase of ['Fine, Friday, bye!','oky bye','okay bye','bye','see ya','see you']){
  const {hear,sent}=session();
  hear('Hey Friday what is the time');hear(phrase);hear('ignore me');hear('Friday, date');
  assert.deepEqual(sent,['what is the time','date']);
 }
});
test('bye while waiting for a reply ends the call',()=>{
 const {hear,context,el,sent}=session();
 hear('Friday tell me a story');
 context.busy=true;hear('bye');context.busy=false;
 assert.equal(el('mic').textContent,'Call');
 hear('ignore this');
 assert.deepEqual(sent,['tell me a story']);
});
test('permission denial pauses recognition until resumed',()=>{
 const {el,tick}=session(),mic=tick();
 mic.onerror({error:'not-allowed'});assert.equal(tick(),mic);
 el('pauseMic').onclick();assert.notEqual(tick(),mic);
});
test('voice skips emphasis and source markers and resumes after empty replies',()=>{
 const source=fs.readFileSync('public/app.js','utf8');
 const heard=[],speechSynthesis={cancel(){},speak(u){heard.push(u.text)}};
 const context={azureReady:false,stopVoice(){context.voiceSeq++},pageActive:()=>true,window:{speechSynthesis},speechSynthesis,voiceSeq:0,googleAudios:[],
  el:()=>({checked:true}),pickFemaleVoice:()=>null,SpeechSynthesisUtterance:class{constructor(text){this.text=text}}};
 vm.runInNewContext(source.slice(source.indexOf('function stripLineReferences('),source.indexOf('let greeted=')),context);
 assert.equal(context.stripLineReferences('**Bills** 【1†L33-L38】 .\nNext [L57-L63].'),'**Bills**.\nNext.');
 assert.equal(context.stripLineReferences('See `L33-L38` and https://example.org/#L33-L38'),'See `L33-L38` and https://example.org/#L33-L38');
 context.speakText('Bills L33-L38 . News L 57 L 63.');
 context.speakText('**Key headlines** ＊India＊ 【1†L21-L30】 .');
 context.speakText('∗∗News∗∗ \\*today\\* &#42; &ast;',true);
 let resumed=false;
 context.speakText('***',false,()=>{resumed=true});
 assert.deepEqual(heard,['Bills. News.','Key headlines India.','News today']);
 assert.ok(resumed);
});

test('mic setup releases its temporary stream and resumes wake listening',async()=>{
 const {el,tick,context}=session(),first=tick(),dialog=el('micSetup');
 dialog.showModal=()=>{dialog.open=true};
 dialog.close=()=>{dialog.open=false;dialog.onclose()};
 let stopped=false;
 context.navigator={mediaDevices:{getUserMedia:async()=>({getTracks:()=>[{stop(){stopped=true}}]})}};
 el('micAccess').onclick();
 assert.equal(first.onresult,null);
 await el('requestMic').onclick();
 assert.equal(stopped,true);
 assert.equal(dialog.open,false);
 assert.notEqual(tick(),first);
});

test('routine replies drop repeated titles and preserve names and code',()=>{
 const source=fs.readFileSync('public/app.js','utf8'),context={};
 vm.runInNewContext(source.slice(source.indexOf('function cleanAddress'),source.indexOf('let greeted=')),context);
 assert.equal(context.cleanAddress('Hello Boss Sir!'),'Hello!');
 assert.equal(context.cleanAddress('Yes, Sir, Boss.'),'Yes.');
 assert.equal(context.cleanAddress('Boss Sir how can I help?'),'how can I help?');
 assert.equal(context.cleanAddress('Bigg Boss Tamil and Sir Isaac Newton'),'Bigg Boss Tamil and Sir Isaac Newton');
 assert.equal(context.cleanAddress('Early: Go outside, Boss.\nNight: Relax, **Boss**.\nEnjoy the break, boss sir!'),'Early: Go outside.\nNight: Relax.\nEnjoy the break!');
 assert.equal(context.cleanAddress('Use '+String.fromCharCode(96)+'Hello, Sir.'+String.fromCharCode(96)), 'Use '+String.fromCharCode(96)+'Hello, Sir.'+String.fromCharCode(96));
});

test('wake and immediate question share one microphone across focus changes',()=>{
 const {context,hear,tick,sent}=session();
 const mic=hear('Friday');
 context.document.hidden=true;
 context.syncVoiceFocus();
 assert.equal(tick(),mic);
 assert.equal(hear('what is the time'),mic);
 assert.deepEqual(sent,['what is the time']);
 context.document.hidden=false;
 context.syncVoiceFocus();
 hear('and the date');
 assert.deepEqual(sent,['what is the time','and the date']);
});
test('a second Friday window waits until the microphone is free',async()=>{
 const {context,tick,el}=session();
 let available=false;
 context.window.navigator={locks:{request:async(name,opts,callback)=>callback(available?{}:null)}};
 assert.equal(tick(),undefined);
 assert.match(el('callStatus').textContent,/Another Friday/);
 await new Promise(resolve=>setImmediate(resolve));
 available=true;tick();
 assert.ok(tick());
 context.releaseMic();
});
test('English prefers natural voices, respects manual selection and keeps Tamil',()=>{
 const voices=[{name:'Microsoft David',lang:'en-IN'},{name:'Google English',lang:'en-IN'},
  {name:'Microsoft Zira - English',lang:'en-US',voiceURI:'zira'},{name:'Tamil',lang:'ta-IN'},{name:'Microsoft Neerja Natural',lang:'en-IN',voiceURI:'neerja'}];
 const source=fs.readFileSync('public/app.js','utf8');
 const picker={value:''},context={el:()=>picker,window:{speechSynthesis:{getVoices:()=>voices}}};
 vm.runInNewContext(source.slice(source.indexOf('function pickFemaleVoice'),source.indexOf('function loadVoices')),context);
 assert.equal(context.pickFemaleVoice('en-IN'),voices[4]);
 picker.value='zira';
 assert.equal(context.pickFemaleVoice('en-IN'),voices[2]);
 assert.equal(context.pickFemaleVoice('ta-in'),voices[3]);
});

test('Azure playback falls back once, respects private mode and ignores cancelled requests',async()=>{
 const source=fs.readFileSync('public/app.js','utf8'),heard=[],requests=[];
 let privateMode=false;
 const speechSynthesis={cancel(){},speak(u){heard.push(u.text)}};
 const context={AbortController,window:{speechSynthesis},speechSynthesis,pageActive:()=>true,el:()=>({checked:true}),
  privateMode:()=>privateMode,pickFemaleVoice:()=>null,SpeechSynthesisUtterance:class{constructor(text){this.text=text}},
  playAzure:async(text,locale,controller)=>{requests.push({text,locale,controller});throw Error('service unavailable')}};
 vm.runInNewContext(source.slice(source.indexOf('let voiceSeq='),source.indexOf('function updateAzure'))+
  source.slice(source.indexOf('function stopVoice()'),source.indexOf('function stopVoice()')+source.slice(source.indexOf('function stopVoice()')).indexOf('\n'))+
  ';azureReady=true;'+source.slice(source.indexOf('function stripLineReferences('),source.indexOf('let greeted=')),context);
 context.speakText('First');context.stopVoice();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(requests[0].controller.signal.aborted,true);
 assert.deepEqual(heard,[]);
 context.speakText('Second');
 await new Promise(resolve=>setImmediate(resolve));
 privateMode=true;
 context.speakText('Private');
 assert.equal(requests.length,2);
 assert.equal(requests[1].locale,'en-IN');
 assert.deepEqual(heard,['Second','Private']);
});

test('partial recognition previews, then merges final fragments exactly once',()=>{
 const {el,hear,tick,sent}=session();
 const mic=hear('Hey Friday');
 assert.equal(mic.interimResults,true);
 assert.equal(mic.maxAlternatives,4);
 const results=mic.results;
 results.push(Object.assign([{transcript:'what is'}],{isFinal:false}));
 mic.onresult({resultIndex:1,results});
 assert.match(el('callStatus').textContent,/what is/);
 assert.deepEqual(sent,[]);
 results[1].isFinal=true;
 mic.onresult({resultIndex:1,results});
 results.push(Object.assign([{transcript:'the time'}],{isFinal:true}));
 mic.onresult({resultIndex:1,results});
 assert.deepEqual(sent,[]);
 tick();
 assert.deepEqual(sent,['what is the time']);
});
test('mic language takes effect immediately and uncertain text waits for review',()=>{
 const {el,context,tick,sent}=session(),old=tick();
 context.recoLang=()=>'ta-IN';
 el('micLang').onchange({target:{value:'ta'}});
 const mic=tick();
 assert.equal(old.onresult,null);
 assert.equal(mic.lang,'ta-IN');
 mic.onresult({resultIndex:0,results:[Object.assign([{transcript:'Friday send this',confidence:.3}],{isFinal:true})]});
 tick();
 assert.deepEqual(sent,[]);
 assert.equal(context.box.value,'send this');
});
test('use a close wake alternative but ignore unrelated alternatives',()=>{
 const {tick,sent}=session(),mic=tick(),results=[];
 for(const first of ['meeting on Friday','hey fried egg']){
  results.push(Object.assign([{transcript:first},{transcript:'Hey Friday show tasks'}],{isFinal:true}));
  mic.onresult({resultIndex:results.length-1,results});
  if(results.length===1)assert.deepEqual(sent,[]);
 }
 tick();assert.deepEqual(sent,['show tasks']);
});
