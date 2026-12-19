// Yakıt tipi ve elektrik dışı araç bilgisi. Depo ve tüketim yalnızca kullanıcıdan gelir.
// Sunucudaki sınırlarla aynı: server/yakit.py, YakitAraci.

import type { LpgDurumu } from '../data/tipler';

export type YakitTipi = 'elektrik' | 'benzin' | 'dizel' | 'lpg' | 'hibrit';

export const YAKIT_ETIKETI: Record<YakitTipi, string> = { elektrik: 'Elektrik', benzin: 'Benzin', dizel: 'Dizel', lpg: 'LPG', hibrit: 'Hibrit' };
export const YAKIT_TIPLERI = Object.keys(YAKIT_ETIKETI) as YakitTipi[];

export type YakitAraci = {
  yakitTipi: Exclude<YakitTipi, 'elektrik'>;
  depoL: number; // LPG araçta LPG deposu
  tuketimL100: number;
  benzinDepoL?: number; // yalnızca LPG, isteğe bağlı
};

// Cihazda saklanan seçim. Tip seçilip değerler henüz girilmemiş olabilir.
export type YakitKaydi = { tip: YakitTipi; sonTip?: YakitTipi; depoL?: number; tuketimL100?: number; benzinDepoL?: number };

const SINIR = {
  depoL: { en: 10, cok: 200, ad: 'Depo', birim: 'litre' },
  tuketimL100: { en: 2, cok: 40, ad: 'Tüketim', birim: 'L/100 km' },
  benzinDepoL: { en: 10, cok: 200, ad: 'Benzin deposu', birim: 'litre' },
} as const;
type Alan = keyof typeof SINIR;

const aralikta = (alan: Alan, n: unknown): n is number => typeof n === 'number' && n >= SINIR[alan].en && n <= SINIR[alan].cok;

export function yakitAraci(k: YakitKaydi): YakitAraci | null {
  if (k.tip === 'elektrik' || !aralikta('depoL', k.depoL) || !aralikta('tuketimL100', k.tuketimL100)) return null;
  const benzinDepoL = k.tip === 'lpg' && aralikta('benzinDepoL', k.benzinDepoL) ? k.benzinDepoL : undefined;
  return { yakitTipi: k.tip, depoL: k.depoL, tuketimL100: k.tuketimL100, ...(benzinDepoL ? { benzinDepoL } : null) };
}

export type YakitGirdisi = { depo: string; tuketim: string; benzin: string };

export function yakitGirdisi(tip: Exclude<YakitTipi, 'elektrik'>, g: YakitGirdisi): { kayit: YakitKaydi } | { hata: string } {
  const kayit: YakitKaydi = { tip };
  const alanlar: [Alan, string][] = [['depoL', g.depo], ['tuketimL100', g.tuketim]];
  if (tip === 'lpg' && g.benzin.trim()) alanlar.push(['benzinDepoL', g.benzin]);
  for (const [alan, metin] of alanlar) {
    const sade = metin.trim().replace(',', '.');
    const n = /^\d+(\.\d+)?$/.test(sade) ? Number(sade) : NaN;
    if (!aralikta(alan, n)) {
      const s = SINIR[alan];
      return { hata: `${s.ad} ${s.en} ile ${s.cok} ${s.birim} arasında bir sayı olmalı.` };
    }
    kayit[alan] = n;
  }
  return { kayit };
}

// Bozuk ya da eski kayıt uygulamayı düşürmez: elektrik sayılır.
export function kayittanYakit(metin: string | null): YakitKaydi {
  try {
    const k = JSON.parse(metin ?? 'null');
    if (YAKIT_TIPLERI.includes(k?.tip)) return k as YakitKaydi;
  } catch {
    // bozuk JSON
  }
  return { tip: 'elektrik' };
}

export const DEPO_SECENEKLERI = [
  { yuzde: 100, etiket: 'Dolu' },
  { yuzde: 75, etiket: '3/4' },
  { yuzde: 50, etiket: '1/2' },
  { yuzde: 25, etiket: '1/4' },
];

export const depoMetni = (yuzde: number) => {
  const s = DEPO_SECENEKLERI.find((x) => x.yuzde === yuzde);
  return !s ? `%${yuzde} depo` : yuzde === 100 ? 'Dolu depo' : `${s.etiket} depo`;
};

export type YakitFiyati = { fiyatTlL: number | null; fiyatKaynagi?: 'marka' | 'il'; il?: string | null; marka?: string | null };

// EPDK bülteni ortalamadır: her fiyatın yanında bu söylenir.
export function yakitFiyatMetni({ fiyatTlL, fiyatKaynagi, il, marka }: YakitFiyati): string {
  if (fiyatTlL == null) return '₺[FİYAT]/L';
  const kim = [il, fiyatKaynagi === 'marka' ? marka : 'il'].filter(Boolean).join(' ');
  return `₺${fiyatTlL.toLocaleString('tr-TR', { minimumFractionDigits: 2 })}/L · ${kim} ortalaması, istasyonda farklı olabilir`;
}

export const lpgMetni = (durum?: LpgDurumu) =>
  durum === 'epdk' ? 'EPDK lisansı kayıtlı'
  : durum === 'osm' ? "OSM'de kayıtlı"
  : durum === 'dogrulanmadi' ? 'LPG muhtemelen var, doğrulanmadı'
  : durum === 'google' ? 'LPG: Google Maps adında otogaz geçiyor'
  : null;

// Kullanıcının "LPG var / yok" bildirimleri: yalnızca cihazda.
export type LpgBildirimleri = Record<string, { var: boolean; zaman: number }>;

export function kayittanLpg(metin: string | null): LpgBildirimleri {
  try {
    const k = JSON.parse(metin ?? 'null');
    if (k && typeof k === 'object' && !Array.isArray(k)) {
      return Object.fromEntries(Object.entries(k).filter(([, v]) => typeof (v as { var?: unknown })?.var === 'boolean')) as LpgBildirimleri;
    }
  } catch {
    // bozuk JSON
  }
  return {};
}
