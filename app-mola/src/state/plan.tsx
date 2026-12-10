import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Plan, Yer, YemekOnerisi } from '../data/tipler';
import { ORNEK_ARAC, kayittanArac, type Arac } from '../lib/arac';
import { kayittanPlan, type KayitliPlan } from '../lib/kayit';
import type { CikisGunu } from '../lib/cikis';

const ARAC_ANAHTARI = 'mola.arac';
const PLAN_ANAHTARI = 'mola.plan'; // son plan yalnızca cihazda: sunucuya ulaşılamazsa gösterilir

export type YemekYeri = 'sarjla-ayni' | 'iyi-bir-yer';

export type SarjGucu = 'ac' | 'dc' | '120' | '180';
export const GUC_ETIKETI: Record<SarjGucu, string> = { ac: 'AC', dc: 'DC', '120': '120 kW+', '180': '180 kW+' };

export type Tercihler = {
  nereden: string;
  nereye: string;
  neredenYer?: Yer; // adres önerisinden seçildiyse
  nereyeYer?: Yer;
  yemek: boolean;
  yemekYeri: YemekYeri;
  dinlenme: boolean;
  enUcuzSarj: boolean;
  gorulecekYerler: boolean;
  cikisYuzde: number; // çıkış anındaki batarya
  guc: SarjGucu; // hangi istasyonlarda şarj edilsin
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
  guc: 'dc',
  cikisGunu: 'yarin',
  cikisSaati: '08:00',
  cikisTarihi: '',
};

type Durum = {
  tercihler: Tercihler;
  guncelle: (degisiklik: Partial<Tercihler>) => void;
  arac: Arac;
  setArac: (a: Arac) => void; // seçimi cihazda saklar, eski planı siler
  plan: Plan | null;
  setPlan: (p: Plan | null) => void;
  kayitli: KayitliPlan | null; // en son çıkarılan plan
  kayitliPlaniAc: () => void;
  araMola: YemekOnerisi | null; // yolda "Acıktım" ile seçilen yer
  setAraMola: (y: YemekOnerisi | null) => void;
};

const PlanContext = createContext<Durum | null>(null);

export function PlanProvider({ children }: { children: ReactNode }) {
  const [tercihler, setTercihler] = useState<Tercihler>(varsayilan);
  const [plan, planiYaz] = useState<Plan | null>(null);
  const [araMola, setAraMola] = useState<YemekOnerisi | null>(null);
  const [kayitli, setKayitli] = useState<KayitliPlan | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(PLAN_ANAHTARI)
      .then((m) => setKayitli((k) => k ?? kayittanPlan(m)))
      .catch(() => {});
  }, []);
  const setPlan = (p: Plan | null) => {
    planiYaz(p);
    setAraMola(null); // yeni plan, eski ara molayı geçersiz kılar
    if (p) {
      // Rota çizgisi Google'dan gelmiş olabilir: cihaza kaydedilmez.
      const k = { plan: { ...p, rota: undefined }, tercihler };
      setKayitli(k);
      AsyncStorage.setItem(PLAN_ANAHTARI, JSON.stringify(k)).catch(() => {});
    }
  };
  const kayitliPlaniAc = () => {
    if (!kayitli) return;
    setTercihler((t) => ({ ...t, ...kayitli.tercihler }));
    planiYaz(kayitli.plan);
    setAraMola(null);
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
    AsyncStorage.setItem(ARAC_ANAHTARI, JSON.stringify(a)).catch(() => {});
  };
  const guncelle = (d: Partial<Tercihler>) => setTercihler((t) => ({ ...t, ...d }));
  return (
    <PlanContext.Provider value={{ tercihler, guncelle, arac, setArac, plan, setPlan, kayitli, kayitliPlaniAc, araMola, setAraMola }}>{children}</PlanContext.Provider>
  );
}

export function usePlan() {
  const d = useContext(PlanContext);
  if (!d) throw new Error('usePlan, PlanProvider içinde kullanılmalı');
  return d;
}

// Özet ekranındaki "Yemek şarjla aynı yerde, en ucuz şarj" satırı.
export function tercihOzeti(t: Tercihler): string {
  const parcalar: string[] = [];
  if (t.guc && t.guc !== 'dc') parcalar.push(`${GUC_ETIKETI[t.guc]} şarj`);
  if (t.yemek) parcalar.push(t.yemekYeri === 'sarjla-ayni' ? 'yemek şarjla aynı yerde' : 'yemek için iyi bir yer');
  if (t.dinlenme) parcalar.push('dinlenme tesisi');
  if (t.enUcuzSarj) parcalar.push('en ucuz şarj');
  if (t.gorulecekYerler) parcalar.push('görülecek yerler');
  if (!parcalar.length) return 'Sadece şarj molaları';
  const metin = parcalar.join(', ');
  return metin.charAt(0).toLocaleUpperCase('tr-TR') + metin.slice(1);
}
