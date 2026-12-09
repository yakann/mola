import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kisaAd } from './kisaAd.ts';

test('elle yazılan ve Google önerisi adlar', () => {
  assert.equal(kisaAd('İstanbul, Kadıköy'), 'Kadıköy');
  assert.equal(kisaAd('Ankara'), 'Ankara');
  assert.equal(kisaAd('Kaleiçi, Muratpaşa/Antalya, Türkiye'), 'Kaleiçi');
  assert.equal(kisaAd('Kadıköy/İstanbul, Türkiye'), 'Kadıköy');
});
