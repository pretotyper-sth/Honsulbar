import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {newShellRound} from '../src/shell-game.js';
import {changePairShell} from '../server/pair-shell-game.js';

const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002';
const room='00000000-0000-4000-8000-000000000003';
test('database cancels games on conversation end, moving and departure, and rejects stale writes',async()=>{
 const db=new PGlite();
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
   create table hb_rooms(id uuid primary key);
   create table hb_visits(member_id uuid primary key,room_id uuid,seat int,away boolean default false);
   create table hb_focus(member_id uuid primary key,partner_id uuid);
   insert into hb_rooms values('${room}');
   insert into hb_visits(member_id,room_id,seat) values('${a}','${room}',4),('${b}','${room}',5);
   insert into hb_focus values('${a}','${b}'),('${b}','${a}');`);
  await db.exec(readFileSync(new URL('../supabase/migrations/20261122_pair_shell_game.sql',import.meta.url),'utf8'));
  await db.exec(readFileSync(new URL('../supabase/migrations/20261122_pair_shell_game.sql',import.meta.url),'utf8'));
  const soloSql=readFileSync(new URL('../supabase/migrations/20261205_solo_shell_game.sql',import.meta.url),'utf8');await db.exec(soloSql);await db.exec(soloSql);
  const round=newShellRound({id:'r',players:[a,b],seats:[4,5],seed:42,ball:1});
  const insert=()=>db.query('insert into hb_pair_shell_games(pair_key,room_id,round,expires_at) values($1,$2,$3,$4)',['pair',room,round,new Date(round.expiresAt)]);
  const count=async()=>Number((await db.query('select count(*) as n from hb_pair_shell_games')).rows[0].n);
  await insert();assert.equal(await count(),1);
  await db.query('delete from hb_focus where member_id=$1',[a]);assert.equal(await count(),0);
  await assert.rejects(insert(),/1:1/);
  await db.query('insert into hb_focus values($1,$2)',[a,b]);await insert();
  await db.query('update hb_visits set seat=3 where member_id=$1',[a]);assert.equal(await count(),0);await assert.rejects(insert(),/1:1/);
  await db.query('update hb_visits set seat=4 where member_id=$1',[a]);await insert();
  await db.query('update hb_visits set away=true where member_id=$1',[a]);assert.equal(await count(),0);await assert.rejects(insert(),/1:1/);
  await db.query('update hb_visits set away=false where member_id=$1',[a]);await insert();
  await db.query('delete from hb_visits where member_id=$1',[b]);assert.equal(await count(),0);
  await db.query('delete from hb_focus');
  const solo=newShellRound({id:'solo',personal:true,players:[a],seats:[4],seed:3,ball:0});
  const insertSolo=()=>db.query('insert into hb_pair_shell_games(pair_key,room_id,round,expires_at) values($1,$2,$3,$4)',['solo',room,solo,new Date(solo.expiresAt)]);
  await insertSolo();assert.equal(await count(),1);
  await assert.rejects(db.query('insert into hb_pair_shell_games(pair_key,room_id,round,expires_at) values($1,$2,$3,$4)',['duplicate',room,solo,new Date(solo.expiresAt)]),/진행 중인/);
  await db.query('update hb_visits set seat=3 where member_id=$1',[a]);assert.equal(await count(),0);await assert.rejects(insertSolo(),/자리를/);
 } finally {await db.close();}
});
test('a guest can start a private cup round without a focus partner and spectators cannot submit it',async()=>{
 let row;const now=Date.now(),visits=[{id:'v1',member_id:a,room_id:room,seat:4}];
 const database=async(path,options={})=>{
  if(path.startsWith('hb_visits'))return visits;
  if(options.method==='DELETE')return [];
  if(options.method==='POST'){row=structuredClone(options.body);return [row];}
  if(options.method==='PATCH'){row=structuredClone(options.body);return [row];}
  return row?[row]:[];
 };
 const state={partners:{},visit:{seat:4,seconds:1200}};
 const call=(member,data,time=now)=>changePairShell({member,data,state,database,now:time});
 const round=await call(a,{op:'start',personal:true});assert.deepEqual(round.players,[a]);assert.equal(round.ball,undefined);
 assert.equal((await call(a,{op:'start',personal:true})).id,round.id);
 await assert.rejects(call(b,{op:'pick',personal:true,cup:0,roundId:round.id},now+8000),/입장/);
 await call(a,{op:'pick',personal:true,cup:0,roundId:round.id},now+8000);
 const result=await call(a,{op:'confirm',personal:true,cup:0,roundId:round.id},now+8000);assert.equal(result.phase,'revealed');assert.equal(typeof result.answer,'number');
});

test('simultaneous starts create one round and retry concurrent votes without overwriting them',async()=>{
 let row,patches=0;
 const now=Date.now();
 const state={partners:{[a]:b,[b]:a},visit:{seat:4,seconds:100}};
 const visits=[{id:'v1',member_id:a,room_id:room,seat:4},{id:'v2',member_id:b,room_id:room,seat:5}];
 const database=async(path,options={})=>{
  if(path.startsWith('hb_visits'))return structuredClone(visits);
  if(options.method==='DELETE'){
   if(!path.includes('pair_key=')||!row)return [];
   const revision=Number(path.match(/revision=eq\.(\d+)/)[1]);
   if(row.revision!==revision)return [];
   const removed=row;row=undefined;return [removed];
  }
  if(options.method==='POST'){
   if(row)throw Object.assign(new Error('duplicate'),{databaseCode:'23505'});
   row=structuredClone(options.body);return [];
  }
  if(options.method==='PATCH'){
   patches++;
   const expected=Number(path.match(/revision=eq\.(\d+)/)[1]);
   if(row.revision!==expected)return [];
   row={...row,...structuredClone(options.body)};return [row];
  }
  return row?[structuredClone(row)]:[];
 };
 const call=(member,data,time=now)=>changePairShell({member,data,state,database,now:time});
 const starts=await Promise.allSettled([call(a,{op:'start'}),call(b,{op:'start'})]);
 assert.equal(starts.filter(x=>x.status==='fulfilled').length,2);
 assert.equal(starts[0].value.id,starts[1].value.id);
 const roundId=row.round.id;
 await Promise.all([call(a,{op:'pick',cup:1,roundId},now+8000),call(b,{op:'pick',cup:1,roundId},now+8000)]);
 assert.deepEqual(row.round.picks,{[a]:1,[b]:1});assert.ok(patches>=3);
 const submitted=await Promise.allSettled([call(a,{op:'confirm',cup:1,roundId},now+8000),call(b,{op:'confirm',cup:1,roundId},now+8000)]);
 assert.equal(submitted.filter(s=>s.status==='fulfilled').length,1);
 assert.equal(row.round.phase,'revealed');assert.equal(row.round.confirmed.length,1);
 await Promise.all([call(a,{op:'dismiss',roundId},now+9000),call(b,{op:'dismiss',roundId},now+9000)]);
 assert.equal(row,undefined);
 await call(b,{op:'start'},now+10000);
 const nextId=row.round.id;assert.notEqual(nextId,roundId);
 await assert.rejects(call(a,{op:'dismiss',roundId},now+11000),/다른 판/);
 assert.equal(row.round.id,nextId);
});
