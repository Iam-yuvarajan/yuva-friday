const test=require('node:test'),assert=require('node:assert/strict');
const app=require('./dev.cjs');
const fetchLocal=global.fetch;
let url,cookie;
test.before(async()=>{await new Promise(r=>app.listen(0,'127.0.0.1',r));url='http://127.0.0.1:'+app.address().port;delete process.env.GROQ_API_KEY});
test.after(()=>app.close());
const post=(body,token='')=>fetchLocal(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json',cookie:token},body:JSON.stringify(body)});
test('frontend works without a key',async()=>{assert.equal((await fetchLocal(url)).status,200);assert.equal((await post({question:'test'})).status,503)});
test('server files are private',async()=>assert.equal((await fetchLocal(url+'/api/chat.js')).status,404));
test('guest cannot spend quota',async()=>{process.env.GROQ_API_KEY='fixture';process.env.CREATOR_PASSWORD='testpassword';assert.equal((await post({question:'hello'})).status,401)});
test('role sign-in',async()=>{const r=await post({action:'login',password:'testpassword'});cookie=r.headers.get('set-cookie').split(';')[0];assert.equal((await r.json()).role,'creator')});
test('private mode omits notes and history',async()=>{
 let sent;global.fetch=async(u,opts)=>{sent=opts.body;return Response.json({choices:[{message:{content:'answer'}}]})};
 const r=await post({question:'hello',privateMode:true,notes:'secret',turns:[{role:'user',content:'secret'}]},cookie);
 assert.equal((await r.json()).reply,'answer');assert.ok(!sent.includes('secret'));
});
test('Vercel guest chat uses only free text model',async()=>{
 process.env.ENABLE_GATEWAY='true';let sent;
 global.fetch=async(u,opts)=>{sent=JSON.parse(opts.body);return Response.json({choices:[{message:{content:'72'}}]})};
 const r=await fetchLocal(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json','x-vercel-oidc-token':'fixture'},body:JSON.stringify({question:'27+45'})});
 assert.equal((await r.json()).reply,'72');assert.equal(sent.model,'nvidia/nemotron-3.5-lightning-free');
});
