import type { Plan } from '../data/tipler';
import type { Tercihler } from '../state/plan';

export type KayitliPlan = { plan: Plan; tercihler: Tercihler };

// Cihazda saklanan son plan. Bozuk ya da eski biçimli kayıt uygulamayı düşürmez.
export function kayittanPlan(metin: string | null): KayitliPlan | null {
  try {
    const k = JSON.parse(metin ?? 'null');
    const p = k?.plan;
    const tamam = k?.tercihler && Array.isArray(p?.duraklar) && typeof p.cikisSaati === 'string' && typeof p.varisSaati === 'string' && typeof p.cikisYuzde === 'number';
    return tamam ? (k as KayitliPlan) : null;
  } catch {
    return null;
  }
}
