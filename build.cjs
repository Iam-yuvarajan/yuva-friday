const fs=require('node:fs');
for(const file of ['pdf.min.mjs','pdf.worker.min.mjs'])fs.copyFileSync('node_modules/pdfjs-dist/build/'+file,'public/'+file);
fs.mkdirSync('public/runtime',{recursive:true});
for(const file of ['transformers.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm'])
 fs.copyFileSync('node_modules/@huggingface/transformers/dist/'+file,'public/runtime/'+file);

fs.copyFileSync('node_modules/marked/lib/marked.umd.js','public/runtime/marked.umd.js');
fs.copyFileSync('node_modules/dompurify/dist/purify.min.js','public/runtime/purify.min.js');
