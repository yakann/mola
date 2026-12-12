import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sapmaMetni } from './sapma.ts';

test('ölçülen sapma 5 dk altında yazılmaz, tahmin her zaman işaretlenir', () => {
  assert.equal(sapmaMetni(4, false), null);
  assert.equal(sapmaMetni(8, false), '+8 dk sapma');
  assert.equal(sapmaMetni(8, true), '+8 dk sapma tahmini');
  assert.match(sapmaMetni(2, true)!, /sapma tahmini/i);
  assert.equal(sapmaMetni(undefined, undefined), null);
});
