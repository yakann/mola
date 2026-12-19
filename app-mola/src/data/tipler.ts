// Sunucu (server/main.py) ile uygulama arasındaki veri biçimi.

import type { YakitFiyati, YakitTipi } from '../lib/yakit';

export type LpgDurumu = 'epdk' | 'osm' | 'google' | 'dogrulanmadi';
export type DurakTuru = 'sarj' | 'yakit' | 'gezi' | 'dinlenme';

export type Konum = { lat: number; lon: number };
export type RotaCizgisi = { cizgi: string; surusDk: number }; // surusDk: molasız
export type Yer = { placeId: string; oturum: string }; // adres önerisinden seçilen yer
export type AdresOnerisi = { placeId: string; metin: string };

export type Durak = {
  id: string;
  tur: DurakTuru;
  ad: string;
  yolKm: number; // çıkıştan itibaren yol üzerindeki km
  konum?: Konum; // örnek veride yok
  varisSaati: string; // tahmini, "10:40"
  sarj?: {
    dakika: number;
    baslangicYuzde: number;
    bitisYuzde: number;
    kw: number;
    fiyatTlKwh: number | null; // fiyat henüz bilinmiyorsa null
    fiyatTarihi?: string; // fiyatın son doğrulandığı gün, "2026-12-10"
  };
  sapmaDk?: number; // şarj durağında: rotadan uğrayıp dönmenin fazladan süresi
  sapmaTahmini?: boolean; // true: gerçek yol sorulamadı, kuş uçuşu tahmin
  yemek?: string; // "Yöresel yemek, şarjla aynı sürede" gibi
  gezi?: { sapmaDk: number; geziDk: number };
  yakit?: {
    dakika: number;
    baslangicYuzde: number; // depo
    bitisYuzde: number;
    litre: number;
    tutarTl: number | null;
    fiyatTlL: number | null;
    fiyatKaynagi?: 'marka' | 'il';
    il?: string | null;
    marka?: string | null;
    lpg?: LpgDurumu; // yalnızca LPG araçta
  };
  // yer: null -> yakında tesis de istasyon da bulunamadı; alan yoksa örnek veri.
  dinlenme?: { dakika: number; yer?: 'tesis' | 'istasyon' | null; tuvalet?: boolean };
  yedek?: Yedek; // şarj ve yakıt durağında, yetişilebilen bir istasyon varsa
  onIsitmaSaati?: string; // soğukta, ön ısıtması olan araçta
  onIsitmaZamani?: string; // aynı an, ISO
};

export type Yedek = {
  ad: string;
  farkKm: number; // seçilen istasyona göre yolda: artı ileride, eksi geride
  kw?: number; // yakıt istasyonunda yok
  sapmaTahmini?: boolean; // gerçek yol sorulamadı: karşı şeritte olabilir
  benzinle?: boolean; // LPG araç: oraya ancak benzine geçerek yetişilebilir
};

// Rota boyunca kaç istasyonun fiyatı biliniyor. Örnek veride yok.
export type FiyatBilgisi = { tabloBos: boolean; toplam: number; bilinen: number };

export type Plan = {
  fiyatBilgisi?: FiyatBilgisi;
  // "yok": anahtar ya da kota yok. Seçenek kapalıysa ve örnek veride alan gelmez.
  gezi?: 'var' | 'bulunamadi' | 'yok';
  nereden: string;
  nereye: string;
  toplamKm: number | null;
  toplamDk: number | null; // molalar dahil
  surusDk?: number; // molasız, trafik payı dahil; örnek veride yok
  cikisSaati: string; // "08:00"
  cikis?: string; // çıkış anı, ISO; eski kayıtlı planda yok
  // sicaklikC null: bilinmiyor (örnek veri ya da hava servisi yok).
  hava?: { sicaklikC: number | null; soguk: boolean; menzilKm: number | null; molaOneAlindi: boolean };
  cikisYuzde: number; // yola çıkarken batarya
  varisSaati: string; // tahmini
  sarjTutariTl: number | null;
  varisYuzde: number | null;
  duraklar: Durak[];
  yakitTipi?: Exclude<YakitTipi, 'elektrik'>; // doluysa yakıtlı araç planı; yüzdeler depo
  uyari?: string | null; // ör. LPG yetmeyebilir, benzine geç
  yakitTutariTl?: number | null; // moladaki dolumların toplamı
  rota?: RotaCizgisi; // örnek veride ve cihaza kaydedilen planda yok
  ornekVeri: boolean; // true: gerçek hesap değil, ekranı doldurmak için örnek
};

