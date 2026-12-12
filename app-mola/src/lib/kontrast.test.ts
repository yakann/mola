import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renk } from '../theme.ts';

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
const koyuZeminler = ['zemin', 'kart', 'kartSecili'] as const;
const ciftler: [keyof typeof renk, keyof typeof renk][] = [
  ...(['yazi', 'soluk', 'solukAcik', 'vurgu', 'hata'] as const).flatMap((y) => koyuZeminler.map((z): [keyof typeof renk, keyof typeof renk] => [y, z])),
  ['zemin', 'vurgu'], // sarı düğme
  ['zemin', 'yazi'], // "Temiz" rozeti
  ['zemin', 'beyaz'], // "Uğrayalım"
  ['beyaz', 'sarj'],
  ['beyaz', 'yemek'],
  ['beyaz', 'gezi'],
  ['yazi', 'harita'],
  ['yazi', 'su'],
];

test('her yazı/zemin çifti en az 4.5:1', () => {
  for (const [y, z] of ciftler) {
    const o = oran(renk[y], renk[z]);
    assert.ok(o >= 4.5, `${y} / ${z}: ${o.toFixed(2)}:1`);
  }
});
