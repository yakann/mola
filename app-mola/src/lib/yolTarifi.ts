import type { Konum } from '../data/tipler';

// Google Maps'te yol tarifi. Başlangıç verilmezse Maps telefonun konumunu kullanır.
export function yolTarifiAdresi(hedef: Konum, baslangic?: Konum): string {
  const nokta = (k: Konum) => `${k.lat},${k.lon}`;
  const bas = baslangic ? `&origin=${nokta(baslangic)}` : '';
  return `https://www.google.com/maps/dir/?api=1&destination=${nokta(hedef)}${bas}&travelmode=driving`;
}
