// Nereden / Nereye alanı. Sunucu varsa yazdıkça adres önerir.
import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { adresAra } from '../api';
import type { AdresOnerisi, Yer } from '../data/tipler';
import { yazi, useTema } from '../theme';
import { Yazi } from './Ogeler';

// Google oturum belirteci: bir adres arayışındaki tuşlar tek oturum sayılır. Gizli bir değer değil.
const yeniOturum = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export function AdresAlani({ etiket, deger, degistir }: { etiket: string; deger: string; degistir: (metin: string, yer?: Yer) => void }) {
  const { renk } = useTema();
  const oturum = useRef(yeniOturum());
  const [aranan, setAranan] = useState<string | null>(null); // yalnızca kullanıcı yazınca aranır
  const [oneriler, setOneriler] = useState<AdresOnerisi[]>([]);

  useEffect(() => {
    let guncel = true;
    if (!aranan || aranan.trim().length < 3) {
      setOneriler([]);
      return;
    }
    const zaman = setTimeout(() => {
      adresAra(aranan.trim(), oturum.current).then((o) => guncel && setOneriler(o));
    }, 300);
    return () => {
      guncel = false;
      clearTimeout(zaman);
    };
  }, [aranan]);

  const sec = (o: AdresOnerisi) => {
    degistir(o.metin, { placeId: o.placeId, oturum: oturum.current });
    oturum.current = yeniOturum(); // seçim oturumu kapatır
    setAranan(null);
  };

  return (
    <View>
      <View style={{ gap: 2, paddingVertical: 10 }}>
        <Yazi style={{ fontSize: 13, color: renk.soluk }}>{etiket}</Yazi>
        <TextInput
          value={deger}
          onChangeText={(v) => {
            degistir(v);
            setAranan(v);
          }}
          accessibilityLabel={etiket}
          style={{ minWidth: 0, minHeight: 32, padding: 0, fontFamily: yazi.ekstra, fontSize: 20, color: renk.yazi }}
        />
      </View>
      {oneriler.length ? (
        <View accessibilityLabel={`${etiket} önerileri`} style={{ borderTopWidth: 1, borderColor: renk.cizgi, paddingBottom: 6 }}>
          {oneriler.map((o) => (
            <Pressable key={o.placeId} onPress={() => sec(o)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
              <Yazi style={{ fontSize: 15 }}>{o.metin}</Yazi>
            </Pressable>
          ))}
          <Yazi style={{ fontSize: 12, color: renk.soluk, textAlign: 'right' }}>Google Maps</Yazi>
        </View>
      ) : null}
    </View>
  );
}
