import test from 'node:test';
import assert from 'node:assert/strict';
import {newShellRound,shellAction,shellPublic,shellPositions,SHELL_SHUFFLE_MS} from '../src/shell-game.js';
import {createPairGameLab} from '../server/pair-game-qa.js';
const make=()=>newShellRound({id:'round1',players:['a','b'],seats:[4,5],seed:42,ball:1,now:1000});
const pick=(r,who,cup)=>shellAction(r,who,{op:'pick',cup,roundId:r.id},6000);
const confirm=(r,who)=>shellAction(r,who,{op:'confirm',cup:r.picks[who],roundId:r.id},6000);
test('personal cups accept one player, hide the answer, and isolate simultaneous solo rounds',()=>{
 let now=10000;const lab=createPairGameLab({clock:()=>now});lab.reset('bar-pair-shell-offer');
 assert.equal(lab.snapshot('a').qaShellOffer,true);assert.equal(lab.snapshot('b').qaShellOffer,false);
 const action=(role,op,data={})=>lab.request(role,{action:'shell-game',data:{op,personal:true,...data}});
 const first=action('a','start').result,second=action('b','start').result;
 assert.equal(lab.snapshot('c').shellGames.length,2);assert.notEqual(first.id,second.id);assert.equal(first.answer,undefined);assert.deepEqual(first.players,['pair-qa-a']);
 now+=8000;action('a','pick',{roundId:first.id,cup:0});const revealed=action('a','confirm',{roundId:first.id,cup:0}).result;
 assert.equal(revealed.phase,'revealed');assert.equal(typeof revealed.answer,'number');
 action('a','cancel',{roundId:first.id});assert.equal(lab.snapshot('c').shellGames.length,1);assert.equal(lab.snapshot('b').shellGames[0].id,second.id);
 assert.throws(()=>action('c','pick',{roundId:second.id,cup:0}),/끝났/);
 lab.request('b',{action:'move',data:{seat:7}});assert.equal(lab.snapshot('c').shellGames.length,0);
});
test('all cup paths agree across clients and carry the previewed ball to the authoritative answer',()=>{
 for(let seed=0;seed<100;seed++){
  const round=newShellRound({id:'r',players:['a','b'],seats:[0,1],seed,ball:seed%3,now:0});
  const positions=shellPositions(seed,SHELL_SHUFFLE_MS);
  assert.deepEqual(positions.map(p=>p.x).sort(),[0,1,2]);
  assert.equal(positions[round.initialBall].x,round.ball);
  assert.deepEqual(positions,shellPositions(seed,SHELL_SHUFFLE_MS));
 }
});
test('answer stays hidden until both players agree and either player submits; stale votes cannot reveal',()=>{
 let round=make();
 assert.equal(shellPublic(round,1100).previewCup,round.initialBall);
 assert.equal(shellPublic(round,6000).previewCup,undefined);
 assert.equal(shellPublic(round,6000).answer,undefined);
 assert.equal(shellPublic(round,6000).ball,undefined);
 assert.equal(shellPublic(round,6000).initialBall,undefined);
 assert.throws(()=>shellAction(round,'a',{op:'pick',cup:0,roundId:round.id},2000),/섞고/);
 round=pick(round,'a',0);round=pick(round,'b',1);
 assert.throws(()=>confirm(round,'a'),/같은 컵/);
 round=pick(round,'b',0);
 assert.equal(round.phase,'playing');
 round=pick(round,'b',2);assert.deepEqual(round.confirmed,[]);
 assert.throws(()=>confirm(round,'a'),/같은 컵/);
 round=pick(round,'a',2);round=confirm(round,'a');assert.deepEqual(round.confirmed,['a']);
 assert.equal(round.phase,'revealed');assert.equal(shellPublic(round,6000).answer,round.ball);assert.equal(round.correct,round.ball===2);
});
test('spectators, stale rounds, invalid cups, expired rounds and duplicate confirms cannot reveal a round',()=>{
 let r=make();assert.throws(()=>pick(r,'observer',0),/구경/);
 assert.throws(()=>pick(r,'a',3),/세 컵/);
 assert.throws(()=>shellAction(r,'a',{op:'pick',cup:0,roundId:'old'},6000),/끝났/);
 assert.throws(()=>shellAction(r,'a',{op:'pick',cup:0,roundId:r.id},200000),/끝났/);
 r=pick(pick(r,'a',0),'b',0);r=confirm(r,'a');assert.equal(r.phase,'revealed');assert.throws(()=>confirm(r,'b'),/끝났/);assert.equal(r.confirmed.length,1);
});
test('shared QA shows the same picks and result to both players and spectators and cancels on departure',()=>{
 const lab=createPairGameLab();lab.reset('bar-pair-ready');
 let a=lab.snapshot('a'),b=lab.snapshot('b'),c=lab.snapshot('c');
 assert.deepEqual(a.shellGames,b.shellGames);assert.deepEqual(a.shellGames,c.shellGames);
 const game=b.shellGames[0],cup=game.picks[b.member.id];
 assert.throws(()=>lab.request('c',{action:'shell-game',data:{op:'confirm',roundId:game.id,cup}}),/1:1/);
 lab.request('b',{action:'shell-game',data:{op:'confirm',roundId:game.id,cup}});
 a=lab.snapshot('a');assert.equal(a.shellGames[0].correct,true);assert.deepEqual(a.shellGames,lab.snapshot('c').shellGames);assert.equal(a.shellGames[0].confirmed.length,1);
 lab.request('b',{action:'leave'});assert.equal(lab.snapshot('a').shellGames.length,0);assert.equal(lab.snapshot('c').shellGames.length,0);
});

