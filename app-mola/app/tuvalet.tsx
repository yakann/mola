// Telefon, yolda: "Tuvalet". Yalnızca önümüzdeki yerler, dakika olarak.
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { KoyuEkran } from '../src/components/KoyuEkran';
import { Tabela } from '../src/components/Tabela';
import { Yazi } from '../src/components/Ogeler';
import { ornekTuvaletler } from '../src/data/ornek';
import { yakindakiTuvaletler } from '../src/api';
import { YerAyrintisi } from '../src/components/YerAyrintisi';
import { useYolUstu } from '../src/lib/useYolUstu';
import type { RotaCizgisi, Temizlik, TemizlikBildirimi, TuvaletTuru, TuvaletYeri } from '../src/data/tipler';
import { TEMIZLIK_ADI, kayittanBildirimler, ondekiTuvaletler, temizlikMetni } from '../src/lib/tuvalet';
import { usePlan } from '../src/state/plan';
import { renk } from '../src/theme';

const BILDIRIM_ANAHTARI = 'mola.tuvaletBildirim';
const beyaz = { color: renk.beyaz };

const turAdi: Record<TuvaletTuru, string> = {
  akaryakit: 'Akaryakıt istasyonu',
  'otoyol-tesisi': 'Otoyol tesisi',
  cami: 'Cami',
  avm: 'AVM',
};

type TabelaProps = { rota?: RotaCizgisi; y: TuvaletYeri; bildirim?: TemizlikBildirimi; gercek: boolean; acik: boolean; ac: () => void };

function YerTabelasi({ rota, y, bildirim, gercek, acik, ac }: TabelaProps) {
  const temiz = bildirim?.durum === 'temiz';
  const sarj = y.sarjEkDk ? `Şarj da var · ${y.sarjEkDk} dk eklenebilir` : y.sarjKw ? `Şarj da var · ${y.sarjKw} kW` : null;
  return (
    <View>
      <Pressable onPress={gercek ? ac : undefined} accessibilityRole={gercek ? 'button' : undefined} aria-expanded={gercek ? acik : undefined}>
        <Tabela tur="yemek" bitisik={sarj ? 'ust' : undefined}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ width: 56, alignItems: 'center' }}>
              <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 30, lineHeight: 34 }}>{y.dakika}</Yazi>
              <Yazi kalinlik="kalin" style={{ ...beyaz, fontSize: 13 }}>dk</Yazi>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 18 }}>{y.ad}</Yazi>
              <Yazi style={{ ...beyaz, fontSize: 14 }}>{turAdi[y.tur]} · {y.sapma}</Yazi>
              {acik ? (
                <YerAyrintisi placeId={y.id} konum={y.konum} rota={rota} />
              ) : (
                <Yazi style={{ ...beyaz, fontSize: 13 }}>{gercek ? 'Açılış saati ve puan için dokun' : 'Açık olduğu saatler: [AÇILIŞ SAATİ]'}</Yazi>
              )}
              <View style={{ alignSelf: 'flex-start', marginTop: 5, borderRadius: 6, borderWidth: 1.5, borderColor: renk.beyaz, backgroundColor: temiz ? renk.beyaz : 'transparent', paddingHorizontal: 8, paddingVertical: 2 }}>
                <Yazi kalinlik="kalin" style={{ fontSize: 13, color: temiz ? renk.yemek : renk.beyaz }}>{temizlikMetni(bildirim, Date.now())}</Yazi>
              </View>
            </View>
          </View>
        </Tabela>
      </Pressable>
      {sarj ? (
        <Tabela tur="sarj" bitisik="alt">
          <Yazi kalinlik="kalin" style={{ ...beyaz, fontSize: 14 }}>{sarj}</Yazi>
        </Tabela>
      ) : null}
    </View>
  );
}

export default function Tuvalet() {
  const { plan } = usePlan();
  const [bildirimler, setBildirimler] = useState<Record<string, TemizlikBildirimi>>({});
  const [gonderilen, setGonderilen] = useState<Temizlik | null>(null);
  const [acikYer, setAcikYer] = useState<string | null>(null);
  const liste = useYolUstu(() => yakindakiTuvaletler(plan?.rota), ornekTuvaletler, `${plan?.rota?.cizgi}`);
  useEffect(() => {
    AsyncStorage.getItem(BILDIRIM_ANAHTARI)
      .then((m) => setBildirimler((b) => ({ ...kayittanBildirimler(m), ...b })))
      .catch(() => {});
  }, []);
  if (!plan) return <Redirect href="/" />;
  const yerler = ondekiTuvaletler(liste?.yerler ?? []);
  // Konum yok: "son durduğun yer" şimdilik listedeki ilk yer.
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
        <Yazi style={{ ...beyaz, fontSize: 17 }}>Yerler aranıyor…</Yazi>
      ) : yerler.length ? (
        <View style={{ gap: 12 }}>
          {yerler.map((y) => (
            <YerTabelasi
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
        <Yazi style={{ ...beyaz, fontSize: 17 }}>Önümüzde bildiğimiz bir tuvalet yok.</Yazi>
      )}

      {son ? (
        <View style={{ borderWidth: 2, borderColor: renk.koyuCizgi, borderRadius: 14, padding: 14, gap: 10 }}>
          <Yazi kalinlik="ekstra" style={beyaz}>Son durduğun yer nasıldı?</Yazi>
          <Yazi style={{ fontSize: 13, color: renk.koyuSoluk }}>{son.ad} · tek dokunuşla bildir</Yazi>
          <View accessibilityRole="radiogroup" accessibilityLabel="Temizlik bildirimi" style={{ flexDirection: 'row', gap: 8 }}>
            {(Object.keys(TEMIZLIK_ADI) as Temizlik[]).map((d) => {
              const secili = gonderilen === d;
              return (
                <Pressable
                  key={d}
                  onPress={() => bildir(d)}
                  accessibilityRole="radio"
                  aria-checked={secili}
                  style={{ flex: 1, minHeight: 48, borderRadius: 10, borderWidth: 2, borderColor: renk.beyaz, backgroundColor: secili ? renk.beyaz : 'transparent', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Yazi kalinlik="kalin" style={{ fontSize: 15, color: secili ? renk.asfalt : renk.beyaz }}>{TEMIZLIK_ADI[d]}</Yazi>
                </Pressable>
              );
            })}
          </View>
          {gonderilen ? (
            <View role="status">
              <Yazi style={{ fontSize: 13, color: renk.koyuSoluk }}>Teşekkürler. Bildirimin şimdilik yalnızca bu cihazda.</Yazi>
            </View>
          ) : null}
        </View>
      ) : null}

      <Yazi style={{ fontSize: 13, color: renk.koyuSoluk }}>
        Süreler tahminidir.{liste?.gercek ? ' Süreler çıkış noktasından. Google Maps' : liste ? ' Örnek liste ve örnek bildirimler: gerçek yerler şu an alınamıyor.' : ''}
      </Yazi>
    </KoyuEkran>
  );
}
