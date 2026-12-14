import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renkler, type Renk } from '../theme.ts';

// WCAG göreli parlaklık ve kontrast oranı.
const parlaklik = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const k = parseInt(hex.slice(i, i + 2), 16) / 255;
    return k <= 0.04045 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const oran = (a: string, b: string) => {
  const [acik, koyu] = [parlaklik(a), parlaklik(b)].sort((x, y) => y - x);
  return (acik + 0.05) / (koyu + 0.05);
};

// Uygulamadaki yazı / zemin çiftleri.
type Cift = [keyof Renk, keyof Renk];
const zeminler = ['zemin', 'kart', 'kartSecili'] as const;
const ciftler: Cift[] = [
  ...(['yazi', 'soluk', 'solukAcik', 'baglanti', 'hata', 'guvenli'] as const).flatMap((y) => zeminler.map((z): Cift => [y, z])),
  ['vurguUstu', 'vurgu'], // sarı düğme
  ['zemin', 'yazi'], // "Temiz" rozeti
  ['koyu', 'beyaz'], // "Uğrayalım"
  ['beyaz', 'sarj'],
  ['beyaz', 'yemek'],
  ['beyaz', 'yakit'],
  ['beyaz', 'gezi'],
  ['guvenli', 'guvenliZemin'], // "Temkinli plan"
  ['yazi', 'harita'],
  ['yazi', 'su'],
];

for (const [ad, renk] of Object.entries(renkler)) {
  test(`${ad}: her yazı/zemin çifti en az 4.5:1`, () => {
    for (const [y, z] of ciftler) {
      const o = oran(renk[y], renk[z]);
      assert.ok(o >= 4.5, `${y} / ${z}: ${o.toFixed(2)}:1`);
    }
  });
  // Büyük başlık vurgusu ve uyarı simgesi: 3:1 yeter.
  test(`${ad}: büyük yazı ve simge en az 3:1`, () => {
    for (const y of ['baslikVurgu', 'uyari'] as const) {
      for (const z of ['zemin', 'kart'] as const) {
        const o = oran(renk[y], renk[z]);
        assert.ok(o >= 3, `${y} / ${z}: ${o.toFixed(2)}:1`);
      }
    }
  });
}
