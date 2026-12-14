// "Burada LPG var / yok": tek dokunuş, yalnızca cihazda (sunucuya gönderme kararı bekliyor).
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { kayittanLpg, lpgMetni, type LpgBildirimleri } from '../lib/yakit';
import type { LpgDurumu } from '../data/tipler';
import { useTema } from '../theme';
import { Yazi } from './Ogeler';

const ANAHTAR = 'mola.lpgBildirim';

export function LpgBildirimi({ id, durum }: { id: string; durum: LpgDurumu }) {
  const { renk } = useTema();
  const [bildirimler, setBildirimler] = useState<LpgBildirimleri>({});
  useEffect(() => {
    AsyncStorage.getItem(ANAHTAR)
      .then((m) => setBildirimler((b) => ({ ...kayittanLpg(m), ...b })))
      .catch(() => {});
  }, []);
  const secim = bildirimler[id]?.var;
  const bildir = async (v: boolean) => {
    const yeni = { ...kayittanLpg(await AsyncStorage.getItem(ANAHTAR).catch(() => null)), [id]: { var: v, zaman: Date.now() } };
    setBildirimler(yeni);
    AsyncStorage.setItem(ANAHTAR, JSON.stringify(yeni)).catch(() => {});
  };
  const metin = secim === undefined ? lpgMetni(durum) : secim ? 'Senin bildirimin: LPG var' : 'Senin bildirimin: LPG yok';

  return (
    <View style={{ gap: 6 }}>
      {metin ? <Yazi kalinlik="kalin" style={{ fontSize: 14, color: secim === false || (secim === undefined && durum === 'dogrulanmadi') ? renk.uyari : renk.yazi }}>{metin}</Yazi> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel="LPG bildirimi" style={{ flexDirection: 'row', gap: 8 }}>
        {[true, false].map((v) => {
          const secili = secim === v;
          return (
            <Pressable
              key={String(v)}
              onPress={() => bildir(v)}
              accessibilityRole="radio"
              aria-checked={secili}
              style={{ flex: 1, minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: secili ? renk.vurgu : renk.cizgiGri, backgroundColor: secili ? renk.vurgu : 'transparent', alignItems: 'center', justifyContent: 'center' }}
            >
              <Yazi kalinlik="kalin" style={{ fontSize: 14, color: secili ? renk.vurguUstu : renk.yazi }}>{v ? 'Burada LPG var' : 'LPG yok'}</Yazi>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
