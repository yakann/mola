import acikVeri from '../data/araclar.json' with { type: 'json' };

// Araç tablosu ve doğrulama. Sunucuya yalnızca üç sayı gider (api.ts).
//
// Tablo yalnızca üretici kaynaklarında okunan değerlerden kurulur. Togg kataloğu
// kapasiteyi brüt diye veriyor; diğer sayfalar belirtmiyor: hepsi brüt sayılır. Tüketim
// değerleri ölçüm değil, tutucu tahmindir.

export type Arac = {
  id: string;
  ad: string;
  marka?: string; // yoksa adın ilk kelimesi
  bataryaKwh: number; // kullanılabilir kapasite
  tuketimKwh100: number; // otoyol tüketimi tahmini
  maksDcKw: number;
  kaynak: string | null; // null: elle giriş ya da örnek araç
  dogrulama: string | null;
  not?: string;
};

const yuvarla = (n: number) => Math.round(n * 10) / 10;

export const kullanilabilirKwh = (brut: number) => yuvarla(brut * 0.92);
export const otoyolTuketimi = (wltp: number) => yuvarla(wltp * 1.25);
// WLTP tüketimi yayımlanmamışsa menzilden: 1,15 şarj kaybı payı, 1,25 otoyol payı.
export const menzildenTuketim = (brut: number, menzilKm: number) => yuvarla((brut / menzilKm) * 100 * 1.15 * 1.25);

// Katalog yalnızca şarj noktasının gücünü ve %20–80 süresini veriyorsa: sunucu
// ortalama gücü tepe gücün 0,65'i sayar (server/main.py), süre katalogdan kısa çıkmasın.
export const etkinDcKw = (brut: number, dk20_80: number, noktaKw: number) =>
  Math.min(noktaKw, Math.floor((kullanilabilirKwh(brut) * 0.6) / (dk20_80 / 60) / 0.65));

export const ORNEK_ARAC: Arac = {
  id: 'ornek', ad: 'Örnek araç', bataryaKwh: 77, tuketimKwh100: 20, maksDcKw: 150, kaynak: null, dogrulama: null,
};

type Satir = { id: string; ad: string; brutKwh: number; dcKw: number; kaynak: string } & (
  | { wltp: number; not?: string }
  | { menzilKm: number }
);

function arac(s: Satir): Arac {
  return {
    id: s.id,
    ad: s.ad,
    bataryaKwh: kullanilabilirKwh(s.brutKwh),
    tuketimKwh100: 'wltp' in s ? otoyolTuketimi(s.wltp) : menzildenTuketim(s.brutKwh, s.menzilKm),
    maksDcKw: s.dcKw,
    kaynak: s.kaynak,
    dogrulama: '2026-12-04',
    not: 'wltp' in s ? s.not : 'Tüketim WLTP menzilinden hesaplandı.',
  };
}

const BYD = 'https://www.bydauto.com.tr';
const RENAULT = 'https://www.renault.com.tr/elektrikli-araclar';
const KIA = 'https://www.kia.com/tr/modeller/ev3/teknik-ozellikler.html';
const EV3_NOT = 'Sayfadaki en yüksek WLTP tüketimi alındı.';

const TOGG = 'https://trumore-cdn.togg.cloud';
const TOGG_NOT = 'DC gücü katalogdaki %20–80 şarj süresine göre düşürüldü.';
function togg(id: string, ad: string, brutKwh: number, wltp: number, ek = '') {
  const dosya = id.startsWith('togg-t10x') ? 'ToggT10XKatalog.pdf' : 'ToggT10FKatalog.pdf';
  return arac({ id, ad, brutKwh, wltp, dcKw: etkinDcKw(brutKwh, 26.5, 180), kaynak: `${TOGG}/${dosya}`, not: ek ? `${ek} ${TOGG_NOT}` : TOGG_NOT });
}

export const ARACLAR: Arac[] = [
  togg('togg-t10x-standart', 'Togg T10X Standart Menzil', 52.4, 19.5),
  togg('togg-t10x-uzun', 'Togg T10X Uzun Menzil', 89.6, 19.7),
  togg('togg-t10x-4more', 'Togg T10X 4More', 89.6, 22.3),
  togg('togg-t10f-standart', 'Togg T10F Standart Menzil', 52.4, 17.4, '19 inç tüketimi alındı.'),
  togg('togg-t10f-uzun', 'Togg T10F Uzun Menzil', 89.6, 17.5, 'V1 ve V2 tüketiminin yükseği alındı.'),
  togg('togg-t10f-4more', 'Togg T10F 4More', 89.6, 20.3),
  arac({ id: 'byd-atto2', ad: 'BYD Atto 2', brutKwh: 45.1, wltp: 16.0, dcKw: 65, kaynak: `${BYD}/atto2` }),
  arac({ id: 'byd-sealion7-rwd', ad: 'BYD Sealion 7 Design', brutKwh: 71.8, menzilKm: 440, dcKw: 150, kaynak: `${BYD}/sealion7` }),
  arac({ id: 'byd-sealion7-awd', ad: 'BYD Sealion 7 AWD Excellence', brutKwh: 91.3, menzilKm: 502, dcKw: 230, kaynak: `${BYD}/sealion7` }),
  arac({ id: 'hyundai-kona', ad: 'Hyundai Kona Elektrik Standart Menzil', brutKwh: 48.6, menzilKm: 380, dcKw: 101, kaynak: 'https://www.hyundai.com/tr/tr/modeller/kona-elektrik/performans.html' }),
  arac({ id: 'kia-ev3-58', ad: 'Kia EV3 58,3 kWh', brutKwh: 58.3, wltp: 15.5, dcKw: 101, kaynak: KIA, not: EV3_NOT }),
  arac({ id: 'kia-ev3-81', ad: 'Kia EV3 81,4 kWh', brutKwh: 81.4, wltp: 15.5, dcKw: 128, kaynak: KIA, not: EV3_NOT }),
  arac({ id: 'renault-5', ad: 'Renault 5 E-Tech 52 kWh', brutKwh: 52, menzilKm: 410, dcKw: 100, kaynak: `${RENAULT}/r5-e-tech-elektrikli/teknik-bilgiler.html` }),
  arac({ id: 'renault-megane', ad: 'Renault Megane E-Tech 60 kWh', brutKwh: 60, menzilKm: 468, dcKw: 130, kaynak: `${RENAULT}/megane-e-tech-elektrikli.html` }),
];

