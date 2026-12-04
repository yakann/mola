// Telefon, yolda: bir bakışta okunur; her şey tek dokunuş.
import { useState } from 'react';
import { Pressable, ScrollView, View, type PressableProps } from 'react-native';
import { Link, Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Tabela } from '../src/components/Tabela';
import { Ikon, type IkonAdi } from '../src/components/Ikon';
import { Bildirim, Yazi } from '../src/components/Ogeler';
import { usePlan } from '../src/state/plan';
import { renk, telefonGenisligi } from '../src/theme';

const beyaz = { color: renk.beyaz };

// Kalan özellikler (onPress, href, ref) Pressable'a geçer: <Link asChild> bunları kullanır.
function KucukButon({ ikon, etiket, ...diger }: PressableProps & { ikon: IkonAdi; etiket: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...diger}
      style={{ flex: 1, height: 80, borderRadius: 14, borderWidth: 2, borderColor: renk.koyuCizgi, alignItems: 'center', justifyContent: 'center', gap: 6 }}
    >
      <Ikon ad={ikon} />
      <Yazi kalinlik="kalin" style={beyaz}>{etiket}</Yazi>
    </Pressable>
  );
}

function BataryaSeridi({ yuzde }: { yuzde: number }) {
  // 10 şerit çizgisi; dolu olanlar sarı, yarım dolu olan soluk sarı.
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={`Batarya yüzde ${yuzde}`} style={{ flexDirection: 'row', gap: 8 }}>
      {Array.from({ length: 10 }, (_, i) => {
        const dolu = yuzde >= (i + 1) * 10;
        const yarim = !dolu && yuzde > i * 10;
        return (
          <View key={i} style={{ flex: 1, height: 8, borderRadius: 2, backgroundColor: dolu || yarim ? renk.vurgu : renk.koyuCizgi, opacity: yarim ? 0.45 : 1 }} />
        );
      })}
    </View>
  );
}

