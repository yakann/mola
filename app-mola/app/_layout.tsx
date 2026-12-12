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
    if (Platform.OS === 'web') document.documentElement.lang = 'tr';
  }, []);

  if (!yuklendi) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: renk.beton }}>
        <ActivityIndicator color={renk.sarj} />
      </View>
    );
  }

  return (
    <PlanProvider>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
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
