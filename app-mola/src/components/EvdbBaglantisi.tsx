// EV Database verisi gösterilen her yerde görünür bağlantı (izin koşulu).
import { Linking, Pressable } from 'react-native';
import { renk } from '../theme';
import { Yazi } from './Ogeler';

export function EvdbBaglantisi({ url, ek = '' }: { url: string; ek?: string }) {
  return (
    <Pressable onPress={() => Linking.openURL(url)} accessibilityRole="link" style={{ paddingVertical: 6 }}>
      <Yazi style={{ fontSize: 12, color: renk.soluk }}>
        Veri: <Yazi kalinlik="orta" style={{ fontSize: 12, color: renk.vurgu, textDecorationLine: 'underline' }}>EV Database</Yazi>
        {ek}
      </Yazi>
    </Pressable>
  );
}
