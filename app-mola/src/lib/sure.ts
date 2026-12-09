export function sureMetni(dk: number): string {
  const sa = Math.floor(dk / 60);
  return [sa ? `${sa} sa` : '', dk % 60 || !sa ? `${dk % 60} dk` : ''].filter(Boolean).join(' ');
}
