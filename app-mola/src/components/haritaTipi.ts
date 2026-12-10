// Web (Harita.web.tsx) ve telefon (Harita.tsx) haritasının ortak arayüzü.
import type { Durak, Konum, YemekOnerisi } from '../data/tipler';
import { renk } from '../theme';

export type HaritaProps = {
  duraklar: Durak[] | null; // null: henüz plan yok
  nereden: string;
  nereye: string;
  rota?: string; // sunucudan gelen rota çizgisi
  araMola?: YemekOnerisi | null; // yolda seçilen yemek yeri
  hedefRengi?: string; // varış işaretinin rengi (şarj istasyonuna giderken yeşil)
  yukseklik?: number; // en az yükseklik; verilmezse tam sayfa haritası
};

export type Isaret = { id: string; konum: Konum; renk: string; etiket: string };

// Molalar tabela renginde: yeşil şarj, mavi yemek, kahverengi görülecek yer.
export function isaretler({ duraklar, araMola }: HaritaProps): Isaret[] {
  let mola = 0;
  const liste: Isaret[] = (duraklar ?? []).flatMap((d) => {
    if (d.tur === 'sarj') mola++;
    if (!d.konum) return [];
    const etiket = d.tur === 'gezi' ? 'Görülecek yer' : `Mola ${mola}${d.yemek ? ' · yemek' : ''}`;
    return [{ id: d.id, konum: d.konum, renk: renk[d.tur], etiket }];
  });
  if (araMola?.konum) liste.push({ id: araMola.id, konum: araMola.konum, renk: renk.yemek, etiket: 'Yemek' });
  return liste;
}
