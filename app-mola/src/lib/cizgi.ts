import type { Konum } from '../data/tipler';

// Sunucunun gönderdiği rota çizgisi (Google "encoded polyline", 5 ondalık).
export function cizgiCoz(metin: string): Konum[] {
  const noktalar: Konum[] = [];
  let i = 0;
  let lat = 0;
  let lon = 0;
  const sayi = () => {
    let v = 0;
    let kaydirma = 0;
    let b: number;
    do {
      b = metin.charCodeAt(i++) - 63;
      v |= (b & 0x1f) << kaydirma;
      kaydirma += 5;
    } while (b >= 0x20);
    return v & 1 ? ~(v >> 1) : v >> 1;
  };
  while (i < metin.length) {
    lat += sayi();
    lon += sayi();
    noktalar.push({ lat: lat / 1e5, lon: lon / 1e5 });
  }
  return noktalar;
}
