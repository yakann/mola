// Küçük ortak bileşenler: yazı, anahtar satırı, ikili seçici, ana buton.
import type { ReactNode } from 'react';
import { Pressable, Text, View, type TextStyle } from 'react-native';
import { Link, type Href } from 'expo-router';
import { yazi, dokunma, useTema } from '../theme';
import { Rozet, type TabelaTuru } from './Tabela';
import { Ikon, type IkonAdi } from './Ikon';

export function Yazi({ children, style, kalinlik = 'normal' }: { children: ReactNode; style?: TextStyle; kalinlik?: keyof typeof yazi }) {
  const { renk } = useTema();
  return <Text style={[{ fontFamily: yazi[kalinlik], color: renk.yazi, fontSize: 16 }, style]}>{children}</Text>;
}

export function AnahtarSatiri({ baslik, aciklama, acik, degistir, tur, ikon }: { baslik: string; aciklama: string; acik: boolean; degistir: () => void; tur: TabelaTuru; ikon: IkonAdi }) {
  const { renk } = useTema();
  return (
    <Pressable
      onPress={degistir}
      accessibilityRole="switch"
      aria-checked={acik}
      accessibilityLabel={baslik}
      style={{ minHeight: 64, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 14 }}
    >
      <Rozet tur={tur}>
        <Ikon ad={ikon} boyut={18} kalinlik={2.2} />
      </Rozet>
      <View style={{ flex: 1 }}>
        <Yazi kalinlik="ekstra">{baslik}</Yazi>
        <Yazi style={{ fontSize: 13, color: renk.soluk, marginTop: 2 }}>{aciklama}</Yazi>
      </View>
      <View
        style={{
          width: 48,
          height: 28,
          borderRadius: 14,
          padding: 3,
          backgroundColor: acik ? renk.vurgu : renk.cizgiKoyu,
          alignItems: acik ? 'flex-end' : 'flex-start',
        }}
      >
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: renk.topuz }} />
      </View>
    </Pressable>
  );
}

export function IkiliSecici<T extends string>({
  secenekler,
  deger,
  sec,
  icte = false,
  etiket,
}: {
  secenekler: { deger: T; etiket: string }[];
  deger: T;
  sec: (d: T) => void;
  icte?: boolean; // bir kartın içinde: zemin rengi
  etiket: string;
}) {
  const { renk } = useTema();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={etiket}
      style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 10, backgroundColor: icte ? renk.zemin : renk.kart, borderWidth: 1, borderColor: icte ? renk.zemin : renk.cizgi }}
    >
      {secenekler.map((s) => {
        const secili = s.deger === deger;
        return (
          <Pressable
            key={s.deger}
            onPress={() => sec(s.deger)}
            accessibilityRole="radio"
            aria-checked={secili}
            style={{ flex: 1, minHeight: dokunma, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: secili ? renk.vurgu : 'transparent' }}
          >
            <Yazi kalinlik={secili ? 'ekstra' : 'kalin'} style={{ fontSize: 15, textAlign: 'center', color: secili ? renk.vurguUstu : renk.solukAcik }}>
              {s.etiket}
            </Yazi>
          </Pressable>
        );
      })}
    </View>
  );
}

export function AnaButon({ etiket, href, onPress }: { etiket: string; href?: Href; onPress?: () => void }) {
  const { renk } = useTema();
  const icerik = (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{ height: 58, borderRadius: 12, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' }}
    >
      <Yazi kalinlik="ekstra" style={{ color: renk.vurguUstu, fontSize: 18 }}>{etiket}</Yazi>
    </Pressable>
  );
  return href ? <Link href={href} asChild>{icerik}</Link> : icerik;
}

// Henüz yapılmamış bir düğmeye basınca kısa açıklama: dokunuş sessiz kalmasın.
export function Bildirim({ metin }: { metin: string | null }) {
  const { renk } = useTema();
  if (!metin) return null;
  return (
    <View accessibilityLiveRegion="polite" role="status">
      <Yazi style={{ fontSize: 14, textAlign: 'center', color: renk.soluk }}>{metin}</Yazi>
    </View>
  );
}
