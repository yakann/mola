import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Durak, Plan } from '../data/tipler.ts';
import { baslat, bitir, birlestir, ekle, kayittanYolculuklar, saatMetni, sil, tarihMetni, toplamlar, variyor, EN_COK_KAYIT, type Yolculuk } from './yolculuk.ts';

const durak = (id: string, tur: Durak['tur'], yolKm: number): Durak => ({ id, tur, ad: id, yolKm, varisSaati: '10:00' });
const plan = (ek: Partial<Plan> = {}): Plan =>
  ({ nereden: 'Ankara, Çankaya', nereye: 'Antalya, Kaleiçi', toplamKm: 500, toplamDk: 400, cikisSaati: '08:00', cikisYuzde: 85, varisSaati: '15:00', sarjTutariTl: null, varisYuzde: 20, ornekVeri: false,
    duraklar: [durak('s2', 'sarj', 300), durak('s1', 'sarj', 120), durak('g1', 'gezi', 200)], ...ek }) as Plan;

const T0 = new Date('2026-12-19T05:00:00Z'); // İstanbul 08:00
const T1 = new Date('2026-12-19T12:35:00Z');

test('yolculuk başlar: yer adları, yakıt, araç ve planlanan km kaydedilir; konum yok', () => {
  const a = baslat(plan(), 'Togg T10X', T0);
  assert.deepEqual(a, { baslangic: T0.toISOString(), nereden: 'Ankara, Çankaya', nereye: 'Antalya, Kaleiçi', yakit: 'elektrik', arac: 'Togg T10X', planKm: 500 });
  assert.equal(baslat(plan({ yakitTipi: 'lpg' }), 'Togg T10X', T0).arac, null); // yakıtlı araçta araç adı yok
});

test('düğmeyle bitirme: konum yoksa bütün planlı duraklar, atlanan görülecek yer hariç, sırayla', () => {
  const y = bitir(baslat(plan(), 'A', T0), plan(), null, ['g1'], T1);
  assert.equal(y.molaSayisi, 2);
  assert.deepEqual(y.duraklar, [{ tur: 'sarj' }, { tur: 'sarj' }]);
  assert.equal(y.sureDk, 455);
  assert.equal(y.id, String(T1.getTime()));
  assert.equal(bitir(baslat(plan(), 'A', T0), plan(), null, [], T1).duraklar.map((d) => d.tur).join(), 'sarj,gezi,sarj');
});

test('konum biliniyorsa yalnız geçilen duraklar sayılır; hedefe 1 km kala hepsi', () => {
  const p = plan();
  assert.equal(bitir(baslat(p, 'A', T0), p, 250, [], T1).molaSayisi, 2); // 120 ve 200 geçildi
  assert.equal(bitir(baslat(p, 'A', T0), p, 499.2, [], T1).molaSayisi, 3);
  assert.equal(variyor(p, 499), true);
  assert.equal(variyor(p, 480), false);
  assert.equal(variyor(p, null), false);
  assert.equal(variyor(plan({ toplamKm: null }), 499), false);
});

const kayit = (id: string, baslangic: string, km: number | null, mola: number): Yolculuk =>
  ({ id, baslangic, bitis: baslangic, nereden: 'A', nereye: 'B', yakit: 'elektrik', arac: null, planKm: km, molaSayisi: mola, sureDk: 60, duraklar: [] });

test('liste en yeni üstte; aynı kayıt iki kez eklenmez; üst sınır', () => {
  let l = ekle([], kayit('1', '2026-12-01T00:00:00Z', 100, 1));
  l = ekle(l, kayit('2', '2026-12-05T00:00:00Z', 200, 2));
  l = ekle(l, kayit('2', '2026-12-05T00:00:00Z', 200, 2));
  assert.deepEqual(l.map((y) => y.id), ['2', '1']);
  const cok = Array.from({ length: EN_COK_KAYIT + 5 }, (_, i) => kayit(String(i), new Date(2026, 0, 1, 0, i).toISOString(), 1, 0));
  assert.equal(cok.reduce((x, y) => ekle(x, y), [] as Yolculuk[]).length, EN_COK_KAYIT);
});

test('toplamlar: sayı, km (bilinmeyen 0), mola', () => {
  assert.deepEqual(toplamlar([]), { sayi: 0, km: 0, mola: 0 });
  assert.deepEqual(toplamlar([kayit('1', 'a', 100.4, 1), kayit('2', 'b', null, 3), kayit('3', 'c', 200, 2)]), { sayi: 3, km: 300, mola: 6 });
});

test('silme: tek kayıt ve tümü', () => {
  const l = [kayit('1', '2026-12-01T00:00:00Z', 1, 0), kayit('2', '2026-12-02T00:00:00Z', 1, 0)];
  assert.deepEqual(sil(l, '1').map((y) => y.id), ['2']);
  assert.deepEqual(sil(l, 'yok').length, 2);
  assert.deepEqual(sil(sil(l, '1'), '2'), []);
});

test('diskten okuma bozuk veriyle düşmez, geçersiz satırı atar; açılışta eldekiyle birleşir', () => {
  assert.deepEqual(kayittanYolculuklar(null), []);
  assert.deepEqual(kayittanYolculuklar('{bozuk'), []);
  assert.deepEqual(kayittanYolculuklar('{"a":1}'), []);
  const iyi = kayit('1', '2026-12-01T00:00:00Z', 10, 1);
  assert.deepEqual(kayittanYolculuklar(JSON.stringify([iyi, { id: 'x' }, null])), [iyi]);
  const yeni = kayit('2', '2026-12-09T00:00:00Z', 5, 0);
  assert.deepEqual(birlestir([yeni], [iyi, yeni]).map((y) => y.id), ['2', '1']);
});

test('saat ve tarih İstanbul saatiyle yazılır', () => {
  assert.equal(saatMetni(T0.toISOString()), '08:00');
  assert.equal(saatMetni('2026-12-19T21:30:00Z'), '00:30');
  assert.match(tarihMetni(T0.toISOString()), /^19 Aralık 2026$/);
});
