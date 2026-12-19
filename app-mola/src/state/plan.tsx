import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Konum, Plan, Yer, YemekOnerisi } from '../data/tipler';
import { YOL_BOS, bataryaTahmini, yolGuncelle, type ElleYuzde, type YolDurumu } from '../lib/konum';
import { ORNEK_ARAC, kayittanArac, type Arac } from '../lib/arac';
import { kayittanPlan, saklanacakPlan, type KayitliPlan } from '../lib/kayit';
import type { CikisGunu } from '../lib/cikis';
import { kayittanYakit, yakitAraci, type YakitAraci, type YakitKaydi } from '../lib/yakit';
import * as yolculuk from '../lib/yolculuk';

const ARAC_ANAHTARI = 'mola.arac';
const YAKIT_ANAHTARI = 'mola.yakit';
const PLAN_ANAHTARI = 'mola.plan'; // son plan yalnızca cihazda: sunucuya ulaşılamazsa gösterilir

export type YemekYeri = 'sarjla-ayni' | 'iyi-bir-yer';

export type SarjGucu = 'ac' | 'dc' | '120' | '180';
export const GUC_ETIKETI: Record<SarjGucu, string> = { ac: 'AC', dc: 'DC', '120': '120 kW+', '180': '180 kW+' };

export type Tercihler = {
  nereden: string;
  nereye: string;
  neredenYer?: Yer; // adres önerisinden seçildiyse
  neredenKonum?: Konum; // yalnızca yolda yeniden planlarken; saklanmaz
  nereyeYer?: Yer;
  yemek: boolean;
  yemekYeri: YemekYeri;
  dinlenme: boolean;
  enUcuzSarj: boolean;
  gorulecekYerler: boolean;
  cikisYuzde: number; // çıkış anındaki batarya
  depoYuzde: number; // yakıtlı araçta çıkıştaki depo
  guc: SarjGucu; // hangi istasyonlarda şarj edilsin
  sarjHedefYuzde: number; // molada kaça kadar şarj edilecek
  cikisGunu: CikisGunu;
  cikisSaati: string; // "08:00"; "şimdi" seçiliyse kullanılmaz
  cikisTarihi: string; // yalnızca "başka gün": "14.12.2026"
};

const varsayilan: Tercihler = {
  nereden: 'İstanbul, Kadıköy',
  nereye: 'Antalya, Kaleiçi',
  yemek: true,
  yemekYeri: 'sarjla-ayni',
  dinlenme: false,
  enUcuzSarj: true,
  gorulecekYerler: true,
  cikisYuzde: 85,
  depoYuzde: 50,
  guc: 'dc',
  sarjHedefYuzde: 80,
  cikisGunu: 'yarin',
  cikisSaati: '08:00',
  cikisTarihi: '',
};

export type AraMola = YemekOnerisi & { yolKm: number }; // yolKm: çıkıştan itibaren

type Durum = {
  tercihler: Tercihler;
  guncelle: (degisiklik: Partial<Tercihler>) => void;
  arac: Arac;
  setArac: (a: Arac) => void; // seçimi cihazda saklar, eski planı siler
  yakitKaydi: YakitKaydi; // yakıt tipi ve elle girilen depo / tüketim
  yakit: YakitAraci | null; // elektrikte ya da değerler eksikken null
  setYakit: (k: YakitKaydi) => void; // saklar, eski planı siler
  plan: Plan | null;
  setPlan: (p: Plan | null) => void;
  kayitli: KayitliPlan | null; // en son çıkarılan plan
  kayitliPlaniAc: () => void;
  araMola: AraMola | null; // yolda "Acıktım" ile seçilen yer
  setAraMola: (y: AraMola | null) => void;
  yol: YolDurumu; // canlı konum; yalnızca bellekte
  konumGeldi: (nokta: Konum, cizgi: Konum[]) => void;
  setElleYuzde: (yuzde: number | null) => void; // yolda elle girilen batarya
  elleGirildi: boolean;
  batarya: number; // tahmini, yüzde
  menzilKm: number; // plandaki tüketimle %100 batarya
  yolculuklar: yolculuk.Yolculuk[]; // biten yolculuklar, en yeni üstte; yalnızca cihazda
  yolculukSuruyor: boolean;
  yolculukBaslat: () => void; // "Yola çık"
  yolculukBitir: (atlananIdler?: string[]) => void; // varışta ya da "Yolculuğu bitir"
  yolculukSil: (id: string | null) => void; // null: hepsi
};

