import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yolTarifiAdresi } from './yolTarifi.ts';

test('hedef her zaman, başlangıç yalnızca konum elle verildiyse', () => {
  assert.equal(yolTarifiAdresi({ lat: 40, lon: 29 }), 'https://www.google.com/maps/dir/?api=1&destination=40,29&travelmode=driving');
  assert.match(yolTarifiAdresi({ lat: 40, lon: 29 }, { lat: 39, lon: 30 }), /&origin=39,30&/);
});