test('an invalid occupied move preserves the conversation and game; a valid move cancels them',()=>{
 const lab=createPairGameLab();lab.reset('bar-pair-ready');
 assert.throws(()=>lab.request('a',{action:'move',data:{seat:5}}),/빈자리/);
 assert.equal(lab.snapshot('a').shellGames.length,1);
 lab.request('a',{action:'move',data:{seat:3}});
 assert.equal(lab.snapshot('a').shellGames.length,0);assert.deepEqual(lab.snapshot('a').partners,{});
});

test('a finished round stays for exactly one minute from the result, then expires',()=>{
 let round=pick(pick(make(),'a',1),'b',1);
 round=shellAction(round,'a',{op:'confirm',cup:1,roundId:round.id},120000);
 assert.equal(round.endedAt,120000);assert.equal(round.expiresAt,180000);
 assert.ok(shellPublic(round,179999));assert.equal(shellPublic(round,180000),null);
});
test('either participant can dismiss a finished round for all views and start again; active and stale rounds are protected',()=>{
 const lab=createPairGameLab();lab.reset('bar-pair-ready');
 let game=lab.snapshot('a').shellGames[0];
 assert.throws(()=>shellAction({...game,expiresAt:Date.now()+60000},'pair-qa-a',{op:'dismiss',roundId:game.id}),/마친 뒤/);
 const cup=game.picks['pair-qa-a'];
 lab.request('a',{action:'shell-game',data:{op:'confirm',cup,roundId:game.id}});
 assert.throws(()=>shellAction(lab.snapshot('a').shellGames[0],'pair-qa-c',{op:'dismiss',roundId:game.id}),/구경/);
 lab.request('b',{action:'shell-game',data:{op:'dismiss',roundId:game.id}});
 for(const role of ['a','b','c'])assert.equal(lab.snapshot(role).shellGames.length,0);
 lab.request('a',{action:'shell-game',data:{op:'start'}});
 assert.notEqual(lab.snapshot('b').shellGames[0].id,game.id);
 assert.throws(()=>lab.request('b',{action:'shell-game',data:{op:'dismiss',roundId:game.id}}),/다른 판/);
 assert.equal(lab.snapshot('c').shellGames.length,1);
});

test('either participant can cancel an active game, spectators and stale requests cannot',()=>{
 const lab=createPairGameLab();lab.request('a',{action:'shell-game',data:{op:'start'}});
 const game=lab.snapshot('a').shellGames[0];
 assert.throws(()=>shellAction(game,'pair-qa-c',{op:'cancel',roundId:game.id}),/구경/);
 assert.throws(()=>shellAction(game,'pair-qa-a',{op:'cancel',roundId:'stale'}),/다른 판/);
 lab.request('b',{action:'shell-game',data:{op:'cancel',roundId:game.id}});
 for(const role of ['a','b','c'])assert.deepEqual(lab.snapshot(role).shellGames,[]);
 lab.request('a',{action:'shell-game',data:{op:'start'}});assert.ok(lab.snapshot('a').shellGames[0]);
});
