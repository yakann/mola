// Sunucu 429 döndürünce (hız sınırı) mesajı her ekranın üstünde gösterir; dokununca kapanır.
import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sinirDinle } from '../api';
import { useTema } from '../theme';
import { Yazi } from './Ogeler';

export function SinirUyarisi() {
  const { renk } = useTema();
  const [mesaj, setMesaj] = useState<string | null>(null);
  const { top } = useSafeAreaInsets();
  useEffect(() => sinirDinle(setMesaj), []);
  if (!mesaj) return null;
  return (
    <Pressable
      onPress={() => setMesaj(null)}
      accessibilityRole="alert"
      style={{ position: 'absolute', top: top + 8, left: 12, right: 12, maxWidth: 460, alignSelf: 'center', marginHorizontal: 'auto', backgroundColor: renk.vurgu, borderRadius: 12, padding: 14 }}
    >
      <Yazi kalinlik="kalin" style={{ fontSize: 15, color: renk.vurguUstu }}>{mesaj}</Yazi>
      <Yazi style={{ fontSize: 12, color: renk.vurguUstu, marginTop: 4 }}>Kapatmak için dokun</Yazi>
    </Pressable>
  );
}
