// Güneş ufkun üstünde mi? Ağ isteği yok; NOAA'nın yaklaşık formülü (hata birkaç dakika).
const rad = Math.PI / 180;

export function gunduzMu(an: Date, lat: number, lon: number): boolean {
  const gun = an.getTime() / 86_400_000 - 10_957.5; // 1 Ocak 2000 öğleden beri
  const g = (357.529 + 0.98560028 * gun) * rad; // ortalama anomali
  const boylam = (280.459 + 0.98564736 * gun + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad; // tutulum boylamı
  const egim = 23.439 * rad;
  const sapma = Math.asin(Math.sin(egim) * Math.sin(boylam));
  const acilim = Math.atan2(Math.cos(egim) * Math.sin(boylam), Math.cos(boylam));
  const yildiz = (280.46061837 + 360.98564736629 * gun + lon) * rad; // yerel yıldız zamanı
  const yukseklik = Math.asin(Math.sin(lat * rad) * Math.sin(sapma) + Math.cos(lat * rad) * Math.cos(sapma) * Math.cos(yildiz - acilim));
  return yukseklik > -0.833 * rad; // doğuş ve batış: kırılma ve güneş yarıçapı payı
}
