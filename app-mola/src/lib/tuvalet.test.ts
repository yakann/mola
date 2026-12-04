import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ondekiTuvaletler } from './tuvalet.ts';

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
