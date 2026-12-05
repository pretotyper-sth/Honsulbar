import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/service.js';
import {database,rpc} from '../server/platform.js';
const call=async(body,token)=>{const r={status:200};await handler({method:'POST',body,headers:token?{authorization:`Bearer ${token}`} :{}},{setHeader(){},status(n){r.status=n;return this;},json(b){r.body=b;return this;}});return r;};
test('real API and local database share a public round, start couples immediately and invalidate on exit',async()=>{
 Object.assign(process.env,{HB_LOCAL_DB:'1',HB_LOCAL_DB_PATH:'memory://',HB_LOCAL_SEED_GUESTS:'0',HB_DEV_LOGIN:'1',HB_TABLE_MAGIC_ENABLED:'1',VERCEL_ENV:'development',NODE_ENV:'test'});
 const members=[];
 for(const key of ['971111','972222','973333']){
  const response=await call({action:'dev-login',key});assert.equal(response.status,200);const m=response.body;
  await database(`hb_members?id=eq.${m.state.member.id}`,{method:'PATCH',body:{adult:true,photo_checked:true,photo:'local-test-photo',nickname:'손님',gender:'male',balance:10000}});
  await rpc('hb_action',{p_member:m.state.member.id,p_action:'enter',p_data:{region:'서울',number:1,drinkId:'highball'}});members.push(m);
 }
 const [a,b,c]=members;
 assert.equal((await call({action:'table-magic',data:{op:'start'}})).status,401);
 const started=await call({action:'table-magic',data:{op:'start'}},a.token);
 assert.equal(started.status,200,JSON.stringify(started.body));assert.equal(started.body.state.tableMagic.phase,'ready');
 const round=started.body.result;
 const independent=await call({action:'table-magic',data:{op:'start',personal:true}},b.token);
 assert.equal(independent.status,200,JSON.stringify(independent.body));
 assert.equal(independent.body.state.tableMagics.length,2);
 assert.notEqual(independent.body.result.id,round.id);
 await call({action:'table-magic',data:{op:'cancel',roundId:independent.body.result.id,version:0}},b.token);
 assert.equal((await call({action:'state'},c.token)).body.state.tableMagics.length,1);
 const observed=await call({action:'state'},c.token);assert.equal(observed.body.state.tableMagic.id,round.id);
 assert.equal((await call({action:'table-magic',data:{op:'ready',roundId:round.id,version:round.version}},c.token)).status,409);
 const visit=(await database(`hb_visits?member_id=eq.${a.state.member.id}&select=room_id`))[0];
 // Expire the public round without delaying the suite; the next start must still respect its cooldown.
 await database(`hb_table_magic?room_id=eq.${visit.room_id}`,{method:'PATCH',body:{state:{round:{...round,phase:'ended',expiresAt:Date.now()-120000},lastEnd:Date.now()-120000}}});
 const requested=await call({action:'request',data:{kind:'focus',targetId:b.state.member.id}},a.token);assert.equal(requested.status,200,JSON.stringify(requested.body));
 const incoming=(await call({action:'state'},b.token)).body.state.requests.find(r=>r.kind==='focus');assert.ok(incoming);
 assert.equal((await call({action:'respond',data:{id:incoming.id,accept:true}},b.token)).status,200);
 const startedCouple=await call({action:'table-magic',data:{op:'start'}},a.token);assert.equal(startedCouple.status,200,JSON.stringify(startedCouple.body));assert.equal(startedCouple.body.result.phase,'ready');
 const shared=(await call({action:'state'},b.token)).body.state.tableMagic;assert.equal(shared.id,startedCouple.body.result.id);assert.equal(shared.phase,'ready');
 const chosen=await call({action:'table-magic',data:{op:'ready',roundId:shared.id,version:shared.version}},b.token);assert.equal(chosen.status,200,JSON.stringify(chosen.body));assert.equal(chosen.body.result.phase,'choosing');
 assert.equal((await call({action:'state'},c.token)).body.state.tableMagic.phase,'choosing');
 await call({action:'focus-end'},a.token);
 assert.equal((await call({action:'state'},c.token)).body.state.tableMagic,null);
});
