// Only random IDs and named actions are collected; never form values, photos or URLs.
const validId=id=>typeof id==='string'&&/^[0-9a-f-]{36}$/i.test(id);
let context;
try{context=JSON.parse(sessionStorage.getItem('hb:ubl:context'));}catch{}
if(!validId(context?.sid)||!validId(context?.visitor)){let visitor;try{visitor=localStorage.getItem('hb:ubl:visitor');}catch{}if(!validId(visitor))visitor=crypto.randomUUID();context={sid:crypto.randomUUID(),visitor};try{localStorage.setItem('hb:ubl:visitor',visitor);sessionStorage.setItem('hb:ubl:context',JSON.stringify(context));}catch{}}
export const ublContext=()=>context;
export function resetUblSession(){queue=[];save();context={...context,sid:crypto.randomUUID()};try{sessionStorage.setItem('hb:ubl:context',JSON.stringify(context));}catch{}track('app_open');}
let queue=[];try{queue=JSON.parse(sessionStorage.getItem('hb:ubl:queue')||'[]').slice(-100);}catch{}
if(!Array.isArray(queue))queue=[];
let sender,timer,sending=false,attempts=0;
const save=()=>{try{sessionStorage.setItem('hb:ubl:queue',JSON.stringify(queue));}catch{}};
export function setUblSender(send){sender=send;if(queue.length)flush();}
export function track(name){queue.push({id:crypto.randomUUID(),name,at:new Date().toISOString()});queue=queue.slice(-100);save();clearTimeout(timer);timer=setTimeout(flush,300);}
async function flush(){if(sending||!sender||!queue.length)return;sending=true;const batch=queue.slice(0,20);try{await sender(batch);const ids=new Set(batch.map(e=>e.id));queue=queue.filter(e=>!ids.has(e.id));attempts=0;}catch{attempts++;if(attempts>=3){const ids=new Set(batch.map(e=>e.id));queue=queue.filter(e=>!ids.has(e.id));attempts=0;}}finally{sending=false;save();if(queue.length)timer=setTimeout(flush,1000);}}
window.addEventListener('pagehide',flush);
