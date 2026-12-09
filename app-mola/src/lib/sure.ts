export function sureMetni(dk: number): string {
  const sa = Math.floor(dk / 60);
  return [sa ? `${sa} sa` : '', dk % 60 || !sa ? `${dk % 60} dk` : ''].filter(Boolean).join(' ');
}

export function saatEkle(saat: string, dk: number): string {
  const [s, d] = saat.split(':').map(Number);
  const t = (((s * 60 + d + dk) % 1440) + 1440) % 1440;
  return [Math.floor(t / 60), t % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
