// ÖRNEK VERİ: sunucu bağlanana kadar ekranları doldurmak için.
// Tesis adları ve fiyatlar bilinçli olarak yer tutucu bırakıldı.
import type { Plan, RotaOnizlemesi, SarjIstasyonu, TuvaletYeri, YemekOnerisi, YolUyarisi } from './tipler';
import type { Tercihler } from '../state/plan';
import { saatEkle } from '../lib/sure';
import { cikisCoz } from '../lib/cikis';
import type { YakitAraci } from '../lib/yakit';
import type { YakitIstasyonu } from './tipler';

export function ornekPlan(t: Tercihler, yakit?: YakitAraci): Plan {
  if (yakit) return ornekYakitPlani(t, yakit);
  const duraklar: Plan['duraklar'] = [
    {
      id: 'd1',
      tur: 'sarj',
      ad: '[TESİS ADI]',
      yolKm: 230,
      varisSaati: '10:40',
      sarj: { dakika: 25, baslangicYuzde: 22, bitisYuzde: t.sarjHedefYuzde, kw: 150, fiyatTlKwh: null },
      yemek: t.yemek && t.yemekYeri === 'sarjla-ayni' ? 'Yöresel yemek, şarjla aynı sürede' : undefined,
      yedek: { ad: '[TESİS ADI]', farkKm: 9, kw: 120 },
    },
  ];
  if (t.gorulecekYerler) {
    duraklar.push({ id: 'g1', tur: 'gezi', ad: '[GÖRÜLECEK YER]', yolKm: 330, varisSaati: '12:10', gezi: { sapmaDk: 8, geziDk: 40 } });
  }
  duraklar.push({
    id: 'd2',
    tur: 'sarj',
    ad: '[TESİS ADI]',
    yolKm: 430,
    varisSaati: t.gorulecekYerler ? '14:05' : '13:15',
    sarj: { dakika: 20, baslangicYuzde: 25, bitisYuzde: t.sarjHedefYuzde, kw: 120, fiyatTlKwh: null },
    yedek: { ad: '[TESİS ADI]', farkKm: -14, kw: 150 },
  });
  // Örnek saatler 08:00 çıkışa göre yazıldı; seçilen saate kaydırılır.
  const secim = cikisCoz({ gun: t.cikisGunu, saat: t.cikisSaati, tarih: t.cikisTarihi });
  const cikis = ('iso' in secim && secim.iso) || new Date().toISOString();
  const saat = new Date(new Date(cikis).getTime() + 3 * 3600_000).toISOString().slice(11, 16);
  const kayma = Number(saat.slice(0, 2)) * 60 + Number(saat.slice(3)) - 8 * 60;
  for (const d of duraklar) d.varisSaati = saatEkle(d.varisSaati, kayma);
  duraklar[0].onIsitmaSaati = saatEkle(duraklar[0].varisSaati, -20);
  return {
    nereden: t.nereden,
    nereye: t.nereye,
    cikis,
    hava: { sicaklikC: null, soguk: true, menzilKm: null, molaOneAlindi: true },
    toplamKm: 664,
    toplamDk: t.gorulecekYerler ? 545 : 495,
    cikisSaati: saat,
    cikisYuzde: t.cikisYuzde,
    varisSaati: saatEkle(t.gorulecekYerler ? '17:05' : '16:15', kayma),
    sarjTutariTl: null,
    varisYuzde: 24,
    duraklar,
    ornekVeri: true,
  };
}

export const ORNEK_SARJ_ISTASYONLARI: SarjIstasyonu[] = [
  { id: 's1', ad: '[İSTASYON ADI]', km: 4, kw: 180, varisYuzde: 16, yeter: true, fiyatTlKwh: null },
  { id: 's2', ad: '[İSTASYON ADI]', km: 11, kw: 120, varisYuzde: 13, yeter: true, fiyatTlKwh: null },
];

export const ORNEK_ONIZLEME: RotaOnizlemesi = { toplamKm: 664, surusDk: 460, sarjSayisi: 2, varisSaati: '17:05' };

