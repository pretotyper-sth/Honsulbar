import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {monitorFindings,shouldNotify} from '../server/monitoring.js';
const base='https://honsulbar-app.vercel.app',stateFile='.monitor/state.json';
let previous={};try{previous=JSON.parse(readFileSync(stateFile,'utf8'));}catch{}
const tokenUrl=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
tokenUrl.searchParams.set('audience','honsulbar-maintenance');
const issued=await fetch(tokenUrl,{headers:{Authorization:`Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}`},signal:AbortSignal.timeout(10000)});
if(!issued.ok)throw new Error('monitor_workflow_authentication_failed');
const {value:token}=await issued.json();
if(!token)throw new Error('monitor_workflow_token_missing');
const auth={Authorization:`Bearer ${token}`};
let metrics={};
const checks=await Promise.all([
 ['web','/',text=>text.includes('id="root"')],
 ['api','/api/service',text=>{const c=JSON.parse(text);return c.apiReady===true&&c.loginReady===true;}],
 ['database','/api/monitor',text=>{const c=JSON.parse(text);metrics=c.metrics||{};return c.ok===true;}],
].map(async([name,path,valid])=>{
 const start=Date.now();
 try{const response=await fetch(base+path,{headers:path==='/api/monitor'?auth:{},signal:AbortSignal.timeout(15000)});return {name,ok:response.ok&&valid(await response.text()),ms:Date.now()-start};}
 catch{return {name,ok:false,ms:Date.now()-start};}
}));
const issues=monitorFindings(checks,metrics),fingerprint=issues.map(i=>`${i.code}:${i.level}`).sort().join(',');
const test=process.env.MONITOR_TEST==='true';
let sent=false;
if(test||shouldNotify(previous,fingerprint)){
 try{
  const response=await fetch(base+'/api/monitor',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({kind:test?'test':fingerprint?'alert':'recovery',checks,metrics}),signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new Error(`HTTP ${response.status}`);
  sent=true;console.log(test?'Monitor test email accepted.':fingerprint?'Monitor alert email accepted.':'Recovery email accepted.');
 }catch{throw new Error(`Monitor mail relay unavailable; enable GitHub Actions failure email. Checks: ${checks.map(c=>`${c.name}=${c.ok?'ok':'failed'}`).join(',')}`);}
}
mkdirSync('.monitor',{recursive:true});
writeFileSync(stateFile,JSON.stringify({fingerprint,sentAt:sent?Date.now():previous.sentAt||0}));
console.log(JSON.stringify({checks,metrics,issues,sent}));
