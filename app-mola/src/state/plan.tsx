import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Plan, YemekOnerisi } from '../data/tipler';
import { ORNEK_ARAC, kayittanArac, type Arac } from '../lib/arac';

const ARAC_ANAHTARI = 'mola.arac';

export type YemekYeri = 'sarjla-ayni' | 'iyi-bir-yer';

export type Tercihler = {
  nereden: string;
  nereye: string;
  yemek: boolean;
  yemekYeri: YemekYeri;
  dinlenme: boolean;
  enUcuzSarj: boolean;
  gorulecekYerler: boolean;
};

const varsayilan: Tercihler = {
  nereden: 'İstanbul, Kadıköy',
  nereye: 'Antalya, Kaleiçi',
  yemek: true,
  yemekYeri: 'sarjla-ayni',
  dinlenme: false,
  enUcuzSarj: true,
  gorulecekYerler: true,
};

type Durum = {
  tercihler: Tercihler;
  guncelle: (degisiklik: Partial<Tercihler>) => void;
  arac: Arac;
  setArac: (a: Arac) => void; // seçimi cihazda saklar, eski planı siler
  plan: Plan | null;
  setPlan: (p: Plan | null) => void;
  araMola: YemekOnerisi | null; // yolda "Acıktım" ile seçilen yer
  setAraMola: (y: YemekOnerisi | null) => void;
};

const PlanContext = createContext<Durum | null>(null);

export function PlanProvider({ children }: { children: ReactNode }) {
  const [tercihler, setTercihler] = useState<Tercihler>(varsayilan);
  const [plan, planiYaz] = useState<Plan | null>(null);
  const [araMola, setAraMola] = useState<YemekOnerisi | null>(null);
  const setPlan = (p: Plan | null) => {
    planiYaz(p);
    setAraMola(null); // yeni plan, eski ara molayı geçersiz kılar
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
    <PlanContext.Provider value={{ tercihler, guncelle, arac, setArac, plan, setPlan, araMola, setAraMola }}>{children}</PlanContext.Provider>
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
  if (t.yemek) parcalar.push(t.yemekYeri === 'sarjla-ayni' ? 'yemek şarjla aynı yerde' : 'yemek için iyi bir yer');
  if (t.dinlenme) parcalar.push('dinlenme tesisi');
  if (t.enUcuzSarj) parcalar.push('en ucuz şarj');
  if (t.gorulecekYerler) parcalar.push('görülecek yerler');
  if (!parcalar.length) return 'Sadece şarj molaları';
  const metin = parcalar.join(', ');
  return metin.charAt(0).toLocaleUpperCase('tr-TR') + metin.slice(1);
}
