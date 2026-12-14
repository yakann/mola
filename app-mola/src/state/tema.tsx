// Görünüm seçimi: otomatik (gün doğumu / batımı) ya da elle. Seçim cihazda saklanır.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { TemaContext, temaKur, type GorunumSecimi, type TemaAdi } from '../theme';
import { gunduzMu } from '../lib/gunes';

const ANAHTAR = 'mola.gorunum';
const ANKARA = { lat: 39.93, lon: 32.86 };
const KONUM_TAZELEME_MS = 30 * 60_000;

const gunese = (k: { lat: number; lon: number }): TemaAdi => (gunduzMu(new Date(), k.lat, k.lon) ? 'gunduz' : 'gece');

export function TemaProvider({ children }: { children: ReactNode }) {
  const [secim, setSecim] = useState<GorunumSecimi>('otomatik');
  const [otomatik, setOtomatik] = useState<TemaAdi>(() => gunese(ANKARA));
  const konum = useRef({ ...ANKARA, zaman: 0 });
  const secildi = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(ANAHTAR)
      .then((m) => {
        if (!secildi.current && (m === 'gunduz' || m === 'gece')) setSecim(m);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (secim !== 'otomatik') return;
    // En çok dakikada bir: Yolda ekranında görünüm aniden yanıp sönmesin.
    const bak = async () => {
      setOtomatik(gunese(konum.current));
      if (Date.now() - konum.current.zaman < KONUM_TAZELEME_MS) return;
      // İzin istenmez: yalnızca daha önce verilmişse kullanılır.
      const izin = await Location.getForegroundPermissionsAsync();
      if (!izin.granted) return;
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Lowest });
      konum.current = { lat: coords.latitude, lon: coords.longitude, zaman: Date.now() };
      setOtomatik(gunese(konum.current));
    };
    const calistir = () => void bak().catch(() => {}); // konum alınamazsa Ankara
    calistir();
    const t = setInterval(calistir, 60_000);
    return () => clearInterval(t);
  }, [secim]);

  const ad = secim === 'otomatik' ? otomatik : secim;
  const deger = useMemo(
    () => ({
      ...temaKur(ad),
      secim,
      sec: (s: GorunumSecimi) => {
        secildi.current = true;
        setSecim(s);
        AsyncStorage.setItem(ANAHTAR, s).catch(() => {});
      },
    }),
    [ad, secim],
  );
  return <TemaContext.Provider value={deger}>{children}</TemaContext.Provider>;
}
