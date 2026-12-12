import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fiyatMetni, fiyatNotu } from './fiyat.ts';

test('fiyat yoksa yer tutucu, varsa tarihiyle', () => {
  assert.equal(fiyatMetni(null), '₺[FİYAT]/kWh');
  assert.equal(fiyatMetni(5), '₺[FİYAT]/kWh');
  assert.equal(fiyatMetni(5.5, '2000-01-02'), '₺5,50/kWh · son doğrulama 02.01.2000');
});

test("bilinen oranı %30'un altındaysa not çıkar", () => {
  const b = { tabloBos: false, toplam: 10, bilinen: 2 };
  assert.equal(fiyatNotu(b), 'Fiyat bilgisi sınırlı: 10 istasyondan 2 tanesinin fiyatı biliniyor.');
  assert.equal(fiyatNotu({ ...b, bilinen: 3 }), null);
  assert.equal(fiyatNotu({ ...b, tabloBos: true }), null);
  assert.equal(fiyatNotu({ ...b, toplam: 0 }), null);
  assert.equal(fiyatNotu(undefined), null);
});