export type YakinIstasyon = { ad: string; km: number; kw?: number }; // km: çıkıştan kuş uçuşu

export type RotaOnizlemesi = {
  toplamKm: number;
  surusDk: number; // molasız
  sarjSayisi: number; // kaba tahmin
  yakitSayisi?: number; // yakıtlı araçta
  fiyatBilgisi?: FiyatBilgisi;
  geziOnerisi?: boolean; // false: görülecek yer araması şu an yapılamıyor
  varisSaati?: string; // tahmini
  rota?: RotaCizgisi;
};

export type TuvaletTuru = 'akaryakit' | 'otoyol-tesisi' | 'cami' | 'avm';

export type TuvaletYeri = {
  id: string;
  ad: string;
  tur: TuvaletTuru;
  dakika: number; // şu andan itibaren; eksi: geride kaldı
  sapma: string;
  temizlik?: TemizlikBildirimi; // yoksa henüz bildirim yok
  sarjEkDk?: number; // örnek veride: bu molada eklenebilecek şarj süresi
  sarjKw?: number; // yürüme mesafesinde hızlı şarj var
  konum?: Konum;
};

export type Temizlik = 'temiz' | 'idare' | 'kotu';
export type TemizlikBildirimi = { durum: Temizlik; zaman: number }; // zaman: ms

export type YolUyarisi = {
  id: string;
  tur: 'calisma' | 'kaza' | 'kapali';
  yer: string;
  ileriKm: number; // şu andan itibaren; eksi: geride kaldı
  gecikmeDk: number | null; // bilinmiyorsa null
};

// kaynak "ornek": anahtar yok, günlük sınır doldu ya da Google cevap vermedi.
export type YolUstuYaniti<T> = { kaynak: 'google' | 'ornek'; yerler: T[] };

export type YerBilgisi = { puan: number | null; yorumSayisi: number | null; acik: boolean | null; saatler: string | null; sapmaDk?: number | null };

export type SarjIstasyonu = {
  id: string;
  ad: string;
  km: number; // yaklaşık yol uzaklığı
  kw: number;
  konum?: Konum; // örnek veride yok
  varisYuzde: number;
  yeter: boolean; // güvenli payla yetişiliyor
  fiyatTlKwh: number | null;
  fiyatTarihi?: string;
};

export type SarjAramasi = { konum?: Konum; istasyonlar: SarjIstasyonu[] };
export type YakitIstasyonu = YakitFiyati & { lpg?: LpgDurumu; id: string; ad: string; km: number; konum?: Konum; varisYuzde: number; yeter: boolean };
export type YakitAramasi = { konum?: Konum; istasyonlar: YakitIstasyonu[] };
export type SarjRotasi = RotaCizgisi & { km: number; varisYuzde: number; yeter: boolean };

export type YemekOnerisi = {
  id: string;
  konum?: Konum;
  ad: string;
  tur: string;
  ileriKm: number;
  sapma: string;
  sarj?: { kw: number; fiyatTlKwh: number | null; fiyatTarihi?: string };
  yakit?: YakitFiyati & { lpg?: LpgDurumu }; // yanında akaryakıt istasyonu
  ikinciMolayiAtlatir?: boolean;
};
