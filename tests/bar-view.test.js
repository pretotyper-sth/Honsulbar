import test from 'node:test';
import assert from 'node:assert/strict';
import {BAR_VIEWS,normalizeBarView} from '../src/bar-view.js';
test('the bar offers only first and third person and old 2D links return to third person',()=>{
 assert.deepEqual(BAR_VIEWS.map(([id])=>id),['third','first']);
 assert.equal(normalizeBarView('first'),'first');
 for(const view of ['third','flat',undefined,'invalid'])assert.equal(normalizeBarView(view),'third');
});
