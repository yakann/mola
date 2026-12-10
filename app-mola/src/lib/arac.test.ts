import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARACLAR, ARAMA_SINIRI, KATALOG, birlestir, ORNEK_ARAC, aracAra, elleArac, etkinDcKw, kayittanArac, kullanilabilirKwh, markayaGore, menzildenTuketim, otoyolTuketimi } from './arac.ts';

const girdi = { ad: '', batarya: '77,4', tuketim: '21', guc: '135' };

test('tutucu hesaplar', () => {
  assert.equal(otoyolTuketimi(16), 20);
  assert.equal(kullanilabilirKwh(45.1), 41.5);
  assert.equal(menzildenTuketim(52, 410), 18.2);
});

test('etkin DC gücü katalogdaki %20-80 süresinden uzun şarj tahmin ettirmez', () => {
  assert.equal(etkinDcKw(52.4, 26.5, 180), 100);
  assert.equal(etkinDcKw(89.6, 26.5, 180), 172);
  assert.equal(etkinDcKw(89.6, 10, 180), 180); // şarj noktasının gücünü aşmaz
});

test('Togg sürümleri katalogdaki brüt kapasite ve tüketimden', () => {
  const t = (id: string) => ARACLAR.find((a) => a.id === id)!;
  const ozet = (id: string) => [t(id).bataryaKwh, t(id).tuketimKwh100, t(id).maksDcKw];
  assert.deepEqual(ozet('togg-t10x-standart'), [48.2, 24.4, 100]);
  assert.deepEqual(ozet('togg-t10x-uzun'), [82.4, 24.6, 172]);
  assert.deepEqual(ozet('togg-t10x-4more'), [82.4, 27.9, 172]);
  assert.deepEqual(ozet('togg-t10f-standart'), [48.2, 21.8, 100]);
  assert.deepEqual(ozet('togg-t10f-uzun'), [82.4, 21.9, 172]);
  assert.deepEqual(ozet('togg-t10f-4more'), [82.4, 25.4, 172]);
});

test('elle girişte ondalık virgül kabul edilir', () => {
  const s = elleArac(girdi);
  assert.ok('arac' in s);
  assert.equal(s.arac.bataryaKwh, 77.4);
  assert.equal(s.arac.ad, 'Aracım');
  assert.equal(s.arac.kaynak, null);
});

test('boş, harfli ya da aralık dışı giriş reddedilir', () => {
  for (const bozuk of [{ batarya: '' }, { batarya: 'abc' }, { batarya: '5' }, { tuketim: '0' }, { guc: '9000' }, { guc: '1e2' }]) {
    const s = elleArac({ ...girdi, ...bozuk });
    assert.ok('hata' in s, JSON.stringify(bozuk));
  }
});

test('bozuk ya da eksik kayıt örnek araca döner', () => {
  for (const m of [null, '', '{bozuk', 'null', '[]', '{"id":"elle","ad":"x"}', '{"id":"elle","ad":"x","bataryaKwh":"77","tuketimKwh100":20,"maksDcKw":150}']) {
    assert.deepEqual(kayittanArac(m), ORNEK_ARAC, String(m));
  }
});

test('kayıt geri okunur; tablodaki araç güncel satırdan gelir', () => {
  const s = elleArac(girdi);
  assert.ok('arac' in s);
  assert.deepEqual(kayittanArac(JSON.stringify(s.arac)), s.arac);
  assert.deepEqual(kayittanArac(JSON.stringify({ ...ARACLAR[0], bataryaKwh: 99 })), ARACLAR[0]);
});

