import test from 'node:test';import assert from 'node:assert/strict';
import {barThemes,themeForBar} from '../src/bar-themes.js';
import {BAR_THEME_LABELS,BAR_OPERATIONS_DEFAULTS,validateBarOperations} from '../src/bar-operations.js';
import {secretDoorGeometry} from '../src/bar-scene.js';
test('all nine themes have named, distinct hinged doors with two clear walking lanes',()=>{
 assert.equal(barThemes.length,9);
 const doors=[];
 for(const {id} of barThemes){
  assert.ok(BAR_THEME_LABELS[id]);
  const closed=secretDoorGeometry(id,0),open=secretDoorGeometry(id,1);
  assert.notDeepEqual(open,closed);assert.ok(closed.length>50);
  assert.ok(open.flatMap(f=>f.points).flat().every(Number.isFinite));
  for(const lane of[-.5,.5]){
   const obstructions=open.filter(f=>Math.max(...f.points.map(p=>p[2]))>-6.1&&Math.min(...f.points.map(p=>p[1]))<1.6&&Math.max(...f.points.map(p=>p[1]))>1.2&&Math.min(...f.points.map(p=>p[0]))<lane&&Math.max(...f.points.map(p=>p[0]))>lane);
   assert.equal(obstructions.length,0,`${id}: walking lane ${lane}`);
  }
  doors.push(JSON.stringify(closed));
 }
 assert.equal(new Set(doors).size,barThemes.length);
 const roomThemes=barThemes.map(({id},i)=>({region:'서울',number:i+1,theme:id}));
 assert.deepEqual(validateBarOperations({...BAR_OPERATIONS_DEFAULTS,roomThemes}).roomThemes,roomThemes);
 assert.equal(new Set(Array.from({length:200},(_,i)=>themeForBar({region:'서울',number:i+1}).id)).size,9);
});
