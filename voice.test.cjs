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
