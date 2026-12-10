// EV Database verisi gösterilen her yerde görünür bağlantı (izin koşulu).
import { Linking, Pressable } from 'react-native';
import { renk } from '../theme';
import { Yazi } from './Ogeler';

export function EvdbBaglantisi({ url, ek = '', koyu = false }: { url: string; ek?: string; koyu?: boolean }) {
  const soluk = koyu ? renk.koyuSoluk : '#4A524F';
  return (
    <Pressable onPress={() => Linking.openURL(url)} accessibilityRole="link" style={{ paddingVertical: 6 }}>
      <Yazi style={{ fontSize: 12, color: soluk }}>
        Veri: <Yazi kalinlik="orta" style={{ fontSize: 12, color: koyu ? renk.vurgu : renk.sarj, textDecorationLine: 'underline' }}>EV Database</Yazi>
        {ek}
      </Yazi>
    </Pressable>
  );
}
