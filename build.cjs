const fs=require('node:fs');
for(const file of ['pdf.min.mjs','pdf.worker.min.mjs'])fs.copyFileSync('node_modules/pdfjs-dist/build/'+file,'public/'+file);
fs.mkdirSync('public/runtime',{recursive:true});
for(const file of ['transformers.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm'])
 fs.copyFileSync('node_modules/@huggingface/transformers/dist/'+file,'public/runtime/'+file);
