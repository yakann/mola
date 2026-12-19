// Yolculuklarım: yapılan yolculukların kaydı. Yalnızca cihazda (mola.yolculuklar); sunucuya gitmez.
// Konum izi saklanmaz: yalnız plandaki yer adları, km, süre ve mola türleri.
import type { DurakTuru, Plan } from '../data/tipler';
import { gecildi } from './konum.ts';
import type { YakitTipi } from './yakit';

export const YOLCULUK_ANAHTARI = 'mola.yolculuklar';
export const VARIS_KM = 1; // hedefe bu kadar kala yolculuk biter
export const EN_COK_KAYIT = 500;
const ZAMAN_DILIMI = 'Europe/Istanbul';

export type Yolculuk = {
  id: string;
  baslangic: string; // ISO anı
  bitis: string;
  nereden: string; // kullanıcının yazdığı ad
  nereye: string;
  yakit: YakitTipi;
  arac: string | null; // elektrikte araç adı
  planKm: number | null;
  molaSayisi: number;
  sureDk: number;
  duraklar: { tur: DurakTuru }[]; // yapılan molalar, sırayla
};

export type AktifYolculuk = Pick<Yolculuk, 'baslangic' | 'nereden' | 'nereye' | 'yakit' | 'arac' | 'planKm'>;

export function baslat(plan: Plan, arac: string | null, an: Date): AktifYolculuk {
  return { baslangic: an.toISOString(), nereden: plan.nereden, nereye: plan.nereye, yakit: plan.yakitTipi ?? 'elektrik', arac: plan.yakitTipi ? null : arac, planKm: plan.toplamKm };
}

/** Hedefe VARIS_KM kala mı? Konum ya da toplam km yoksa hayır. */
export const variyor = (plan: Plan, konumKm: number | null) => konumKm != null && plan.toplamKm != null && plan.toplamKm - konumKm <= VARIS_KM;

/**
 * Biten yolculuk. Mola sayılır: atlananlar hariç, konum biliniyorsa geçilmiş olanlar.
 * Konum yoksa (düğmeyle bitirme) plandaki bütün duraklar yapıldı sayılır: VARSAYIM.
 */
export function bitir(aktif: AktifYolculuk, plan: Plan, konumKm: number | null, atlanan: string[], an: Date): Yolculuk {
  const yapilan = [...plan.duraklar]
    .sort((a, b) => a.yolKm - b.yolKm)
    .filter((d) => !atlanan.includes(d.id) && (konumKm == null || variyor(plan, konumKm) || gecildi(d.yolKm, konumKm)));
  return {
    id: String(an.getTime()),
    baslangic: aktif.baslangic,
    bitis: an.toISOString(),
    nereden: aktif.nereden,
    nereye: aktif.nereye,
    yakit: aktif.yakit,
    arac: aktif.arac,
    planKm: aktif.planKm,
    molaSayisi: yapilan.length,
    sureDk: Math.max(1, Math.round((an.getTime() - new Date(aktif.baslangic).getTime()) / 60_000)),
    duraklar: yapilan.map((d) => ({ tur: d.tur })),
  };
}

const sirali = (liste: Yolculuk[]) => [...liste].sort((a, b) => b.baslangic.localeCompare(a.baslangic)).slice(0, EN_COK_KAYIT);
export const ekle = (liste: Yolculuk[], y: Yolculuk) => sirali([...liste.filter((k) => k.id !== y.id), y]);
export const sil = (liste: Yolculuk[], id: string) => liste.filter((k) => k.id !== id);
/** Açılışta diskten okunanla o arada eklenenler. */
export const birlestir = (eldeki: Yolculuk[], diskten: Yolculuk[]) => sirali([...eldeki, ...diskten.filter((d) => !eldeki.some((e) => e.id === d.id))]);

export function toplamlar(liste: Yolculuk[]) {
  return { sayi: liste.length, km: Math.round(liste.reduce((t, y) => t + (y.planKm ?? 0), 0)), mola: liste.reduce((t, y) => t + y.molaSayisi, 0) };
}

const SAYI = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
// Bozuk ya da eski biçimli kayıt uygulamayı düşürmez; geçersiz satırlar atılır.
export function kayittanYolculuklar(metin: string | null): Yolculuk[] {
  try {
    const k = JSON.parse(metin ?? 'null');
    if (!Array.isArray(k)) return [];
    return sirali(
      k.filter(
        (y) =>
          y && typeof y.id === 'string' && typeof y.baslangic === 'string' && typeof y.bitis === 'string' && typeof y.nereden === 'string' && typeof y.nereye === 'string' &&
          typeof y.yakit === 'string' && SAYI(y.molaSayisi) && SAYI(y.sureDk) && Array.isArray(y.duraklar) && (y.planKm === null || SAYI(y.planKm)),
      ),
    );
  } catch {
    return [];
  }
}

const saatBicimi = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: ZAMAN_DILIMI });
const tarihBicimi = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: ZAMAN_DILIMI });
export const saatMetni = (iso: string) => saatBicimi.format(new Date(iso));
export const tarihMetni = (iso: string) => tarihBicimi.format(new Date(iso));
