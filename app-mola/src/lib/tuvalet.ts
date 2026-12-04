import type { TuvaletYeri } from '../data/tipler';

// Geride kalan yer önerilmez: yolda geri dönülmez.
export function ondekiTuvaletler(yerler: TuvaletYeri[]): TuvaletYeri[] {
  return yerler.filter((y) => y.dakika >= 0).sort((a, b) => a.dakika - b.dakika);
}
