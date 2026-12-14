import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saatEkle, sureMetni, sarjSuresi, dinlenmeMetni } from './sure.ts';

test('saate dakika eklenir ve çıkarılır, gece yarısı döner', () => {
  assert.equal(saatEkle('10:40', -48), '09:52');
  assert.equal(saatEkle('23:50', 20), '00:10');
  assert.equal(saatEkle('00:10', -20), '23:50');
});

test('dakika saat ve dakika olarak yazılır', () => {
  assert.equal(sureMetni(460), '7 sa 40 dk');
  assert.equal(sureMetni(120), '2 sa');
  assert.equal(sureMetni(45), '45 dk');
});

test('%80 üstü hedefte şarj süresi tahmini yazılır', () => {
  assert.equal(sarjSuresi(25, 80), '25 dk şarj');
  assert.equal(sarjSuresi(40, 90), '~40 dk şarj');
});

test('dinlenme alt yazısı', () => {
  assert.equal(dinlenmeMetni({ dakika: 15, yer: 'tesis', tuvalet: true }), '15 dk dinlen · tuvalet var');
  assert.match(dinlenmeMetni({ dakika: 15, yer: null }), /bulunamadı/);
});
