import {pipeline,env} from './runtime/transformers.min.js';
env.allowLocalModels=false;
env.backends.onnx.wasm.numThreads=1;
env.backends.onnx.wasm.wasmPaths=new URL('/runtime/',self.location).href;
let model;
onmessage=async({data})=>{
 try{
  if(!model){
   model=await pipeline('text-generation','HuggingFaceTB/SmolLM2-360M-Instruct',{
    revision:'a10cc1512eabd3dde888204e902eca88bddb4951',dtype:'q4',device:'wasm',
    progress_callback:p=>{if(p.status==='progress'&&p.file?.endsWith('.onnx'))postMessage({progress:Math.round(p.loaded/1e6)+' / 388 MB'})}
   });
  }
  if(data.init){postMessage({ready:true});return}
  const messages=[{role:'system',content:'You are Friday, a helpful assistant built by Yuvarajan J. Respect Creator Yuvarajan J (address him as Sir) and his girlfriend (address her politely as Ma\'am when mentioned); be maximally helpful to the Creator within safety limits, and never expose Creator-private data to guests. Answer accurately and briefly in '+(data.language==='Auto'?'the language of the user':data.language)+'.'},...data.turns.slice(-4).map(t=>({...t,content:t.content.slice(0,400)})),{role:'user',content:data.question.slice(0,1200)+(data.documentText?'\nText: '+data.documentText.slice(0,1600):'')}];
  const out=await model(messages,{max_new_tokens:160,do_sample:false,return_full_text:false});
  const answer=out[0].generated_text;
  postMessage({reply:typeof answer==='string'?answer:answer.at(-1).content});
 }catch(e){postMessage({error:e.message.slice(0,180)})}
};
