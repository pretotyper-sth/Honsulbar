import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/service.js';
import {rpc,database} from '../server/platform.js';
const call=async(body,token)=>{const r={status:200};await handler({method:'POST',body,headers:token?{authorization:`Bearer ${token}`} :{}},{setHeader(){},status(n){r.status=n;return this;},json(b){r.body=b;return this;}});return r;};
test('secret invitation, greeting cancel, separate paid room and return use one transactional balance',async()=>{
 Object.assign(process.env,{HB_LOCAL_DB:'1',HB_LOCAL_DB_PATH:'memory://',HB_LOCAL_SEED_GUESTS:'0',HB_DEV_LOGIN:'1',HB_SECRET_ROOMS_ENABLED:'1',HB_TABLE_MAGIC_ENABLED:'1',HB_PAIR_GAMES_ENABLED:'1',VERCEL_ENV:'development',NODE_ENV:'test'});
 const users=[];
 for(const key of ['981111','982222','983333']){
  const m=(await call({action:'dev-login',key})).body;
  await database(`hb_members?id=eq.${m.state.member.id}`,{method:'PATCH',body:{adult:true,photo_checked:true,photo:'test-photo',nickname:'손님',gender:'male',balance:10000}});
  await rpc('hb_action',{p_member:m.state.member.id,p_action:'enter',p_data:{region:'서울',number:1,drinkId:'highball'}});users.push(m);
 }
 const [a,b,c]=users,idA=a.state.member.id,idB=b.state.member.id;
 const secret=(m,data)=>call({action:'secret-room',data},m.token);
 const state=async(m)=>(await call({action:'state'},m.token)).body.state;
 await database(`hb_visits?member_id=eq.${idB}`,{method:'PATCH',body:{seat:5}});
 const invite=await secret(a,{op:'invite',targetId:idB});assert.equal(invite.status,200,JSON.stringify(invite.body));let id=invite.body.result.id;
 assert.equal((await state(a)).member.balance,6500);
 assert.equal((await state(c)).secretRoom,null);
 assert.equal((await secret(b,{op:'accept',id})).status,200);
 assert.equal((await state(a)).secretRoom.phase,'greeting');
 assert.equal((await state(a)).visit.seconds,(await state(a)).visit.seconds);
 assert.equal((await secret(a,{op:'cancel',id})).status,200);
 assert.equal((await state(a)).member.balance,9500);
 // Opposite direction remains possible even though the canceled forward invitation is restricted.
 const reverse=await secret(b,{op:'invite',targetId:idA});assert.equal(reverse.status,200,JSON.stringify(reverse.body));id=reverse.body.result.id;
 assert.equal((await secret(a,{op:'accept',id})).status,200);
 await database(`hb_secret_sessions?id=eq.${id}`,{method:'PATCH',body:{deadline:new Date(Date.now()-1000).toISOString()}});
 assert.equal((await state(a)).secretRoom.phase,'departing');
 await database(`hb_secret_sessions?id=eq.${id}`,{method:'PATCH',body:{deadline:new Date(Date.now()-1000).toISOString()}});
 let privateA=await state(a);assert.equal(privateA.secretRoom.phase,'connecting');
 const publicC=await state(c);assert.equal(publicC.guests.length,0);assert.equal(publicC.rooms.find(r=>r.region==='서울'&&r.number===1).count,1);
 assert.equal(publicC.rooms.some(r=>r.region==='__secret__'),false);
 assert.equal(privateA.guests.length,1);assert.equal(privateA.guests[0].id,idB);
 assert.equal((await secret(c,{op:'ready',id})).status!==200,true);
 await secret(a,{op:'ready',id});await secret(b,{op:'ready',id});
 assert.equal((await secret(a,{op:'ready',id})).status,200);assert.equal((await secret(b,{op:'ready',id})).status,200);
 privateA=await state(a);assert.equal(privateA.secretRoom.phase,'active');assert.ok(privateA.secretRoom.remaining>1190);
 const row=(await database(`hb_secret_sessions?id=eq.${id}`))[0];assert.equal(row.paid,3000);assert.equal(row.hold,0);
 await secret(a,{op:'leave',id});const returned=await state(a);assert.equal(returned.secretRoom,null);assert.equal(returned.visit.region,'서울');assert.equal(returned.guests.length,2);
 assert.equal((await state(b)).member.balance,6500);
 await secret(a,{op:'leave',id});assert.equal((await state(b)).member.balance,6500);
});

