import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fiyatMetni } from './fiyat.ts';

test('fiyat yoksa yer tutucu, varsa tarihiyle', () => {
  assert.equal(fiyatMetni(null), '₺[FİYAT]/kWh');
  assert.equal(fiyatMetni(5), '₺[FİYAT]/kWh');
  assert.equal(fiyatMetni(5.5, '2000-01-02'), '₺5,50/kWh · doğrulama 02.01.2000');
});
