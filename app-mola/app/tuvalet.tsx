// Telefon, yolda: "Tuvalet". Yalnızca önümüzdeki yerler, dakika olarak.
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { KoyuEkran } from '../src/components/KoyuEkran';
import { Rozet } from '../src/components/Tabela';
import { Ikon } from '../src/components/Ikon';
import { Yazi } from '../src/components/Ogeler';
import { ornekTuvaletler } from '../src/data/ornek';
import { yakindakiTuvaletler } from '../src/api';
import { YerAyrintisi } from '../src/components/YerAyrintisi';
import { useYolUstu } from '../src/lib/useYolUstu';
import type { RotaCizgisi, Temizlik, TemizlikBildirimi, TuvaletTuru, TuvaletYeri } from '../src/data/tipler';
import { TEMIZLIK_ADI, kayittanBildirimler, ondekiTuvaletler, temizlikMetni } from '../src/lib/tuvalet';
import { usePlan } from '../src/state/plan';
import { useTema } from '../src/theme';

const BILDIRIM_ANAHTARI = 'mola.tuvaletBildirim';

const turAdi: Record<TuvaletTuru, string> = {
  akaryakit: 'Akaryakıt istasyonu',
  'otoyol-tesisi': 'Otoyol tesisi',
  cami: 'Cami',
  avm: 'AVM',
};

type KartProps = { rota?: RotaCizgisi; y: TuvaletYeri; bildirim?: TemizlikBildirimi; gercek: boolean; acik: boolean; ac: () => void };

