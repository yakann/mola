import { Platform } from 'react-native';
import Constants from 'expo-constants';
import type { AdresOnerisi, Konum, Plan, RotaCizgisi, SarjAramasi, SarjRotasi, Yer, RotaOnizlemesi, TuvaletYeri, YakinIstasyon, YemekOnerisi, YerBilgisi, YolUstuYaniti, YolUyarisi, YakitAramasi } from './data/tipler';
import type { Tercihler } from './state/plan';
import { ORNEK_ONIZLEME, ornekOnizleme, ornekPlan } from './data/ornek';
import type { Arac } from './lib/arac';
import { cikisCoz } from './lib/cikis';
import { sunucuAdresi } from './lib/sunucuAdresi';
import type { YakitAraci } from './lib/yakit';

// .env dosyasına EXPO_PUBLIC_API_URL=http://localhost:8000 yazınca sunucuya bağlanır.
// Yoksa örnek veriyle çalışır.
const API_URL = sunucuAdresi(process.env.EXPO_PUBLIC_API_URL, Platform.OS === 'web' ? undefined : Constants.expoConfig?.hostUri);

export const sunucuVar = !!API_URL;

// "sunucu": ulaşılamadı ya da sunucu hata verdi; tekrar denemek işe yarayabilir.
export class PlanHatasi extends Error {
  constructor(
    mesaj: string,
    public tur: 'sunucu' | 'sarj-yetmiyor' | 'yakit-yetmiyor' | 'guc-yetmiyor' | 'diger',
    public yakin: YakinIstasyon[] = [],
    public oneri?: Tercihler['guc'], // "guc-yetmiyor": yolun tamamlandığı güç seçeneği
  ) {
    super(mesaj);
  }
}

