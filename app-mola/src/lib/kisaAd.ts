// Başlıkta ve haritada kısa yer adı.
// Elle yazılan: "İstanbul, Kadıköy" -> "Kadıköy". Google önerisi: "Kaleiçi, Antalya, Türkiye" -> "Kaleiçi".
export function kisaAd(yer: string): string {
  const parcalar = yer.split(',').map((p) => p.trim()).filter(Boolean);
  if (parcalar.length > 1 && parcalar[parcalar.length - 1] === 'Türkiye') return parcalar[0].split('/')[0];
  return parcalar[parcalar.length - 1] ?? '';
}
