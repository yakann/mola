// "₺[FİYAT]/kWh" ya da fiyat ve son doğrulama tarihi. Fiyatlar elle giriliyor.
export function fiyatMetni(fiyat: number | null, tarih?: string): string {
  if (fiyat == null || !tarih) return '₺[FİYAT]/kWh';
  const [yil, ay, gun] = tarih.split('-');
  return `₺${fiyat.toLocaleString('tr-TR', { minimumFractionDigits: 2 })}/kWh · son doğrulama ${gun}.${ay}.${yil}`;
}

const AZ_ORAN = 0.3; // adayların bundan azının fiyatı biliniyorsa "en ucuz" seçimi zayıftır

export function fiyatNotu(b: { tabloBos: boolean; toplam: number; bilinen: number } | undefined): string | null {
  if (!b || b.tabloBos || !b.toplam || b.bilinen / b.toplam >= AZ_ORAN) return null;
  return `Fiyat bilgisi sınırlı: ${b.toplam} istasyondan ${b.bilinen} tanesinin fiyatı biliniyor.`;
}