test('tablodaki her satır kaynaklı ve sunucunun kabul ettiği aralıkta', () => {
  assert.equal(new Set(ARACLAR.map((a) => a.id)).size, ARACLAR.length);
  for (const a of ARACLAR) {
    assert.match(a.kaynak ?? '', /^https:\/\//, a.id);
    assert.ok(a.dogrulama, a.id);
    assert.ok(a.bataryaKwh >= 10 && a.bataryaKwh <= 250, a.id);
    assert.ok(a.tuketimKwh100 >= 8 && a.tuketimKwh100 <= 45, a.id);
    assert.ok(a.maksDcKw >= 20 && a.maksDcKw <= 500, a.id);
  }
});

test('araçlar markaya göre gruplanır ve aranır', () => {
  const hepsi = markayaGore(ARACLAR, '');
  assert.deepEqual(hepsi.map(([m]) => m), ['Togg', 'BYD', 'Hyundai', 'Kia', 'Renault']);
  assert.equal(hepsi.reduce((n, [, l]) => n + l.length, 0), ARACLAR.length);
  assert.deepEqual(markayaGore(ARACLAR, ' togg  4more ').flatMap(([, l]) => l.map((a) => a.id)), ['togg-t10x-4more', 'togg-t10f-4more']);
  assert.deepEqual(markayaGore(ARACLAR, 'KİA').map(([m]) => m), ['Kia']);
  assert.deepEqual(markayaGore(ARACLAR, 'yokböylearaç'), []);
});

test('açık veri yalnızca aramada gelir, sonuç sayısı sınırlı', () => {
  assert.equal(aracAra('', ORNEK_ARAC).liste.length, ARACLAR.length);
  assert.ok(aracAra('audi', ORNEK_ARAC).liste.every((a) => a.marka === 'Audi'));
  const genis = aracAra('20', ORNEK_ARAC);
  assert.equal(genis.liste.length, ARAMA_SINIRI);
  assert.ok(genis.fazla);
});

test('katalogdan seçilen araç kayıttan geri gelir ve listede kalır', () => {
  const a = KATALOG.find((x) => x.id.startsWith('evdb-'))!;
  assert.deepEqual(kayittanArac(JSON.stringify(a)), a);
  assert.ok(aracAra('', a).liste.some((x) => x.id === a.id));
});

test('katalog tekil ve sunucunun kabul ettiği aralıkta', () => {
  assert.equal(new Set(KATALOG.map((a) => a.id)).size, KATALOG.length);
  for (const a of KATALOG) {
    assert.ok(a.bataryaKwh >= 10 && a.bataryaKwh <= 250, a.id);
    assert.ok(a.tuketimKwh100 >= 8 && a.tuketimKwh100 <= 45, a.id);
    assert.ok(a.maksDcKw >= 20 && a.maksDcKw <= 500, a.id);
  }
});

test('kaynak önceliği alan alan: elle tablo > EV Database > Open EV Data', () => {
  const temel = { bataryaKwh: 60, tuketimKwh100: 20, maksDcKw: 100, dogrulama: null };
  const a = birlestir([
    { kaynak: 'open-ev-data', arac: { ...temel, id: 'o', ad: 'X (2024)', kaynak: 'o-url', maksDcKw: 90, acKw: 7, soketYeri: 'sol arka' } },
    { kaynak: 'ev-database', arac: { ...temel, id: 'e', ad: 'X', kaynak: 'e-url', maksDcKw: 120, soketYeri: 'sağ arka', dogrulama: '2026-12-10' } },
    { kaynak: 'elle', arac: { ...temel, id: 'el', ad: 'X elle', kaynak: 'el-url', bataryaKwh: 58 } },
  ]);
  assert.deepEqual([a.id, a.ad, a.bataryaKwh, a.maksDcKw, a.soketYeri, a.acKw], ['el', 'X elle', 58, 100, 'sağ arka', 7]);
  assert.equal(a.evdbUrl, 'e-url');
  assert.deepEqual(a.alanKaynaklari!.soketYeri, { kaynak: 'ev-database', kaynak_url: 'e-url', son_dogrulama: '2026-12-10' });
  assert.equal(a.alanKaynaklari!.acKw.kaynak, 'open-ev-data');
  assert.equal(a.alanKaynaklari!.bataryaKwh.kaynak, 'elle');
});

test('EV Database araçlarının her birinde kendi sayfasının bağlantısı var', () => {
  const evdb = KATALOG.filter((a) => a.id.startsWith('evdb-'));
  assert.ok(evdb.length > 40);
  assert.ok(evdb.every((a) => a.evdbUrl?.startsWith('https://ev-database.org/car/')));
});

test('tahmini alan, başka kaynağın bilinen değerine yol verir', () => {
  const temel = { bataryaKwh: 60, tuketimKwh100: 20, dogrulama: null, ad: 'X' };
  const ozet = { ...temel, id: 'e', kaynak: 'e-url', maksDcKw: 100, tahmini: ['maksDcKw'] };
  const acik = { ...temel, id: 'o', kaynak: 'o-url', maksDcKw: 175, tuketimKwh100: 22 };
  const a = birlestir([{ kaynak: 'ev-database', arac: ozet }, { kaynak: 'open-ev-data', arac: acik }]);
  assert.deepEqual([a.maksDcKw, a.tuketimKwh100], [175, 20]);
  assert.equal(birlestir([{ kaynak: 'ev-database', arac: ozet }]).maksDcKw, 100);
});

test('güncel araçlar aramada bulunur', () => {
  const { liste } = aracAra('ioniq 5 84', ARACLAR[0]);
  assert.ok(liste.some((a) => a.evdbUrl && a.satista));
});