async function newUser(key,number=1){
 const response=await call({action:'dev-login',key}),m=response.body;
 assert.equal(response.status,200,JSON.stringify(m));
 await database(`hb_members?id=eq.${m.state.member.id}`,{method:'PATCH',body:{adult:true,photo_checked:true,photo:'test-photo',nickname:'손님',gender:'female',balance:10000}});
 if(!(await database(`hb_rooms?region=eq.서울&number=eq.${number}`)).length)await database('hb_rooms',{method:'POST',body:{region:'서울',number}});
 await rpc('hb_action',{p_member:m.state.member.id,p_action:'enter',p_data:{region:'서울',number,drinkId:'highball'}});return m;
}
const current=async m=>(await call({action:'state'},m.token)).body.state;
const command=(m,data)=>call({action:'secret-room',data},m.token);
async function reachActive(a,b){
 const response=await command(a,{op:'invite',targetId:b.state.member.id});assert.equal(response.status,200,JSON.stringify(response.body));const id=response.body.result.id;
 assert.equal((await command(b,{op:'accept',id})).status,200);
 for(let i=0;i<2;i++){await database(`hb_secret_sessions?id=eq.${id}`,{method:'PATCH',body:{deadline:new Date(Date.now()-1000).toISOString()}});await current(a);}
 await command(a,{op:'ready',id});await command(b,{op:'ready',id});assert.equal((await current(a)).secretRoom.phase,'active');return id;
}
test('permanent refusal is directional, extensions require consent, disconnect refund is proportional and idempotent',async()=>{
 const a=await newUser('984444',2),b=await newUser('985555',2),idA=a.state.member.id,idB=b.state.member.id;
 let id=(await command(a,{op:'invite',targetId:idB})).body.result.id;
 await command(b,{op:'decline',id,permanent:true});assert.equal((await current(a)).member.balance,9500);
 assert.equal((await command(a,{op:'invite',targetId:idB})).status!==200,true);
 id=(await command(b,{op:'invite',targetId:idA})).body.result.id;
 assert.ok(id);await command(a,{op:'decline',id});
 await command(b,{op:'unblock',targetId:idA});
 id=await reachActive(a,b);
 await database(`hb_secret_sessions?id=eq.${id}`,{method:'PATCH',body:{remaining:100,clock_at:new Date().toISOString()}});
 assert.equal((await command(a,{op:'extend',id})).status,200);assert.equal((await current(a)).member.balance,3500);
 await command(b,{op:'extend-respond',id,accept:false});assert.equal((await current(a)).member.balance,6500);
 assert.equal((await command(a,{op:'extend',id})).status!==200,true);
 await command(a,{op:'connection-state',id,connected:false});
 await database(`hb_secret_sessions?id=eq.${id}`,{method:'PATCH',body:{disconnected_at:new Date(Date.now()-31000).toISOString()}});
 const after=await current(a);assert.equal(after.secretRoom,null);assert.ok(after.member.balance>=6747&&after.member.balance<=6750);
 const balance=after.member.balance;await current(b);await current(a);assert.equal((await current(a)).member.balance,balance);
});
test('full public bar retains return credit and another bar reuses it without a second admission charge',async()=>{
 const a=await newUser('986666',3),b=await newUser('987777',3),id=await reachActive(a,b);
 for(let i=0;i<12;i++)await newUser('988'+String(i).padStart(4,'0'),3);
 const balance=(await current(a)).member.balance;
 await command(a,{op:'leave',id});const waiting=await current(a);
 assert.equal(waiting.secretReturn,true);assert.equal(waiting.visit.away,true);assert.ok(waiting.visit.seconds>1100);
 assert.equal(waiting.rooms.find(r=>r.region==='서울'&&r.number===3).count,12);
 const entering=await call({action:'enter',data:{region:'서울',number:1}},a.token);assert.equal(entering.status,200,JSON.stringify(entering.body));
 assert.equal(entering.body.state.member.balance,balance);assert.equal(entering.body.state.visit.region,'서울');assert.equal(entering.body.state.visit.away,false);
});

