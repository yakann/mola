import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siradakiUyari } from './yolUyarisi.ts';

const uyari = (id: string, ileriKm: number) => ({ id, tur: 'calisma' as const, yer: '[YOL KESİMİ]', ileriKm, gecikmeDk: null });

test('önümüzdeki en yakın uyarı seçilir, geride kalan gösterilmez', () => {
  assert.equal(siradakiUyari([uyari('uzak', 80), uyari('geride', -3), uyari('yakin', 22)])?.id, 'yakin');
});

test('önümüzde uyarı yoksa hiçbir şey', () => {
  assert.equal(siradakiUyari([uyari('geride', -1)]), null);
  assert.equal(siradakiUyari([]), null);
});
