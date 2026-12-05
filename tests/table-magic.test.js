import test from 'node:test';
import assert from 'node:assert/strict';
import {changeMagic,magicPublic,magicContextValid,magicRows,shouldOfferMagic,magicAnchorSeats,MAGIC_REVEAL_WAIT_MS,MAGIC_RESULT_MS} from '../src/table-magic.js';
const people=[{id:'a',visitId:'va',seat:4},{id:'b',visitId:'vb',seat:5},{id:'c',visitId:'vc',seat:8}];
const base=()=>({people,partners:{},id:'round-1',cards:[7,1,6,2,5,0,4,3]});
const send=(record,actor,data,ctx=base(),now=100_000)=>changeMagic(record,actor,{roundId:record?.round?.id,version:record?.round?.version,...data},ctx,now);
test('all eight mental cards are found with three choices, spectators see the same layout',()=>{
 for(let card=0;card<8;card++) {
  let r=send({},'a',{op:'start'});r=send(r,'a',{op:'ready'},base(),101_000);
  for(let step=0;step<3;step++) {
   assert.ok(magicRows(r.round.cards,step)[(card>>step)&1].includes(card));
   assert.equal(magicPublic(r,101_000+step*1000).answer,undefined);
   r=send(r,'a',{op:'choose',row:(card>>step)&1},base(),102_000+step*1000);
  }
  assert.equal(magicPublic(r,104_001).answer,card);
  assert.equal(magicPublic(r,104_000+60_000).answer,card);
  assert.equal(magicPublic(r,104_000+MAGIC_REVEAL_WAIT_MS),null);
  r=send(r,'a',{op:'confirm',correct:true},base(),104_000+65_000);
  assert.equal(magicPublic(r,169_001).correct,true);
  assert.equal(magicPublic(r,169_000+MAGIC_RESULT_MS),null);
 }
});
test('spectators and stale/double inputs cannot advance or cancel a round',()=>{
 let r=send({},'a',{op:'start'});
 assert.throws(()=>send(r,'b',{op:'ready'}),/다른 손님/);
 assert.throws(()=>send(r,'b',{op:'cancel'}),/끝낼 수/);
 assert.throws(()=>send(r,'a',{op:'ready',version:-1}),/바뀌었/);
 r=send(r,'a',{op:'ready'},base(),101_000);
 assert.throws(()=>send(r,'a',{op:'choose',row:0},base(),101_001),/펼치고/);
 assert.throws(()=>send(r,'a',{op:'choose',row:3},base(),102_000),/줄을/);
 assert.throws(()=>send(r,'a',{op:'choose',row:0},base(),131_000),/바뀌었/);
});
test('couple magic independently reveals every pair of mental cards with shared stages',()=>{
 const ctx={...base(),partners:{a:'b',b:'a'}};
 for(let mine=0;mine<8;mine++)for(let peer=0;peer<8;peer++){
  let r=send({},'a',{op:'start'},ctx);
  assert.equal(r.round.phase,'ready');assert.deepEqual(r.round.players,['a','b']);
  r=send(r,'b',{op:'ready'},ctx,102_000);
  assert.throws(()=>send(r,'c',{op:'choose',row:0},ctx,103_000),/다른 손님/);
  for(let step=0;step<3;step++){
   const time=103_000+step*1000,version=r.round.version;
   r=send(r,'a',{op:'choose',row:(mine>>step)&1},ctx,time);
   assert.throws(()=>send(r,'a',{op:'confirm-row'},ctx,time),/모두/);
   r=send(r,'b',{op:'choose',row:(peer>>step)&1,version,phase:'choosing',step},ctx,time);
   assert.equal(r.round.step,step);
   assert.equal(magicPublic(r,time).answers,undefined);
   assert.equal(magicPublic(r,time).candidatesByPlayer,undefined);
   r=send(r,step%2?'a':'b',{op:'confirm-row'},ctx,time);
  }
  assert.deepEqual(magicPublic(r,106_000).answers,{a:mine,b:peer});
  r=send(r,'a',{op:'confirm',correct:true},ctx,166_000);assert.equal(r.round.correct,undefined);
  assert.deepEqual(magicPublic(r,226_000).answers,{a:mine,b:peer});
  r=send(r,'b',{op:'confirm',correct:true},ctx,226_000);assert.equal(r.round.correct,true);
  assert.equal(magicContextValid(r.round,people,{a:'b',b:'a'}),true);
  assert.equal(magicContextValid(r.round,people,{}),false);
 }
});

