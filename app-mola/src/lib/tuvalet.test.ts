import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kayittanBildirimler, ondekiTuvaletler, temizlikMetni } from './tuvalet.ts';

test('temizlik rozeti ne zaman bildirildiğini söyler', () => {
  const simdi = 1_000 * 3600_000;
  const m = (saatOnce: number) => temizlikMetni({ durum: 'temiz', zaman: simdi - saatOnce * 3600_000 }, simdi);
  assert.equal(m(0.5), 'Temiz · az önce bildirildi');
  assert.equal(m(2), 'Temiz · 2 sa önce bildirildi');
  assert.equal(m(26), 'Temiz · dün bildirildi');
  assert.equal(m(75), 'Temiz · 3 gün önce bildirildi');
  assert.equal(temizlikMetni(undefined, simdi), 'Henüz bildirim yok');
});

test('bozuk bildirim kaydı yok sayılır', () => {
  const iyi = { durum: 'idare', zaman: 5 };
  assert.deepEqual(kayittanBildirimler(JSON.stringify({ a: iyi, b: { durum: 'x', zaman: 1 }, c: null })), { a: iyi });
  for (const m of [null, '{bozuk', 'null', '5']) assert.deepEqual(kayittanBildirimler(m), {});
});

const yer = (id: string, dakika: number) => ({ id, ad: '[TESİS ADI]', tur: 'cami' as const, dakika, sapma: 'rota üstünde' });

test('yalnızca önümüzdeki yerler, en yakından uzağa', () => {
  const sonuc = ondekiTuvaletler([yer('uzak', 23), yer('geride', -4), yer('burada', 0), yer('yakin', 6)]);
  assert.deepEqual(sonuc.map((y) => y.id), ['burada', 'yakin', 'uzak']);
});

test('gelen listeyi değiştirmez', () => {
  const liste = [yer('b', 9), yer('a', 2)];
  ondekiTuvaletler(liste);
  assert.equal(liste[0].id, 'b');
});
