// Sunucu (server/main.py) ile uygulama arasındaki veri biçimi.

export type DurakTuru = 'sarj' | 'gezi';

export type Durak = {
  id: string;
  tur: DurakTuru;
  ad: string;
  yolKm: number; // çıkıştan itibaren yol üzerindeki km
  varisSaati: string; // tahmini, "10:40"
  sarj?: {
    dakika: number;
    baslangicYuzde: number;
    bitisYuzde: number;
    kw: number;
    fiyatTlKwh: number | null; // fiyat henüz bilinmiyorsa null
  };
  yemek?: string; // "Yöresel yemek, şarjla aynı sürede" gibi
  gezi?: { sapmaDk: number; geziDk: number };
  yedek?: Yedek; // yalnızca şarj durağında ve bataryanın yettiği bir istasyon varsa
};

export type Yedek = {
  ad: string;
  farkKm: number; // seçilen istasyona göre yolda: artı ileride, eksi geride
  kw: number;
};

export type Plan = {
  nereden: string;
  nereye: string;
  toplamKm: number | null;
  toplamDk: number | null; // molalar dahil
  cikisSaati: string; // "08:00"
  cikisYuzde: number; // yola çıkarken batarya
  varisSaati: string; // tahmini
  sarjTutariTl: number | null;
  varisYuzde: number | null;
  duraklar: Durak[];
  ornekVeri: boolean; // true: gerçek hesap değil, ekranı doldurmak için örnek
};

export type YakinIstasyon = { ad: string; km: number; kw: number }; // km: çıkıştan kuş uçuşu

export type RotaOnizlemesi = {
  toplamKm: number;
  surusDk: number; // molasız
  sarjSayisi: number; // kaba tahmin
};

export type TuvaletTuru = 'akaryakit' | 'otoyol-tesisi' | 'cami' | 'avm';

export type TuvaletYeri = {
  id: string;
  ad: string;
  tur: TuvaletTuru;
  dakika: number; // şu andan itibaren; eksi: geride kaldı
  sapma: string;
  temizlik?: TemizlikBildirimi; // yoksa henüz bildirim yok
  sarjEkDk?: number; // burada şarj da var: bu molada eklenebilecek süre
};

export type Temizlik = 'temiz' | 'idare' | 'kotu';
export type TemizlikBildirimi = { durum: Temizlik; zaman: number }; // zaman: ms

export type YolUyarisi = {
  id: string;
  tur: 'calisma' | 'kaza';
  yer: string;
  ileriKm: number; // şu andan itibaren; eksi: geride kaldı
  gecikmeDk: number | null; // bilinmiyorsa null
};

export type YemekOnerisi = {
  id: string;
  ad: string;
  tur: string;
  ileriKm: number;
  sapma: string;
  sarj?: { kw: number; fiyatTlKwh: number | null };
  ikinciMolayiAtlatir?: boolean;
};
