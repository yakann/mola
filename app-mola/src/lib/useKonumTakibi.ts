// Yolda ekranı açıkken ön planda konum. Arka plan takibi yok; konum sunucuya gönderilmez.
import { useCallback, useMemo } from 'react';
import { useFocusEffect } from 'expo-router';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { cizgiCoz } from './cizgi';
import { usePlan } from '../state/plan';

type Coords = { latitude: number; longitude: number; accuracy: number | null };

// Takibi başlatır; durduran işlevi döndürür.
async function izle(geldi: (c: Coords) => void): Promise<() => void> {
  // Web'de expo-location'ın watchPositionAsync'i kendi numarasını tarayıcınınkiyle eşleştiriyor;
  // farklı numara veren tarayıcıda konum hiç gelmiyor. Tarayıcının takibi doğrudan kullanılır.
  if (Platform.OS === 'web') {
    const no = navigator.geolocation.watchPosition((p) => geldi(p.coords), undefined, { maximumAge: 10_000 });
    return () => navigator.geolocation.clearWatch(no);
  }
  const abone = await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.Balanced, timeInterval: 10_000, distanceInterval: 100 },
    (k) => geldi(k.coords),
  );
  return () => abone.remove();
}

export function useKonumTakibi() {
  const { plan, konumGeldi } = usePlan();
  const metin = plan?.rota?.cizgi;
  const cizgi = useMemo(() => (metin ? cizgiCoz(metin) : null), [metin]);
  useFocusEffect(
    useCallback(() => {
      if (!cizgi) return; // rota yoksa (örnek ya da kayıtlı plan) izin de istenmez
      let iptal = false;
      let durdur: (() => void) | undefined;
      (async () => {
        const izin = await Location.requestForegroundPermissionsAsync();
        if (!izin.granted || iptal) return;
        const d = await izle((coords) => {
          // Çok kaba konum (baz istasyonu) rota üstündeki yeri bozar.
          if (!iptal && !(coords.accuracy != null && coords.accuracy > 500)) konumGeldi({ lat: coords.latitude, lon: coords.longitude }, cizgi);
        });
        if (iptal) d();
        else durdur = d;
      })().catch(() => {}); // konum alınamıyorsa plan değerleri gösterilir
      return () => {
        iptal = true;
        durdur?.();
      };
    }, [cizgi]),
  );
}
