import test from 'node:test';
import assert from 'node:assert/strict';
import {createPairGameLab} from '../server/pair-game-qa.js';
import {syncVisitClock,secondsOnVisitClock} from '../src/visit-clock.js';

function fixture(){
 let time=100_000;
 const lab=createPairGameLab({clock:()=>time});
 return {lab,advance:ms=>{time+=ms;},time:()=>time,act:(role,action,data={})=>lab.request(role,{action,data})};
}

test('three guests count down against one fixed deadline through heartbeats and game starts',()=>{
 const {lab,advance,act}=fixture();
 const initial=lab.snapshot('a'),deadline=initial.visit.clockEndMs;
 let clock=syncVisitClock(null,initial,0);
 assert.equal(initial.rooms[0].count,3);assert.equal(initial.visit.soloPaused,false);
 let received=0;
 for(const delta of [400,600,1300,700,2500]){
  advance(delta);received+=delta;
  const state=act('a','heartbeat').state;
  assert.equal(state.visit.clockEndMs,deadline);
  clock=syncVisitClock(clock,state,received,'heartbeat');
  assert.equal(secondsOnVisitClock(clock,received),1200-Math.floor(received/1000));
 }
 for(const role of ['a','b','c'])assert.equal(lab.snapshot(role).visit.seconds,1195);
 act('a','shell-game',{op:'start'});
 advance(2500);
 assert.equal(lab.snapshot('a').visit.seconds,1192);
 assert.equal(lab.snapshot('a').visit.clockEndMs,deadline);
 const order=act('a','order',{drinkId:'highball'}).state;
 assert.equal(order.visit.clockEndMs,deadline+1200_000);
 assert.equal(order.member.balance,9500);
 assert.equal(lab.snapshot('b').visit.clockEndMs,deadline);
});

test('one public guest pauses while two have an independent room clock, then all resume preserved time',()=>{
 const {lab,advance,act}=fixture();
 lab.reset('bar-pair-all');
 advance(10_000);assert.equal(lab.snapshot('a').visit.seconds,1190);
 const invited=act('a','secret-room',{op:'invite',targetId:'pair-qa-b'}).state.secretRoom;
 advance(1000);act('b','secret-room',{op:'accept',id:invited.id});
 const saved=lab.snapshot('a').visit.seconds;
 advance(10_000);assert.equal(lab.snapshot('a').secretRoom.phase,'departing');
 advance(6000);assert.equal(lab.snapshot('a').secretRoom.phase,'connecting');
 act('a','secret-room',{op:'ready',id:invited.id});act('b','secret-room',{op:'ready',id:invited.id});
 const roomDeadline=lab.snapshot('a').visit.clockEndMs;
 const publicTime=lab.snapshot('c').visit.seconds;
 advance(5000);
 for(const role of ['a','b']){
  const state=lab.snapshot(role);assert.equal(state.visit.seconds,1195);assert.equal(state.visit.clockEndMs,roomDeadline);
  assert.equal(state.guests.length+1,2);assert.equal(state.rooms[0].count,1);
 }
 const alone=lab.snapshot('c');assert.equal(alone.visit.soloPaused,true);assert.equal(alone.visit.clockEndMs,null);assert.equal(alone.visit.seconds,publicTime);
 act('b','secret-room',{op:'order',id:invited.id,drinkId:'wine',expectedMinutes:20,expectedPrice:3000,requestId:'10000000-0000-4000-8000-000000000001'});
 assert.equal(lab.snapshot('a').visit.clockEndMs,roomDeadline+1200_000);
 advance(5000);assert.equal(lab.snapshot('a').visit.seconds,2390);
 act('a','secret-room',{op:'leave',id:invited.id});
 for(const role of ['a','b'])assert.equal(lab.snapshot(role).visit.seconds,saved);
 assert.equal(lab.snapshot('c').visit.seconds,publicTime);
 assert.equal(lab.snapshot('a').rooms[0].count,3);
 advance(7000);
 for(const role of ['a','b'])assert.equal(lab.snapshot(role).visit.seconds,saved-7);
 assert.equal(lab.snapshot('c').visit.seconds,publicTime-7);
});

test('greeting cancellation preserves time, and leaving one person alone pauses their countdown',()=>{
 const {lab,advance,act}=fixture();
 advance(2000);const id=act('a','secret-room',{op:'invite',targetId:'pair-qa-b'}).state.secretRoom.id;
 act('b','secret-room',{op:'accept',id});const saved=lab.snapshot('a').visit.seconds;
 advance(5000);act('a','secret-room',{op:'cancel',id});
 assert.equal(lab.snapshot('a').visit.seconds,saved);
 advance(3000);assert.equal(lab.snapshot('a').visit.seconds,saved-3);
 act('b','leave');act('c','leave');
 const alone=lab.snapshot('a');assert.equal(alone.rooms[0].count,1);assert.equal(alone.visit.soloPaused,true);
 advance(60_000);assert.equal(lab.snapshot('a').visit.seconds,alone.visit.seconds);
});


test('independent magic rounds survive another player finishing or moving',()=>{
 const {lab,act}=fixture();lab.reset('bar-pair-all');
 const a=act('a','table-magic',{op:'start',personal:true}).result;
 const b=act('b','table-magic',{op:'start',personal:true}).result;
 assert.equal(lab.snapshot('c').tableMagics.length,2);
 assert.throws(()=>act('c','table-magic',{op:'cancel',roundId:a.id,version:0}),/다른 손님/);
 act('a','move',{seat:3});assert.equal(lab.snapshot('c').tableMagics.length,1);
 assert.equal(lab.snapshot('b').tableMagic.id,b.id);
 act('b','table-magic',{op:'cancel',roundId:b.id,version:0});assert.equal(lab.snapshot('c').tableMagics.length,0);
});
