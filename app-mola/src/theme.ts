// "Gece yolu" teması (tasarımdaki renkler). Her rengin tek bir anlamı var.
// Kontrast (4.5:1) src/lib/kontrast.test.ts ile denetlenir.
export const renk = {
  zemin: '#1B1F22', // sayfa ve panel: gece asfaltı. Sarı zemin üstündeki yazı da bu renk.
  kart: '#23282C', // kartlar, giriş alanları, seçim grupları
  kartSecili: '#2C3236', // seçili menü, seçili satır
  cizgi: '#30373B', // kart kenarı, ayırıcı
  cizgiKoyu: '#3A4246', // ikinci kenar, kapalı anahtar
  cizgiGri: '#6B7478', // boş radyo halkası, kenarlıklı düğme
  yazi: '#F1F3F2',
  soluk: '#A9B1AE', // ikincil yazı
  solukAcik: '#C9D0CD',
  vurgu: '#F2C230', // yol çizgisi sarısı: "şu an seçili / ana eylem"
  hata: '#FF9B8F',
  // Tabela renkleri: yalnızca rozet ve Yolda ekranındaki tabelalar.
  sarj: '#00704A', // otoyol yeşili: şarj
  yemek: '#1F5AA6', // tesis mavisi: yemek, tesis
  gezi: '#6B3E26', // turistik kahverengi: görülecek yerler
  beyaz: '#FFFFFF',
  // Harita
  harita: '#262C30',
  su: '#1E3340',
  yol: '#454D52',
  ikincilYol: '#323A3F',
} as const;

export const yazi = {
  normal: 'Overpass_400Regular',
  orta: 'Overpass_600SemiBold',
  kalin: 'Overpass_700Bold',
  ekstra: 'Overpass_800ExtraBold',
} as const;

export const dokunma = 44; // en küçük dokunma alanı
export const telefonGenisligi = 480; // yolda ekranları geniş pencerede bu genişlikte ortalanır
