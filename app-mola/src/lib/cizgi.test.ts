import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cizgiCoz } from './cizgi.ts';

test('Google örnek çizgisi çözülür', () => {
  assert.deepEqual(cizgiCoz('_p~iF~ps|U_ulLnnqC_mqNvxq`@'), [
    { lat: 38.5, lon: -120.2 },
    { lat: 40.7, lon: -120.95 },
    { lat: 43.252, lon: -126.453 },
  ]);
  assert.deepEqual(cizgiCoz(''), []);
});
