// Planlama ve özet ekranlarının ortak düzeni.
// Geniş ekranda: solda panel, sağda harita. Telefonda: panel üstte, harita altta.
import type { ReactNode } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { renk } from '../theme';
import { Yazi } from './Ogeler';
import { Ikon } from './Ikon';

export function WebKabuk({ panel, harita }: { panel: ReactNode; harita: ReactNode }) {
  const { width } = useWindowDimensions();
  const genis = width >= 900;

  const ust = (
    <View style={{ height: 64, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: renk.panel, borderBottomWidth: 1, borderColor: renk.cizgi }}>
      <View style={{ width: 30, height: 30, borderRadius: 7, backgroundColor: renk.sarj, alignItems: 'center', justifyContent: 'center' }}>
        <Ikon ad="simsek" boyut={16} kalinlik={2.6} />
      </View>
      <Yazi kalinlik="ekstra" style={{ fontSize: 19 }}>Mola</Yazi>
    </View>
  );

  if (genis) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: renk.beton }}>
        {ust}
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <ScrollView
            style={{ width: 460, flexGrow: 0, backgroundColor: renk.panel, borderRightWidth: 1, borderColor: renk.cizgi }}
            contentContainerStyle={{ padding: 28, gap: 22, flexGrow: 1 }}
          >
            {panel}
          </ScrollView>
          <View style={{ flex: 1 }}>{harita}</View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: renk.panel }}>
      {ust}
      <ScrollView contentContainerStyle={{ padding: 20, gap: 22 }}>
        {panel}
        <View style={{ height: 360, borderRadius: 12, overflow: 'hidden' }}>{harita}</View>
      </ScrollView>
    </SafeAreaView>
  );
}