// Open EV Data (CDLA-Permissive-2.0); server/arac_cek.py üretir. Yalnızca aramada görünür.
export const ACIK_VERI: Arac[] = acikVeri.map((a) => ({
  ...a,
  kaynak: 'https://github.com/open-ev-data/open-ev-data-dataset',
  dogrulama: null,
  not: 'Açık veriden; tüketim WLTP menzilinden hesaplandı.',
}));

// Sunucudaki sınırlarla aynı (server/main.py, Arac).
const SINIR = {
  bataryaKwh: { en: 10, cok: 250, ad: 'Batarya kapasitesi', birim: 'kWh' },
  tuketimKwh100: { en: 8, cok: 45, ad: 'Tüketim', birim: 'kWh/100 km' },
  maksDcKw: { en: 20, cok: 500, ad: 'En yüksek DC gücü', birim: 'kW' },
} as const;

type SayiAlani = keyof typeof SINIR;

const aralikta = (alan: SayiAlani, n: unknown) => typeof n === 'number' && n >= SINIR[alan].en && n <= SINIR[alan].cok;

export type ElleGirdi = { ad: string; batarya: string; tuketim: string; guc: string };

export function elleArac(g: ElleGirdi): { arac: Arac } | { hata: string } {
  const sayilar = {} as Record<SayiAlani, number>;
  const alanlar: [SayiAlani, string][] = [['bataryaKwh', g.batarya], ['tuketimKwh100', g.tuketim], ['maksDcKw', g.guc]];
  for (const [alan, metin] of alanlar) {
    const sade = metin.trim().replace(',', '.');
    const n = /^\d+(\.\d+)?$/.test(sade) ? Number(sade) : NaN;
    if (!aralikta(alan, n)) {
      const s = SINIR[alan];
      return { hata: `${s.ad} ${s.en} ile ${s.cok} ${s.birim} arasında bir sayı olmalı.` };
    }
    sayilar[alan] = n;
  }
  return { arac: { id: 'elle', ad: g.ad.trim() || 'Aracım', ...sayilar, kaynak: null, dogrulama: null } };
}

// Cihazda saklanan seçim. Bozuk ya da eski biçimli kayıt uygulamayı düşürmez.
export function kayittanArac(metin: string | null): Arac {
  try {
    const k = JSON.parse(metin ?? 'null');
    const tablodaki = [...ARACLAR, ...ACIK_VERI].find((a) => a.id === k?.id);
    if (tablodaki) return tablodaki;
    if (k?.id === 'elle' && typeof k.ad === 'string' && (Object.keys(SINIR) as SayiAlani[]).every((a) => aralikta(a, k[a]))) {
      return { id: 'elle', ad: k.ad, bataryaKwh: k.bataryaKwh, tuketimKwh100: k.tuketimKwh100, maksDcKw: k.maksDcKw, kaynak: null, dogrulama: null };
    }
  } catch {
    // bozuk JSON
  }
  return ORNEK_ARAC;
}

// "KİA", "Kia" ve "kia" aynı sayılır.
const sade = (m: string) => m.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i');

export function markayaGore(liste: Arac[], arama: string): [string, Arac[]][] {
  const kelimeler = sade(arama).split(' ').filter(Boolean);
  const gruplar = new Map<string, Arac[]>();
  for (const a of liste) {
    if (!kelimeler.every((k) => sade(a.ad).includes(k))) continue;
    const marka = a.marka ?? a.ad.split(' ')[0];
    gruplar.set(marka, [...(gruplar.get(marka) ?? []), a]);
  }
  return [...gruplar];
}

export const ARAMA_SINIRI = 40;

// Arama yokken yalnızca elle doğrulanan tablo (ve seçili araç); aramada açık veri de gelir.
export function aracAra(arama: string, secili: Arac): { liste: Arac[]; fazla: boolean } {
  if (arama.trim().length < 2) {
    const ekle = ACIK_VERI.filter((a) => a.id === secili.id);
    return { liste: markayaGore([...ARACLAR, ...ekle], arama).flatMap(([, l]) => l), fazla: false };
  }
  const bulunan = markayaGore([...ARACLAR, ...ACIK_VERI], arama).flatMap(([, l]) => l);
  return { liste: bulunan.slice(0, ARAMA_SINIRI), fazla: bulunan.length > ARAMA_SINIRI };
}
