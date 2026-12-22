const test=require('node:test'),assert=require('node:assert/strict');
const app=require('./dev.cjs');
const fetchLocal=global.fetch;
let url,cookie;
test.before(async()=>{await new Promise(r=>app.listen(0,'127.0.0.1',r));url='http://127.0.0.1:'+app.address().port;delete process.env.GROQ_API_KEY});
test.after(()=>app.close());
const post=(body,token='')=>fetchLocal(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json',cookie:token},body:JSON.stringify(body)});
test('frontend keeps sign-in while local tools work without a key',async()=>{const r=await fetchLocal(url);assert.equal(r.status,200);assert.match(await r.text(),/Sign in to Friday/);assert.equal((await post({question:'test'})).status,503)});
test('server files are private',async()=>assert.equal((await fetchLocal(url+'/api/chat.js')).status,404));
test('guest cannot spend quota',async()=>{process.env.GROQ_API_KEY='fixture';process.env.CREATOR_PASSWORD='testpassword';assert.equal((await post({question:'hello'})).status,401)});
test('role sign-in persists securely for 30 days',async()=>{
 const previousVercel=process.env.VERCEL;
 process.env.VERCEL='1';
 let r;
 try{r=await post({action:'login',password:'testpassword'})}
 finally{
  if(previousVercel===undefined)delete process.env.VERCEL;
  else process.env.VERCEL=previousVercel;
 }
 cookie=r.headers.get('set-cookie').split(';')[0];
 assert.equal((await r.json()).role,'creator');
 assert.match(r.headers.get('set-cookie'),/Max-Age=2592000/);
 assert.match(r.headers.get('set-cookie'),/HttpOnly/);
 assert.match(r.headers.get('set-cookie'),/SameSite=Strict/);
 assert.match(r.headers.get('set-cookie'),/; Secure/);
});
test('private mode omits notes and history',async()=>{
 let sent;global.fetch=async(u,opts)=>{sent=opts.body;return Response.json({choices:[{message:{content:'answer'}}]})};
 const r=await post({question:'hello',privateMode:true,notes:'secret',personalContext:{savedNotes:['secret memory'],pendingTasks:['secret task']},turns:[{role:'user',content:'secret'}]},cookie);
 assert.equal((await r.json()).reply,'answer');assert.ok(!sent.includes('secret'));
});
test('creator live-news questions automatically use web search without personal context',async()=>{
 const sent=[];global.fetch=async(u,opts)=>{sent.push(JSON.parse(opts.body));return Response.json({choices:[{message:{content:'answer'}}]})};
 for(const question of ['Who won Bigg Boss Tamil 10?','இன்றைய செய்திகள் என்ன?']){
  const r=await post({question,notes:'private note',turns:[{role:'user',content:'private history'}]},cookie);
  assert.equal((await r.json()).reply,'answer');
 }
 for(const body of sent){
 assert.equal(body.model,'openai/gpt-oss-20b');
 assert.deepEqual(body.tools,[{type:'browser_search'}]);
 assert.equal(body.tool_choice,'required');
  assert.ok(!JSON.stringify(body.messages).includes('private'));
 }
});
test('private live-news questions do not trigger automatic web search',async()=>{
 let sent;global.fetch=async(u,opts)=>{sent=JSON.parse(opts.body);return Response.json({choices:[{message:{content:'answer'}}]})};
 await post({question:'Who won Bigg Boss Tamil 10?',privateMode:true},cookie);
 assert.equal(sent.tools,undefined);
});
test('weather questions fetch live Hosur conditions without enabling Web',async()=>{
 const calls=[];
 global.fetch=async(u,opts)=>{
  if(String(u).startsWith('https://api.open-meteo.com/')){
   calls.push(new URL(u).searchParams);
   return Response.json({current:{time:'2026-12-22T09:00',temperature_2m:24,apparent_temperature:25,relative_humidity_2m:60,precipitation:0,weather_code:2,wind_speed_10m:7},daily:{time:['2026-12-22','2026-12-23'],weather_code:[2,61],temperature_2m_min:[20,21],temperature_2m_max:[30,29],precipitation_probability_max:[20,70]}});
  }
  const body=JSON.parse(opts.body);calls.push(body);
  return Response.json({choices:[{message:{content:'answer'}}]});
 };
 const r=await post({question:'Will it rain today?'},cookie);
 assert.equal((await r.json()).reply,'answer');
 assert.equal(calls.length,2);
 assert.equal(calls[0].get('latitude'),'12.7353');
 assert.equal(calls[0].get('longitude'),'77.829');
 assert.equal(calls[1].tools,undefined);
 assert.match(calls[1].messages.at(-1).content,/Open-Meteo for Hosur/);
 assert.match(calls[1].messages.at(-1).content,/Rain probability today: 20%/);
});
test('daily brief combines weather, news search, and supplied personal data',async()=>{
 let provider;
 global.fetch=async(u,opts)=>{
  if(String(u).startsWith('https://api.open-meteo.com/'))return Response.json({current:{time:'2026-12-22T09:00',temperature_2m:24,apparent_temperature:25,relative_humidity_2m:60,precipitation:0,weather_code:2,wind_speed_10m:7},daily:{time:['2026-12-22'],weather_code:[2],temperature_2m_min:[20],temperature_2m_max:[30],precipitation_probability_max:[20]}});
  provider=JSON.parse(opts.body);
  return Response.json({choices:[{message:{content:'briefing'}}]});
 };
 const r=await post({question:'Good morning Friday',personalContext:{savedNotes:['Goal: launch the site'],pendingTasks:['Finish the project'],recentActivity:[{at:'2026-12-21T12:00:00.000Z',question:'Project status',answer:'API integration is complete'}]}},cookie);
 assert.equal((await r.json()).reply,'briefing');
 assert.equal(provider.model,'openai/gpt-oss-20b');
 assert.deepEqual(provider.tools,[{type:'browser_search'}]);
 assert.equal(provider.tool_choice,'required');
 assert.match(provider.messages.at(-1).content,/Open-Meteo for Hosur/);
 assert.match(provider.messages.at(-1).content,/Goal: launch the site/);
 assert.match(provider.messages.at(-1).content,/Finish the project/);
 assert.match(provider.messages.at(-1).content,/API integration is complete/);
 assert.match(provider.messages[0].content,/never infer them/i);
});
test('permitted coordinates override the default weather location',async()=>{
 let params,provider;
 global.fetch=async(u,opts)=>{
  if(String(u).startsWith('https://api.open-meteo.com/')){
   params=new URL(u).searchParams;
   return Response.json({current:{time:'2026-12-22T09:00',temperature_2m:24,apparent_temperature:25,relative_humidity_2m:60,precipitation:0,weather_code:2,wind_speed_10m:7},daily:{time:['2026-12-22'],weather_code:[2],temperature_2m_min:[20],temperature_2m_max:[30],precipitation_probability_max:[20]}});
  }
  provider=JSON.parse(opts.body);
  return Response.json({choices:[{message:{content:'answer'}}]});
 };
 await post({question:'Weather here?',coordinates:{latitude:13.08,longitude:80.27}},cookie);
 assert.equal(params.get('latitude'),'13.08');
 assert.equal(params.get('longitude'),'80.27');
 assert.match(provider.messages.at(-1).content,/browser-permitted current location/);
});
test('device information is included only as approximate browser-reported data',async()=>{
 let sent;global.fetch=async(u,opts)=>{sent=JSON.parse(opts.body);return Response.json({choices:[{message:{content:'answer'}}]})};
 await post({question:'How much RAM does my PC have?',deviceInfo:{platform:'Win32',logicalProcessors:12,memoryGiB:8.5}},cookie);
 assert.match(sent.messages.at(-1).content,/platform Win32/);
 assert.match(sent.messages.at(-1).content,/memory 8.5 GiB \(browser estimate\)/);
 assert.match(sent.messages[0].content,/never guess a specific CPU model/);
});
test('image analysis uses a currently supported multimodal Groq model',async()=>{
 let sent;global.fetch=async(u,opts)=>{sent=JSON.parse(opts.body);return Response.json({choices:[{message:{content:'image summary'}}]})};
 const r=await post({question:'What is in this image?',image:'data:image/png;base64,AA=='},cookie);
 assert.equal((await r.json()).reply,'image summary');
 assert.equal(sent.model,'qwen/qwen3.8-27b');
 assert.equal(sent.messages.at(-1).content[1].image_url.url,'data:image/png;base64,AA==');
});
test('Vercel guest chat uses only free text model',async()=>{
 process.env.ENABLE_GATEWAY='true';let sent;
 global.fetch=async(u,opts)=>{sent=JSON.parse(opts.body);return Response.json({choices:[{message:{content:'72'}}]})};
 const r=await fetchLocal(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json','x-vercel-oidc-token':'fixture'},body:JSON.stringify({question:'27+45'})});
 assert.equal((await r.json()).reply,'72');assert.equal(sent.model,'nvidia/nemotron-3.5-lightning-free');
});
