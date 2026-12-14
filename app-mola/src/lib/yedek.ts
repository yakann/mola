import type { Yedek } from '../data/tipler';

export function yedekMetni({ ad, farkKm, kw, sapmaTahmini, benzinle }: Yedek): string {
  const yer = farkKm === 0 ? 'aynı yerde' : `${Math.abs(farkKm)} km ${farkKm > 0 ? 'sonra' : 'önce'}`;
  return `Yedek: ${ad}, ${yer}${kw ? ` · ${kw} kW` : ''}${sapmaTahmini ? ' · sapma tahmini' : ''}${benzinle ? ' · benzine geçmen gerekebilir' : ''}`;
}
