import {createDemoEngine} from './demo-engine.js';
import man from './demo-portraits/man.jpg?inline';
import woman from './demo-portraits/woman.jpg?inline';
import observer from './demo-portraits/observer.jpg?inline';
const engine=createDemoEngine({photos:{1:man,2:woman,4:observer}});
setInterval(()=>engine.tick(),350);
self.onconnect=event=>{
 const port=event.ports[0];
 port.onmessage=({data})=>{try{port.postMessage({id:data.id,value:engine.request(data.role,data.body,data.method)});}catch(error){port.postMessage({id:data.id,error:error.message,status:error.status||400});}};
 port.start();
};
