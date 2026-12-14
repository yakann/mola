import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cikisAlani, cikisCoz, cikisEtiketi, onIsitmaZamaniGeldi, geceMi } from './cikis.ts';

// 10 Aralık 2026 23:30 Türkiye saati (UTC'de hâlâ 20:30).
const SIMDI = new Date('2026-12-10T20:30:00Z');

test('çıkış seçimi Türkiye saatli ISO olur', () => {
  assert.deepEqual(cikisCoz({ gun: 'simdi', saat: '', tarih: '' }, SIMDI), { iso: undefined });
  assert.deepEqual(cikisCoz({ gun: 'yarin', saat: '08:00', tarih: '' }, SIMDI), { iso: '2026-12-11T08:00:00+03:00' });
  assert.deepEqual(cikisCoz({ gun: 'bugun', saat: '23:45', tarih: '' }, SIMDI), { iso: '2026-12-10T23:45:00+03:00' });
  assert.deepEqual(cikisCoz({ gun: 'baska', saat: '9.05', tarih: '14.12.2026' }, SIMDI), { iso: '2026-12-14T09:05:00+03:00' });
});

test('geçmiş ya da okunamayan saat ve tarih reddedilir', () => {
  for (const s of [
    { gun: 'bugun', saat: '08:00', tarih: '' },
    { gun: 'yarin', saat: '25:00', tarih: '' },
    { gun: 'yarin', saat: '', tarih: '' },
    { gun: 'baska', saat: '08:00', tarih: '31.02.2027' },
    { gun: 'baska', saat: '08:00', tarih: '01.12.2026' },
    { gun: 'baska', saat: '08:00', tarih: 'yarın' },
  ] as const) {
    assert.ok('hata' in cikisCoz(s, SIMDI), JSON.stringify(s));
  }
});

test('çıkış etiketi', () => {
  assert.equal(cikisEtiketi('2026-12-10T23:45:00+03:00', SIMDI), 'bugün 23:45');
  assert.equal(cikisEtiketi('2026-12-11T08:00:00+03:00', SIMDI), 'yarın 08:00');
  assert.equal(cikisEtiketi('2026-12-14T08:00:00+03:00', SIMDI), '14 Aralık 08:00');
});

test('ön ısıtma hatırlatması yalnızca moladan önceki 20 dakikada', () => {
  const z = '2026-12-11T10:20:00+03:00';
  const an = (s: string) => new Date(`2026-12-11T${s}:00+03:00`);
  assert.equal(onIsitmaZamaniGeldi(z, an('10:19')), false);
  assert.equal(onIsitmaZamaniGeldi(z, an('10:20')), true);
  assert.equal(onIsitmaZamaniGeldi(z, an('10:39')), true);
  assert.equal(onIsitmaZamaniGeldi(z, an('10:41')), false);
});

test('gece 22:00–06:00 (Türkiye saati)', () => {
  const an = (saat: string) => new Date(`2026-12-12T${saat}:00+03:00`);
  assert.deepEqual(['21:59', '22:00', '05:59', '06:00'].map((s) => geceMi(an(s))), [false, true, true, false]);
});

test('"Ne zaman?" alanının yazısı', () => {
  assert.equal(cikisAlani({ gun: 'simdi', saat: '08:00', tarih: '' }), 'Şimdi');
  assert.equal(cikisAlani({ gun: 'yarin', saat: '08:00', tarih: '' }), 'Yarın, 08:00');
  assert.equal(cikisAlani({ gun: 'baska', saat: '09:30', tarih: '14.12.2026' }), '14 Ara, 09:30');
  assert.equal(cikisAlani({ gun: 'baska', saat: '', tarih: '14' }), 'Başka gün');
});
