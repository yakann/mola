// Telefon, yolda: bir bakışta okunur; her şey tek dokunuş.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, TextInput, View, type PressableProps } from 'react-native';
import { Link, Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Tabela } from '../src/components/Tabela';
import { Ikon, type IkonAdi } from '../src/components/Ikon';
import { Bildirim, kart, Yazi } from '../src/components/Ogeler';
import { usePlan } from '../src/state/plan';
import { ornekYolUyarilari } from '../src/data/ornek';
import { yolUyarilari } from '../src/api';
import { siradakiUyari } from '../src/lib/yolUyarisi';
import { yedekMetni } from '../src/lib/yedek';
import { saatEkle } from '../src/lib/sure';
import { onIsitmaZamaniGeldi } from '../src/lib/cikis';
import { EvdbBaglantisi } from '../src/components/EvdbBaglantisi';
import type { YolUyarisi } from '../src/data/tipler';
import { renk, telefonGenisligi, yazi } from '../src/theme';

const beyaz = { color: renk.beyaz };

// Kalan özellikler (onPress, href, ref) Pressable'a geçer: <Link asChild> bunları kullanır.
function KucukButon({ ikon, etiket, ...diger }: PressableProps & { ikon: IkonAdi; etiket: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...diger}
      style={{ flex: 1, height: 72, ...kart, alignItems: 'center', justifyContent: 'center', gap: 6 }}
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
          <View key={i} style={{ flex: 1, height: 8, borderRadius: 2, backgroundColor: dolu || yarim ? renk.vurgu : renk.cizgiKoyu, opacity: yarim ? 0.45 : 1 }} />
        );
      })}
    </View>
  );
}

// Yol çalışması / kaza uyarısı. Sarı çerçeve: dikkat; tabela renkleri molalara ayrılı.
const UYARI_ADI = { kaza: 'Kaza', calisma: 'Yol çalışması', kapali: 'Yol kapalı' };

function UyariKutusu({ u, ornek }: { u: YolUyarisi; ornek: boolean }) {
  return (
    <View role="status" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: renk.kart, borderWidth: 2, borderColor: renk.vurgu, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 }}>
      <Ikon ad="uyari" boyut={26} renk={renk.vurgu} />
      <View style={{ flex: 1 }}>
        <Yazi kalinlik="ekstra" style={beyaz}>{UYARI_ADI[u.tur]} · {u.ileriKm} km ileride</Yazi>
        <Yazi style={{ fontSize: 14, color: renk.soluk, marginTop: 2 }}>
          {u.yer} · {u.gecikmeDk == null ? 'gecikme bilinmiyor' : `tahminen +${u.gecikmeDk} dk`}
        </Yazi>
        <Yazi style={{ fontSize: 13, color: renk.soluk, marginTop: 2 }}>{ornek ? 'Örnek uyarı · canlı trafik verisi yok' : 'TomTom trafik bilgisi'}</Yazi>
      </View>
    </View>
  );
}

