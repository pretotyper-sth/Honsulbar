import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {changeMagic} from '../src/table-magic.js';
import {changeTableMagic,addTableMagic} from '../server/table-magic.js';
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',c='00000000-0000-4000-8000-000000000003',room='00000000-0000-4000-8000-000000000004';
const va='00000000-0000-4000-8000-000000000011',vb='00000000-0000-4000-8000-000000000012';
test('database guards occupancy and invalidates stale rounds on movement, focus and departure',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;
   create table hb_rooms(id uuid primary key);
   create table hb_members(id uuid primary key,adult boolean default true,photo_checked boolean default true,banned_until timestamptz);
   create table hb_visits(id uuid,member_id uuid primary key,room_id uuid,seat int,away boolean default false);
   create table hb_focus(member_id uuid primary key,partner_id uuid);
   create table hb_pair_shell_games(pair_key text primary key,room_id uuid,round jsonb,expires_at timestamptz);
   create function hb_retention() returns void language sql as $$select$$;
   create function hb_safety_paused() returns boolean language sql as $$select false$$;
   create function hb_seconds(hb_visits) returns int language sql as $$select 100$$;
   create function hb_pair_blocked(uuid,uuid) returns boolean language sql as $$select false$$;
   create function hb_ubl_ingest(uuid,uuid,uuid,boolean,jsonb) returns int language plpgsql as $$begin if 'x' not in ('review_request_error') then return 0;end if;return 1;end$$;
   insert into hb_rooms values('${room}');
   insert into hb_members(id) values('${a}'),('${b}');
   insert into hb_visits values('${va}','${a}','${room}',4,false),('${vb}','${b}','${room}',5,false);`);
  const sql=readFileSync(new URL('../supabase/migrations/20261202_table_magic.sql',import.meta.url),'utf8');
  await db.exec(sql);await db.exec(sql);
  const people=[{id:a,visitId:va,seat:4},{id:b,visitId:vb,seat:5}];
  const now=Date.now();
  const state=changeMagic({},a,{op:'start'},{people,partners:{},id:'r'},now);
  const insert=()=>db.query('insert into hb_table_magic(room_id,state) values($1,$2)',[room,state]);
  await insert();
  await assert.rejects(db.query("insert into hb_pair_shell_games values('s',$1,'{}',now()+interval '1 minute')",[room]),/테이블 마술/);
  await db.query('update hb_visits set seat=3 where member_id=$1',[a]);
  let row=(await db.query('select * from hb_table_magic')).rows[0];assert.equal(row.state.round.phase,'ended');assert.equal(row.revision,1);
  await assert.rejects(db.query('update hb_table_magic set state=$1',[state]),/자리를/);
  await db.query('update hb_visits set seat=4 where member_id=$1',[a]);await db.query('delete from hb_table_magic');await insert();
  await db.query('insert into hb_focus values($1,$2)',[a,b]);
  row=(await db.query('select * from hb_table_magic')).rows[0];assert.equal(row.state.round.phase,'ended');
  await assert.rejects(db.query('update hb_table_magic set state=$1',[state]),/대화 상태/);
  await db.query('delete from hb_focus');await db.query('delete from hb_table_magic');await insert();
  await db.query('delete from hb_visits where member_id=$1',[a]);
  row=(await db.query('select * from hb_table_magic')).rows[0];assert.equal(row.state.round.phase,'ended');
  await db.query("insert into hb_pair_shell_games values('s',$1,'{}',now()+interval '1 minute')",[room]);
  await assert.rejects(db.query('update hb_table_magic set state=$1',[state]),/테이블 게임/);
  await db.exec("alter table hb_table_magic disable trigger hb_magic_validate; update hb_table_magic set updated_at=now()-interval '2 days'; alter table hb_table_magic enable trigger hb_magic_validate;");
  await db.query('select hb_retention()');
  assert.equal((await db.query('select count(*) as n from hb_table_magic')).rows[0].n,0);
  const permissions=(await db.query("select has_table_privilege('authenticated','hb_table_magic','SELECT') as allowed")).rows[0];assert.equal(permissions.allowed,false);
 }finally{await db.close();}
});
test('concurrent independent starts preserve both rounds and isolate control; couple starts need no acceptance',async()=>{
 let row;let focuses=[];
 const visits=[{id:va,member_id:a,room_id:room,seat:4},{id:vb,member_id:b,room_id:room,seat:5},{id:'vc',member_id:c,room_id:room,seat:8}];
 const database=async(path,options={})=>{
  if(path.startsWith('hb_visits'))return path.includes('member_id=eq.')?[visits.find(v=>path.includes(v.member_id))].filter(Boolean):structuredClone(visits);
  if(path.startsWith('hb_focus'))return structuredClone(focuses);
  if(path.startsWith('hb_pair_shell_games'))return [];
  if(options.method==='POST'){if(row)throw Object.assign(new Error('duplicate'),{databaseCode:'23505'});row=structuredClone(options.body);return [structuredClone(row)];}
  if(options.method==='PATCH'){const expected=Number(path.match(/revision=eq\.(\d+)/)[1]);if(row.revision!==expected)return [];row=structuredClone(options.body);return [structuredClone(row)];}
  return row?[structuredClone(row)]:[];
 };
 const state={member:{id:a},visit:{seconds:100},guests:visits.slice(1).map(v=>({id:v.member_id})),partners:{}};
 const now=Date.now();
 const call=(member,data,time=now)=>changeTableMagic({member,data,state,database,now:time});
 const results=await Promise.allSettled([call(a,{op:'start'}),call(b,{op:'start'})]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,2);
 const old=process.env.HB_TABLE_MAGIC_ENABLED;process.env.HB_TABLE_MAGIC_ENABLED='1';
 try{
  const first=await addTableMagic(state,{database,now});
  const observer=await addTableMagic({...state,member:{id:c},guests:[{id:a},{id:b}]},{database,now});
  assert.equal(first.tableMagics.length,2);assert.deepEqual(first.tableMagics,observer.tableMagics);
  const [ra,rb]=first.tableMagics;assert.notEqual(ra.id,rb.id);
  await assert.rejects(call(c,{op:'ready',roundId:ra.id,version:ra.version}),/조작/);
  await call(a,{op:'cancel',roundId:ra.id,version:ra.version});
  assert.equal((await addTableMagic(state,{database,now})).tableMagics[0].id,rb.id);
  assert.equal(first.tableMagic.candidates,undefined);
  row=undefined;focuses=[{member_id:a,partner_id:b},{member_id:b,partner_id:a}];
  await call(a,{op:'start'});
  assert.equal((await addTableMagic({...state,member:{id:c},guests:[{id:a},{id:b}]},{database,now})).tableMagic.phase,'ready');
  const accepted=(await addTableMagic(state,{database,now})).tableMagic;
  assert.equal(accepted.phase,'ready');
  await call(b,{op:'ready',roundId:accepted.id,version:accepted.version});
  const choosing=(await addTableMagic(state,{database,now})).tableMagic;
  assert.equal(choosing.phase,'choosing');
  const pick={op:'choose',row:0,roundId:choosing.id,version:choosing.version,phase:'choosing',step:0};
  await Promise.all([call(a,pick,now+1000),call(b,pick,now+1000)]);
  const matched=(await addTableMagic(state,{database,now:now+1000})).tableMagic;
  assert.equal(matched.picks[a],0);assert.equal(matched.picks[b],0);assert.equal(matched.step,0);
  await call(b,{op:'confirm-row',roundId:matched.id,version:matched.version},now+1000);
  assert.equal((await addTableMagic(state,{database,now:now+1000})).tableMagic.step,1);
 }finally{if(old===undefined)delete process.env.HB_TABLE_MAGIC_ENABLED;else process.env.HB_TABLE_MAGIC_ENABLED=old;}
});