const PlanContext = createContext<Durum | null>(null);

export function PlanProvider({ children }: { children: ReactNode }) {
  const [tercihler, setTercihler] = useState<Tercihler>(varsayilan);
  const [plan, planiYaz] = useState<Plan | null>(null);
  const [araMola, setAraMola] = useState<AraMola | null>(null);
  const [yol, setYol] = useState<YolDurumu>(YOL_BOS);
  const [elle, setElle] = useState<ElleYuzde | null>(null);
  const yoluSifirla = () => {
    setYol(YOL_BOS);
    setElle(null);
  };
  const konumGeldi = useCallback((nokta: Konum, cizgi: Konum[]) => setYol((y) => yolGuncelle(y, nokta, cizgi, Date.now())), []);
  // Konumdan önce girilen yüzde, ilk konumun km'sine bağlanır.
  useEffect(() => {
    if (yol.km != null) setElle((e) => (e && e.km == null ? { ...e, km: yol.km } : e));
  }, [yol.km]);
  const setElleYuzde = (yuzde: number | null) => setElle(yuzde == null ? null : { yuzde, km: yol.km });
  // Yolculuk kaydı: aktif yolculuk yalnızca bellekte (uygulama kapanırsa kaydedilmez).
  const [yolculuklar, yolculuklariYaz] = useState<yolculuk.Yolculuk[]>([]);
  const yolculuklarRef = useRef<yolculuk.Yolculuk[]>([]);
  const [aktif, aktifYaz] = useState<yolculuk.AktifYolculuk | null>(null);
  const aktifRef = useRef(aktif); // arka arkaya iki bitirme çağrısı iki kayıt üretmesin
  const setAktif = (a: yolculuk.AktifYolculuk | null) => {
    aktifRef.current = a;
    aktifYaz(a);
  };
  const yolculuklariAyarla = (l: yolculuk.Yolculuk[]) => {
    yolculuklarRef.current = l;
    yolculuklariYaz(l);
    AsyncStorage.setItem(yolculuk.YOLCULUK_ANAHTARI, JSON.stringify(l)).catch(() => {});
  };
  useEffect(() => {
    AsyncStorage.getItem(yolculuk.YOLCULUK_ANAHTARI)
      .then((m) => {
        yolculuklarRef.current = yolculuk.birlestir(yolculuklarRef.current, yolculuk.kayittanYolculuklar(m));
        yolculuklariYaz(yolculuklarRef.current);
      })
      .catch(() => {});
  }, []);
  const yolculukBaslat = () => plan && setAktif(yolculuk.baslat(plan, arac.ad, new Date()));
  const yolculukBitir = (atlanan: string[] = []) => {
    if (!aktifRef.current || !plan) return;
    yolculuklariAyarla(yolculuk.ekle(yolculuklarRef.current, yolculuk.bitir(aktifRef.current, plan, yol.km, atlanan, new Date())));
    setAktif(null);
  };
  const yolculukSil = (id: string | null) => yolculuklariAyarla(id == null ? [] : yolculuk.sil(yolculuklarRef.current, id));
  const [kayitli, setKayitli] = useState<KayitliPlan | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(PLAN_ANAHTARI)
      .then((m) => setKayitli((k) => k ?? kayittanPlan(m)))
      .catch(() => {});
  }, []);
  const setPlan = (p: Plan | null) => {
    planiYaz(p);
    setAraMola(null); // yeni plan, eski ara molayı geçersiz kılar
    yoluSifirla();
    if (p) {
      const k = { plan: saklanacakPlan(p), tercihler, yakit: yakitKaydi };
      setKayitli(k);
      AsyncStorage.setItem(PLAN_ANAHTARI, JSON.stringify(k)).catch(() => {});
    }
  };
  const kayitliPlaniAc = () => {
    if (!kayitli) return;
    setTercihler((t) => ({ ...t, ...kayitli.tercihler }));
    yakitYaz(kayitli.yakit ?? { ...yakitKaydi, tip: 'elektrik' }); // plan hangi yakıta göre çıktıysa
    planiYaz(kayitli.plan);
    setAraMola(null);
    yoluSifirla();
  };
  const [arac, aracYaz] = useState<Arac>(ORNEK_ARAC);
  const secildi = useRef(false);
  useEffect(() => {
    AsyncStorage.getItem(ARAC_ANAHTARI)
      .then((m) => {
        if (!secildi.current) aracYaz(kayittanArac(m));
      })
      .catch(() => {}); // saklama kapalıysa örnek araçla devam
  }, []);
  const setArac = (a: Arac) => {
    secildi.current = true;
    aracYaz(a);
    setPlan(null); // eski plan başka araca göreydi
    setAktif(null);
    AsyncStorage.setItem(ARAC_ANAHTARI, JSON.stringify(a)).catch(() => {});
  };
  const [yakitKaydi, yakitYaz] = useState<YakitKaydi>({ tip: 'elektrik' });
  const yakitSecildi = useRef(false);
  useEffect(() => {
    AsyncStorage.getItem(YAKIT_ANAHTARI)
      .then((m) => {
        if (!yakitSecildi.current) yakitYaz(kayittanYakit(m));
      })
      .catch(() => {});
  }, []);
  const setYakit = (k: YakitKaydi) => {
    yakitSecildi.current = true;
    yakitYaz(k);
    setPlan(null); // eski plan başka yakıta göreydi
    setAktif(null);
    AsyncStorage.setItem(YAKIT_ANAHTARI, JSON.stringify(k)).catch(() => {});
  };
  const yakit = useMemo(() => yakitAraci(yakitKaydi), [yakitKaydi]); // önizleme kartı buna bağlı: her çizimde yenilenmesin
  const guncelle = (d: Partial<Tercihler>) => setTercihler((t) => ({ ...t, ...d }));
  const yakitli = plan ? !!plan.yakitTipi : yakitKaydi.tip !== 'elektrik';
  // %100 depo ya da bataryayla gidilen yol.
  const menzilKm = yakitli && yakit ? (yakit.depoL / yakit.tuketimL100) * 100 : (plan?.hava?.menzilKm ?? (arac.bataryaKwh / arac.tuketimKwh100) * 100);
  const batarya = plan ? bataryaTahmini(plan, elle, yol.km, menzilKm) : yakitli ? tercihler.depoYuzde : tercihler.cikisYuzde;
  return (
    <PlanContext.Provider
      value={{ tercihler, guncelle, arac, setArac, yakitKaydi, yakit, setYakit, plan, setPlan, kayitli, kayitliPlaniAc, araMola, setAraMola, yol, konumGeldi, setElleYuzde, elleGirildi: !!elle, batarya, menzilKm, yolculuklar, yolculukSuruyor: !!aktif, yolculukBaslat, yolculukBitir, yolculukSil }}
    >
      {children}
    </PlanContext.Provider>
  );
}

