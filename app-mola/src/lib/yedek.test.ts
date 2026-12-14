import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yedekMetni } from './yedek.ts';

test('yedek satırı ileride, geride ve aynı yerde', () => {
  const y = (farkKm: number) => yedekMetni({ ad: '[TESİS ADI]', farkKm, kw: 120 });
  assert.equal(y(9), 'Yedek: [TESİS ADI], 9 km sonra · 120 kW');
  assert.equal(y(-14), 'Yedek: [TESİS ADI], 14 km önce · 120 kW');
  assert.equal(y(0), 'Yedek: [TESİS ADI], aynı yerde · 120 kW');
  assert.match(yedekMetni({ ad: 'X', farkKm: 1, kw: 120, sapmaTahmini: true }), / · sapma tahmini$/);
  assert.match(yedekMetni({ ad: 'X', farkKm: 90, benzinle: true }), / · benzine geçmen gerekebilir$/);
});
