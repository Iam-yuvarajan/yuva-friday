const studio=(()=>{
 const el=id=>document.getElementById(id);
 const file=el('upload'), note=el('fileNote'), privacy=el('private'),web=el('web'),language=el('language');
 let attachment={}, revision=0;
 function resetFile(){
    revision++;
    file.value=''; attachment={}; note.hidden=true; note.textContent='';
    web.disabled=false;
 }
 file.onchange=async()=>{
    const f=file.files[0]; resetFile();
    if(!f)return;
    const version=revision;
    studio.busy=true;
    note.hidden=false; note.textContent='Reading…';
    try{
        if(f.size>8000000)throw Error('File limit is 8 MB');
        let result={};
        if(f.type.startsWith('image/')){
            if(f.size>2200000||!/^image\/(jpeg|webp|png)$/.test(f.type))throw Error('Use JPG, PNG or WebP under 2.2 MB');
            result.image=await new Promise((resolve,reject)=>{
                const reader=new FileReader();
                reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Image unreadable'));reader.readAsDataURL(f);
            });
        }else if(/\.pdf$/i.test(f.name)||/\.(txt|md|markdown|csv|tsv|json|html?|xml|log|ya?ml|js|ts|jsx|tsx|py|java|c|h|cpp|css|sql|sh|ini|rtf)$/i.test(f.name)||f.type.startsWith('text/')||f.type==='application/json'){
            let text='';
            if(/\.pdf$/i.test(f.name)){
                const pdf=await import('/pdf.min.mjs');
                pdf.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs';
                const doc=await pdf.getDocument({data:await f.arrayBuffer(),isEvalSupported:false}).promise;
                try{
                    for(let i=1;i<=doc.numPages && text.length<=24000;i++){
                        const page=await doc.getPage(i);
                        text+=(await page.getTextContent()).items.map(item=>item.str).join(' ')+'\n';
                    }
                }finally{await doc.destroy()}
            }else text=await f.text();
            if(!text.trim())throw Error('No readable text found. Scans need OCR.');
            result.documentText=text.slice(0,24000);
            if(text.length>24000)note.title='Only first 24,000 characters will be sent';
        }else if(/\.(docx|xlsx|pptx|doc|xls|ppt)$/i.test(f.name)){
            throw Error('Office files-ku PDF/text-a export panni attach pannunga. Direct read innum illa.');
        }else if(f.type.startsWith('audio/')||/\.(mp3|wav|m4a|mp4)$/i.test(f.name)){
            throw Error('Audio file direct transcribe aagadhu. Mic-la pesunga, illa text attach pannunga.');
        }else{
            throw Error('Indha file type read panna mudiyadhu. PDF, text, code, data or image attach pannunga.');
        }
        if(revision!==version)return;
        attachment=result;
        if(result.image){web.checked=false;web.disabled=true;}
        note.textContent=f.name+(result.documentText?.length===24000?' · first 24k characters':'')+' ×';
    }catch(e){note.textContent=e.message+' ×';}
    finally{studio.busy=false;}
 };
 note.onclick=resetFile;
 return {busy:false,resetFile,payload:()=>({...attachment,web:web.checked,privateMode:privacy.checked,language:language.value})}
})();
