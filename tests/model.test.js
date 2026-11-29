import { test } from 'node:test';
import assert from 'node:assert/strict';
import { proximity } from '../src/model.js';

test('distance uses physical neighbors along the U and host hears all', () => {
  assert.equal(proximity(3,4), 1);
  assert.equal(proximity(3,5), .25);
  assert.equal(proximity(3,6), .05);
  assert.equal(proximity(3,8), 0);
  assert.equal(proximity(11,0), 1);
});
