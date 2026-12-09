import type { Temizlik, TemizlikBildirimi, TuvaletYeri } from '../data/tipler';

export const TEMIZLIK_ADI: Record<Temizlik, string> = { temiz: 'Temiz', idare: 'İdare eder', kotu: 'Kullanılmaz' };

export function temizlikMetni(b: TemizlikBildirimi | undefined, simdi: number): string {
  if (!b) return 'Henüz bildirim yok';
  const sa = Math.floor((simdi - b.zaman) / 3600_000);
  const ne = sa < 1 ? 'az önce' : sa < 24 ? `${sa} sa önce` : sa < 48 ? 'dün' : `${Math.floor(sa / 24)} gün önce`;
  return `${TEMIZLIK_ADI[b.durum]} · ${ne} bildirildi`;
}

// Cihazda saklanan bildirimler: yer id'si -> bildirim.
export function kayittanBildirimler(metin: string | null): Record<string, TemizlikBildirimi> {
  try {
    const k: unknown = JSON.parse(metin ?? 'null');
    return Object.fromEntries(
      Object.entries((k ?? {}) as Record<string, TemizlikBildirimi>).filter(
        ([, b]) => b && Object.hasOwn(TEMIZLIK_ADI, b.durum) && typeof b.zaman === 'number',
      ),
    );
  } catch {
    return {};
  }
}

// Geride kalan yer önerilmez: yolda geri dönülmez.
export function ondekiTuvaletler(yerler: TuvaletYeri[]): TuvaletYeri[] {
  return yerler.filter((y) => y.dakika >= 0).sort((a, b) => a.dakika - b.dakika);
}
