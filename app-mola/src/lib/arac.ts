// Araç tablosu ve doğrulama. Sunucuya yalnızca üç sayı gider (api.ts).
//
// Tablo yalnızca üretici sitelerinde okunan değerlerden kurulur. Okunan sayfalar
// kapasitenin net mi brüt mü olduğunu yazmıyor: hepsi brüt sayılır. Tüketim
// değerleri ölçüm değil, tutucu tahmindir.

export type Arac = {
  id: string;
  ad: string;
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

export const ARACLAR: Arac[] = [
  arac({ id: 'byd-atto2', ad: 'BYD Atto 2', brutKwh: 45.1, wltp: 16.0, dcKw: 65, kaynak: `${BYD}/atto2` }),
  arac({ id: 'byd-sealion7-rwd', ad: 'BYD Sealion 7 Design', brutKwh: 71.8, menzilKm: 440, dcKw: 150, kaynak: `${BYD}/sealion7` }),
  arac({ id: 'byd-sealion7-awd', ad: 'BYD Sealion 7 AWD Excellence', brutKwh: 91.3, menzilKm: 502, dcKw: 230, kaynak: `${BYD}/sealion7` }),
  arac({ id: 'hyundai-kona', ad: 'Hyundai Kona Elektrik Standart Menzil', brutKwh: 48.6, menzilKm: 380, dcKw: 101, kaynak: 'https://www.hyundai.com/tr/tr/modeller/kona-elektrik/performans.html' }),
  arac({ id: 'kia-ev3-58', ad: 'Kia EV3 58,3 kWh', brutKwh: 58.3, wltp: 15.5, dcKw: 101, kaynak: KIA, not: EV3_NOT }),
  arac({ id: 'kia-ev3-81', ad: 'Kia EV3 81,4 kWh', brutKwh: 81.4, wltp: 15.5, dcKw: 128, kaynak: KIA, not: EV3_NOT }),
  arac({ id: 'renault-5', ad: 'Renault 5 E-Tech 52 kWh', brutKwh: 52, menzilKm: 410, dcKw: 100, kaynak: `${RENAULT}/r5-e-tech-elektrikli/teknik-bilgiler.html` }),
  arac({ id: 'renault-megane', ad: 'Renault Megane E-Tech 60 kWh', brutKwh: 60, menzilKm: 468, dcKw: 130, kaynak: `${RENAULT}/megane-e-tech-elektrikli.html` }),
];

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
    const tablodaki = ARACLAR.find((a) => a.id === k?.id);
    if (tablodaki) return tablodaki;
    if (k?.id === 'elle' && typeof k.ad === 'string' && (Object.keys(SINIR) as SayiAlani[]).every((a) => aralikta(a, k[a]))) {
      return { id: 'elle', ad: k.ad, bataryaKwh: k.bataryaKwh, tuketimKwh100: k.tuketimKwh100, maksDcKw: k.maksDcKw, kaynak: null, dogrulama: null };
    }
  } catch {
    // bozuk JSON
  }
  return ORNEK_ARAC;
}
