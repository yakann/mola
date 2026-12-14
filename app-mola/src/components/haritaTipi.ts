// Web (Harita.web.tsx) ve telefon (Harita.tsx) haritasının ortak arayüzü.
import type { Durak, Konum, YemekOnerisi } from '../data/tipler';
import { rozet } from '../theme';

export type HaritaProps = {
  duraklar: Durak[] | null; // null: henüz plan yok
  nereden: string;
  nereye: string;
  rota?: string; // sunucudan gelen rota çizgisi
  araMola?: YemekOnerisi | null; // yolda seçilen yemek yeri
  hedefRengi?: string; // varış işaretinin rengi (şarj istasyonuna giderken yeşil)
  yukseklik?: number; // en az yükseklik; verilmezse tam sayfa haritası
  konum?: Konum | null; // Yolda şeridi: bulunduğun nokta
  serit?: boolean; // Yolda ekranının üstündeki kısa harita
};

export type Isaret = { id: string; konum: Konum; renk: string; etiket: string };

// Yolda ekranında kartın haritaya bindiği yükseklik.
export const SERIT_BINME = 28;

// Yolda şeridindeki sıradaki hedefin rozeti: seçilen yer, yoksa plandaki mola.
export const seritHedefi = ({ duraklar, araMola }: HaritaProps) =>
  araMola ? (araMola.sarj ? ('sarj' as const) : araMola.yakit ? ('yakit' as const) : ('yemek' as const)) : duraklar?.[0]?.tur;

// Molalar tabela renginde: yeşil şarj, turuncu yakıt, mavi yemek ve dinlenme, kahverengi görülecek yer.
export function isaretler({ duraklar, araMola }: HaritaProps): Isaret[] {
  let mola = 0;
  const liste: Isaret[] = (duraklar ?? []).flatMap((d) => {
    if (d.tur === 'sarj' || d.tur === 'yakit') mola++;
    if (!d.konum) return [];
    const etiket = d.tur === 'gezi' ? 'Görülecek yer' : d.tur === 'dinlenme' ? 'Dinlenme' : `Mola ${mola}${d.yemek ? ' · yemek' : ''}`;
    return [{ id: d.id, konum: d.konum, renk: rozet[d.tur], etiket }];
  });
  if (araMola?.konum) liste.push({ id: araMola.id, konum: araMola.konum, renk: rozet.yemek, etiket: 'Yemek' });
  return liste;
}
