// "₺[FİYAT]/kWh" ya da fiyat ve son doğrulama tarihi. Fiyatlar elle giriliyor.
export function fiyatMetni(fiyat: number | null, tarih?: string): string {
  if (fiyat == null || !tarih) return '₺[FİYAT]/kWh';
  const [yil, ay, gun] = tarih.split('-');
  return `₺${fiyat.toLocaleString('tr-TR', { minimumFractionDigits: 2 })}/kWh · doğrulama ${gun}.${ay}.${yil}`;
}
