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
import { gecildi, kalanDk, rotadanCikti, yuzdeSonra } from '../src/lib/konum';
import { useKonumTakibi } from '../src/lib/useKonumTakibi';
import { ornekYolUyarilari } from '../src/data/ornek';
import { PlanHatasi, planiCikar, yolUyarilari } from '../src/api';
import { siradakiUyari } from '../src/lib/yolUyarisi';
import { yedekMetni } from '../src/lib/yedek';
import { saatEkle, sureMetni } from '../src/lib/sure';
import { onIsitmaZamaniGeldi } from '../src/lib/cikis';
import { EvdbBaglantisi } from '../src/components/EvdbBaglantisi';
import type { YolUyarisi } from '../src/data/tipler';
import { renk, telefonGenisligi, yazi } from '../src/theme';

const beyaz = { color: renk.beyaz };
const EN_AZ_MOLA_YUZDE = 15; // altı: sarı uyarı
const ON_ISITMA_DK = 20;
const YEDEK_EN_AZ_YUZDE = 10; // sunucunun "yeter" payı (ACIL_VARIS_YUZDE)
// Türkiye saati (UTC+3).
const trSaati = (an: Date) => new Date(an.getTime() + 3 * 3600_000).toISOString().slice(11, 16);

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
  const { plan, setPlan, tercihler, araMola, setAraMola, arac, yol, batarya, menzilKm, setElleYuzde, elleGirildi } = usePlan();
  useKonumTakibi();
  const [yuzdeMetni, setYuzdeMetni] = useState(''); // yolda elle güncellenen batarya
  const [yuzdeAcik, setYuzdeAcik] = useState(false);
  const [simdi, setSimdi] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setSimdi(new Date()), 10_000);
    return () => clearInterval(t);
  }, []);
  const [bildirim, setBildirim] = useState<string | null>(null);
  const [geziDurumu, setGeziDurumu] = useState<'sor' | 'ugra' | 'gec'>('sor');
  const [planlaniyor, setPlanlaniyor] = useState(false);
  const [planHatasi, setPlanHatasi] = useState<string | null>(null);

  const konumKm = yol.km;
  const canliKonum = konumKm != null;

  // Rota yoksa (örnek ya da kayıtlı plan) örnek uyarı; rota varsa yalnızca gerçek olaylar.
  const rota = plan?.rota;
  const [canli, setCanli] = useState<{ km: number; liste: YolUyarisi[] }>({ km: 0, liste: [] });
  useEffect(() => {
    let guncel = true;
    const km = konumKm ?? 0;
    if (rota) yolUyarilari(rota, km).then((liste) => guncel && setCanli({ km, liste }));
    return () => {
      guncel = false;
    };
  }, [rota, canliKonum]); // her km'de sorulmaz: ilk konumda bir kez daha

  const yakinda = (ne: string) => () => setBildirim(`${ne} henüz hazır değil.`);

  const gidilen = canliKonum ? Math.round(konumKm - canli.km) : 0;
  const uyari = siradakiUyari(rota ? canli.liste.map((u) => ({ ...u, ileriKm: u.ileriKm - gidilen })) : ornekYolUyarilari());

  const sonraki = plan?.duraklar.find((d) => d.tur === 'sarj' && !gecildi(d.yolKm, konumKm));
  const gezi = plan?.duraklar.find((d) => d.tur === 'gezi' && !gecildi(d.yolKm, konumKm));
  const secilen = araMola && !gecildi(araMola.yolKm, konumKm) ? araMola : null;

  const geziOnce = gezi?.gezi && sonraki && gezi.yolKm < sonraki.yolKm ? gezi.gezi.sapmaDk + gezi.gezi.geziDk : 0;
  // Canlı: şimdi + kalan yol (atlanmadıysa gezi dahil). Konum yoksa plan saati; gezi geçildiyse o kadar erken.
  const sonrakiKm = sonraki ? Math.max(0, Math.round(sonraki.yolKm - (konumKm ?? 0))) : 0;
  const surusKalan = canliKonum && sonraki && plan ? kalanDk(sonraki.yolKm - konumKm, plan) : null;
  const sonrakiDk = surusKalan == null ? null : surusKalan + (geziDurumu === 'gec' ? 0 : geziOnce);
  const sonrakiSaat =
    sonrakiDk != null
      ? trSaati(new Date(simdi.getTime() + sonrakiDk * 60_000))
      : sonraki
        ? saatEkle(sonraki.varisSaati, -(geziDurumu === 'gec' ? geziOnce : 0))
        : '';
  const varisDk = canliKonum && plan?.toplamKm ? kalanDk(plan.toplamKm - konumKm, plan) : null;
  const varisSaati = varisDk != null ? trSaati(new Date(simdi.getTime() + varisDk * 60_000)) : plan?.varisSaati;

  // Sıradaki hedefe (mola, yoksa varış) tahmini yüzde. Konum yoksa planın değeri.
  const hedefKm = sonraki?.yolKm ?? plan?.toplamKm;
  const hedefYuzde = canliKonum
    ? hedefKm != null
      ? yuzdeSonra(batarya, hedefKm - konumKm, menzilKm)
      : null
    : sonraki?.sarj
      ? sonraki.sarj.baslangicYuzde
      : (plan?.varisYuzde ?? null);
  const dusuk = canliKonum && hedefYuzde != null && hedefYuzde < EN_AZ_MOLA_YUZDE;
  // Yedek yalnızca önümüzde, moladan uzak değilse ve oraya payla yetişiliyorsa önerilir.
  const yedekKm = sonraki?.yedek && sonraki.yedek.farkKm <= 0 ? Math.round(sonraki.yolKm + sonraki.yedek.farkKm - (konumKm ?? 0)) : 0;

  const yedekVar = yedekKm > 0 && yuzdeSonra(batarya, yedekKm, menzilKm) >= YEDEK_EN_AZ_YUZDE;

  const onIsitma = canliKonum
    ? !!sonraki?.onIsitmaZamani && sonrakiDk != null && sonrakiDk <= ON_ISITMA_DK
    : !!plan?.duraklar.some((d) => d.onIsitmaZamani && onIsitmaZamaniGeldi(d.onIsitmaZamani, simdi));

  const disarida = rotadanCikti(yol, simdi.getTime());
  async function yenidenPlanla() {
    if (!yol.nokta) return;
    setPlanlaniyor(true);
    setPlanHatasi(null);
    try {
      setPlan(
        await planiCikar(
          { ...tercihler, nereden: 'Bulunduğun konum', neredenYer: undefined, neredenKonum: yol.nokta, cikisGunu: 'simdi', cikisYuzde: Math.max(1, batarya) },
          arac,
        ),
      );
      setGeziDurumu('sor');
    } catch (e) {
      setPlanHatasi(
        !(e instanceof PlanHatasi)
          ? 'Plan çıkarılamadı. Tekrar dene.'
          : e.tur === 'sarj-yetmiyor' // sunucunun metni yola çıkmamış sürücü için
            ? `%${batarya} ile yeni rotadaki ilk istasyona güvenle yetişemiyorsun. Önce yakındaki bir istasyonda şarj et.`
            : e.message,
      );
    } finally {
      setPlanlaniyor(false);
    }
  }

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
        {disarida ? (
          <View role="alert" style={{ ...kart, borderWidth: 2, borderColor: renk.vurgu, padding: 14, gap: 10 }}>
            <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 20 }}>Rotadan çıktın</Yazi>
            {planHatasi ? <Yazi style={{ fontSize: 14, color: renk.hata }}>{planHatasi}</Yazi> : null}
            <Pressable onPress={yenidenPlanla} disabled={planlaniyor} accessibilityRole="button" style={{ minHeight: 48, borderRadius: 10, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' }}>
              <Yazi kalinlik="ekstra" style={{ color: renk.zemin }}>{planlaniyor ? 'Planlanıyor…' : 'Yeniden planla'}</Yazi>
            </Pressable>
          </View>
        ) : null}

        {secilen ? (
          <View style={{ gap: 10 }}>
            <Tabela tur={secilen.sarj ? 'sarj' : 'yemek'} yaricap={14}>
              <View style={{ gap: 10, paddingVertical: 4 }}>
                <View>
                  <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 15 }}>Sonraki mola · senin seçtiğin</Yazi>
                  <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 28, marginTop: 2 }}>{secilen.ad}</Yazi>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 14 }}>
                  <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 56, lineHeight: 60 }}>{canliKonum ? Math.max(0, Math.round(secilen.yolKm - konumKm)) : secilen.ileriKm}<Yazi kalinlik="kalin" style={{ ...beyaz, fontSize: 22 }}> km</Yazi></Yazi>
                  <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 18 }}>{secilen.sapma}</Yazi>
                </View>
                <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 15 }}>{secilen.sarj ? `Şarj + ${secilen.tur.toLocaleLowerCase('tr-TR')}` : secilen.tur}</Yazi>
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
                <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 56, lineHeight: 60 }}>{canliKonum ? sonrakiKm : sonraki.yolKm}<Yazi kalinlik="kalin" style={{ ...beyaz, fontSize: 22 }}> km</Yazi></Yazi>
                <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 18 }}>{sonrakiDk != null ? `${sureMetni(sonrakiDk)} · varış ${sonrakiSaat}` : `çıkıştan · varış ${sonrakiSaat}`}</Yazi>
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
            <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 22 }}>{plan.duraklar.some((d) => d.tur === 'sarj') ? 'Sırada şarj molası yok' : 'Şarj molası gerekmiyor'}</Yazi>
            <Yazi style={{ ...beyaz, fontSize: 15, marginTop: 4 }}>Tahmini varış {varisSaati}</Yazi>
          </Tabela>
        )}

        {dusuk ? (
          <View role="alert" style={{ marginTop: -10, borderWidth: 2, borderColor: renk.vurgu, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, gap: 6 }}>
            <Yazi kalinlik="ekstra" style={{ color: renk.vurgu }}>
              Tahmine göre {sonraki ? 'molaya' : 'varışa'} %{hedefYuzde} ile varırsın.
              {yedekVar ? ` Yedek: ${sonraki!.yedek!.ad}, ${yedekKm} km.` : ''}
            </Yazi>
            {yedekVar ? null : (
              <Link href="/sarj" asChild>
                <Pressable accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Yazi kalinlik="kalin" style={{ ...beyaz, textDecorationLine: 'underline' }}>En yakın hızlı istasyonu bul</Yazi>
                </Pressable>
              </Link>
            )}
          </View>
        ) : null}

        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
            <Pressable onPress={() => setYuzdeAcik(!yuzdeAcik)} accessibilityRole="button" accessibilityLabel={`Batarya yüzde ${batarya}, güncelle`}>
              <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 44, lineHeight: 48, textDecorationLine: 'underline', textDecorationColor: renk.cizgiGri }}>%{batarya}</Yazi>
            </Pressable>
            <Yazi style={{ flex: 1, textAlign: 'right', fontSize: 16, color: renk.soluk }}>
              {elleGirildi && !canliKonum
                ? 'elle güncellendi · yeni tahmin için planı yeniden çıkar'
                : secilen
                  ? 'yeni mola için tahmin henüz yok'
                  : hedefYuzde == null
                    ? ''
                    : sonraki
                      ? `molada tahmini %${hedefYuzde}`
                      : `varışa tahminen %${hedefYuzde} kalır`}
            </Yazi>
          </View>
          <BataryaSeridi yuzde={batarya} />
          {yuzdeAcik ? (
            <TextInput
              value={yuzdeMetni}
              onChangeText={(v) => {
                const metin = v.replace(/\D/g, '').slice(0, 3);
                setYuzdeMetni(metin);
                const n = Number(metin);
                setElleYuzde(n >= 1 && n <= 100 ? n : null);
              }}
              onSubmitEditing={() => setYuzdeAcik(false)}
              inputMode="numeric"
              autoFocus
              accessibilityLabel="Şu anki batarya yüzdesi"
              placeholder="Şu anki batarya (%)"
              placeholderTextColor={renk.soluk}
              style={{ minHeight: 48, borderWidth: 2, borderColor: renk.cizgiKoyu, borderRadius: 10, paddingHorizontal: 12, color: renk.beyaz, fontFamily: yazi.orta, fontSize: 17 }}
            />
          ) : null}
          {!yol.nokta ? (
            <Yazi style={{ fontSize: 13, color: renk.soluk }}>Konum kapalı: değerler plana göre.</Yazi>
          ) : canliKonum ? (
            <Yazi style={{ fontSize: 13, color: renk.soluk }}>Tahmini değer; planlı molalarda şarj ettiğin varsayılır.</Yazi>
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
                  {gezi.konum ? <Yazi style={{ ...beyaz, fontSize: 12, marginTop: 2 }}>Google Maps</Yazi> : null}
                </View>
                <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 22 }}>{Math.max(0, Math.round(gezi.yolKm - (konumKm ?? 0)))} km</Yazi>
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
