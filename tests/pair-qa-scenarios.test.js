import test from 'node:test';import assert from 'node:assert/strict';
import {createPairGameLab} from '../server/pair-game-qa.js';
import {PAIR_QA_GROUPS,pairQaOptions} from '../src/qa/pair-scenarios.js';
import {barThemes} from '../src/bar-themes.js';
const cases=PAIR_QA_GROUPS.flatMap(([,cases])=>cases);
test('every theme QA uses the shared room with working secret-room features',()=>{
 const lab=createPairGameLab();
 for(const {id} of barThemes){const state=lab.request('a',{action:'lab-reset',data:{scenario:`bar-pair-theme-${id}`}}).state;assert.equal(state.qaTheme,id);assert.equal(state.secretRoomEnabled,true);assert.equal(state.guests.length,2);}
});
test('every listed case prepares an actionable shared state and opening a second screen does not reset it',()=>{
 let now=100000;const lab=createPairGameLab({clock:()=>now});
 assert.equal(new Set(cases.map(c=>c[0])).size,cases.length);
 for(const [id] of cases){
  const initial=lab.request('a',{action:'lab-reset',data:{scenario:id}}).state;
  assert.equal(initial.qaScenario,id);assert.ok(initial.visit&&!initial.visit.away,id);
  now+=1000;const peer=lab.request('b',{action:'lab-prepare',data:{scenario:id}}).state;
  assert.equal(peer.qaScenario,id);assert.equal(lab.snapshot('a').visit.seconds,initial.visit.soloPaused?initial.visit.seconds:initial.visit.seconds-1,id);
 }
});
test('secret fixtures prepare invitation, greeting, active clocks, decline lists and standalone connection readiness',()=>{
 let now=100000;const lab=createPairGameLab({clock:()=>now});const load=id=>lab.request('a',{action:'lab-reset',data:{scenario:'bar-pair-secret-'+id}}).state;
 assert.equal(load('invite').secretRoom,null);assert.equal(pairQaOptions('bar-pair-secret-invite').start,'secret-invite');
 const received=load('receive');assert.equal(received.secretRoom.receiver,received.member.id);
 const greeting=load('greeting');assert.equal(greeting.secretRoom.phase,'greeting');
 now+=10000;assert.equal(lab.snapshot('a').secretRoom.phase,'departing');now+=6000;
 const connecting=lab.snapshot('a');assert.equal(connecting.secretRoom.phase,'connecting');
 const active=lab.request('a',{action:'secret-room',data:{op:'ready',id:connecting.secretRoom.id}}).state;
 assert.equal(active.secretRoom.phase,'active');assert.equal(active.guests.length,1);
 assert.equal(load('active').visit.seconds,1200);assert.equal(load('timeout').visit.seconds,5);
 assert.equal(load('blocked').secretDeclines[0].permanent,true);assert.equal(load('reverse').secretRoom,null);
 load('watch');now+=6000;assert.equal(lab.snapshot('a').secretRoom,null);assert.equal(lab.snapshot('a').rooms[0].count,1);
});
test('magic fixtures publish only on start, expose real controls, allow parallel play and respect cups',()=>{
 const lab=createPairGameLab({clock:()=>100000});const load=id=>lab.request('a',{action:'lab-reset',data:{scenario:'bar-pair-magic-'+id}}).state;
 const offer=load('offer');assert.equal(offer.qaMagicOffer,true);assert.equal(offer.tableMagics.length,0);assert.equal(lab.snapshot('b').qaMagicOffer,false);
 assert.equal(load('public').tableMagic.controller,'pair-qa-a');assert.equal(load('choosing').tableMagic.phase,'choosing');
 assert.equal(load('result').tableMagic.phase,'revealed');assert.equal(load('watch').tableMagic.controller,'pair-qa-b');
 assert.equal(load('parallel').tableMagics.length,2);assert.equal(load('private').tableMagic.receiver,'pair-qa-a');
 assert.equal(load('couple').tableMagic.phase,'ready');assert.equal(load('room').secretRoom.phase,'active');
 const blocked=load('blocked');assert.equal(blocked.tableMagics.length,0);assert.equal(blocked.shellGames.length,1);
 assert.equal(pairQaOptions('bar-pair-magic-flat-return').view,'third');
});

test('leaving and re-entering restores remaining time, picks a vacant seat and never double-charges',()=>{
 let now=100000;const lab=createPairGameLab({clock:()=>now}),act=(role,action,data={})=>lab.request(role,{action,data}).state;lab.reset('bar-pair-all');
 const before=lab.snapshot('a');act('a','leave');now+=3000;
 act('b','move',{seat:before.visit.seat});const rejoined=act('a','enter',{region:'서울',number:17});
 assert.equal(rejoined.visit.away,false);assert.notEqual(rejoined.visit.seat,before.visit.seat);assert.equal(rejoined.visit.seconds,before.visit.seconds-3);assert.equal(rejoined.member.balance,before.member.balance);
 act('a','leave');now+=1200000;assert.throws(()=>act('a','enter',{region:'서울',number:17}),/음료/);
 const paid=act('a','enter',{region:'서울',number:17,drinkId:'highball'});assert.equal(paid.visit.seconds,1200);assert.equal(paid.member.balance,before.member.balance-500);
 assert.equal(act('a','enter',{region:'서울',number:17,drinkId:'highball'}).member.balance,paid.member.balance);
});
