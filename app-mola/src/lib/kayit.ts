import type { Plan } from '../data/tipler';
import type { Tercihler } from '../state/plan';
import type { YakitKaydi } from './yakit';

export type KayitliPlan = { plan: Plan; tercihler: Tercihler; yakit?: YakitKaydi }; // yakit yoksa elektrik

// Cihaza yazılacak hali. Google koşulu: görülecek yerden yalnızca place_id (id) saklanır,
// adı ve konumu yalnızca oturumda durur. Rota çizgisi de Google'dan gelmiş olabilir.
export function saklanacakPlan(p: Plan): Plan {
  const duraklar = p.duraklar.map((d) => (d.tur === 'gezi' ? { ...d, ad: 'Görülecek yer', konum: undefined } : d));
  return { ...p, rota: undefined, duraklar };
}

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
