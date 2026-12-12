import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kayittanPlan, saklanacakPlan } from './kayit.ts';

const kayit = { plan: { nereden: 'a', nereye: 'b', cikisSaati: '08:00', varisSaati: '09:00', cikisYuzde: 85, duraklar: [] }, tercihler: { nereden: 'a' } };

test('kayıtlı plan geri okunur', () => {
  assert.deepEqual(kayittanPlan(JSON.stringify(kayit)), kayit);
});

test('bozuk ya da eski biçimli kayıt yok sayılır', () => {
  const eski = { ...kayit, plan: { ...kayit.plan, cikisSaati: undefined } };
  for (const m of [null, '{bozuk', 'null', '{}', JSON.stringify(eski), JSON.stringify({ plan: kayit.plan })]) {
    assert.equal(kayittanPlan(m), null, String(m));
  }
});

test('cihaza görülecek yerin adı ve konumu yazılmaz, yalnızca place_id', () => {
  const gezi = { id: 'ChIJ-ornek', tur: 'gezi' as const, ad: 'Gizli ad', yolKm: 3, varisSaati: '10:00', konum: { lat: 40, lon: 30 } };
  const sarj = { ...gezi, id: 's', tur: 'sarj' as const, ad: 'İstasyon' };
  const p = saklanacakPlan({ duraklar: [gezi, sarj], rota: { cizgi: 'x', surusDk: 1 } } as never);
  const metin = JSON.stringify(p);
  assert.ok(metin.includes('ChIJ-ornek') && !metin.includes('Gizli ad') && !metin.includes('"cizgi"'));
  assert.deepEqual([p.duraklar[0].konum, p.duraklar[1].ad], [undefined, 'İstasyon']);
});
