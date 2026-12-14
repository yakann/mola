export function sureMetni(dk: number): string {
  const sa = Math.floor(dk / 60);
  return [sa ? `${sa} sa` : '', dk % 60 || !sa ? `${dk % 60} dk` : ''].filter(Boolean).join(' ');
}

export function saatEkle(saat: string, dk: number): string {
  const [s, d] = saat.split(':').map(Number);
  const t = (((s * 60 + d + dk) % 1440) + 1440) % 1440;
  return [Math.floor(t / 60), t % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

// %80 üstünde şarj yavaşlar ve o hız ölçülmedi: süre "~" ile yazılır.
export function sarjSuresi(dakika: number, bitisYuzde: number): string {
  return `${bitisYuzde > 80 ? '~' : ''}${dakika} dk şarj`;
}

// Dinlenme molasının alt yazısı. Tuvalet yalnızca OSM'de kayıtlıysa yazılır.
export const dinlenmeMetni = ({ dakika, yer, tuvalet }: { dakika: number; yer?: 'tesis' | 'istasyon' | null; tuvalet?: boolean }) =>
  `${dakika} dk dinlen${tuvalet ? ' · tuvalet var' : ''}${yer === null ? ' · Yakında dinlenme tesisi bulunamadı' : ''}`;
