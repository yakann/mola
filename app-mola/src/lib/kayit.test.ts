import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kayittanPlan } from './kayit.ts';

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
