import type { Plan, RotaOnizlemesi } from './data/tipler';
import type { Tercihler } from './state/plan';
import { ORNEK_ONIZLEME, ornekPlan } from './data/ornek';
import type { Arac } from './lib/arac';

// .env dosyasına EXPO_PUBLIC_API_URL=http://localhost:8000 yazınca sunucuya bağlanır.
// Yoksa örnek veriyle çalışır.
const API_URL = process.env.EXPO_PUBLIC_API_URL;

export const sunucuVar = !!API_URL;

const gonder = (yol: string, govde: object, a: Arac) =>
  fetch(`${API_URL}${yol}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...govde, arac: { bataryaKwh: a.bataryaKwh, tuketimKwh100: a.tuketimKwh100, maksDcKw: a.maksDcKw } }),
  });

// Önizleme süs değil ama şart da değil: alınamazsa kart gösterilmez.
export async function rotayiOnizle(nereden: string, nereye: string, a: Arac): Promise<RotaOnizlemesi | null> {
  if (!API_URL) return ORNEK_ONIZLEME;
  const yanit = await gonder('/rota-onizleme', { nereden, nereye }, a).catch(() => null);
  return yanit?.ok ? ((await yanit.json()) as RotaOnizlemesi) : null;
}

export async function planiCikar(t: Tercihler, a: Arac): Promise<Plan> {
  if (!API_URL) return ornekPlan(t);
  const yanit = await gonder('/plan', t, a).catch(() => {
    throw new Error('Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.');
  });
  if (!yanit.ok) {
    // Sunucu nedeni Türkçe yazar ("detail" metni); yoksa durum kodunu göster.
    const govde = await yanit.json().catch(() => null);
    throw new Error(typeof govde?.detail === 'string' ? govde.detail : `Plan çıkarılamadı (${yanit.status}).`);
  }
  return (await yanit.json()) as Plan;
}