function YerKarti({ rota, y, bildirim, gercek, acik, ac }: KartProps) {
  const { renk, kart } = useTema();
  const temiz = bildirim?.durum === 'temiz';
  const sarj = y.sarjEkDk ? `Şarj da var · ${y.sarjEkDk} dk eklenebilir` : y.sarjKw ? `Şarj da var · ${y.sarjKw} kW` : null;
  return (
    <View style={{ ...kart, paddingHorizontal: 16, paddingVertical: 14, gap: 10 }}>
      <Pressable onPress={gercek ? ac : undefined} accessibilityRole={gercek ? 'button' : undefined} aria-expanded={gercek ? acik : undefined} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Rozet tur="yemek" boyut={60}>
          <Yazi kalinlik="ekstra" style={{ color: renk.beyaz, fontSize: 24, lineHeight: 26 }}>{y.dakika}</Yazi>
          <Yazi kalinlik="kalin" style={{ color: renk.beyaz, fontSize: 13, lineHeight: 15 }}>dk</Yazi>
        </Rozet>
        <View style={{ flex: 1, gap: 3 }}>
          <Yazi kalinlik="ekstra" style={{ fontSize: 18, lineHeight: 22 }}>{y.ad}</Yazi>
          <Yazi style={{ fontSize: 14, color: renk.soluk }}>{turAdi[y.tur]} · {y.sapma}</Yazi>
          {acik ? (
            <YerAyrintisi placeId={y.id} konum={y.konum} rota={rota} />
          ) : (
            <Yazi style={{ fontSize: 13, color: renk.soluk }}>{gercek ? 'Açılış saati ve puan için dokun' : 'Açık olduğu saatler: [AÇILIŞ SAATİ]'}</Yazi>
          )}
          <View style={{ alignSelf: 'flex-start', marginTop: 5, borderRadius: 6, borderWidth: 1.5, borderColor: temiz ? renk.yazi : renk.cizgiGri, backgroundColor: temiz ? renk.yazi : 'transparent', paddingHorizontal: 8, paddingVertical: 2 }}>
            <Yazi kalinlik="kalin" style={{ fontSize: 13, color: temiz ? renk.zemin : renk.solukAcik }}>{temizlikMetni(bildirim, Date.now())}</Yazi>
          </View>
        </View>
      </Pressable>
      {sarj ? (
        <View style={{ borderTopWidth: 1, borderColor: renk.cizgi, paddingTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Rozet tur="sarj" boyut={24}>
            <Ikon ad="simsek" boyut={12} kalinlik={2.8} />
          </Rozet>
          <Yazi kalinlik="orta" style={{ flex: 1, fontSize: 14 }}>{sarj}</Yazi>
        </View>
      ) : null}
    </View>
  );
}

export default function Tuvalet() {
  const { renk, kart } = useTema();
  const { plan, yol } = usePlan();
  const [sorguKm] = useState(yol.km); // dakikalar bu km'den itibaren
  const [bildirimler, setBildirimler] = useState<Record<string, TemizlikBildirimi>>({});
  const [gonderilen, setGonderilen] = useState<Temizlik | null>(null);
  const [acikYer, setAcikYer] = useState<string | null>(null);
  const liste = useYolUstu(() => yakindakiTuvaletler(plan?.rota && { ...plan.rota, konumKm: sorguKm ?? 0 }), ornekTuvaletler, `${plan?.rota?.cizgi}`);
  useEffect(() => {
    AsyncStorage.getItem(BILDIRIM_ANAHTARI)
      .then((m) => setBildirimler((b) => ({ ...kayittanBildirimler(m), ...b })))
      .catch(() => {});
  }, []);
  if (!plan) return <Redirect href="/" />;
  const yerler = ondekiTuvaletler(liste?.yerler ?? []);
  // Nerede durulduğu bilinmiyor: "son durduğun yer" şimdilik listedeki ilk yer.
  const son = yerler[0];

  // Yalnızca cihazda saklanır; sunucuya gönderilmez.
  const bildir = (durum: Temizlik) => {
    const yeni = { ...bildirimler, [son.id]: { durum, zaman: Date.now() } };
    setBildirimler(yeni);
    setGonderilen(durum);
    AsyncStorage.setItem(BILDIRIM_ANAHTARI, JSON.stringify(yeni)).catch(() => {});
  };

  return (
    <KoyuEkran baslik="Tuvalet" sag="yalnızca önümüzdekiler">
      {!liste ? (
        <Yazi style={{ fontSize: 17 }}>Yerler aranıyor…</Yazi>
      ) : yerler.length ? (
        <View style={{ gap: 12 }}>
          {yerler.map((y) => (
            <YerKarti
              key={y.id}
              y={y}
              rota={plan.rota}
              bildirim={bildirimler[y.id] ?? y.temizlik}
              gercek={liste.gercek}
              acik={acikYer === y.id}
              ac={() => setAcikYer(acikYer === y.id ? null : y.id)}
            />
          ))}
        </View>
      ) : (
        <Yazi style={{ fontSize: 17 }}>Önümüzde bildiğimiz bir tuvalet yok.</Yazi>
      )}

      {son ? (
        <View style={{ ...kart, padding: 14, gap: 10 }}>
          <Yazi kalinlik="ekstra">Son durduğun yer nasıldı?</Yazi>
          <Yazi style={{ fontSize: 13, color: renk.soluk }}>{son.ad} · tek dokunuşla bildir</Yazi>
          <View accessibilityRole="radiogroup" accessibilityLabel="Temizlik bildirimi" style={{ flexDirection: 'row', gap: 8 }}>
            {(Object.keys(TEMIZLIK_ADI) as Temizlik[]).map((d) => {
              const secili = gonderilen === d;
              return (
                <Pressable
                  key={d}
                  onPress={() => bildir(d)}
                  accessibilityRole="radio"
                  aria-checked={secili}
                  style={{ flex: 1, minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: secili ? renk.vurgu : renk.cizgiGri, backgroundColor: secili ? renk.vurgu : 'transparent', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Yazi kalinlik="kalin" style={{ fontSize: 15, color: secili ? renk.vurguUstu : renk.yazi }}>{TEMIZLIK_ADI[d]}</Yazi>
                </Pressable>
              );
            })}
          </View>
          {gonderilen ? (
            <View role="status">
              <Yazi style={{ fontSize: 13, color: renk.soluk }}>Teşekkürler. Bildirimin şimdilik yalnızca bu cihazda.</Yazi>
            </View>
          ) : null}
        </View>
      ) : null}

      <Yazi style={{ fontSize: 13, color: renk.soluk }}>
        Süreler tahminidir.{liste?.gercek ? ` Süreler ${sorguKm == null ? 'çıkış noktasından' : 'bulunduğun yerden'}. Google Maps` : liste ? ' Örnek liste ve örnek bildirimler: gerçek yerler şu an alınamıyor.' : ''}
      </Yazi>
    </KoyuEkran>
  );
}
