import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemoEngine} from '../src/qa/demo-engine.js';
test('one visitor can play a separate mental card while the virtual guest responds',()=>{
 let now=100000;const demo=createDemoEngine({clock:()=>now});
 const call=(action,data={},role='a')=>demo.request(role,{action,data});
 call('lab-reset',{scenario:'bar-pair-magic-couple'});
 let r=call('state').state.tableMagic;
 call('table-magic',{op:'ready',roundId:r.id,version:r.version});
 for(let step=0;step<3;step++){
  now+=2000;demo.tick();now+=1500;demo.tick();
  r=call('state').state.tableMagic;
  assert.equal(r.picks['pair-qa-b'],(5>>step)&1);
  r=call('table-magic',{op:'choose',row:(2>>step)&1,roundId:r.id,version:r.version}).state.tableMagic;
  r=call('table-magic',{op:'confirm-row',roundId:r.id,version:r.version}).state.tableMagic;
 }
 assert.deepEqual(r.answers,{'pair-qa-b':5,'pair-qa-a':2});
 now+=500;demo.tick();now+=1500;demo.tick();
 assert.equal(call('state').state.tableMagic.verdicts['pair-qa-b'],true);
 const balance=call('state').state.member.balance;
 assert.equal(call('lab-topup').state.member.balance,balance+50000);
});
test('automatic secret invitations enter and return, while manual mode never accepts for the visitor',()=>{
 let now=100000;const demo=createDemoEngine({clock:()=>now});
 const call=(action,data={})=>demo.request('a',{action,data});
 call('lab-reset',{scenario:'bar-pair-secret-invite'});
 call('secret-room',{op:'invite',targetId:'pair-qa-b'});
 demo.tick();now+=1500;demo.tick();assert.equal(call('state').state.secretRoom.phase,'greeting');
 now+=10001;demo.tick();now+=6001;demo.tick();assert.equal(call('state').state.secretRoom.phase,'active');
 call('secret-room',{op:'leave',id:call('state').state.secretRoom.id});
 assert.equal(call('state').state.secretRoom,null);
 call('lab-reset',{scenario:'bar-pair-secret-invite'});call('demo-auto',{enabled:false});call('secret-room',{op:'invite',targetId:'pair-qa-b'});
 demo.tick();now+=2000;demo.tick();assert.equal(call('state').state.secretRoom.phase,'invited');
});
test('virtual partner makes an independent dice choice and the visitor can reveal without a second confirmation',()=>{
 let now=100000;const demo=createDemoEngine({clock:()=>now});const call=(action,data={})=>demo.request('a',{action,data});
 call('lab-reset',{scenario:'bar-pair-dice-couple'});let r=call('state').state.shellGames[0];
 call('shell-game',{op:'pick',cup:1,roundId:r.id});now+=1;demo.tick();now+=1500;demo.tick();
 r=call('state').state.shellGames[0];assert.equal(r.picks['pair-qa-b'],r.seed%2);
 const peerPick=r.picks['pair-qa-b'];call('shell-game',{op:'pick',cup:1-peerPick,roundId:r.id});now+=2000;demo.tick();assert.equal(call('state').state.shellGames[0].picks['pair-qa-b'],peerPick);
 call('shell-game',{op:'confirm',cup:1-peerPick,roundId:r.id});r=call('state').state.shellGames[0];assert.equal(r.phase,'rolling');assert.equal(r.answer,undefined);
 now+=2000;r=call('state').state.shellGames[0];assert.equal(r.phase,'revealed');assert.equal(r.confirmed.length,1);assert.ok(r.answer>=1&&r.answer<=6);
});