export function ornekYemekOnerileri(sarjDa: boolean, yakitli = false): YemekOnerisi[] {
  if (sarjDa && yakitli) {
    return ornekYemekOnerileri(true).map(({ sarj, ikinciMolayiAtlatir, ...o }) => ({ ...o, yakit: { fiyatTlL: null } }));
  }
  if (sarjDa) {
    return [
      { id: 'y1', ad: '[TESİS ADI]', tur: 'Yöresel ev yemekleri', ileriKm: 18, sapma: '+3 dk', sarj: { kw: 150, fiyatTlKwh: null }, ikinciMolayiAtlatir: true },
      { id: 'y2', ad: '[RESTORAN ADI]', tur: 'Izgara, bahçeli', ileriKm: 31, sapma: '+6 dk', sarj: { kw: 120, fiyatTlKwh: null } },
      { id: 'y3', ad: '[TESİS ADI]', tur: 'Otoyol tesisi', ileriKm: 44, sapma: 'rota üstünde', sarj: { kw: 180, fiyatTlKwh: null } },
    ];
  }
  return [
    { id: 'y4', ad: '[RESTORAN ADI]', tur: 'Köy kahvaltısı', ileriKm: 12, sapma: '+4 dk' },
    { id: 'y1', ad: '[TESİS ADI]', tur: 'Yöresel ev yemekleri', ileriKm: 18, sapma: '+3 dk' },
    { id: 'y5', ad: '[RESTORAN ADI]', tur: 'Pide, lahmacun', ileriKm: 27, sapma: '+5 dk' },
  ];
}

export function ornekYolUyarilari(): YolUyarisi[] {
  return [{ id: 'u1', tur: 'calisma', yer: '[YOL KESİMİ]', ileriKm: 22, gecikmeDk: null }];
}

export function ornekTuvaletler(): TuvaletYeri[] {
  return [
    { id: 't1', ad: '[İSTASYON ADI]', tur: 'akaryakit', dakika: 6, sapma: 'rota üstünde', temizlik: { durum: 'temiz', zaman: Date.now() - 2 * 3600_000 } },
    { id: 't2', ad: '[CAMİ ADI]', tur: 'cami', dakika: 11, sapma: '+4 dk sapma', temizlik: { durum: 'idare', zaman: Date.now() - 26 * 3600_000 } },
    { id: 't3', ad: '[TESİS ADI]', tur: 'otoyol-tesisi', dakika: 19, sapma: 'rota üstünde', sarjEkDk: 10 },
    { id: 't4', ad: '[AVM ADI]', tur: 'avm', dakika: 34, sapma: '+7 dk sapma' },
  ];
}

// Yakıtlı araç örneği: litre depodan hesaplanır, fiyat ve tesis adı yer tutucu.
function ornekYakitPlani(t: Tercihler, yakit: YakitAraci): Plan {
  const taban = ornekPlan({ ...t, gorulecekYerler: false });
  const kayma = Number(taban.cikisSaati.slice(0, 2)) * 60 + Number(taban.cikisSaati.slice(3)) - 8 * 60;
  const saat = (s: string) => saatEkle(s, kayma);
  const duraklar: Plan['duraklar'] = [
    { id: 'd1', tur: 'dinlenme', ad: 'Dinlenme tesisi molası', yolKm: 165, varisSaati: saat('10:00'), dinlenme: { dakika: 15 } },
    {
      id: 'b1',
      tur: 'yakit',
      ad: '[İSTASYON ADI]',
      yolKm: 330,
      varisSaati: saat('12:10'),
      yakit: { dakika: 10, baslangicYuzde: 24, bitisYuzde: 100, litre: Math.round(0.76 * yakit.depoL), tutarTl: null, fiyatTlL: null },
      yemek: t.yemek && t.yemekYeri === 'sarjla-ayni' ? 'Yöresel yemek, yakıt molasında' : undefined,
      yedek: { ad: '[İSTASYON ADI]', farkKm: -12 },
    },
    { id: 'd2', tur: 'dinlenme', ad: 'Dinlenme tesisi molası', yolKm: 500, varisSaati: saat('14:25'), dinlenme: { dakika: 15 } },
  ];
  return {
    ...taban,
    hava: undefined,
    yakitTipi: yakit.yakitTipi,
    cikisYuzde: t.cikisYuzde,
    toplamDk: 500,
    varisSaati: saat('16:20'),
    varisYuzde: 58,
    yakitTutariTl: null,
    duraklar,
  };
}

export const ornekOnizleme = (yakit: YakitAraci): RotaOnizlemesi => ({ toplamKm: 664, surusDk: 460, sarjSayisi: 0, yakitSayisi: yakit ? 1 : 0, varisSaati: '16:20' });

export const ORNEK_YAKIT_ISTASYONLARI: YakitIstasyonu[] = [
  { id: 'b1', ad: '[İSTASYON ADI]', km: 3, varisYuzde: 22, yeter: true, fiyatTlL: null },
  { id: 'b2', ad: '[İSTASYON ADI]', km: 9, varisYuzde: 21, yeter: true, fiyatTlL: null },
];
