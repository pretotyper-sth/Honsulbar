import test from 'node:test';import assert from 'node:assert/strict';
import {tableGameAvailability as available,showTableMagic,pickTableGameOffer} from '../src/table-games.js';
const base={inside:true,alone:true,paired:false};
test('cup game and solo game suppress cards and all competing start actions',()=>{
 for(const occupied of [{cups:true},{waiting:true}]){
  const state=available({...base,...occupied});assert.equal(state.showMagic,false);assert.equal(state.canStartMagic,false);assert.equal(state.soloEnabled,false);assert.equal(state.cupEnabled,false);
 }
 const magic=available({...base,magic:true});assert.equal(magic.showMagic,true);assert.equal(magic.canStartMagic,false);assert.equal(magic.soloEnabled,false);
});
test('waiting games are solo only, paired games require a partner, and movement blocks all entries',()=>{
 assert.equal(available(base).soloEnabled,true);
 assert.equal(available({...base,alone:false}).soloEnabled,false);
 assert.equal(available({...base,alone:false,paired:true}).cupEnabled,true);
 for(const override of [{inside:false},{paused:true},{transition:true}])assert.deepEqual(available({...base,...override}),{showMagic:false,canStartMagic:false,soloEnabled:false,cupEnabled:false,personalCupEnabled:false});
});

test('an idle empty table never displays cards without a boredom offer',()=>{
 assert.equal(showTableMagic(true,null,false),false);assert.equal(showTableMagic(true,null,true),true);
 assert.equal(showTableMagic(false,{id:'active'},true),false);assert.equal(showTableMagic(true,{id:'active'},false),true);
});

test('another guest’s magic allows an independent start while coupled cups remain exclusive',()=>{const state=available({...base,alone:false,paired:true,magic:false,anyMagic:true});assert.equal(state.canStartMagic,true);assert.equal(state.cupEnabled,false);});
test('one available game is offered at a time and personal cups do not require a partner',()=>{
 assert.equal(pickTableGameOffer(true,true,()=>0),'magic');assert.equal(pickTableGameOffer(true,true,()=>.45),'cups');assert.equal(pickTableGameOffer(true,true,()=>.99),'dice');
 assert.equal(pickTableGameOffer(false,true,()=>0),'cups');assert.equal(pickTableGameOffer(false,true,()=>.99),'dice');assert.equal(pickTableGameOffer(true,false),'magic');assert.equal(pickTableGameOffer(false,false),null);
 assert.equal(available(base).personalCupEnabled,true);
 assert.equal(available({...base,cups:true,ownCups:false}).personalCupEnabled,true);
 for(const extra of [{cups:true},{magic:true},{waiting:true},{paused:true}])assert.equal(available({...base,...extra}).personalCupEnabled,false);
});
