import type { Plan } from './data/tipler';
import type { Tercihler } from './state/plan';
import { ornekPlan } from './data/ornek';

// .env dosyasına EXPO_PUBLIC_API_URL=http://localhost:8000 yazınca sunucuya bağlanır.
// Yoksa örnek veriyle çalışır.
const API_URL = process.env.EXPO_PUBLIC_API_URL;

export async function planiCikar(t: Tercihler): Promise<Plan> {
  if (!API_URL) return ornekPlan(t);
  const yanit = await fetch(`${API_URL}/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(t),
  });
  if (!yanit.ok) throw new Error(`Plan çıkarılamadı (${yanit.status}).`);
  return (await yanit.json()) as Plan;
}
