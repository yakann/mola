// Şarj durağındaki sapma satırı. 5 dk altı yazılmaz; gerçek yol sorulamadıysa bunu her zaman söyler.
export function sapmaMetni(dk: number | undefined, tahmini: boolean | undefined): string | null {
  if (dk === undefined) return null; // örnek veri ve eski kayıtlı plan
  if (tahmini) return dk >= 5 ? `+${dk} dk sapma tahmini` : 'Sapma tahmini: gerçek yol sorulamadı';
  return dk >= 5 ? `+${dk} dk sapma` : null;
}
