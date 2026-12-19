import { test } from 'node:test';
import assert from 'node:assert/strict';
import { depoMetni, kayittanYakit, yakitAraci, yakitFiyatMetni, yakitGirdisi, lpgMetni, kayittanLpg } from './yakit.ts';

test('depo ve tüketim girilmeden yakıtlı araç sayılmaz', () => {
  assert.equal(yakitAraci({ tip: 'benzin' }), null);
  assert.equal(yakitAraci({ tip: 'elektrik', depoL: 50, tuketimL100: 6 }), null);
  assert.deepEqual(yakitAraci({ tip: 'benzin', depoL: 50, tuketimL100: 6.5, benzinDepoL: 40 }), { yakitTipi: 'benzin', depoL: 50, tuketimL100: 6.5 });
});

test('elle giriş: virgül kabul, aralık dışı ret, benzin deposu isteğe bağlı', () => {
  assert.deepEqual(yakitGirdisi('lpg', { depo: '40', tuketim: '8,5', benzin: '' }), { kayit: { tip: 'lpg', depoL: 40, tuketimL100: 8.5 } });
  assert.ok('hata' in yakitGirdisi('dizel', { depo: '', tuketim: '6', benzin: '' }));
  assert.ok('hata' in yakitGirdisi('dizel', { depo: '50', tuketim: '60', benzin: '' }));
});

test('bozuk kayıt elektrik sayılır', () => {
  assert.deepEqual(kayittanYakit('{'), { tip: 'elektrik' });
  assert.deepEqual(kayittanYakit('{"tip":"lpg"}'), { tip: 'lpg' });
});

test('depo ve fiyat metni', () => {
  assert.equal(depoMetni(50), '1/2 depo');
  assert.equal(depoMetni(63), '%63 depo');
  assert.equal(yakitFiyatMetni({ fiyatTlL: null }), '₺[FİYAT]/L');
  assert.equal(yakitFiyatMetni({ fiyatTlL: 70, fiyatKaynagi: 'il', il: 'BOLU', marka: 'Opet' }), '₺70,00/L · BOLU il ortalaması, istasyonda farklı olabilir');
});

test('LPG etiketi ve bozuk bildirim kaydı', () => {
  assert.match(lpgMetni('dogrulanmadi')!, /doğrulanmadı/);
  assert.equal(lpgMetni('epdk'), 'EPDK lisansı kayıtlı');
  assert.equal(lpgMetni('osm'), "OSM'de kayıtlı");
  assert.equal(lpgMetni(undefined), null);
  assert.deepEqual(kayittanLpg('{"a":{"var":true,"zaman":1},"b":{}}'), { a: { var: true, zaman: 1 } });
  assert.deepEqual(kayittanLpg('bozuk'), {});
});
