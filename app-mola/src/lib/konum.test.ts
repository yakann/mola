import { test } from 'node:test';
import assert from 'node:assert/strict';
import { YOL_BOS, bataryaTahmini, gecildi, izdusur, kalanDk, rotadanCikti, yolGuncelle } from './konum.ts';
import type { Plan } from '../data/tipler';

// Enlem 40'ta 0,1 derece boylam ≈ 8,5 km.
const DUZ = [29, 29.1, 29.2, 29.3].map((lon) => ({ lat: 40, lon }));
const yakin = (a: number, b: number, pay = 0.1) => assert.ok(Math.abs(a - b) < pay, `${a} ≠ ${b}`);

test('düz çizgi: orta nokta ve yana uzaklık', () => {
  const y = izdusur({ lat: 40.001, lon: 29.15 }, DUZ);
  yakin(y.km, 12.78);
  yakin(y.uzaklik, 0.11);
});

test('kıvrım: km köşeden sonra da çizgi boyunca sayılır', () => {
  const l = [{ lat: 40, lon: 29 }, { lat: 40, lon: 29.1 }, { lat: 40.1, lon: 29.1 }];
  yakin(izdusur({ lat: 40.05, lon: 29.1 }, l).km, 8.52 + 5.56);
});

test('rotanın başı ve sonu: dışarı taşmaz', () => {
  assert.equal(izdusur({ lat: 40, lon: 28.9 }, DUZ).km, 0);
  yakin(izdusur({ lat: 40, lon: 29.4 }, DUZ).km, 25.55);
});

test('küçük geri gidiş yok sayılır, 300 m üstü kabul edilir', () => {
  const ileri = yolGuncelle(YOL_BOS, { lat: 40, lon: 29.1 }, DUZ, 0);
  assert.equal(yolGuncelle(ileri, { lat: 40, lon: 29.098 }, DUZ, 1).km, ileri.km);
  assert.ok(yolGuncelle(ileri, { lat: 40, lon: 29.09 }, DUZ, 1).km! < ileri.km!);
});

test('sıçrayan GPS km oynatmaz; 60 sn sürerse rotadan çıkılmıştır', () => {
  const yolda = yolGuncelle(YOL_BOS, { lat: 40, lon: 29.1 }, DUZ, 0);
  const sicradi = yolGuncelle(yolda, { lat: 40.05, lon: 29.3 }, DUZ, 1000);
  assert.equal(sicradi.km, yolda.km);
  assert.equal(rotadanCikti(sicradi, 2000), false);
  const hala = yolGuncelle(sicradi, { lat: 40.05, lon: 29.3 }, DUZ, 30_000);
  assert.equal(rotadanCikti(hala, 61_000), true);
  assert.equal(yolGuncelle(hala, { lat: 40, lon: 29.2 }, DUZ, 62_000).disaridan, null);
});

const PLAN = {
  cikisYuzde: 85,
  toplamKm: 600,
  surusDk: 480,
  duraklar: [{ tur: 'sarj', yolKm: 200, sarj: { bitisYuzde: 70 } }],
} as Plan;

test('batarya: çıkıştan, geçilen şarjdan ve elle girişten', () => {
  assert.equal(bataryaTahmini(PLAN, null, null, 400), 85);
  assert.equal(bataryaTahmini(PLAN, null, 100, 400), 60);
  assert.equal(bataryaTahmini(PLAN, null, 240, 400), 60); // 200. km'de %70'e şarj
  assert.equal(bataryaTahmini(PLAN, { yuzde: 50, km: 100 }, 140, 400), 40);
  assert.equal(bataryaTahmini(PLAN, { yuzde: 30, km: 100 }, 240, 400), 60); // moladan önceki giriş
  assert.equal(bataryaTahmini(PLAN, { yuzde: 90, km: 200 }, 240, 400), 80); // istasyonda girilen öncelikli
});

test('durak 1 km geçilince geçildi; kalan süre ortalama hızdan', () => {
  assert.equal(gecildi(200, 200.9), false);
  assert.equal(gecildi(200, 201.1), true);
  assert.equal(gecildi(200, null), false);
  assert.equal(kalanDk(50, PLAN), 40);
});
