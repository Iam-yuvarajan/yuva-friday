const test=require('node:test'),assert=require('node:assert/strict');
const app=require('./dev.cjs');
const personalSync=require('./public/sync.js');
const fetchLocal=global.fetch;
let url,cookie;
test.before(async()=>{await new Promise(r=>app.listen(0,'127.0.0.1',r));url='http://127.0.0.1:'+app.address().port;delete process.env.GEMINI_API_KEY});
test.after(()=>app.close());
const post=(body,token='',ip='127.0.0.1')=>fetchLocal(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json',cookie:token,'x-real-ip':ip},body:JSON.stringify(body)});
// Keep weather regression cases in a separate test client's rate limit bucket.
const postWeather=body=>post(body,cookie,'192.0.2.1');
const xmlEscape=value=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const rssItem=(title,source,url,pubDate=new Date(Date.now()-60*60*1000).toUTCString())=>'<item><title>'+xmlEscape(title)+'</title><link>https://www.bing.com/news/search?url='+encodeURIComponent(url)+'</link><News:Source>'+xmlEscape(source)+'</News:Source><pubDate>'+pubDate+'</pubDate></item>';
const rssFeed=(...items)=>'<rss><channel>'+items.join('')+'</channel></rss>';
const feedResponse=xml=>new Response(xml,{headers:{'Content-Type':'application/rss+xml'}});
test('personal sync merges device additions and preserves local migration data',()=>{
 const local=personalSync.reconcile([],{tasks:['local task'],notes:['local note'],alarms:[],activity:[]},'device-a',100);
 const remote=personalSync.reconcile([],{tasks:['remote task'],notes:[],alarms:[],activity:[]},'device-b',200);
 const merged=personalSync.merge(local,remote);
 assert.deepEqual(personalSync.toStore(merged).tasks,['local task','remote task']);
 assert.deepEqual(personalSync.toStore(merged).notes,['local note']);
});
test('personal sync tombstones beat stale copies and allow later re-addition',()=>{
 const initial=personalSync.reconcile([],{tasks:['review release'],notes:[],alarms:[],activity:[]},'device-a',100);
 const stale=initial[0];
 const deleted=personalSync.reconcile(initial,{tasks:[],notes:[],alarms:[],activity:[]},'device-a',200)[0];
 assert.equal(personalSync.toStore(personalSync.merge([deleted],[stale])).tasks.length,0);
 const restored=personalSync.reconcile([deleted],{tasks:['review release'],notes:[],alarms:[],activity:[]},'device-b',200)[0];
 assert.equal(restored.deleted,false);
 assert.ok(restored.updatedAt>deleted.updatedAt);
 assert.deepEqual(personalSync.toStore(personalSync.merge([deleted],[restored])).tasks,['review release']);
});
test('browser loads the sync helper before the app script',async()=>{
 const page=await fetchLocal(url);
 assert.match(await page.text(),/sync\.js"><\/script><script src="\/app\.js"/);
 const script=await fetchLocal(url+'/sync.js');
 assert.equal(script.status,200);
 assert.match(await script.text(),/FridaySync/);
});
test('frontend keeps sign-in while local tools work without a key',async()=>{const r=await fetchLocal(url);assert.equal(r.status,200);assert.match(await r.text(),/Sign in to Friday/);assert.equal((await post({question:'test'})).status,503)});
test('server files are private',async()=>assert.equal((await fetchLocal(url+'/api/chat.js')).status,404));
test('guest cannot spend quota',async()=>{process.env.GEMINI_API_KEY='fixture';process.env.CREATOR_PASSWORD='testpassword';assert.equal((await post({question:'hello'})).status,401)});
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
test('personal cloud sync requires creator auth and rejects private or malformed data',async()=>{
 assert.equal((await post({action:'personal-sync-status'})).status,401);
 const status=await post({action:'personal-sync-status'},cookie);
 assert.equal(status.status,200);
 assert.equal(typeof (await status.json()).enabled,'boolean');
 assert.equal((await post({action:'personal-sync',privateMode:true,records:[]},cookie)).status,409);
 assert.equal((await post({action:'personal-sync',records:[{id:'bad'}]},cookie)).status,400);
});
test('private mode omits notes and history',async()=>{
 let sent;global.fetch=async(u,opts)=>{sent=opts.body;return Response.json({choices:[{message:{content:'answer'}}]})};
 const r=await post({question:'hello',privateMode:true,notes:'secret',personalContext:{savedNotes:['secret memory'],pendingTasks:['secret task']},turns:[{role:'user',content:'secret'}]},cookie);
 assert.equal((await r.json()).reply,'answer');assert.ok(!sent.includes('secret'));
});
test('Gemini is the primary chat provider',async()=>{
 let call;global.fetch=async(u,opts)=>{call={url:String(u),headers:opts.headers,body:JSON.parse(opts.body)};return Response.json({choices:[{message:{content:'answer'}}]})};
 const r=await post({question:'hello'},cookie);
 assert.equal((await r.json()).reply,'answer');
 assert.equal(call.url,'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
 assert.equal(call.headers.Authorization,'Bearer fixture');
 assert.equal(call.body.model,'gemini-helium');
});
test('Gemini grounded Web search returns source links',async()=>{
 let call;global.fetch=async(u,opts)=>{
  call={url:String(u),headers:opts.headers,body:JSON.parse(opts.body)};
  return Response.json({interaction:{steps:[{type:'model_output',content:[{type:'text',text:'Current answer.',annotations:[{type:'url_citation',url:'https://example.com/story',title:'Example'}]}]}]}});
 };
 const r=await post({question:'Check this on the web',web:true},cookie);
 assert.match((await r.json()).reply,/Sources:\n- \[example\.com\]\(https:\/\/example\.com\/story\)/);
 assert.equal(call.url,'https://generativelanguage.googleapis.com/v1beta/interactions');
 assert.equal(call.headers['x-goog-api-key'],'fixture');
 assert.deepEqual(call.body.tools,[{type:'google_search'}]);
});
test('creator live-news questions automatically use web search without personal context',async()=>{
 const sent=[];
  global.fetch=async(u,opts)=>{
   if(String(u).includes('bing.com/news/search'))return feedResponse(rssFeed(rssItem('Verified current headline','The Hindu','https://www.thehindu.com/news/current-headline')));
   sent.push(JSON.parse(opts.body));
   return String(u).endsWith('/interactions')?Response.json({interaction:{steps:[{type:'model_output',content:[{type:'text',text:'answer'}]}]}}):Response.json({choices:[{message:{content:'answer'}}]});
  };
 for(const question of ['Who won Bigg Boss Tamil 10?','இன்றைய செய்திகள் என்ன?']){
  const r=await post({question,notes:'private note',turns:[{role:'user',content:'private history'}]},cookie);
  assert.equal((await r.json()).reply,'answer');
 }
  assert.equal(sent[0].model,'gemini-helium');
  assert.deepEqual(sent[0].tools,[{type:'google_search'}]);
  assert.equal(sent[1].model,'gemini-helium');
  assert.equal(sent[1].tools[0].function.name,'search_news');
  assert.equal(sent[1].tool_choice,'none');
  assert.ok(sent[1].messages.some(message=>message.role==='tool'&&message.name==='search_news'));
  assert.ok(!JSON.stringify(sent[1].messages).includes('private'));
});
test('today-focused personal task questions do not trigger a news lookup',async()=>{
  let provider,newsCalls=0;
  global.fetch=async(u,opts)=>{
   if(String(u).includes('bing.com/news/search')){newsCalls++;return feedResponse(rssFeed());}
   provider=JSON.parse(opts.body);
   return Response.json({choices:[{message:{content:'tasks'}}]});
  };
  await post({question:'What are my pending tasks today?',personalContext:{pendingTasks:['Finish the release']}},cookie);
  assert.equal(newsCalls,0);
  assert.deepEqual(provider.tools.map(tool=>tool.function.name),['get_personal_context']);
  assert.match(JSON.stringify(provider.messages),/Finish the release/);
});
test('news tool drops stale, duplicate, and untrusted stories',async()=>{
 let provider;
 const stale=new Date(Date.now()-49*60*60*1000).toUTCString();
 const future=new Date(Date.now()+60*60*1000).toUTCString();
 global.fetch=async(u,opts)=>{
  if(String(u).includes('bing.com/news/search'))return feedResponse(rssFeed(
   rssItem('Verified current headline','The Hindu','https://www.thehindu.com/news/current',new Date().toUTCString()),
   rssItem('Verified current headline','The Hindu','https://www.thehindu.com/news/duplicate',new Date(Date.now()-20*60*1000).toUTCString()),
   rssItem('Old headline','The Hindu','https://www.thehindu.com/news/old',stale),
   rssItem('Future headline','The Hindu','https://www.thehindu.com/news/future',future),
   rssItem('Untrusted headline','Unknown Blog','https://example.com/news/current',new Date(Date.now()-10*60*1000).toUTCString())
  ));
  provider=JSON.parse(opts.body);
  return Response.json({choices:[{message:{content:'answer'}}]});
 };
 await post({question:"What are today's headlines?"},cookie);
 const results=provider.messages.filter(message=>message.role==='tool'&&message.name==='search_news');
 const data=JSON.parse(results[0].content);
 assert.equal(data.articles.length,1);
 assert.equal(data.articles[0].title,'Verified current headline');
 assert.equal(data.articles[0].headlineType,'today');
 assert.equal(data.articles[0].url,'https://www.thehindu.com/news/current');
 assert.equal(data.articles[0].trendSignal,false);
});
test('news tool falls back to Google News RSS when Bing is unavailable',async()=>{
 let provider,googleRequested=false;
 global.fetch=async(u,opts)=>{
  if(String(u).includes('bing.com/news/search'))return new Response('',{status:503});
  if(String(u).includes('news.google.com/rss/search')){
   googleRequested=true;
   const item='<item><title>Google fallback headline</title><link>https://news.google.com/rss/articles/example</link><source url="https://www.thehindu.com">The Hindu</source><pubDate>'+new Date(Date.now()-60*60*1000).toUTCString()+'</pubDate></item>';
   return feedResponse(rssFeed(item));
  }
  provider=JSON.parse(opts.body);
  return Response.json({choices:[{message:{content:'answer'}}]});
 };
 await post({question:"Today's headlines"},cookie);
 const data=JSON.parse(provider.messages.find(message=>message.role==='tool'&&message.name==='search_news').content);
 assert.equal(googleRequested,true);
 assert.equal(data.ok,true);
 assert.equal(data.articles[0].source,'The Hindu');
 assert.match(data.articles[0].url,/news\.google\.com\/rss\/articles/);
});
test('private live-news questions do not trigger automatic web search',async()=>{
 let sent,newsCalls=0;global.fetch=async(u,opts)=>{if(String(u).includes('bing.com/news/search'))newsCalls++;sent=JSON.parse(opts.body);return Response.json({choices:[{message:{content:'answer'}}]})};
 await post({question:"What are today's headlines?",privateMode:true},cookie);
 assert.equal(newsCalls,0);
 assert.equal(sent.tools,undefined);
});
test('weather questions fetch live Hosur conditions without enabling Web',async()=>{
 const calls=[];
 global.fetch=async(u,opts)=>{
  if(String(u).startsWith('https://api.open-meteo.com/')){
   calls.push({type:'weather',params:new URL(u).searchParams});
   return Response.json({current:{time:'2026-12-22T09:00',temperature_2m:24,apparent_temperature:25,relative_humidity_2m:60,precipitation:0,weather_code:2,wind_speed_10m:7},daily:{time:['2026-12-22','2026-12-23'],weather_code:[2,61],temperature_2m_min:[20,21],temperature_2m_max:[30,29],precipitation_probability_max:[20,70]}});
  }
  const body=JSON.parse(opts.body);calls.push({type:'provider',body});
  return Response.json({choices:[{message:{content:'answer'}}]});
 };
 const r=await post({question:'Will it rain today?'},cookie);
 assert.equal((await r.json()).reply,'answer');
 assert.equal(calls.length,2);
 assert.equal(calls[0].params.get('latitude'),'12.7353');
 assert.equal(calls[0].params.get('longitude'),'77.829');
 assert.equal(calls[1].body.tools[0].function.name,'get_weather');
 const messages=JSON.stringify(calls[1].body.messages);
 assert.match(messages,/Open-Meteo for Hosur/);
 assert.match(messages,/Rain probability today: 20%/);
});
test('Sri Lanka temperature survives a provider 400 in streaming chat',async()=>{
 let params,provider;
 global.fetch=async(u,o)=>{
  if(String(u).startsWith('https://api.open-meteo.com/')){
   params=new URL(u).searchParams;
   return Response.json({current:{time:'2026-12-22T09:00',temperature_2m:29,apparent_temperature:32,relative_humidity_2m:70,precipitation:0,weather_code:2,wind_speed_10m:7},daily:{time:['2026-12-22'],weather_code:[2],temperature_2m_min:[25],temperature_2m_max:[31],precipitation_probability_max:[20]}});
  }
  provider=JSON.parse(o.body);
  return new Response('bad request',{status:400});
 };
 const response=await postWeather({question:'What is the temperature of Sri Lanka',stream:true});
 assert.equal(response.status,200);
 assert.equal(params.get('latitude'),'6.9271');
 assert.equal(params.get('longitude'),'79.8612');
 assert.equal(params.get('timezone'),'auto');
 assert.equal(provider.stream,true);
 assert.match((await response.json()).reply,/Colombo, Sri Lanka.*29°C/);
});
test('named cities override device coordinates and unknown places never use Hosur',async()=>{
 const urls=[];
 global.fetch=async u=>{
  const url=new URL(u);
  urls.push(url);
  if(url.hostname==='geocoding-api.open-meteo.com')return Response.json(url.searchParams.get('name')==='Kandy'?{results:[{name:'Kandy',country:'Sri Lanka',latitude:7.29,longitude:80.63}]}:{});
  if(url.hostname==='api.open-meteo.com')return Response.json({current:{time:'09:00',temperature_2m:22},daily:{time:['2026-12-22']}});
  return new Response('',{status:400});
 };
 const response=await postWeather({question:'Weather in Kandy today?',coordinates:{latitude:13,longitude:80}});
 assert.match((await response.json()).reply,/Kandy, Sri Lanka.*22°C/);
 assert.equal(urls[1].searchParams.get('latitude'),'7.29');
 urls.length=0;
 const unknown=await postWeather({question:'Weather in Nowheresville?'});
 assert.match((await unknown.json()).reply,/specify a city/);
 assert.equal(urls.length,1);
});
test('weather tool retries once and gives the verified result to the model',async()=>{
 let weatherCalls=0,provider;
 global.fetch=async(u,opts)=>{
  if(String(u).startsWith('https://api.open-meteo.com/')){
   weatherCalls++;
   if(weatherCalls===1)return new Response('',{status:503});
   return Response.json({current:{time:'2026-12-22T09:00',temperature_2m:24,apparent_temperature:25,relative_humidity_2m:60,precipitation:0,weather_code:2,wind_speed_10m:7},daily:{time:['2026-12-22'],weather_code:[2],temperature_2m_min:[20],temperature_2m_max:[30],precipitation_probability_max:[20]}});
  }
  provider=JSON.parse(opts.body);
  return Response.json({choices:[{message:{content:'answer'}}]});
 };
 const response=await post({question:'Weather today?'},cookie);
 assert.equal((await response.json()).reply,'answer');
 assert.equal(weatherCalls,2);
 assert.match(JSON.stringify(provider.messages),/Live weather from Open-Meteo/);
});
test('daily brief combines weather, news search, and supplied personal data',async()=>{
 let provider;
 global.fetch=async(u,opts)=>{
  if(String(u).startsWith('https://api.open-meteo.com/'))return Response.json({current:{time:'2026-12-22T09:00',temperature_2m:24,apparent_temperature:25,relative_humidity_2m:60,precipitation:0,weather_code:2,wind_speed_10m:7},daily:{time:['2026-12-22'],weather_code:[2],temperature_2m_min:[20],temperature_2m_max:[30],precipitation_probability_max:[20]}});
  if(String(u).includes('bing.com/news/search'))return feedResponse(rssFeed(rssItem('India news headline','The Indian Express','https://indianexpress.com/article/news/example')));
  provider=JSON.parse(opts.body);
  return Response.json({choices:[{message:{content:'briefing'}}]});
 };
 const r=await post({question:'Good morning Friday',personalContext:{savedNotes:['Goal: launch the site'],pendingTasks:['Finish the project'],recentActivity:[{at:'2026-12-21T12:00:00.000Z',question:'Project status',answer:'API integration is complete'}]}},cookie);
 assert.equal((await r.json()).reply,'briefing');
 assert.equal(provider.model,'gemini-helium');
 assert.deepEqual(provider.tools.map(tool=>tool.function.name),['get_weather','search_news','get_personal_context']);
 assert.equal(provider.tool_choice,'none');
 const messages=JSON.stringify(provider.messages);
 assert.match(messages,/Open-Meteo for Hosur/);
 assert.match(messages,/India news headline/);
 assert.match(messages,/Goal: launch the site/);
 assert.match(messages,/Finish the project/);
 assert.match(messages,/API integration is complete/);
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
 assert.match(JSON.stringify(provider.messages),/browser-permitted current location/);
});
test('device information is included only as approximate browser-reported data',async()=>{
 let sent;global.fetch=async(u,opts)=>{sent=JSON.parse(opts.body);return Response.json({choices:[{message:{content:'answer'}}]})};
 await post({question:'How much RAM does my PC have?',deviceInfo:{platform:'Win32',logicalProcessors:12,memoryGiB:8.5}},cookie);
 assert.match(JSON.stringify(sent.messages),/platform Win32/);
 assert.match(JSON.stringify(sent.messages),/memory 8.5 GiB \(browser estimate\)/);
 assert.match(sent.messages[0].content,/never guess a specific CPU model/);
});
test('image analysis uses the configured Gemini multimodal model',async()=>{
 let sent;global.fetch=async(u,opts)=>{sent=JSON.parse(opts.body);return Response.json({choices:[{message:{content:'image summary'}}]})};
 const r=await post({question:'What is in this image?',image:'data:image/png;base64,AA=='},cookie);
 assert.equal((await r.json()).reply,'image summary');
 assert.equal(sent.model,'gemini-helium');
 assert.equal(sent.messages.at(-1).content[1].image_url.url,'data:image/png;base64,AA==');
});
test('Vercel guest chat uses only free text model',async()=>{
 process.env.ENABLE_GATEWAY='true';let sent;
 global.fetch=async(u,opts)=>{sent=JSON.parse(opts.body);return Response.json({choices:[{message:{content:'72'}}]})};
 const r=await fetchLocal(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json','x-vercel-oidc-token':'fixture'},body:JSON.stringify({question:'27+45'})});
 assert.equal((await r.json()).reply,'72');assert.equal(sent.model,'nvidia/nemotron-3.5-lightning-free');
});
test('configured OpenAI-compatible fallback handles Gemini rate limits',async()=>{
 const names=['LLM_FALLBACK_BASE_URL','LLM_FALLBACK_API_KEY','LLM_FALLBACK_MODEL'];
 const previous=names.map(name=>process.env[name]);
 names.forEach((name,index)=>process.env[name]=['https://fallback.example/v1','fallback-secret','free/test-model'][index]);
 const calls=[];
 global.fetch=async(u,opts)=>{
  calls.push({url:String(u),body:JSON.parse(opts.body),authorization:opts.headers.Authorization});
  return calls.length===1?new Response('{}',{status:429}):Response.json({choices:[{message:{content:'fallback answer'}}]});
 };
 try{
  const r=await post({question:'hello'},cookie);
  assert.equal((await r.json()).reply,'fallback answer');
  assert.equal(calls.length,2);
  assert.equal(calls[0].url,'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
  assert.equal(calls[1].url,'https://fallback.example/v1/chat/completions');
  assert.equal(calls[1].body.model,'free/test-model');
  assert.equal(calls[1].authorization,'Bearer fallback-secret');
 }finally{
  names.forEach((name,index)=>previous[index]===undefined?delete process.env[name]:process.env[name]=previous[index]);
 }
});
test('Groq key provides automatic text fallback when Gemini is rate limited',async()=>{
 const names=['LLM_FALLBACK_BASE_URL','LLM_FALLBACK_API_KEY','LLM_FALLBACK_MODEL'];
 const previous=names.map(name=>process.env[name]),previousGroq=process.env.GROQ_API_KEY;
 names.forEach(name=>delete process.env[name]);
 process.env.GROQ_API_KEY='groq-fixture';
 const calls=[];
 global.fetch=async(u,opts)=>{
  calls.push({url:String(u),body:JSON.parse(opts.body),authorization:opts.headers.Authorization});
  return calls.length===1?new Response('{}',{status:429}):Response.json({choices:[{message:{content:'Groq fallback answer'}}]});
 };
 try{
  const r=await post({question:'hello'},cookie);
  assert.equal((await r.json()).reply,'Groq fallback answer');
  assert.equal(calls.length,2);
  assert.equal(calls[0].url,'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
  assert.equal(calls[1].url,'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(calls[1].body.model,'openai/gpt-oss-120b');
  assert.equal(calls[1].authorization,'Bearer groq-fixture');
 }finally{
  names.forEach((name,index)=>previous[index]===undefined?delete process.env[name]:process.env[name]=previous[index]);
  if(previousGroq===undefined)delete process.env.GROQ_API_KEY;
  else process.env.GROQ_API_KEY=previousGroq;
 }
});
test('Groq fallback switches to a multimodal model for images',async()=>{
 const names=['LLM_FALLBACK_BASE_URL','LLM_FALLBACK_API_KEY','LLM_FALLBACK_MODEL'];
 const previous=names.map(name=>process.env[name]),previousGroq=process.env.GROQ_API_KEY;
 names.forEach(name=>delete process.env[name]);
 process.env.GROQ_API_KEY='groq-fixture';
 const calls=[];
 global.fetch=async(u,opts)=>{
  calls.push({url:String(u),body:JSON.parse(opts.body)});
  return calls.length===1?new Response('{}',{status:429}):Response.json({choices:[{message:{content:'image fallback answer'}}]});
 };
 try{
  const r=await fetchLocal(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json',cookie,'x-real-ip':'groq-image-fallback-test'},body:JSON.stringify({question:'Describe this',image:'data:image/png;base64,AA=='})});
  assert.equal((await r.json()).reply,'image fallback answer');
  assert.equal(calls[1].body.model,'qwen/qwen3.8-27b');
 }finally{
  names.forEach((name,index)=>previous[index]===undefined?delete process.env[name]:process.env[name]=previous[index]);
  if(previousGroq===undefined)delete process.env.GROQ_API_KEY;
  else process.env.GROQ_API_KEY=previousGroq;
 }
});

test('voice streaming recovers from a lost primary connection',async()=>{
 const previous=process.env.GROQ_API_KEY,original=global.fetch;
 process.env.GROQ_API_KEY='mock';
 let calls=0;
 global.fetch=async(u,opts)=>{
  if(++calls===1)throw new TypeError('connection reset');
  const body=JSON.parse(opts.body);
  assert.equal(body.stream,true);
  assert.match(body.messages[0].content,/live voice call/);
  return new Response('data: {"choices":[{"delta":{"content":"Recovered"}}]}\n\ndata: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}});
 };
 try{
  const r=await post({question:'hello',voiceCall:true,stream:true},cookie,'192.0.2.55');
  assert.match(await r.text(),/Recovered/);
  assert.equal(calls,2);
 }finally{
  global.fetch=original;
  if(previous===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=previous;
 }
});

test('stream retries before text only and stops on DONE',async()=>{
 const original=global.fetch;
 let calls=0;
 global.fetch=async()=>{
  calls++;
  const data=calls===1?': heartbeat':'data: {"choices":[{"delta":{"content":"hello"}}]}\n\ndata: [DONE]\n\ndata: invalid';
  return new Response(data,{headers:{'Content-Type':'text/event-stream'}});
 };
 try{
  const response=await post({question:'hi',stream:true},cookie,'192.0.2.56');
  assert.equal(await response.text(),'data: {"t":"hello"}\n\ndata: [DONE]\n\n');
  assert.equal(calls,2);
 }finally{global.fetch=original}
});

test('PC power questions give local instructions without a provider call',async()=>{
 const original=global.fetch;
 let count=0;
 global.fetch=async()=>{count++;return new Response('',{status:400})};
 try{
  for(const [question,action] of [['Can you turn off my PC','Shut down'],['Please restart my laptop','Restart']]){
   const r=await post({question,deviceInfo:{platform:'Win32'},stream:true},cookie,'192.0.2.57');
   assert.equal(r.status,200);
   assert.ok((await r.json()).reply.includes('Start > Power > '+action));
  }
  assert.equal(count,0);
 }finally{global.fetch=original}
});
test('rejected device tool transcript retries as plain text',async()=>{
 const original=global.fetch,calls=[];
 global.fetch=async(u,o)=>{
  calls.push(JSON.parse(o.body));
  return calls.length===1?new Response('',{status:400}):Response.json({choices:[{message:{content:'8 GiB estimate'}}]});
 };
 try{
  const r=await post({question:'How much RAM does my PC have?',deviceInfo:{memoryGiB:8},stream:true},cookie,'192.0.2.58');
  assert.equal((await r.json()).reply,'8 GiB estimate');
  assert.equal(calls.length,2);
  assert.ok(calls[0].tools);
  assert.equal(calls[1].tools,undefined);
  assert.match(calls[1].messages.at(-1).content,/8 GiB/);
  assert.match(calls[1].messages[0].content,/Omit honorifics/);
 }finally{global.fetch=original}
});

test('Azure speech is creator-only, escapes XML and handles unavailable service',async()=>{
 const original=global.fetch,prior=[process.env.AZURE_SPEECH_KEY,process.env.AZURE_SPEECH_REGION];
 const speech={action:'speech',locale:'en-IN',text:'A & B <break/>'};
 const call=(body,auth=cookie)=>post(body,auth,'192.0.2.60');
 const calls=[];
 global.fetch=async(url,config)=>{
  calls.push({url,...config});
  return new Response('mock bytes',{headers:{'Content-Type':'audio/mpeg'}});
 };
 try{
  delete process.env.AZURE_SPEECH_KEY;
  assert.equal((await call(speech)).status,503);
  process.env.AZURE_SPEECH_KEY='placeholder';
  process.env.AZURE_SPEECH_REGION='invalid.example.com';
  assert.equal((await call(speech)).status,503);
  process.env.AZURE_SPEECH_REGION='centralindia';
  assert.equal((await call(speech,'')).status,401);
  assert.equal((await call({...speech,privateMode:true})).status,403);
  assert.equal((await call({...speech,text:'x'.repeat(1501)})).status,400);
  assert.equal((await call({...speech,locale:'other'})).status,400);
  assert.equal(calls.length,0);
  assert.equal((await (await call({action:'status'})).json()).azureSpeech,true);
  const response=await call(speech);
  assert.equal(response.headers.get('content-type'),'audio/mpeg');
  assert.equal(await response.text(),'mock bytes');
  assert.equal(calls[0].url,'https://centralindia.tts.speech.microsoft.com/cognitiveservices/v1');
  assert.match(calls[0].body,/en-IN-NeerjaNeural/);
  assert.ok(calls[0].body.includes('A &amp; B &lt;break/&gt;'));
  await call({...speech,locale:'ta-IN'});
  assert.match(calls[1].body,/ta-IN-PallaviNeural/);
  global.fetch=async()=>new Response('provider details',{status:429});
  assert.equal((await call(speech)).status,503);
 }finally{
  global.fetch=original;
  ['AZURE_SPEECH_KEY','AZURE_SPEECH_REGION'].forEach((name,i)=>prior[i]===undefined?delete process.env[name]:process.env[name]=prior[i]);
 }
});

test('short calls keep a small context and recover when the regular Groq model is limited',async()=>{
 const original=global.fetch;
 const names=['LLM_FALLBACK_BASE_URL','LLM_FALLBACK_API_KEY','LLM_FALLBACK_MODEL','GROQ_API_KEY'];
 const prior=names.map(k=>process.env[k]);
 names.forEach(k=>delete process.env[k]);process.env.GROQ_API_KEY='fixture';
 const calls=[];
 global.fetch=async(u,o)=>{
  const body=JSON.parse(o.body);calls.push(body);
  if(calls.length===3)return Response.json({choices:[{message:{content:'recovered'}}]});
  return new Response('{}',{status:429,headers:{'Retry-After':'37'}});
 };
 try{
  const question={question:'How do birds fly?',voiceCall:true,turns:Array.from({length:8},(_,i)=>({role:i%2?'assistant':'user',content:'x'.repeat(1200)}))};
  const r=await post(question,cookie,'192.0.2.62');
  assert.equal((await r.json()).reply,'recovered');
  assert.equal(calls[2].model,'openai/gpt-oss-20b');
  assert.equal(calls[2].messages.length,6);
  assert.equal(calls[2].messages[1].content.length,400);
  assert.equal(calls[2].max_tokens,320);
  const limited=await post(question,cookie,'192.0.2.62');
  assert.equal(limited.status,429);
  assert.equal(limited.headers.get('retry-after'),'37');
  assert.match((await limited.json()).reply,/37 seconds/);
  assert.equal(calls.length,6);
 }finally{
  global.fetch=original;
  names.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]);
 }
});
