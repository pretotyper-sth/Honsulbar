let port,sequence=0;
const pending=new Map();
export async function demoRequest(role,body,method='POST'){
 if(typeof SharedWorker==='undefined'){
  let host=window;try{if(window.top.location.origin===location.origin)host=window.top;}catch{}
  if(!host.__honsulbarDemoEngine){
   const [{createDemoEngine},{default:man},{default:woman},{default:observer}]=await Promise.all([import('./demo-engine'),import('./demo-portraits/man.jpg?inline'),import('./demo-portraits/woman.jpg?inline'),import('./demo-portraits/observer.jpg?inline')]);
   if(!host.__honsulbarDemoEngine){host.__honsulbarDemoEngine=createDemoEngine({photos:{1:man,2:woman,4:observer}});host.setInterval(()=>host.__honsulbarDemoEngine.tick(),350);}
  }
  return structuredClone(host.__honsulbarDemoEngine.request(role,body,method));
 }
 if(!port){
  const worker=new SharedWorker(new URL('./demo-worker.js',import.meta.url),{type:'module',name:'honsulbar-demo-v1'});
  port=worker.port;port.start();
  port.onmessage=({data})=>{const task=pending.get(data.id);if(!task)return;clearTimeout(task.timer);pending.delete(data.id);if(data.error)task.reject(Object.assign(new Error(data.error),{status:data.status}));else task.resolve(data.value);};
  worker.onerror=()=>{for(const task of pending.values()){clearTimeout(task.timer);task.reject(new Error('데모를 준비하지 못했어요. 새로고침해 주세요.'));}pending.clear();port=null;};
 }
 return new Promise((resolve,reject)=>{const id=++sequence,timer=setTimeout(()=>{pending.delete(id);reject(new Error('데모 응답이 늦어요. 새로고침해 주세요.'));},10000);pending.set(id,{resolve,reject,timer});port.postMessage({id,role,body,method});});
}
