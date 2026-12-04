// ÖRNEK VERİ: sunucu bağlanana kadar ekranları doldurmak için.
// Tesis adları ve fiyatlar bilinçli olarak yer tutucu bırakıldı.
import type { Plan, YemekOnerisi } from './tipler';
import type { Tercihler } from '../state/plan';

export function ornekPlan(t: Tercihler): Plan {
  const duraklar: Plan['duraklar'] = [
    {
      id: 'd1',
      tur: 'sarj',
      ad: '[TESİS ADI]',
      yolKm: 230,
      sarj: { dakika: 25, baslangicYuzde: 22, bitisYuzde: 70, kw: 150, fiyatTlKwh: null },
      yemek: t.yemek ? 'Yöresel yemek, şarjla aynı sürede' : undefined,
    },
  ];
  if (t.gorulecekYerler) {
    duraklar.push({ id: 'g1', tur: 'gezi', ad: '[GÖRÜLECEK YER]', yolKm: 330, gezi: { sapmaDk: 8, geziDk: 40 } });
  }
  duraklar.push({
    id: 'd2',
    tur: 'sarj',
    ad: '[TESİS ADI]',
    yolKm: 430,
    sarj: { dakika: 20, baslangicYuzde: 25, bitisYuzde: 62, kw: 120, fiyatTlKwh: null },
  });
  return {
    nereden: t.nereden,
    nereye: t.nereye,
    toplamKm: null,
    toplamDk: null,
    sarjTutariTl: null,
    varisYuzde: 24,
    duraklar,
    ornekVeri: true,
  };
}

export function ornekYemekOnerileri(sarjDa: boolean): YemekOnerisi[] {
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
