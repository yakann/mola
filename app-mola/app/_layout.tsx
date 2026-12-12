import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View, ActivityIndicator, Platform } from 'react-native';
import {
  useFonts,
  Overpass_400Regular,
  Overpass_600SemiBold,
  Overpass_700Bold,
  Overpass_800ExtraBold,
} from '@expo-google-fonts/overpass';
import { PlanProvider } from '../src/state/plan';
import { SinirUyarisi } from '../src/components/SinirUyarisi';
import { renk } from '../src/theme';

export default function RootLayout() {
  const [yuklendi] = useFonts({
    Overpass_400Regular,
    Overpass_600SemiBold,
    Overpass_700Bold,
    Overpass_800ExtraBold,
  });

  useEffect(() => {
    // Ekran okuyucu ve tarayıcı çevirisi sayfanın Türkçe olduğunu bilsin.
    if (Platform.OS !== 'web') return;
    document.documentElement.lang = 'tr';
    // Koyu kaydırma çubuğu ve alanlar, sayfa zemini, sarı odak çizgisi.
    const stil = document.createElement('style');
    stil.textContent = `:root{color-scheme:dark}body{background:${renk.zemin}}:focus-visible{outline:3px solid ${renk.vurgu}!important;outline-offset:2px}`;
    document.head.appendChild(stil);
    return () => stil.remove();
  }, []);

  if (!yuklendi) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: renk.zemin }}>
        <ActivityIndicator color={renk.vurgu} />
      </View>
    );
  }

  return (
    <PlanProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: renk.zemin } }}>
        <Stack.Screen name="index" options={{ title: 'Planla' }} />
        <Stack.Screen name="arac" options={{ title: 'Araç' }} />
        <Stack.Screen name="ozet" options={{ title: 'Plan özeti' }} />
        <Stack.Screen name="yolda" options={{ title: 'Yolda' }} />
        <Stack.Screen name="aciktim" options={{ title: 'Acıktım' }} />
        <Stack.Screen name="tuvalet" options={{ title: 'Tuvalet' }} />
        <Stack.Screen name="sarj" options={{ title: 'Şarj' }} />
      </Stack>
      <SinirUyarisi />
    </PlanProvider>
  );
}
