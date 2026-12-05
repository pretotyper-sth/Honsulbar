import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import handler from '../api/service.js';
import {rpc} from '../server/platform.js';
import {isUblTest} from '../server/ubl.js';
import {UBL_CLIENT_EVENTS,barActionEvent,UBL_EVENTS} from '../src/ubl-events.js';
const call=async(body,token)=>{const out={status:200};await handler({method:'POST',body,headers:token?{authorization:`Bearer ${token}`} :{}},{setHeader(){},status(n){out.status=n;return this;},json(b){out.body=b;return this;}});return out;};
const ctx=()=>({sid:randomUUID(),visitor:randomUUID()});
const event=name=>({id:randomUUID(),name,at:new Date().toISOString()});
const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
test('UBL links anonymous visits, denies forged goals, protects reports, and deduplicates confirmed subscriptions',async()=>{
 Object.assign(process.env,{HB_LOCAL_DB:'1',HB_LOCAL_DB_PATH:'memory://',HB_LOCAL_SEED_GUESTS:'0',HB_DEV_LOGIN:'1',HB_LOCAL_ADMIN:'1',VERCEL_ENV:'development',NODE_ENV:'test'});
 const admin=(await call({action:'dev-admin-login'})).body.token;
 const context=ctx(),opening=event('app_open');
 const ingest=(events,token)=>call({action:'ubl',analytics:context,events},token);
 assert.equal((await ingest([event('subscription_success')])).status,400);
 assert.equal((await ingest([opening])).body.accepted,1);
 assert.equal((await ingest([opening])).body.accepted,0);
 const login=(await call({action:'dev-login',key:'987654',analytics:context})).body;
 await ingest([event('subscription_view'),event('subscription_start')],login.token);
 await rpc('hb_apply_subscription',{p_member:login.state.member.id,p_order:'ubl-order-0001',p_sku:'sub-test',p_access:true,p_auto_renew:true,p_expires:new Date(Date.now()+86400000).toISOString()});
 await rpc('hb_apply_subscription',{p_member:login.state.member.id,p_order:'ubl-order-0001',p_sku:'sub-test',p_access:true,p_auto_renew:true,p_expires:new Date(Date.now()+86400000).toISOString()});
 await rpc('hb_apply_subscription',{p_member:login.state.member.id,p_order:'ubl-renewal-0002',p_sku:'sub-test',p_access:true,p_auto_renew:true,p_expires:new Date(Date.now()+86400000).toISOString()});
 const query={action:'admin-analytics',from:date,to:date,test:true};
 assert.equal((await call(query)).status,401);
 assert.equal((await call(query,login.token)).status,401);
 const data=(await call(query,admin)).body.result;
 assert.equal(data.goals,1);assert.equal(data.funnel.subscription_success,1);assert.equal(data.funnel.app_open,1);
 assert.equal(data.counts.authenticated,1);
 assert.equal((await call({...query,test:false},admin)).body.result.goals,0);
 // An out-of-order click cannot be counted as a sequential conversion.
 const second=ctx();
 await call({action:'ubl',analytics:second,events:[event('app_open'),event('subscription_start'),event('subscription_view')]});
 const after=(await call(query,admin)).body.result;
 assert.equal(after.funnel.app_open,2);assert.equal(after.funnel.subscription_view,2);assert.equal(after.funnel.subscription_start,1);
 assert.equal((await call({...query,event:'subscription_success'},admin)).body.result.logs.length,1);
 const other=(await call({action:'dev-login',key:'987655'})).body;
 assert.notEqual((await ingest([event('shop_view')],other.token)).status,200);
 assert.equal((await call({...query,from:'2020-01-01'},admin)).status===200,false);
 const all=[...UBL_CLIENT_EVENTS].map(event),contextAll=ctx();
 for(let i=0;i<all.length;i+=20){const batch=all.slice(i,i+20);const response=await call({action:'ubl',analytics:contextAll,events:batch});assert.equal(response.status,200);assert.equal(response.body.accepted,batch.length);}
 for(const name of ['contact_registered','contact_unblocked'])assert.equal((await ingest([event(name)],login.token)).status,400);
});

test("preview deployments remain test data even with production Node mode",()=>{assert.equal(isUblTest({VERCEL_ENV:"preview",NODE_ENV:"production"}),true);assert.equal(isUblTest({VERCEL_ENV:"production",NODE_ENV:"production"}),false);});

test('shared bar actions map to allowed named events without collecting action payloads',()=>{
 for(const kind of ['dice','cups'])for(const op of ['start','pick','confirm','cancel','dismiss']){const name=barActionEvent('shell-game',{kind,op});assert.ok(UBL_CLIENT_EVENTS.has(name));assert.ok(UBL_EVENTS[name]);assert.equal(barActionEvent('shell-game',{kind,op},false),kind+'_error');}
 for(const op of ['invite','accept','decline','cancel','leave'])assert.ok(UBL_CLIENT_EVENTS.has(barActionEvent('secret-room',{op})));
 assert.equal(barActionEvent('secret-room',{op:'ready'}),undefined);assert.equal(barActionEvent('heartbeat',{}),undefined);assert.equal(barActionEvent('order',{},true,false),undefined);assert.equal(barActionEvent('order',{},true,true),'secret_extend');
 assert.equal(barActionEvent('table-magic',{op:'cancel'}),'magic_cancel');
});