test('a solo offer stays in front of its player regardless of occupied neighbors',()=>{
 const self={id:'me',seat:4},left={id:'l',seat:3},right={id:'r',seat:5};
 assert.deepEqual(magicAnchorSeats(4,[self]),[4]);
 assert.deepEqual(magicAnchorSeats(4,[self,left]),[4]);
 assert.deepEqual(magicAnchorSeats(4,[self,right]),[4]);
 assert.deepEqual(magicAnchorSeats(4,[self,left,right]),[4]);
 assert.deepEqual(magicAnchorSeats(4,[self,{...right,away:true},left]),[4]);
 assert.deepEqual(magicAnchorSeats(4,[self,right],[{seats:[5,4]}]),[4]);
 assert.deepEqual(magicAnchorSeats(11,[{seat:10},{seat:11}]),[11]);
});
test('round placement uses actual participants instead of a suggested neighboring gap',()=>{
 const solo=send({},'a',{op:'start'},{...base(),personal:true,anchorSeats:[4,5]});
 assert.deepEqual(solo.round.anchorSeats,[4]);
 const couple=send({},'a',{op:'start'},{...base(),partners:{a:'b',b:'a'},anchorSeats:[4]});
 assert.deepEqual(couple.round.anchorSeats,[4,5]);
});

test('revealed cards can be closed explicitly while awaiting a verdict',()=>{
 let r=send({},'a',{op:'start'});r=send(r,'a',{op:'ready'},base(),101_000);
 for(let step=0;step<3;step++)r=send(r,'a',{op:'choose',row:0},base(),102_000+step*1000);
 r=send(r,'a',{op:'cancel'},base(),170_000);
 assert.equal(magicPublic(r,170_000),null);
});

test('either readiness starts once and stale inputs never skip a stage',()=>{
 const ctx={...base(),partners:{a:'b',b:'a'}};
 let r=send({},'a',{op:'start'},ctx);
 assert.equal(send(r,'b',{op:'start'},ctx).round.id,r.round.id);
 const version=r.round.version;
 r=send(r,'a',{op:'ready'},ctx,101_000);
 assert.equal(r.round.phase,'choosing');
 assert.equal(send(r,'b',{op:'ready',version,phase:'ready',step:0},ctx,102_000).round.step,0);
 r=send(r,'a',{op:'choose',row:0},ctx,102_000);
 r=send(r,'b',{op:'choose',row:0},ctx,102_000);
 const old=r.round.version;
 r=send(r,'a',{op:'confirm-row'},ctx,102_000);
 assert.equal(r.round.step,1);
 assert.throws(()=>send(r,'b',{op:'choose',row:1,version:old,phase:'choosing',step:0},ctx,103_000),/바뀌었/);
});
test('table occupancy, cooldown and visit/seat changes are respected',()=>{
 const r=send({},'a',{op:'start'});
 assert.throws(()=>send(r,'b',{op:'start'}),/테이블 게임/);
 const ended=send(r,'a',{op:'cancel'},base(),101_000);
 assert.throws(()=>send(ended,'b',{op:'start'},base(),120_000),/잠시 대화/);
 assert.throws(()=>send(ended,'a',{op:'start'},base(),140_000),/이야기/);
 assert.ok(send(ended,'b',{op:'start'},base(),140_000));
 assert.throws(()=>send({},'a',{op:'start'},{...base(),shellBusy:true}),/테이블 게임/);
 assert.equal(magicContextValid(r.round,people,{}),true);
 assert.equal(magicContextValid(r.round,people.map(p=>p.id==='a'?{...p,seat:3}:p),{}),false);
 assert.equal(magicContextValid(r.round,people.map(p=>p.id==='a'?{...p,visitId:'new'}:p),{}),false);
 assert.equal(magicContextValid(r.round,people,{a:'b',b:'a'}),false);
});
test('quiet inactivity can offer magic; conversation, other actions and repeat offers suppress it',()=>{
 const ctx={soloMs:0,idleMs:65_000,hasAvailableGuest:false,audibleSpeech:false,blocked:false,offered:false};
 assert.equal(shouldOfferMagic(ctx),true);
 assert.equal(shouldOfferMagic({...ctx,hasAvailableGuest:true}),true);
 for(const override of [{audibleSpeech:true},{blocked:true},{offered:true}])assert.equal(shouldOfferMagic({...ctx,...override}),false);
 assert.equal(shouldOfferMagic({...ctx,soloMs:30_000,idleMs:0}),true);
});

test('shared reactions reach spectators without changing private voice peers',async()=>{
 const {voicePeerIds,reactionPeerIds}=await import('../src/social.js');
 const guests=[{id:'b'},{id:'c'},{id:'d'}],partners={me:'b',b:'me'},blocked=new Set(['d']);
 assert.deepEqual(voicePeerIds(guests,partners,blocked),['b']);
 assert.deepEqual(reactionPeerIds(guests,partners,blocked,true),['b','c']);
 assert.deepEqual(reactionPeerIds(guests,partners,blocked,false),['b']);
});

test('private-room selection starts for both people immediately and either can cancel',()=>{
 const context={...base(),partners:{a:'b',b:'a'},privateRoom:true};
 let record=send({},'a',{op:'start'},context);
 assert.equal(record.round.phase,'ready');assert.equal(record.round.controller,'a');assert.deepEqual(record.round.players,['a','b']);
 assert.equal(send(record,'b',{op:'start'},context).round.id,record.round.id);
 record=send(record,'b',{op:'cancel',roundId:record.round.id,version:record.round.version},context);
 assert.equal(record.round.phase,'ended');
 assert.equal(send(record,'b',{op:'start'},context).round.phase,'ready');
});
