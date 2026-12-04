// Tasarımdaki renkler: her rengin tek bir anlamı var (yol tabelaları gibi).
export const renk = {
  sarj: '#00704A', // otoyol yeşili: şarj molaları
  yemek: '#1F5AA6', // tesis mavisi: yemek
  gezi: '#6B3E26', // turistik kahverengi: görülecek yerler
  vurgu: '#F2C230', // yol çizgisi sarısı: dikkat çekilecek tek şey
  asfalt: '#23272A', // ana yazı ve yolda ekranının zemini
  beton: '#E6E8E5', // açık zemin
  panel: '#F3F4F2',
  beyaz: '#FFFFFF',
  cizgi: '#CDD1CD',
  soluk: '#5C6461', // ikincil yazı (açık zeminde 4.5:1 üstü)
  koyuCizgi: '#4A5150',
  koyuSoluk: '#C9CFCB',
  harita: '#DCE1DC',
} as const;

export const yazi = {
  normal: 'Overpass_400Regular',
  orta: 'Overpass_600SemiBold',
  kalin: 'Overpass_700Bold',
  ekstra: 'Overpass_800ExtraBold',
} as const;

export const dokunma = 44; // en küçük dokunma alanı
export const telefonGenisligi = 480; // yolda ekranları geniş pencerede bu genişlikte ortalanır
