import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adjacent, audioGain, drinkLevel } from '../src/social.js';

test('curved lower seats remain adjacent; ends and host cannot form a pair',()=>{
  assert.equal(adjacent(4,5),true);assert.equal(adjacent(5,6),true);
  assert.equal(adjacent(0,10),false);assert.equal(adjacent(10,11),false);
});
test('mutual focus gates both incoming and outgoing sound including host',()=>{
  const me={id:'me',seat:3},left={id:'left',seat:2},right={id:'right',seat:4},host={id:'host',seat:11};
  const partners={me:'left',left:'me'};
  assert.equal(audioGain(me,left,partners),1);
  assert.equal(audioGain(me,right,partners),0);
  assert.equal(audioGain(right,me,partners),0);
  assert.equal(audioGain(host,me,partners),0);
  assert.equal(audioGain(me,left,partners,['left']),0);
});
test('drink fill uses the configured duration; warning only in final minute',()=>{
  assert.deepEqual(drinkLevel(1200),{fill:1,low:false});
  assert.equal(drinkLevel(2400).fill,1);assert.equal(drinkLevel(600).fill,.5);
  assert.equal(drinkLevel(61).low,false);assert.equal(drinkLevel(60).low,true);
  assert.equal(drinkLevel(0).fill,0);assert.equal(drinkLevel(-20).fill,0);
  assert.deepEqual(drinkLevel(10,true),{fill:1,low:false});
});