export function usePlan() {
  const d = useContext(PlanContext);
  if (!d) throw new Error('usePlan, PlanProvider içinde kullanılmalı');
  return d;
}

// Özet ekranındaki "Yemek şarjla aynı yerde, en ucuz şarj" satırı.
export function tercihOzeti(t: Tercihler, yakitli = false): string {
  const parcalar: string[] = [];
  const [dolum, enUcuz] = yakitli ? ['yakıtla', 'en ucuz yakıt'] : ['şarjla', 'en ucuz şarj'];
  if (!yakitli && t.guc && t.guc !== 'dc') parcalar.push(`${GUC_ETIKETI[t.guc]} şarj`);
  if (t.yemek) parcalar.push(t.yemekYeri === 'sarjla-ayni' ? `yemek ${dolum} aynı yerde` : 'yemek için iyi bir yer');
  if (t.dinlenme) parcalar.push('dinlenme tesisi');
  if (t.enUcuzSarj) parcalar.push(enUcuz);
  if (t.gorulecekYerler) parcalar.push('görülecek yerler');
  if (!parcalar.length) return yakitli ? 'Sadece yakıt ve dinlenme molaları' : 'Sadece şarj molaları';
  const metin = parcalar.join(', ');
  return metin.charAt(0).toLocaleUpperCase('tr-TR') + metin.slice(1);
}