test('either guest orders shared time, duplicate orders charge once and unused credit returns to each actual payer',async()=>{
 const a=await newUser('989111',4),b=await newUser('989222',4),c=await newUser('989333',4);
 const id=await reachActive(a,b);
 const requestId='10000000-0000-4000-8000-000000000001';
 const order={op:'order',id,drinkId:'wine',expectedMinutes:20,expectedPrice:3000,requestId};
 await database(`hb_members?id=eq.${b.state.member.id}`,{method:'PATCH',body:{sub_access:true,sub_expires_at:new Date(Date.now()+86400000).toISOString()}});
 const beforeA=(await current(a)).member.balance,beforeB=(await current(b)).member.balance;
 assert.equal((await command(c,order)).status!==200,true);
 assert.equal((await command(a,{...order,expectedPrice:500})).status!==200,true);
 for(const response of await Promise.all([command(a,order),command(a,order)]))assert.equal(response.status,200,JSON.stringify(response.body));
 assert.equal((await current(a)).member.balance,beforeA-3000);
 assert.equal((await current(b)).member.balance,beforeB);
 const bOrder={...order,requestId:'10000000-0000-4000-8000-000000000002'};
 assert.equal((await command(b,bOrder)).status,200);
 assert.equal((await current(b)).member.balance,beforeB-3000);
 const stateA=await current(a),stateB=await current(b);
 assert.ok(stateA.secretRoom.remaining>3590);assert.ok(Math.abs(stateA.secretRoom.remaining-stateB.secretRoom.remaining)<=1);
 assert.equal(stateB.visit.drinkId,'wine');
 await database(`hb_secret_sessions?id=eq.${id}`,{method:'PATCH',body:{remaining:100,disconnected_at:new Date(Date.now()-31000).toISOString(),lost_by:[a.state.member.id]}});
 const ended=await current(a);assert.equal(ended.secretRoom,null);assert.ok(ended.secretArrivals.some(event=>event.id===id));
 assert.equal(ended.member.balance,beforeA-3000);assert.equal((await current(b)).member.balance,beforeB-3000+250);
 assert.equal((await command(a,{...order,requestId:'10000000-0000-4000-8000-000000000003'})).status!==200,true);
 assert.equal((await current(a)).member.balance,beforeA-3000);
});

test('private games open on both screens from one choice and cannot overlap or outlive the room',async()=>{
 const a=await newUser('990111',5),b=await newUser('990222',5),c=await newUser('990333',5);
 const id=await reachActive(a,b);
 const act=(user,action,data)=>call({action,data},user.token);
 const started=await act(a,'table-magic',{op:'start'});assert.equal(started.status,200,JSON.stringify(started.body));
 const round=started.body.state.tableMagic;assert.equal(round.phase,'ready');assert.equal(round.controller,a.state.member.id);
 assert.equal((await current(b)).tableMagic.id,round.id);assert.equal((await current(c)).tableMagic,null);
 assert.equal((await act(b,'shell-game',{op:'start'})).status!==200,true);
 await act(b,'table-magic',{op:'cancel',roundId:round.id,version:round.version});
 assert.equal((await current(a)).tableMagic,null);
 const shell=await act(b,'shell-game',{op:'start'});assert.equal(shell.status,200,JSON.stringify(shell.body));
 assert.equal((await act(a,'table-magic',{op:'start'})).status!==200,true);
 assert.equal((await current(a)).shellGames.length,1);assert.equal((await current(c)).shellGames.length,0);
 await command(a,{op:'leave',id});
 for(const user of [a,b]){const state=await current(user);assert.equal(state.tableMagic,null);assert.deepEqual(state.shellGames,[]);assert.equal(state.secretRoom,null);}
});
