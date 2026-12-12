// Telefonda "localhost" telefonun kendisidir: yerine Expo sunucusunu çalıştıran bilgisayarın adresi yazılır.
export function sunucuAdresi(ortamAdresi: string | undefined, hostUri: string | undefined): string | undefined {
  const makine = hostUri?.split(':')[0];
  return makine ? ortamAdresi?.replace(/localhost|127\.0\.0\.1/, makine) : ortamAdresi;
}
