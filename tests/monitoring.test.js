import test from 'node:test';
import assert from 'node:assert/strict';
import {monitorFindings,monitorMessage,shouldNotify} from '../server/monitoring.js';
import {sendNotificationEmail} from '../server/notification-email.js';
import handler from '../api/monitor.js';
const checks=()=>['web','api','database'].map(name=>({name,ok:true,ms:100}));
test('monitor warns before capacity exhaustion and distinguishes outages and slow responses',()=>{
 assert.deepEqual(monitorFindings(checks(),{databaseBytes:100,connections:2,maxConnections:100}),[]);
 const pressure=monitorFindings(checks(),{databaseBytes:400*1024*1024,connections:90,maxConnections:100});
 assert.deepEqual(pressure.map(i=>[i.code,i.level]),[['database_size','warning'],['connections','critical']]);
 const failed=checks();failed[0].ok=false;failed[1].ms=3000;
 assert.deepEqual(monitorFindings(failed).map(i=>i.level),['critical','warning']);
});
test('healthy checks send no mail; changes, escalation, reminders and recovery notify without repeats',()=>{
 assert.equal(shouldNotify({},''),false);
 assert.equal(shouldNotify({},'api_down:critical',1000),true);
 const previous={fingerprint:'api_slow:warning',sentAt:1000};
 assert.equal(shouldNotify(previous,previous.fingerprint,2000),false);
 assert.equal(shouldNotify(previous,'api_down:critical',2000),true);
 assert.equal(shouldNotify(previous,'',2000),true);
 assert.equal(shouldNotify(previous,previous.fingerprint,1000+6*3600000),true);
});
test('monitor email contains only bounded aggregate checks and supports recovery and test messages',async()=>{
 const report={kind:'test',checks:checks(),metrics:{databaseBytes:1024,activeVisits:12}};
 assert.match(monitorMessage(report).subject,/메일 연결 시험/);
 assert.match(monitorMessage({...report,kind:'recovery'}).subject,/정상 복구/);
 assert.throws(()=>monitorMessage({...report,checks:[{name:'private data',ok:false,ms:1}]}),/invalid_monitor_report/);
 assert.throws(()=>monitorMessage({...report,metrics:{email:'private@example.com'}}),/invalid_monitor_metrics/);
 assert.throws(()=>monitorMessage({...report,checks:checks().map(c=>({...c,ms:NaN}))}),/invalid_monitor_report/);
 await sendNotificationEmail({id:'monitor-test',data:{kind:'monitor',report}}, {EMAIL_PROVIDER:'brevo',BREVO_API_KEY:'test',SUPPORT_FROM_EMAIL:'sender@example.com'}, async(_,request)=>{
  const body=JSON.parse(request.body);assert.equal(body.to[0].email,'pretotyper.sth@gmail.com');assert.match(body.subject,/메일 연결 시험/);assert.doesNotMatch(body.textContent,/새 문의 번호|undefined/);return {ok:true};
 });
});
test('public callers and raw database keys cannot invoke the monitor mail relay',async()=>{
 const send=global.fetch;global.fetch=async()=>assert.fail('unauthenticated request must not reach database or mail');
 try{for(const method of ['GET','POST'])for(const token of ['','database-secret','invalid']){
  const res={status(n){this.code=n;return this;},setHeader(){},end(){}};
  await handler({method,headers:{authorization:`Bearer ${token}`}},res);assert.equal(res.code,401);
 }}finally{global.fetch=send;}
});
