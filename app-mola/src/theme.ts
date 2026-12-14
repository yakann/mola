// İki tema: gündüz (kâğıt) ve gece (yol asfaltı). Anahtarlar aynı; bileşenler rengi yalnızca useTema() ile alır.
// Kontrast (4.5:1) src/lib/kontrast.test.ts ile denetlenir. Bu dosya testte Node ile de okunur: yalnızca React.
import { createContext, useContext } from 'react';

// Mola rozetleri iki temada aynı: yeşil şarj, turuncu akaryakıt, mavi yemek ve tesis, kahverengi görülecek yer.
export const rozet = {
  sarj: '#00704A',
  yemek: '#1F5AA6',
  gezi: '#6B3E26',
  dinlenme: '#1F5AA6',
  yakit: '#B4561C',
  beyaz: '#FFFFFF',
  koyu: '#1B1F22', // beyaz düğme üstünde yazı
} as const;

const gece = {
  ...rozet,
  zemin: '#1B1F22', // sayfa ve panel
  kart: '#23282C',
  kartSecili: '#2C3236',
  cizgi: '#30373B',
  cizgiKoyu: '#3A4246', // ikinci kenar, kapalı anahtar
  cizgiGri: '#6B7478', // boş radyo halkası, kenarlıklı düğme
  yazi: '#F1F3F2',
  soluk: '#A9B1AE',
  solukAcik: '#C9D0CD',
  vurgu: '#F2C230', // yol çizgisi sarısı: seçili / ana eylem
  vurguUstu: '#1B1F22', // sarı üstündeki yazı
  topuz: '#1B1F22', // anahtarın topuzu
  baglanti: '#F2C230', // bağlantı ve vurgulu yazı
  baslikVurgu: '#F46E52',
  uyari: '#F46E52', // uyarı kenarı ve simgesi
  hata: '#FF9B8F',
  guvenli: '#7FD1AE',
  guvenliZemin: '#17352C',
  harita: '#262C30',
  su: '#1E3340',
  yol: '#454D52',
  ikincilYol: '#323A3F',
};

export type Renk = Record<keyof typeof gece, string>;

const gunduz: Renk = {
  ...rozet,
  zemin: '#F5F1E8',
  kart: '#FFFDF8',
  kartSecili: '#EFEADF',
  cizgi: '#DCD8CF',
  cizgiKoyu: '#CFCAC0',
  cizgiGri: '#858B96',
  yazi: '#101B2D',
  soluk: '#5B6678',
  solukAcik: '#3E4A5C',
  vurgu: '#F5C84C',
  vurguUstu: '#101B2D',
  topuz: '#FFFDF8',
  baglanti: '#101B2D', // sarı yazı açık zeminde okunmaz: lacivert yazı, sarı alt çizgi
  baslikVurgu: '#C8472B',
  uyari: '#C8472B',
  hata: '#A32D17',
  guvenli: '#1F5C49',
  guvenliZemin: '#E3F2EC',
  harita: '#E8E3D6',
  su: '#BFDCDF',
  yol: '#101B2D',
  ikincilYol: '#D8D2C4',
};

export const renkler = { gunduz, gece };
export type TemaAdi = keyof typeof renkler;
export type GorunumSecimi = 'otomatik' | TemaAdi;

export function temaKur(ad: TemaAdi) {
  const renk = renkler[ad];
  return {
    ad,
    renk,
    kart: { backgroundColor: renk.kart, borderWidth: 1, borderColor: renk.cizgi, borderRadius: 14 } as const,
    // Bağlantı yazısı: iki temada aynı stil, renkler temadan.
    baglanti: { color: renk.baglanti, textDecorationLine: 'underline', textDecorationColor: renk.vurgu } as const,
  };
}

export type Tema = ReturnType<typeof temaKur> & { secim: GorunumSecimi; sec: (s: GorunumSecimi) => void };

// Sağlayıcı: src/state/tema.tsx
export const TemaContext = createContext<Tema>({ ...temaKur('gece'), secim: 'otomatik', sec: () => {} });
export const useTema = () => useContext(TemaContext);

export const yazi = {
  normal: 'Manrope_400Regular',
  orta: 'Manrope_600SemiBold',
  kalin: 'Manrope_700Bold',
  ekstra: 'Manrope_800ExtraBold',
  serif: 'SourceSerif4_600SemiBold_Italic', // yalnızca Planla başlığındaki vurgu
} as const;

export const dokunma = 44; // en küçük dokunma alanı
export const telefonGenisligi = 480; // yolda ekranları geniş pencerede bu genişlikte ortalanır