export default function Yolda() {
  const { plan, araMola, setAraMola } = usePlan();
  const [bildirim, setBildirim] = useState<string | null>(null);
  const [geziDurumu, setGeziDurumu] = useState<'sor' | 'ugra' | 'gec'>('sor');

  const yakinda = (ne: string) => () => setBildirim(`${ne} henüz hazır değil.`);

  // Örnek değerler: konum ve araç verisi bağlanınca canlı gelecek.
  const batarya = 54;
  const sonraki = plan?.duraklar.find((d) => d.tur === 'sarj');
  const gezi = plan?.duraklar.find((d) => d.tur === 'gezi');
  const geziMetni = {
    sor: gezi?.gezi ? `Yol üstünde · +${gezi.gezi.sapmaDk} dk sapma, ${gezi.gezi.geziDk} dk gezi` : '',
    ugra: gezi?.gezi ? `Rotaya eklendi · varış ${gezi.gezi.sapmaDk + gezi.gezi.geziDk} dk gecikir` : '',
    gec: 'Geçildi · planın aynı kaldı',
  }[geziDurumu];

  if (!plan) return <Redirect href="/" />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: renk.asfalt }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 28, gap: 22, flexGrow: 1, width: '100%', maxWidth: telefonGenisligi, alignSelf: 'center' }}>
        {araMola ? (
          <View style={{ gap: 10 }}>
            <Tabela tur={araMola.sarj ? 'sarj' : 'yemek'} yaricap={14}>
              <View style={{ gap: 10, paddingVertical: 4 }}>
                <View>
                  <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 15 }}>Sonraki mola · senin seçtiğin</Yazi>
                  <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 28, marginTop: 2 }}>{araMola.ad}</Yazi>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 14 }}>
                  <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 56, lineHeight: 60 }}>{araMola.ileriKm} km</Yazi>
                  <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 18 }}>{araMola.sapma}</Yazi>
                </View>
                <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 15 }}>{araMola.sarj ? `Şarj + ${araMola.tur.toLocaleLowerCase('tr-TR')}` : araMola.tur}</Yazi>
              </View>
            </Tabela>
            <Pressable onPress={() => setAraMola(null)} accessibilityRole="button" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Yazi kalinlik="kalin" style={{ color: renk.vurgu }}>Vazgeç, plana dön</Yazi>
            </Pressable>
          </View>
        ) : (
          <Tabela tur="sarj" yaricap={14}>
            <View style={{ gap: 10, paddingVertical: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}>
                  <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 15 }}>Sonraki mola</Yazi>
                  <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 28, marginTop: 2 }}>{sonraki?.ad ?? '[TESİS ADI]'}</Yazi>
                </View>
                <Ikon ad="yukari" boyut={40} kalinlik={2.4} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 14 }}>
                <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 56, lineHeight: 60 }}>48 km</Yazi>
                <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 18 }}>32 dk</Yazi>
              </View>
              {sonraki?.yemek ? (
                <View style={{ alignSelf: 'flex-start', backgroundColor: renk.yemek, borderRadius: 8, borderWidth: 2, borderColor: renk.beyaz, paddingHorizontal: 12, paddingVertical: 6 }}>
                  <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 15 }}>Şarj + yemek</Yazi>
                </View>
              ) : null}
            </View>
          </Tabela>
        )}

        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
            <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 44, lineHeight: 48 }}>%{batarya}</Yazi>
            <Yazi style={{ flex: 1, textAlign: 'right', fontSize: 16, color: renk.koyuSoluk }}>
              {araMola ? 'yeni mola için tahmin henüz yok' : 'molaya tahminen %41 ile varırsın'}
            </Yazi>
          </View>
          <BataryaSeridi yuzde={batarya} />
        </View>

        {gezi ? (
          <Tabela tur="gezi" yaricap={14}>
            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Ikon ad="gezi" boyut={26} />
                <View style={{ flex: 1 }}>
                  <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 18 }}>{gezi.ad}</Yazi>
                  <Yazi style={{ ...beyaz, fontSize: 14, marginTop: 2 }}>{geziMetni}</Yazi>
                </View>
                <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 22 }}>12 km</Yazi>
              </View>
              {geziDurumu === 'sor' ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable onPress={() => setGeziDurumu('ugra')} accessibilityRole="button" style={{ flex: 1, minHeight: 44, borderRadius: 9, backgroundColor: renk.beyaz, alignItems: 'center', justifyContent: 'center' }}>
                    <Yazi kalinlik="ekstra">Uğrayalım</Yazi>
                  </Pressable>
                  <Pressable onPress={() => setGeziDurumu('gec')} accessibilityRole="button" style={{ flex: 1, minHeight: 44, borderRadius: 9, borderWidth: 2, borderColor: renk.beyaz, alignItems: 'center', justifyContent: 'center' }}>
                    <Yazi kalinlik="kalin" style={beyaz}>Bu sefer geç</Yazi>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </Tabela>
        ) : null}

        <View style={{ gap: 12, marginTop: 'auto' }}>
          <Link href="/aciktim" asChild>
            <Pressable accessibilityRole="button">
              <Tabela tur="yemek" yaricap={16}>
                <View style={{ height: 72, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 8 }}>
                  <Ikon ad="yemek" boyut={34} />
                  <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 26 }}>Acıktım</Yazi>
                </View>
              </Tabela>
            </Pressable>
          </Link>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <KucukButon ikon="kahve" etiket="Kahve" onPress={yakinda('Kahve önerileri')} />
            <Link href="/tuvalet" asChild>
              <KucukButon ikon="tuvalet" etiket="Tuvalet" />
            </Link>
            <KucukButon ikon="simsek" etiket="Şarj" onPress={yakinda('Şarj önerileri')} />
          </View>
          <Pressable onPress={yakinda('Sesli sorma')} accessibilityRole="button" accessibilityLabel="Sesli sor" style={{ height: 60, borderRadius: 30, backgroundColor: renk.vurgu, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <Ikon ad="mikrofon" boyut={22} renk={renk.asfalt} kalinlik={2.2} />
            <Yazi kalinlik="kalin" style={{ fontSize: 17 }}>Sesli sor</Yazi>
          </Pressable>
          <Bildirim koyu metin={bildirim} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
