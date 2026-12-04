import type { YolUyarisi } from '../data/tipler';

// Yalnızca önümüzdeki en yakın uyarı: yolda bir bakışta tek şey okunur.
export function siradakiUyari(uyarilar: YolUyarisi[]): YolUyarisi | null {
  return uyarilar.filter((u) => u.ileriKm >= 0).sort((a, b) => a.ileriKm - b.ileriKm)[0] ?? null;
}
