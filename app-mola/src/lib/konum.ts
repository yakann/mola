// Yolda canlı konum: rota çizgisine izdüşüm ve ondan türeyen tahminler. Hepsi telefonda hesaplanır.
import type { Konum, Plan } from '../data/tipler';

const GERI_ESIGI_KM = 0.3; // bundan küçük geri gidiş GPS titremesi sayılır
const DISARIDA_KM = 0.5;
export const DISARIDA_MS = 60_000;
const GECILDI_KM = 1;

export type YolDurumu = {
  km: number | null; // çıkıştan itibaren rota üzerindeki km; rotaya hiç oturmadıysa null
  nokta: Konum | null; // son alınan konum; yalnızca bellekte
  disaridan: number | null; // rotadan uzaklaşmanın başladığı an, ms
};
export const YOL_BOS: YolDurumu = { km: null, nokta: null, disaridan: null };

const R = 6371;
const rad = Math.PI / 180;

/** Noktanın çizgideki en yakın yeri: çizgi boyunca km ve çizgiye uzaklık (km). */
export function izdusur(p: Konum, cizgi: Konum[]): { km: number; uzaklik: number } {
  const kx = R * rad * Math.cos(p.lat * rad);
  const ky = R * rad;
  let en = { km: 0, uzaklik: Infinity };
  let toplam = 0;
  for (let i = 1; i < cizgi.length; i++) {
    // p'nin çevresinde düzlem yaklaşımı: parçalar kısa, sapma önemsiz.
    const ax = (cizgi[i - 1].lon - p.lon) * kx;
    const ay = (cizgi[i - 1].lat - p.lat) * ky;
    const dx = (cizgi[i].lon - p.lon) * kx - ax;
    const dy = (cizgi[i].lat - p.lat) * ky - ay;
    const boy = Math.hypot(dx, dy);
    const t = boy ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (boy * boy))) : 0;
    const uzaklik = Math.hypot(ax + t * dx, ay + t * dy);
    if (uzaklik < en.uzaklik) en = { km: toplam + t * boy, uzaklik };
    toplam += boy;
  }
  return en;
}

/** Yeni konumla yol durumu. Rotadan uzak nokta km'yi oynatmaz. */
export function yolGuncelle(onceki: YolDurumu, nokta: Konum, cizgi: Konum[], an: number): YolDurumu {
  const { km, uzaklik } = izdusur(nokta, cizgi);
  if (uzaklik > DISARIDA_KM) return { km: onceki.km, nokta, disaridan: onceki.disaridan ?? an };
  const geriTitreme = onceki.km != null && km < onceki.km && onceki.km - km <= GERI_ESIGI_KM;
  return { km: geriTitreme ? onceki.km : km, nokta, disaridan: null };
}

export const rotadanCikti = (y: YolDurumu, an: number) => y.disaridan != null && an - y.disaridan >= DISARIDA_MS;

export const gecildi = (durakKm: number, konumKm: number | null) => konumKm != null && konumKm > durakKm + GECILDI_KM;

export type ElleYuzde = { yuzde: number; km: number | null }; // km: girildiği yer; henüz bilinmiyorsa null

/**
 * Tahmini batarya. Başlangıç: çıkış, geçilen son planlı şarj (hedefine kadar şarj edildi sayılır)
 * ya da elle giriş. İstasyonda ya da sonrasında elle girilen değer planın hedefini ezer.
 */
export function bataryaTahmini(plan: Plan, elle: ElleYuzde | null, konumKm: number | null, menzilKm: number): number {
  if (konumKm == null) return elle?.yuzde ?? plan.cikisYuzde;
  let bas = elle ? { yuzde: elle.yuzde, km: elle.km ?? konumKm } : { yuzde: plan.cikisYuzde, km: 0 };
  for (const d of plan.duraklar) {
    const dolum = d.sarj ?? d.yakit; // planlı molada şarj edildi ya da depo dolduruldu sayılır
    if (dolum && gecildi(d.yolKm, konumKm) && bas.km < d.yolKm - GECILDI_KM) bas = { yuzde: dolum.bitisYuzde, km: d.yolKm };
  }
  return yuzdeSonra(bas.yuzde, konumKm - bas.km, menzilKm);
}

/** `km` yol gidince kalan yüzde; aşağı yuvarlanır (temkinli). Geriye gidiş harcamayı azaltmaz. */
export const yuzdeSonra = (yuzde: number, km: number, menzilKm: number) =>
  Math.max(0, Math.floor(yuzde - (Math.max(0, km) / menzilKm) * 100));

/** Kalan yol için plandaki ortalama hızla dakika. */
export const kalanDk = (kalanKm: number, plan: Plan) =>
  plan.surusDk && plan.toplamKm ? Math.round((Math.max(0, kalanKm) * plan.surusDk) / plan.toplamKm) : null;
