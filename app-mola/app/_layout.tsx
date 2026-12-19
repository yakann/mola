import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View, ActivityIndicator, Platform } from 'react-native';
import {
  useFonts,
  Manrope_400Regular,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import { SourceSerif4_600SemiBold_Italic } from '@expo-google-fonts/source-serif-4';
import { PlanProvider } from '../src/state/plan';
import { SinirUyarisi } from '../src/components/SinirUyarisi';
import { TemaProvider } from '../src/state/tema';
import { useTema } from '../src/theme';

export default function RootLayout() {
  return (
    <TemaProvider>
      <Uygulama />
    </TemaProvider>
  );
}

function Uygulama() {
  const { ad, renk } = useTema();
  const [yuklendi] = useFonts({
    Manrope_400Regular,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    SourceSerif4_600SemiBold_Italic,
  });

  useEffect(() => {
    // Ekran okuyucu ve tarayıcı çevirisi sayfanın Türkçe olduğunu bilsin.
    if (Platform.OS !== 'web') return;
    document.documentElement.lang = 'tr';
    // Kaydırma çubuğu ve alanlar, sayfa zemini, odak çizgisi (gündüz lacivert: sarı açık zeminde görünmez).
    const stil = document.createElement('style');
    stil.textContent = `:root{color-scheme:${ad === 'gece' ? 'dark' : 'light'}}body{background:${renk.zemin}}:focus-visible{outline:3px solid ${renk.baglanti}!important;outline-offset:2px}`;
    document.head.appendChild(stil);
    return () => stil.remove();
  }, [ad, renk]);

  if (!yuklendi) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: renk.zemin }}>
        <ActivityIndicator color={renk.vurgu} />
      </View>
    );
  }

  return (
    <PlanProvider>
      <StatusBar style={ad === 'gece' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: renk.zemin } }}>
        <Stack.Screen name="index" options={{ title: 'Planla' }} />
        <Stack.Screen name="arac" options={{ title: 'Araç' }} />
        <Stack.Screen name="ozet" options={{ title: 'Plan özeti' }} />
        <Stack.Screen name="yolda" options={{ title: 'Yolda' }} />
        <Stack.Screen name="aciktim" options={{ title: 'Acıktım' }} />
        <Stack.Screen name="tuvalet" options={{ title: 'Tuvalet' }} />
        <Stack.Screen name="sarj" options={{ title: 'Şarj' }} />
        <Stack.Screen name="yolculuklar" options={{ title: 'Yolculuklarım' }} />
      </Stack>
      <SinirUyarisi />
    </PlanProvider>
  );
}