export default function Yolda() {
  const { plan, araMola, setAraMola, arac } = usePlan();
  const [elleYuzde, setElleYuzde] = useState<string | null>(null); // yolda elle güncellenen batarya
  const [yuzdeAcik, setYuzdeAcik] = useState(false);
  const [simdi, setSimdi] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setSimdi(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const [bildirim, setBildirim] = useState<string | null>(null);
  const [geziDurumu, setGeziDurumu] = useState<'sor' | 'ugra' | 'gec'>('sor');

  // Rota yoksa (örnek ya da kayıtlı plan) örnek uyarı; rota varsa yalnızca gerçek olaylar.
  const rota = plan?.rota;
  const [canli, setCanli] = useState<YolUyarisi[]>([]);
  useEffect(() => {
    let guncel = true;
    if (rota) yolUyarilari(rota).then((u) => guncel && setCanli(u));
    return () => {
      guncel = false;
    };
  }, [rota]);

  const yakinda = (ne: string) => () => setBildirim(`${ne} henüz hazır değil.`);

  // Konum ve araç verisi henüz yok: ekran, planın çıkış anını gösterir.
  const girilen = Number(elleYuzde);
  const guncellendi = girilen >= 1 && girilen <= 100;
  const batarya = guncellendi ? Math.round(girilen) : (plan?.cikisYuzde ?? 0);
  const onIsitma = plan?.duraklar.some((d) => d.onIsitmaZamani && onIsitmaZamaniGeldi(d.onIsitmaZamani, simdi));
  const uyari = siradakiUyari(rota ? canli : ornekYolUyarilari());
  const sonraki = plan?.duraklar.find((d) => d.tur === 'sarj');
  const gezi = plan?.duraklar.find((d) => d.tur === 'gezi');
  // Gezi sonraki moladan önceyse ve geçildiyse o kadar erken varılır.
  const atlananDk = geziDurumu === 'gec' && gezi?.gezi && sonraki && gezi.yolKm < sonraki.yolKm ? gezi.gezi.sapmaDk + gezi.gezi.geziDk : 0;
  const sonrakiSaat = sonraki ? saatEkle(sonraki.varisSaati, -atlananDk) : '';
  const geziMetni = {
    sor: gezi?.gezi ? `Yol üstünde · +${gezi.gezi.sapmaDk} dk sapma, ${gezi.gezi.geziDk} dk gezi` : '',
    ugra: gezi?.gezi ? `Planında · ${gezi.gezi.sapmaDk + gezi.gezi.geziDk} dk saatlere dahil` : '',
    gec: gezi?.gezi ? `Geçildi · yaklaşık ${gezi.gezi.sapmaDk + gezi.gezi.geziDk} dk kazandın` : '',
  }[geziDurumu];

  if (!plan) return <Redirect href="/" />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: renk.zemin }}>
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
                  <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 56, lineHeight: 60 }}>{araMola.ileriKm}<Yazi kalinlik="kalin" style={{ ...beyaz, fontSize: 22 }}> km</Yazi></Yazi>
                  <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 18 }}>{araMola.sapma}</Yazi>
                </View>
                <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 15 }}>{araMola.sarj ? `Şarj + ${araMola.tur.toLocaleLowerCase('tr-TR')}` : araMola.tur}</Yazi>
              </View>
            </Tabela>
            <Pressable onPress={() => setAraMola(null)} accessibilityRole="button" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Yazi kalinlik="kalin" style={{ color: renk.vurgu }}>Vazgeç, plana dön</Yazi>
            </Pressable>
          </View>
        ) : sonraki ? (
          <Tabela tur="sarj" yaricap={14}>
            <View style={{ gap: 10, paddingVertical: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}>
                  <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 15 }}>Sonraki mola</Yazi>
                  <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 28, marginTop: 2 }}>{sonraki.ad}</Yazi>
                </View>
                <Ikon ad="yukari" boyut={40} kalinlik={2.4} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 14 }}>
                <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 56, lineHeight: 60 }}>{sonraki.yolKm}<Yazi kalinlik="kalin" style={{ ...beyaz, fontSize: 22 }}> km</Yazi></Yazi>
                <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 18 }}>çıkıştan · varış {sonrakiSaat}</Yazi>
              </View>
              {sonraki.yemek ? (
                <View style={{ alignSelf: 'flex-start', backgroundColor: renk.yemek, borderRadius: 8, borderWidth: 2, borderColor: renk.beyaz, paddingHorizontal: 12, paddingVertical: 6 }}>
                  <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 15 }}>Şarj + yemek</Yazi>
                </View>
              ) : null}
              {sonraki.yedek ? <Yazi style={{ ...beyaz, fontSize: 13 }}>{yedekMetni(sonraki.yedek)}</Yazi> : null}
            </View>
          </Tabela>
        ) : (
          <Tabela tur="sarj" yaricap={14}>
            <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 22 }}>Şarj molası gerekmiyor</Yazi>
            <Yazi style={{ ...beyaz, fontSize: 15, marginTop: 4 }}>Tahmini varış {plan.varisSaati}</Yazi>
          </Tabela>
        )}

        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
            <Pressable onPress={() => setYuzdeAcik(!yuzdeAcik)} accessibilityRole="button" accessibilityLabel={`Batarya yüzde ${batarya}, güncelle`}>
              <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 44, lineHeight: 48, textDecorationLine: 'underline', textDecorationColor: renk.cizgiGri }}>%{batarya}</Yazi>
            </Pressable>
            <Yazi style={{ flex: 1, textAlign: 'right', fontSize: 16, color: renk.soluk }}>
              {guncellendi
                ? 'elle güncellendi · yeni tahmin için planı yeniden çıkar'
                : araMola
                ? 'yeni mola için tahmin henüz yok'
                : sonraki?.sarj
                  ? `molada tahmini %${sonraki.sarj.baslangicYuzde}`
                  : plan.varisYuzde != null
                    ? `varışa tahminen %${plan.varisYuzde} kalır`
                    : ''}
            </Yazi>
          </View>
          <BataryaSeridi yuzde={batarya} />
          {yuzdeAcik ? (
            <TextInput
              value={elleYuzde ?? ''}
              onChangeText={(v) => setElleYuzde(v.replace(/\D/g, '').slice(0, 3))}
              onSubmitEditing={() => setYuzdeAcik(false)}
              inputMode="numeric"
              autoFocus
              accessibilityLabel="Şu anki batarya yüzdesi"
              placeholder="Şu anki batarya (%)"
              placeholderTextColor={renk.soluk}
              style={{ minHeight: 48, borderWidth: 2, borderColor: renk.cizgiKoyu, borderRadius: 10, paddingHorizontal: 12, color: renk.beyaz, fontFamily: yazi.orta, fontSize: 17 }}
            />
          ) : null}
        </View>

        {onIsitma ? (
          <View role="status" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 2, borderColor: renk.vurgu, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 }}>
            <Ikon ad="termometre" boyut={22} renk={renk.vurgu} />
            <Yazi kalinlik="ekstra" style={{ ...beyaz, flex: 1 }}>Batarya ön ısıtmayı şimdi aç</Yazi>
          </View>
        ) : null}

        {uyari ? <UyariKutusu u={uyari} ornek={!rota} /> : null}

        {gezi ? (
          <Tabela tur="gezi" yaricap={14}>
            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Ikon ad="gezi" boyut={26} />
                <View style={{ flex: 1 }}>
                  <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 18 }}>{gezi.ad}</Yazi>
                  <Yazi style={{ ...beyaz, fontSize: 14, marginTop: 2 }}>{geziMetni}</Yazi>
                </View>
                <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 22 }}>{gezi.yolKm} km</Yazi>
              </View>
              {geziDurumu === 'sor' ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable onPress={() => setGeziDurumu('ugra')} accessibilityRole="button" style={{ flex: 1, minHeight: 44, borderRadius: 9, backgroundColor: renk.beyaz, alignItems: 'center', justifyContent: 'center' }}>
                    <Yazi kalinlik="ekstra" style={{ color: renk.zemin }}>Uğrayalım</Yazi>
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
                <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 8 }}>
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
            <Link href="/sarj" asChild>
              <KucukButon ikon="simsek" etiket="Şarj" />
            </Link>
          </View>
          <Pressable onPress={yakinda('Sesli sorma')} accessibilityRole="button" accessibilityLabel="Sesli sor" style={{ height: 56, borderRadius: 28, backgroundColor: renk.vurgu, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <Ikon ad="mikrofon" boyut={22} renk={renk.zemin} kalinlik={2.2} />
            <Yazi kalinlik="ekstra" style={{ fontSize: 17, color: renk.zemin }}>Sesli sor</Yazi>
          </Pressable>
          <Bildirim metin={bildirim} />
          {arac.evdbUrl ? <EvdbBaglantisi url={arac.evdbUrl} /> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
