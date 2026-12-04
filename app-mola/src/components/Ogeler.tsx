// Küçük ortak bileşenler: yazı, anahtar satırı, ikili seçici, ana buton.
import type { ReactNode } from 'react';
import { Pressable, Text, View, type TextStyle } from 'react-native';
import { Link, type Href } from 'expo-router';
import { renk, yazi, dokunma } from '../theme';

export function Yazi({ children, style, kalinlik = 'normal' }: { children: ReactNode; style?: TextStyle; kalinlik?: keyof typeof yazi }) {
  return <Text style={[{ fontFamily: yazi[kalinlik], color: renk.asfalt, fontSize: 16 }, style]}>{children}</Text>;
}

export function AnahtarSatiri({ baslik, aciklama, acik, degistir }: { baslik: string; aciklama: string; acik: boolean; degistir: () => void }) {
  return (
    <Pressable
      onPress={degistir}
      accessibilityRole="switch"
      accessibilityState={{ checked: acik }}
      accessibilityLabel={baslik}
      style={{ minHeight: 68, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14 }}
    >
      <View style={{ flex: 1 }}>
        <Yazi kalinlik="kalin" style={{ fontSize: 17 }}>{baslik}</Yazi>
        <Yazi style={{ fontSize: 14, color: renk.soluk, marginTop: 2 }}>{aciklama}</Yazi>
      </View>
      <View
        style={{
          width: 48,
          height: 28,
          borderRadius: 14,
          padding: 3,
          backgroundColor: acik ? renk.sarj : '#B9C0BB',
          alignItems: acik ? 'flex-end' : 'flex-start',
        }}
      >
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: renk.beyaz }} />
      </View>
    </Pressable>
  );
}

export function IkiliSecici<T extends string>({
  secenekler,
  deger,
  sec,
  koyu = false,
  etiket,
}: {
  secenekler: { deger: T; etiket: string }[];
  deger: T;
  sec: (d: T) => void;
  koyu?: boolean;
  etiket: string;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={etiket}
      style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 10, backgroundColor: koyu ? '#343A3C' : '#E1E4E0' }}
    >
      {secenekler.map((s) => {
        const secili = s.deger === deger;
        return (
          <Pressable
            key={s.deger}
            onPress={() => sec(s.deger)}
            accessibilityRole="radio"
            accessibilityState={{ selected: secili }}
            style={{ flex: 1, minHeight: dokunma, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: secili ? renk.beyaz : 'transparent' }}
          >
            <Yazi kalinlik={secili ? 'ekstra' : 'kalin'} style={{ fontSize: 15, color: secili ? renk.asfalt : koyu ? renk.koyuSoluk : '#4A524F' }}>
              {s.etiket}
            </Yazi>
          </Pressable>
        );
      })}
    </View>
  );
}

export function AnaButon({ etiket, href, onPress }: { etiket: string; href?: Href; onPress?: () => void }) {
  const icerik = (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{ height: 56, borderRadius: 12, backgroundColor: renk.asfalt, alignItems: 'center', justifyContent: 'center' }}
    >
      <Yazi kalinlik="kalin" style={{ color: renk.beyaz, fontSize: 17 }}>{etiket}</Yazi>
    </Pressable>
  );
  return href ? <Link href={href} asChild>{icerik}</Link> : icerik;
}

// Henüz yapılmamış bir düğmeye basınca kısa açıklama: dokunuş sessiz kalmasın.
export function Bildirim({ metin, koyu = false }: { metin: string | null; koyu?: boolean }) {
  if (!metin) return null;
  return (
    <View accessibilityLiveRegion="polite" role="status">
      <Yazi style={{ fontSize: 14, textAlign: 'center', color: koyu ? renk.koyuSoluk : renk.soluk }}>{metin}</Yazi>
    </View>
  );
}
