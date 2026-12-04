import type { Plan } from './data/tipler';
import type { Tercihler } from './state/plan';
import { ornekPlan } from './data/ornek';
import type { Arac } from './lib/arac';

// .env dosyasına EXPO_PUBLIC_API_URL=http://localhost:8000 yazınca sunucuya bağlanır.
// Yoksa örnek veriyle çalışır.
const API_URL = process.env.EXPO_PUBLIC_API_URL;

export async function planiCikar(t: Tercihler, a: Arac): Promise<Plan> {
  if (!API_URL) return ornekPlan(t);
  const yanit = await fetch(`${API_URL}/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...t, arac: { bataryaKwh: a.bataryaKwh, tuketimKwh100: a.tuketimKwh100, maksDcKw: a.maksDcKw } }),
  }).catch(() => {
    throw new Error('Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.');
  });
  if (!yanit.ok) {
    // Sunucu nedeni Türkçe yazar ("detail" metni); yoksa durum kodunu göster.
    const govde = await yanit.json().catch(() => null);
    throw new Error(typeof govde?.detail === 'string' ? govde.detail : `Plan çıkarılamadı (${yanit.status}).`);
  }
  return (await yanit.json()) as Plan;
}
