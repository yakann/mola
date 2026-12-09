// Yoldayken açılan alt ekranların (Acıktım, Tuvalet) ortak düzeni: koyu zemin, geri düğmesi.
import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ikon } from './Ikon';
import { Yazi } from './Ogeler';
import { renk, dokunma, telefonGenisligi } from '../theme';

export function useYoldaDon() {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace('/yolda'));
}

export function KoyuEkran({ baslik, sag, children }: { baslik: string; sag?: string; children: ReactNode }) {
  const don = useYoldaDon();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: renk.asfalt }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 24, gap: 18, width: '100%', maxWidth: telefonGenisligi, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable
            onPress={don}
            accessibilityRole="button"
            accessibilityLabel="Geri"
            style={{ width: dokunma, height: dokunma, borderRadius: dokunma / 2, borderWidth: 2, borderColor: renk.koyuCizgi, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ikon ad="geri" boyut={20} kalinlik={2.4} />
          </Pressable>
          <Yazi kalinlik="ekstra" style={{ flex: 1, color: renk.beyaz, fontSize: 26 }}>{baslik}</Yazi>
          {sag ? <Yazi style={{ fontSize: 14, color: renk.koyuSoluk }}>{sag}</Yazi> : null}
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}
