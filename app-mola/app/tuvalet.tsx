// Telefon, yolda: "Tuvalet". Yalnızca önümüzdeki yerler, dakika olarak.
import { View } from 'react-native';
import { Redirect } from 'expo-router';
import { KoyuEkran } from '../src/components/KoyuEkran';
import { Yazi } from '../src/components/Ogeler';
import { ornekTuvaletler } from '../src/data/ornek';
import type { TuvaletTuru } from '../src/data/tipler';
import { ondekiTuvaletler } from '../src/lib/tuvalet';
import { usePlan } from '../src/state/plan';
import { renk } from '../src/theme';

const turAdi: Record<TuvaletTuru, string> = {
  akaryakit: 'Akaryakıt istasyonu',
  'otoyol-tesisi': 'Otoyol tesisi',
  cami: 'Cami',
  avm: 'AVM',
};

export default function Tuvalet() {
  const { plan } = usePlan();
  if (!plan) return <Redirect href="/" />;
  const yerler = ondekiTuvaletler(ornekTuvaletler());

  return (
    <KoyuEkran baslik="En yakın tuvalet">
      <Yazi style={{ fontSize: 15, color: renk.koyuSoluk }}>Yalnızca önümüzdeki yerler. Süreler tahminidir.</Yazi>

      {yerler.length ? (
        <View style={{ gap: 12 }}>
          {yerler.map((y, i) => (
            <View
              key={y.id}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, borderRadius: 14, borderWidth: 2, borderColor: i === 0 ? renk.vurgu : renk.koyuCizgi }}
            >
              <View style={{ width: 62, alignItems: 'center' }}>
                <Yazi kalinlik="ekstra" style={{ fontSize: 32, lineHeight: 36, color: i === 0 ? renk.vurgu : renk.beyaz }}>{y.dakika}</Yazi>
                <Yazi kalinlik="kalin" style={{ fontSize: 14, color: renk.koyuSoluk }}>dk</Yazi>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Yazi kalinlik="ekstra" style={{ fontSize: 19, color: renk.beyaz }}>{y.ad}</Yazi>
                <Yazi style={{ fontSize: 15, color: renk.koyuSoluk }}>{turAdi[y.tur]} · {y.sapma}</Yazi>
                <Yazi style={{ fontSize: 13, color: renk.koyuSoluk }}>Açık olduğu saatler: [AÇILIŞ SAATİ]</Yazi>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Yazi style={{ fontSize: 17, color: renk.beyaz }}>Önümüzde bildiğimiz bir tuvalet yok.</Yazi>
      )}

      {plan.ornekVeri ? (
        <Yazi style={{ fontSize: 13, color: renk.koyuSoluk }}>Örnek liste: gerçek yerler sunucu bağlanınca gelecek.</Yazi>
      ) : null}
    </KoyuEkran>
  );
}