const gonder = (yol: string, govde: object) =>
  fetch(`${API_URL}${yol}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(govde),
  });

const aracBilgisi = (a: Arac) => ({
  bataryaKwh: a.bataryaKwh,
  tuketimKwh100: a.tuketimKwh100,
  maksDcKw: a.maksDcKw,
  tuketimSogukKwh100: a.tuketimWh?.otoyolSoguk ? a.tuketimWh.otoyolSoguk / 10 : undefined,
  ortDcKw: a.dcOrtKw,
  dcTablo: a.dcTablo,
  soket: a.dcSoket,
  onIsitma: a.onIsitma ?? false,
  acKw: a.acKw && a.acKw <= 50 ? a.acKw : undefined,
});

// Seçilen kalkış zamanı; okunamıyorsa kullanıcıya nedeni söylenir.
function cikisAni(t: Pick<Tercihler, 'cikisGunu' | 'cikisSaati' | 'cikisTarihi'>): string | undefined {
  const c = cikisCoz({ gun: t.cikisGunu, saat: t.cikisSaati, tarih: t.cikisTarihi });
  if ('hata' in c) throw new PlanHatasi(c.hata, 'diger');
  return c.iso;
}

// Hız sınırı (429) mesajı: yan bilgiler sessizce boş kalmasın, SinirUyarisi gösterir.
let sinirDinleyicisi: ((mesaj: string) => void) | undefined;
export function sinirDinle(f: (mesaj: string) => void) {
  sinirDinleyicisi = f;
  if (__DEV__) void sunucuSurumunuDenetle();
  return () => {
    sinirDinleyicisi = undefined;
  };
}

// Geliştirme modu: sunucu eski kodla açık kalmışsa (ya da /saglik yoksa) uyar. Kapalıysa sessiz.
async function sunucuSurumunuDenetle() {
  if (!API_URL) return;
  try {
    const yanit = await fetch(`${API_URL}/saglik`);
    const s = yanit.ok ? await yanit.json() : null;
    if (!s || s.surum !== s.diskSurum) sinirDinleyicisi?.('Sunucu eski kodla çalışıyor. Sunucuyu yeniden başlat.');
  } catch {
    // ulaşılamıyor: plan istenince zaten söylenir
  }
}

// Alınamazsa null: yan bilgiler ekranı durdurmaz.
async function sor<T>(yol: string, govde: object): Promise<T | null> {
  if (!API_URL) return null;
  try {
    const yanit = await gonder(yol, govde);
    if (yanit.status === 429) sinirDinleyicisi?.((await yanit.json()).detail);
    return yanit.ok ? ((await yanit.json()) as T) : null;
  } catch {
    return null;
  }
}

export const adresAra = async (metin: string, oturum: string): Promise<AdresOnerisi[]> =>
  (await sor<{ oneriler: AdresOnerisi[] }>('/adres-ara', { metin, oturum }))?.oneriler ?? [];

// Önizleme süs değil ama şart da değil: alınamazsa kart gösterilmez.
export const yakindakiYemek = async (rota: (RotaCizgisi & { konumKm?: number }) | undefined, sarjDa: boolean, gece: boolean, yakit?: string) =>
  rota ? sor<YolUstuYaniti<YemekOnerisi>>('/yakindaki-yemek', { ...rota, sarjDa, gece, yakit }) : null;

export const yakindakiTuvaletler = async (rota: (RotaCizgisi & { konumKm?: number }) | undefined) =>
  rota ? sor<YolUstuYaniti<TuvaletYeri>>('/tuvaletler', rota) : null;

// Sunucu aynı rotayı TomTom'a 15 dakikada en çok bir kez sorar.
export const yolUyarilari = async (rota: RotaCizgisi, konumKm: number) =>
  (await sor<{ uyarilar: YolUyarisi[] }>('/yol-uyarilari', { cizgi: rota.cizgi, konumKm }))?.uyarilar ?? [];

type SarjSorgusu = { konum?: Konum; nereden?: string; neredenYer?: Yer; bataryaYuzde: number; ara: string };
const cift = (k: Konum) => [k.lat, k.lon];

export async function yakindakiSarj(s: SarjSorgusu, a: Arac): Promise<SarjAramasi | { hata: string }> {
  try {
    const yanit = await gonder('/yakindaki-sarj', { ...s, konum: s.konum && cift(s.konum), arac: aracBilgisi(a) });
    if (yanit.ok) return (await yanit.json()) as SarjAramasi;
    const d = (await yanit.json().catch(() => null))?.detail;
    return { hata: typeof d === 'string' ? d : 'İstasyonlar alınamadı. Biraz sonra tekrar dene.' };
  } catch {
    return { hata: 'Sunucuya ulaşılamadı.' };
  }
}

export async function yakindakiYakit(s: { konum?: Konum; nereden?: string; neredenYer?: Yer; depoYuzde: number; ara: string }, yakit: YakitAraci): Promise<YakitAramasi | { hata: string }> {
  try {
    const yanit = await gonder('/yakindaki-yakit', { ...s, konum: s.konum && cift(s.konum), yakit });
    if (yanit.ok) return (await yanit.json()) as YakitAramasi;
    const d = (await yanit.json().catch(() => null))?.detail;
    return { hata: typeof d === 'string' ? d : 'İstasyonlar alınamadı. Biraz sonra tekrar dene.' };
  } catch {
    return { hata: 'Sunucuya ulaşılamadı.' };
  }
}

// yuzde: batarya; yakıtlı araçta depo.
export const istasyonaRota = (baslangic: Konum, bitis: Konum, yuzde: number, a: Arac, yakit?: YakitAraci | null) =>
  sor<SarjRotasi>('/istasyona-rota', { baslangic: cift(baslangic), bitis: cift(bitis), bataryaYuzde: yuzde, arac: aracBilgisi(a), yakit: yakit ?? undefined });

// konum ve rota verilirse sunucu gerçek sapmayı da hesaplar.
export const yerAyrintisi = (placeId: string, konum?: Konum, rota?: RotaCizgisi) =>
  sor<YerBilgisi>('/yer', { placeId, konum: konum && cift(konum), cizgi: rota?.cizgi });

export async function rotayiOnizle(
  yolculuk: Pick<Tercihler, 'nereden' | 'nereye' | 'neredenYer' | 'nereyeYer' | 'cikisYuzde' | 'guc' | 'sarjHedefYuzde'>,
  a: Arac,
  cikis: string | undefined,
  yakit?: YakitAraci | null,
): Promise<RotaOnizlemesi | null> {
  if (!API_URL) return yakit ? ornekOnizleme(yakit) : ORNEK_ONIZLEME;
  return sor<RotaOnizlemesi>('/rota-onizleme', { ...yolculuk, cikis, ...(yakit ? { yakit } : { arac: aracBilgisi(a) }) });
}

export async function planiCikar(t: Tercihler, a: Arac, yakit?: YakitAraci | null): Promise<Plan> {
  const cikis = cikisAni(t);
  if (!API_URL && yakit) {
    if (t.cikisYuzde <= 20) {
      throw new PlanHatasi(`%${t.cikisYuzde} depo ile rotadaki ilk istasyona güvenli payla ulaşamayabilirsin. Çıkmadan önce yakıt al ya da rotayı değiştir.`, 'yakit-yetmiyor', [{ ad: '[İSTASYON ADI]', km: 3 }]);
    }
    return ornekPlan(t, yakit);
  }
  if (!API_URL) {
    // Örnek modda da düşük şarj ekranı görülebilsin.
    if (t.cikisYuzde <= 20) {
      throw new PlanHatasi(`%${t.cikisYuzde} ile çıkarsan rotadaki ilk hızlı şarj istasyonuna güvenli payla ulaşamazsın. Çıkmadan önce şarj et ya da rotayı değiştir.`, 'sarj-yetmiyor', [
        { ad: '[İSTASYON ADI]', km: 3, kw: 150 },
      ]);
    }
    return ornekPlan(t);
  }
  const yanit = await gonder('/plan', { ...t, neredenKonum: t.neredenKonum && cift(t.neredenKonum), cikis, ...(yakit ? { yakit } : { arac: aracBilgisi(a) }) }).catch(() => {
    throw new PlanHatasi('Bağlantı kurulamadı.', 'sunucu');
  });
  if (!yanit.ok) {
    // Sunucu nedeni Türkçe yazar ("detail"); yoksa durum kodunu göster.
    const d = (await yanit.json().catch(() => null))?.detail;
    if (d?.kod === 'sarj-yetmiyor' || d?.kod === 'yakit-yetmiyor') throw new PlanHatasi(d.mesaj, d.kod, d.yakinIstasyonlar);
    if (d?.kod === 'guc-yetmiyor') throw new PlanHatasi(d.mesaj, 'guc-yetmiyor', [], d.oneri);
    throw new PlanHatasi(typeof d === 'string' ? d : `Plan çıkarılamadı (${yanit.status}).`, yanit.status >= 500 ? 'sunucu' : 'diger');
  }
  return (await yanit.json()) as Plan;
}
