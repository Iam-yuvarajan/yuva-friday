const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('wake handoff preserves commands and detaches stale restart callbacks',()=>{
 const nodes=new Map(),el=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',style:{},setAttribute(){},requestSubmit(){this.submitted=true}});return nodes.get(id)};
 const instances=[];class Speech{constructor(){instances.push(this)}start(){}abort(){this.onend?.()}}
 const context={el,window:{SpeechRecognition:Speech},setTimeout:()=>1,clearTimeout(){},listening:false,busy:false,googleAudios:[],stopVoice(){},box:{value:''},startListening(){}};
 vm.createContext(context);
 vm.runInContext(fs.readFileSync('public/app.js','utf8').split('let wakeOn=false')[1].replace(/^/,'let wakeOn=false'),context);
 el('wakeBtn').onclick();const recognizer=instances[0];
 assert.ok(recognizer);
 const results=[[{transcript:'Hey Friday what is the time'}]];results[0].isFinal=true;
 recognizer.onresult({resultIndex:0,results});
 assert.equal(context.box.value,'what is the time');
 assert.equal(el('compose').submitted,true);
 assert.equal(recognizer.onend,null);
});
test('voice skips emphasis and source markers and resumes after empty replies',()=>{
 const source=fs.readFileSync('public/app.js','utf8');
 const heard=[],speechSynthesis={cancel(){},speak(u){heard.push(u.text)}};
 const context={window:{speechSynthesis},speechSynthesis,voiceSeq:0,googleAudios:[],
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
