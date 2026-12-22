const fs=require('node:fs'),http=require('node:http'),handler=require('./api/chat');
if(fs.existsSync('.env'))process.loadEnvFile();
const app=http.createServer(async(req,res)=>{
 res.status=n=>{res.statusCode=n;return res};
 res.json=x=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(x))};
 if(req.url==='/api/chat'){
  try{let data='';req.setEncoding('utf8');for await(const part of req){data+=part;if(data.length>3500000)return res.status(413).json({reply:'File too large'})}
  req.body=JSON.parse(data||'{}');return await handler(req,res)}catch{return res.status(400).json({reply:'Invalid request'})}
 }
 const file=req.url==='/'?'index.html':req.url.slice(1);
 if(!/^(runtime\/)?[a-zA-Z0-9.-]+\.(js|mjs|css|html|wasm)$/.test(file)||!fs.existsSync('public/'+file))return res.status(404).end();
 res.setHeader('Content-Type',file.endsWith('wasm')?'application/wasm':file.endsWith('css')?'text/css':file.endsWith('html')?'text/html':'text/javascript');
 fs.createReadStream('public/'+file).pipe(res);
});
if(require.main===module)app.listen(process.env.PORT||3000,process.env.HOST||'::1');
module.exports=app;
