import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

test('solo departures settle actual charges independently of coupon or subscription access', async t => {
 const db=await PGlite.create();
 try {
  await db.exec('create role anon; create role authenticated; create role service_role;');
  const source=readFileSync(new URL('../server/local-db.js',import.meta.url),'utf8');
  for(const [name] of source.split('const MIGRATIONS = [')[1].split('];')[0].matchAll(/\d+_[a-z_]+\.sql/g))
   await db.exec(readFileSync(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
  const query=async(sql,params=[]) => (await db.query(sql,params)).rows[0]?.value;
  let serial=98120000;
  const member=async(access='paid') => {
   const id=await query('select hb_login($1) as value',[String(++serial)]);
   await db.query("update hb_members set adult=true,photo_checked=true,photo='qa',gender='male',balance=10000,sub_access=$2,coupon_expires_at=case when $3 then now()+interval '7 days' end where id=$1",[id,access==='subscription',access==='coupon']);
   return id;
  };
  const action=(id,name,data={})=>query('select hb_action($1,$2,$3) as value',[id,name,JSON.stringify(data)]);
  const snapshot=id=>query('select hb_snapshot($1) as value',[id]);
  const enter=id=>query('select hb_quick_enter($1,$2) as value',[id,JSON.stringify({region:'서울',firstGuest:true,drinkId:'highball'})]);
  const balance=id=>query('select balance as value from hb_members where id=$1',[id]);
  for(const access of ['coupon','subscription','paid']) await t.test(access+' with repeated extra orders',async()=>{
   const id=await member(access);
   await enter(id);
   await action(id,'order',{drinkId:'wine-hour'});
   await action(id,'order',{drinkId:'beer'});
   const debit=10000-await balance(id);
   assert.equal(debit,access==='paid'?2000:0);
   const before=await snapshot(id);
   assert.equal(before.visit.departureEndsVisit,true);
   assert.equal(before.visit.departureCredit,debit);
   const result=await action(id,'leave');
   assert.equal(result.firstGuestCredit,debit);
   assert.equal((await snapshot(id)).visit,null);
   assert.equal(await balance(id),10000);
   await action(id,'leave');
   assert.equal(await balance(id),10000,'duplicate departure must not credit twice');
   assert.equal(await query("select count(*)::int as value from hb_ledger where member_id=$1 and reference like 'first-guest-credit:%'",[id]),debit>0?1:0);
  });
  await t.test('coupon expires while alone, only later paid extensions are credited',async()=>{
   const id=await member('coupon');
   await enter(id);
   await action(id,'order',{drinkId:'highball'});
   await db.query("update hb_members set coupon_expires_at=now()-interval '1 second' where id=$1",[id]);
   await action(id,'order',{drinkId:'wine-hour'});
   assert.equal(await balance(id),9000);
   assert.equal((await snapshot(id)).visit.departureCredit,1000);
   assert.equal((await action(id,'leave')).firstGuestCredit,1000);
   assert.equal(await balance(id),10000);
   assert.equal((await snapshot(id)).visit,null);
  });
  await t.test('paid entry followed by free orders credits only the paid entry',async()=>{
   const id=await member();await enter(id);
   await db.query("update hb_members set coupon_expires_at=now()+interval '7 days' where id=$1",[id]);
   await action(id,'order',{drinkId:'wine-hour'});
   assert.equal((await action(id,'leave')).firstGuestCredit,500);
   assert.equal(await balance(id),10000);
  });
  await t.test('meeting another guest for a minute preserves paid time without a credit',async()=>{
   const a=await member(),b=await member('coupon');
   await enter(a);
   const visit=(await snapshot(a)).visit;
   await action(b,'enter',{region:visit.region,number:visit.number,drinkId:'highball'});
   await db.query("update hb_visits set first_guest_shared_since=now()-interval '2 minutes' where member_id=$1",[a]);
   await action(b,'leave');
   assert.equal((await snapshot(a)).visit.departureEndsVisit,undefined);
   const result=await action(a,'leave');
   assert.equal(result.firstGuestCredit,undefined);
   assert.equal(await balance(a),9500);
   assert.equal((await snapshot(a)).visit.away,true);
  });
  await t.test('a free guest who met someone keeps the normal reentry flow',async()=>{
   const a=await member('coupon'),b=await member('coupon');
   await enter(a);
   const visit=(await snapshot(a)).visit;
   await action(b,'enter',{region:visit.region,number:visit.number,drinkId:'highball'});
   await action(b,'leave');
   assert.equal((await snapshot(a)).visit.departureEndsVisit,undefined);
   await action(a,'leave');
   const away=(await snapshot(a)).visit;
   assert.equal(away.away,true);
   await action(a,'enter',{region:away.region,number:away.number});
   assert.equal((await snapshot(a)).visit.id,away.id);
   assert.equal(await balance(a),10000);
  });
 } finally {await db.close();}
});
