// Planlama ve özet ekranlarının ortak düzeni.
// Geniş ekranda: solda panel, sağda harita. Telefonda: panel üstte, harita altta.
import type { ReactNode } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, usePathname } from 'expo-router';
import { dokunma, useTema } from '../theme';
import { Rozet } from './Tabela';
import { Yazi } from './Ogeler';
import { Ikon } from './Ikon';

function MenuBaglantisi({ etiket, href, secili }: { etiket: string; href: '/' | '/arac' | '/yolculuklar'; secili: boolean }) {
  const { renk } = useTema();
  return (
    <Link href={href} asChild>
      <Pressable
        accessibilityRole="link"
        {...(secili ? { 'aria-current': 'page' as const } : {})}
        style={{ minHeight: dokunma, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 8, backgroundColor: secili ? renk.kartSecili : 'transparent', borderBottomWidth: 3, borderColor: secili ? renk.vurgu : 'transparent' }}
      >
        <Yazi kalinlik={secili ? 'kalin' : 'orta'} style={{ fontSize: 15, color: secili ? renk.yazi : renk.soluk }}>{etiket}</Yazi>
      </Pressable>
    </Link>
  );
}

export function WebKabuk({ panel, harita }: { panel: ReactNode; harita: ReactNode }) {
  const { renk } = useTema();
  const { width } = useWindowDimensions();
  const genis = width >= 900;
  const yol = usePathname();

  const ust = (
    <View style={{ height: 64, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: renk.cizgi }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Rozet tur="sarj" boyut={32}>
          <Ikon ad="simsek" boyut={16} kalinlik={2.6} />
        </Rozet>
        <Yazi kalinlik="ekstra" style={{ fontSize: 20 }}>RoadFuel</Yazi>
      </View>
      <View accessibilityLabel="Ana menü" role="navigation" style={{ flexDirection: 'row', gap: 4 }}>
        <MenuBaglantisi etiket="Planla" href="/" secili={yol !== '/arac' && yol !== '/yolculuklar'} />
        <MenuBaglantisi etiket="Aracım" href="/arac" secili={yol === '/arac'} />
        <MenuBaglantisi etiket="Yolculuklarım" href="/yolculuklar" secili={yol === '/yolculuklar'} />
      </View>
    </View>
  );

  if (genis) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: renk.zemin }}>
        {ust}
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <ScrollView
            style={{ width: 460, flexGrow: 0, backgroundColor: renk.zemin, borderRightWidth: 1, borderColor: renk.cizgi }}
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
    <SafeAreaView style={{ flex: 1, backgroundColor: renk.zemin }}>
      {ust}
      <ScrollView contentContainerStyle={{ padding: 20, gap: 22 }}>
        {panel}
        <View style={{ height: 360, borderRadius: 12, overflow: 'hidden' }}>{harita}</View>
      </ScrollView>
    </SafeAreaView>
  );
}
