(function(root,factory){
 const sync=factory();
 if(typeof module==='object'&&module.exports)module.exports=sync;
 else root.FridaySync=sync;
})(globalThis,function(){
 const collections=['tasks','notes','alarms','activity'];
 function createWriterId(){
  return globalThis.crypto?.randomUUID?.()||'browser-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
 }
 function recordId(collection,value,occurrence){
  const text=collection+'\0'+JSON.stringify(value)+'\0'+occurrence;
  let first=2166136261,second=0x9e3779b9;
  for(let i=0;i<text.length;i++){
   const code=text.charCodeAt(i);
   first=Math.imul(first^code,16777619)>>>0;
   second=Math.imul(second^code,2246822519)>>>0;
  }
  return collection+'-'+first.toString(16).padStart(8,'0')+second.toString(16).padStart(8,'0')+'-'+occurrence;
 }
 function reconcile(records,store,writerId,now=Date.now()){
  const next=records.map(record=>({...record})),byId=new Map(next.map(record=>[record.id,record])),currentIds=new Set();
  for(const collection of collections){
   const occurrences=new Map(),values=Array.isArray(store?.[collection])?store[collection]:[];
   for(const value of values){
    const fingerprint=JSON.stringify(value),occurrence=occurrences.get(fingerprint)||0;
    occurrences.set(fingerprint,occurrence+1);
    const id=recordId(collection,value,occurrence);
    currentIds.add(id);
    const existing=byId.get(id);
    if(existing&&!existing.deleted)continue;
    const record={id,collection,value,updatedAt:Math.max(now,Number(existing?.updatedAt||0)+1),deleted:false,writerId};
    if(existing)next[next.indexOf(existing)]=record;
    else next.push(record);
    byId.set(id,record);
   }
  }
  for(const record of next){
   if(!currentIds.has(record.id)&&!record.deleted){
    record.deleted=true;
    record.updatedAt=Math.max(now,Number(record.updatedAt||0)+1);
    record.writerId=writerId;
   }
  }
  return next;
 }
 function merge(left,right){
  const merged=new Map();
  for(const record of [...left,...right]){
   const previous=merged.get(record.id);
   if(!previous||Number(record.updatedAt)>Number(previous.updatedAt)||
      Number(record.updatedAt)===Number(previous.updatedAt)&&(
       record.deleted&&!previous.deleted||
       record.deleted===previous.deleted&&String(record.writerId)>String(previous.writerId)
      ))merged.set(record.id,{...record,updatedAt:Number(record.updatedAt)});
  }
  return [...merged.values()];
 }
 function toStore(records){
  const store={tasks:[],notes:[],alarms:[],activity:[]};
  const live=records.filter(record=>!record.deleted&&collections.includes(record.collection));
  live.sort((a,b)=>{
   if(a.collection==='activity'&&b.collection==='activity')return Number(a.value?.at)-Number(b.value?.at);
   if(a.collection!==b.collection)return collections.indexOf(a.collection)-collections.indexOf(b.collection);
   return Number(a.updatedAt)-Number(b.updatedAt);
  });
  for(const record of live)store[record.collection].push(record.value);
  return store;
 }
 return {createWriterId,reconcile,merge,toStore};
});
