// Telefon, yolda: bir bakışta okunur; her şey tek dokunuş.
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View, type PressableProps } from 'react-native';
import { Link, Redirect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Rozet, Tabela, type TabelaTuru } from '../src/components/Tabela';
import { Harita } from '../src/components/Harita';
import { SERIT_BINME } from '../src/components/haritaTipi';
import { Ikon, type IkonAdi } from '../src/components/Ikon';
import { Bildirim, Yazi } from '../src/components/Ogeler';
import { usePlan } from '../src/state/plan';
import { gecildi, kalanDk, rotadanCikti, yuzdeSonra } from '../src/lib/konum';
import { variyor } from '../src/lib/yolculuk';
import { useKonumTakibi } from '../src/lib/useKonumTakibi';
import { ornekYolUyarilari } from '../src/data/ornek';
import { PlanHatasi, planiCikar, yolUyarilari } from '../src/api';
import { siradakiUyari } from '../src/lib/yolUyarisi';
import { yedekMetni } from '../src/lib/yedek';
import { dinlenmeMetni, saatEkle, sureMetni } from '../src/lib/sure';
import { onIsitmaZamaniGeldi } from '../src/lib/cikis';
import { LpgBildirimi } from '../src/components/LpgBildirimi';
import { EvdbBaglantisi } from '../src/components/EvdbBaglantisi';
import type { YolUyarisi } from '../src/data/tipler';
import { dokunma, rozet, telefonGenisligi, yazi, useTema } from '../src/theme';

const beyaz = { color: rozet.beyaz }; // renkli zemin üstündeki yazı
const GEZI_YAKIN_KM = 50; // canlı konumda görülecek yer kartı bu kadar kala çıkar (varsayım)
const EN_AZ_MOLA_YUZDE = 15; // altı: sarı uyarı
const EN_AZ_DEPO_YUZDE = 20; // yakıtlı araçta aynı uyarı (server/yakit.py PAY_YUZDE)
const ON_ISITMA_DK = 20;
const YEDEK_EN_AZ_YUZDE = 10; // sunucunun "yeter" payı (ACIL_VARIS_YUZDE)
// Türkiye saati (UTC+3).
const trSaati = (an: Date) => new Date(an.getTime() + 3 * 3600_000).toISOString().slice(11, 16);

// Kalan özellikler (onPress, href, ref) Pressable'a geçer: <Link asChild> bunları kullanır.
function KucukButon({ ikon, etiket, ...diger }: PressableProps & { ikon: IkonAdi; etiket: string }) {
  const { renk, kart } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      {...diger}
      style={{ flex: 1, height: 64, ...kart, alignItems: 'center', justifyContent: 'center', gap: 4 }}
    >
      <Ikon ad={ikon} boyut={22} renk={renk.yazi} />
      <Yazi kalinlik="kalin" style={{ fontSize: 15 }}>{etiket}</Yazi>
    </Pressable>
  );
}

function MolaBasligi({ tur, ikon, ust, ad }: { tur: TabelaTuru; ikon: IkonAdi; ust: string; ad: string }) {
  const { renk } = useTema();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Rozet tur={tur}>
        <Ikon ad={ikon} boyut={17} kalinlik={2.6} />
      </Rozet>
      <View style={{ flex: 1 }}>
        <Yazi style={{ fontSize: 13, color: renk.soluk }}>{ust}</Yazi>
        <Yazi kalinlik="ekstra" style={{ fontSize: 18, lineHeight: 23 }}>{ad}</Yazi>
      </View>
    </View>
  );
}

// Büyük km, yanında süre; sağda varış saati.
function Uzaklik({ km, yan, varis }: { km: number; yan: string; varis?: string }) {
  const { renk } = useTema();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 6 }}>
        <Yazi kalinlik="ekstra" style={{ fontSize: 52, lineHeight: 58 }}>{km}</Yazi>
        <Yazi kalinlik="kalin">km</Yazi>
        <Yazi style={{ color: renk.soluk }}>· {yan}</Yazi>
      </View>
      {varis ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Yazi style={{ fontSize: 12, color: renk.soluk }}>varış</Yazi>
          <Yazi kalinlik="ekstra" style={{ fontSize: 24 }}>{varis}</Yazi>
        </View>
      ) : null}
    </View>
  );
}

// Tek çubuk: dolu kısım şimdiki yüzde, ince dikey çizgi hedefte tahmini yüzde.
function BataryaCubugu({ yuzde, hedef, ne }: { yuzde: number; hedef: number | null; ne: string }) {
  const { renk } = useTema();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={`${ne} şimdi yüzde ${yuzde}${hedef == null ? '' : `, hedefte tahmini yüzde ${hedef}`}`} style={{ height: 10, borderRadius: 5, backgroundColor: renk.kartSecili, marginVertical: 3 }}>
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(100, yuzde)}%`, borderRadius: 5, backgroundColor: renk.vurgu }} />
      {hedef == null ? null : <View style={{ position: 'absolute', left: `${Math.min(99, hedef)}%`, top: -3, width: 2, height: 16, backgroundColor: renk.yazi }} />}
    </View>
  );
}

// Yol çalışması / kaza uyarısı: kartın altında tek satır.
const UYARI_ADI = { kaza: 'Kaza', calisma: 'Yol çalışması', kapali: 'Yol kapalı' };

function UyariSatiri({ u, ornek }: { u: YolUyarisi; ornek: boolean }) {
  const { renk } = useTema();
  return (
    <View role="status" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 }}>
      <Ikon ad="uyari" boyut={18} renk={renk.uyari} kalinlik={2.2} />
      <Yazi style={{ flex: 1, fontSize: 14, color: renk.solukAcik }}>
        <Yazi kalinlik="ekstra" style={{ fontSize: 14 }}>{UYARI_ADI[u.tur]}</Yazi>
        {` · ${u.ileriKm} km ileride${u.gecikmeDk == null ? '' : ` · +${u.gecikmeDk} dk`} · ${ornek ? 'örnek' : 'TomTom'}`}
      </Yazi>
    </View>
  );
}

export default function Yolda() {
  const { renk, kart, baglanti } = useTema();
  const { plan, setPlan, tercihler, araMola, setAraMola, arac, yakit, yol, batarya, menzilKm, setElleYuzde, elleGirildi, yolculukSuruyor, yolculukBitir } = usePlan();
  const router = useRouter();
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

  const yakitli = !!plan?.yakitTipi;
  const ne = yakitli ? 'Depo' : 'Batarya';
  const molaTuru = yakitli ? 'yakit' : 'sarj';
  const molaIkonu = yakitli ? 'pompa' : 'simsek';
  const molaAdi = yakitli ? 'yakıt' : 'şarj';
  const enAz = yakitli ? EN_AZ_DEPO_YUZDE : EN_AZ_MOLA_YUZDE;
  const sonraki = plan?.duraklar.find((d) => d.tur === molaTuru && !gecildi(d.yolKm, konumKm));
  // Sıradaki yakıt ya da şarj molasından önceki dinlenme.
  const dinlenme = plan?.duraklar.find((d) => d.tur === 'dinlenme' && !gecildi(d.yolKm, konumKm) && (!sonraki || d.yolKm < sonraki.yolKm));
  const gezi = plan?.duraklar.find((d) => d.tur === 'gezi' && !gecildi(d.yolKm, konumKm));
  const secilen = araMola && !gecildi(araMola.yolKm, konumKm) ? araMola : null;

  // Yolculuk kaydı: hedefe 1 km kala kendiliğinden, ya da "Yolculuğu bitir" ile. Atlanan görülecek yer sayılmaz.
  const atlananGezi = useRef<string[]>([]);
  const [kaydedildi, setKaydedildi] = useState(false);
  const yolculuguBitir = () => {
    yolculukBitir(atlananGezi.current);
    setKaydedildi(true);
  };
  useEffect(() => {
    if (yolculukSuruyor && plan && variyor(plan, konumKm)) yolculuguBitir();
  });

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
    : (sonraki?.sarj ?? sonraki?.yakit)
      ? (sonraki!.sarj ?? sonraki!.yakit)!.baslangicYuzde
      : (plan?.varisYuzde ?? null);
  const dusuk = canliKonum && hedefYuzde != null && hedefYuzde < enAz;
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
          yakitli ? yakit : null,
        ),
      );
      setGeziDurumu('sor');
    } catch (e) {
      setPlanHatasi(
        !(e instanceof PlanHatasi)
          ? 'Plan çıkarılamadı. Tekrar dene.'
          : e.tur === 'sarj-yetmiyor' || e.tur === 'yakit-yetmiyor' // sunucunun metni yola çıkmamış sürücü için
            ? `%${batarya} ile yeni rotadaki ilk istasyona güvenle yetişemiyorsun. Önce yakındaki bir istasyonda ${yakitli ? 'yakıt al' : 'şarj et'}.`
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

  const geziKm = gezi ? Math.max(0, Math.round(gezi.yolKm - (konumKm ?? 0))) : 0;
  const geziGoster = !!gezi && (!canliKonum || geziKm <= GEZI_YAKIN_KM);
  // Elle girilen yüzdeyle plan tahmini artık uyuşmuyor; rotadan çıkınca da km donar: o durumda ne çizgi ne güvence.
  const tahminEski = elleGirildi && !canliKonum;
  const hedef = secilen || tahminEski || disarida ? null : hedefYuzde;
  const hedefEtiketi = sonraki ? 'Molada' : 'Varışta';
  const gerekliMi = plan.duraklar.some((d) => d.tur === molaTuru);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: renk.zemin }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, width: '100%', maxWidth: telefonGenisligi, alignSelf: 'center' }}>
        <View style={{ height: 210 }}>
          <Harita
            serit
            yukseklik={210}
            duraklar={secilen ? [] : sonraki ? [sonraki] : []}
            araMola={secilen}
            konum={yol.nokta}
            nereden={plan.nereden}
            nereye={plan.nereye}
            rota={plan.rota?.cizgi}
          />
        </View>

        <View style={{ flexGrow: 1, gap: 14, paddingHorizontal: 16, paddingBottom: 18, marginTop: -SERIT_BINME }}>
          <View accessibilityLabel="Sonraki mola" style={{ ...kart, borderRadius: 18, padding: 16, gap: 12, boxShadow: '0 8px 24px rgba(0,0,0,.14)' }}>
            {secilen ? (
              <>
                <MolaBasligi tur={secilen.sarj ? 'sarj' : secilen.yakit ? 'yakit' : 'yemek'} ikon={secilen.sarj ? 'simsek' : secilen.yakit ? 'pompa' : 'yemek'} ust="Sonraki mola · senin seçtiğin" ad={secilen.ad} />
                <Uzaklik km={canliKonum ? Math.max(0, Math.round(secilen.yolKm - konumKm)) : secilen.ileriKm} yan={secilen.sapma} />
                <Yazi kalinlik="orta" style={{ fontSize: 14 }}>{secilen.sarj || secilen.yakit ? `${secilen.sarj ? 'Şarj' : 'Yakıt'} + ${secilen.tur.toLocaleLowerCase('tr-TR')}` : secilen.tur}</Yazi>
              </>
            ) : sonraki ? (
              <>
                <MolaBasligi tur={molaTuru} ikon={molaIkonu} ust={`Sonraki ${molaAdi} molası · tahmini`} ad={sonraki.ad} />
                <Uzaklik km={canliKonum ? sonrakiKm : sonraki.yolKm} yan={sonrakiDk != null ? sureMetni(sonrakiDk) : 'çıkıştan'} varis={sonrakiSaat} />
                {sonraki.yemek ? <Yazi kalinlik="orta" style={{ fontSize: 14 }}>{yakitli ? 'Yakıt' : 'Şarj'} + yemek</Yazi> : null}
                {sonraki.yakit?.lpg ? <LpgBildirimi key={sonraki.id} id={sonraki.id} durum={sonraki.yakit.lpg} /> : null}
              </>
            ) : (
              <>
                <MolaBasligi tur={molaTuru} ikon={molaIkonu} ust="Tahmini varış" ad={gerekliMi ? `Sırada ${molaAdi} molası yok` : `${yakitli ? 'Yakıt' : 'Şarj'} molası gerekmiyor`} />
                <Uzaklik km={Math.max(0, Math.round((plan.toplamKm ?? 0) - (konumKm ?? 0)))} yan="kaldı" varis={varisSaati} />
              </>
            )}

            <View style={{ gap: 4 }}>
              <BataryaCubugu yuzde={batarya} hedef={hedef} ne={ne} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <Pressable onPress={() => setYuzdeAcik(!yuzdeAcik)} accessibilityRole="button" accessibilityLabel={`${ne} yüzde ${batarya}, güncelle`} style={{ minHeight: dokunma, justifyContent: 'center' }}>
                  <Yazi style={{ fontSize: 14 }}>
                    {yakitli ? 'Depo şimdi' : 'Şimdi'} <Yazi kalinlik="ekstra" style={{ fontSize: 14, ...baglanti }}>%{batarya}</Yazi>
                  </Yazi>
                </Pressable>
                {hedef == null ? null : (
                  <Yazi style={{ fontSize: 14 }}>
                    {hedefEtiketi} <Yazi kalinlik="ekstra" style={{ fontSize: 14 }}>%{hedef}</Yazi>
                  </Yazi>
                )}
              </View>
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
                  accessibilityLabel={`Şu anki ${ne.toLocaleLowerCase('tr-TR')} yüzdesi`}
                  placeholder={`Şu anki ${ne.toLocaleLowerCase('tr-TR')} (%)`}
                  placeholderTextColor={renk.soluk}
                  style={{ minHeight: 48, borderWidth: 2, borderColor: renk.cizgiKoyu, borderRadius: 10, paddingHorizontal: 12, color: renk.yazi, fontFamily: yazi.orta, fontSize: 17 }}
                />
              ) : null}
              {tahminEski ? (
                <Yazi style={{ fontSize: 13, color: renk.soluk }}>Elle güncellendi · yeni tahmin için planı yeniden çıkar.</Yazi>
              ) : secilen ? (
                <Yazi style={{ fontSize: 13, color: renk.soluk }}>Yeni mola için tahmin henüz yok.</Yazi>
              ) : !yol.nokta ? (
                <Yazi style={{ fontSize: 13, color: renk.soluk }}>Konum kapalı: değerler plana göre.</Yazi>
              ) : canliKonum ? (
                <Yazi style={{ fontSize: 13, color: renk.soluk }}>Tahmini değer; planlı molalarda {yakitli ? 'depoyu doldurduğun' : 'şarj ettiğin'} varsayılır.</Yazi>
              ) : null}
            </View>

            {dusuk || (hedef != null && hedef >= enAz) || (!secilen && sonraki?.yedek) ? (
              <View style={{ borderTopWidth: 1, borderColor: renk.cizgi, paddingTop: 10, gap: 4 }}>
                {dusuk ? (
                  <View role="alert" style={{ borderWidth: 2, borderColor: renk.uyari, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 }}>
                    <Yazi kalinlik="ekstra" style={{ fontSize: 14 }}>
                      Tahmine göre {sonraki ? `${molaAdi} molasına` : 'varışa'} %{hedefYuzde} ile varırsın.
                      {yedekVar ? ` Yedek: ${sonraki!.yedek!.ad}, ${yedekKm} km.` : ''}
                    </Yazi>
                    {yedekVar ? null : (
                      <Link href="/sarj" asChild>
                        <Pressable accessibilityRole="link" style={{ minHeight: dokunma, justifyContent: 'center' }}>
                          <Yazi kalinlik="kalin" style={{ fontSize: 14, ...baglanti }}>{yakitli ? 'En yakın akaryakıt istasyonunu bul' : 'En yakın hızlı istasyonu bul'}</Yazi>
                        </Pressable>
                      </Link>
                    )}
                  </View>
                ) : hedef != null && hedef >= enAz ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ikon ad="kalkan" boyut={14} renk={renk.guvenli} kalinlik={2.4} />
                    <Yazi kalinlik="kalin" style={{ flex: 1, fontSize: 13, color: renk.guvenli }}>Güvenli payla varman bekleniyor</Yazi>
                  </View>
                ) : null}
                {!secilen && sonraki?.yedek ? <Yazi style={{ fontSize: 13, color: renk.solukAcik }}>{yedekMetni(sonraki.yedek)}</Yazi> : null}
              </View>
            ) : null}

            {secilen ? (
              <Pressable onPress={() => setAraMola(null)} accessibilityRole="button" style={{ minHeight: dokunma, alignItems: 'center', justifyContent: 'center' }}>
                <Yazi kalinlik="kalin" style={baglanti}>Vazgeç, plana dön</Yazi>
              </Pressable>
            ) : null}
          </View>

          {dinlenme || plan.uyari ? (
            <View style={{ ...kart, padding: 14, gap: 6, ...(plan.uyari ? { borderWidth: 2, borderColor: renk.uyari } : null) }}>
              {plan.uyari ? <Yazi style={{ fontSize: 14 }}>{plan.uyari}</Yazi> : null}
              {dinlenme ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Rozet tur="dinlenme">
                    <Ikon ad="tesis" boyut={17} kalinlik={2.4} />
                  </Rozet>
                  <View style={{ flex: 1 }}>
                    <Yazi kalinlik="kalin" style={{ fontSize: 14 }}>
                      {dinlenme.ad} · {Math.max(0, Math.round(dinlenme.yolKm - (konumKm ?? 0)))} km sonra
                    </Yazi>
                    <Yazi style={{ fontSize: 13, color: renk.soluk }}>
                      {dinlenmeMetni(dinlenme.dinlenme!)}
                      {dinlenme.dinlenme!.yer ? ' · © OpenStreetMap' : ''}
                    </Yazi>
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}

          {disarida ? (
            <View role="alert" style={{ ...kart, borderWidth: 2, borderColor: renk.uyari, padding: 14, gap: 10 }}>
              <Yazi kalinlik="ekstra" style={{ fontSize: 20 }}>Rotadan çıktın</Yazi>
              {planHatasi ? <Yazi style={{ fontSize: 14, color: renk.hata }}>{planHatasi}</Yazi> : null}
              <Pressable onPress={yenidenPlanla} disabled={planlaniyor} accessibilityRole="button" style={{ minHeight: 48, borderRadius: 10, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' }}>
                <Yazi kalinlik="ekstra" style={{ color: renk.vurguUstu }}>{planlaniyor ? 'Planlanıyor…' : 'Yeniden planla'}</Yazi>
              </Pressable>
            </View>
          ) : null}

          {onIsitma ? (
            <View role="status" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 2, borderColor: renk.uyari, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 }}>
              <Ikon ad="termometre" boyut={22} renk={renk.uyari} />
              <Yazi kalinlik="ekstra" style={{ flex: 1 }}>Batarya ön ısıtmayı şimdi aç</Yazi>
            </View>
          ) : null}

          {uyari ? <UyariSatiri u={uyari} ornek={!rota} /> : null}

          {geziGoster && gezi ? (
            <Tabela tur="gezi" yaricap={14}>
              <View style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Ikon ad="gezi" boyut={26} />
                  <View style={{ flex: 1 }}>
                    <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 18 }}>{gezi.ad}</Yazi>
                    <Yazi style={{ ...beyaz, fontSize: 14, marginTop: 2 }}>{geziMetni}</Yazi>
                    {gezi.konum ? <Yazi style={{ ...beyaz, fontSize: 12, marginTop: 2 }}>Google Maps</Yazi> : null}
                  </View>
                  <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 22 }}>{geziKm} km</Yazi>
                </View>
                {geziDurumu === 'sor' ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pressable onPress={() => setGeziDurumu('ugra')} accessibilityRole="button" style={{ flex: 1, minHeight: dokunma, borderRadius: 9, backgroundColor: rozet.beyaz, alignItems: 'center', justifyContent: 'center' }}>
                      <Yazi kalinlik="ekstra" style={{ color: rozet.koyu }}>Uğrayalım</Yazi>
                    </Pressable>
                    <Pressable onPress={() => { atlananGezi.current.push(gezi.id); setGeziDurumu('gec'); }} accessibilityRole="button" style={{ flex: 1, minHeight: dokunma, borderRadius: 9, borderWidth: 2, borderColor: rozet.beyaz, alignItems: 'center', justifyContent: 'center' }}>
                      <Yazi kalinlik="kalin" style={beyaz}>Bu sefer geç</Yazi>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            </Tabela>
          ) : null}

          <View style={{ gap: 10, marginTop: 'auto' }}>
            <Link href="/aciktim" asChild>
              <Pressable accessibilityRole="button" style={{ height: 72, borderRadius: 16, backgroundColor: rozet.yemek, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20 }}>
                <Ikon ad="yemek" boyut={28} />
                <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 23 }}>Acıktım</Yazi>
              </Pressable>
            </Link>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <KucukButon ikon="kahve" etiket="Kahve" onPress={yakinda('Kahve önerileri')} />
              <Link href="/tuvalet" asChild>
                <KucukButon ikon="tuvalet" etiket="Tuvalet" />
              </Link>
              <Link href="/sarj" asChild>
                <KucukButon ikon={molaIkonu} etiket={yakitli ? 'Yakıt' : 'Şarj'} />
              </Link>
            </View>
            <Pressable onPress={yakinda('Sesli sorma')} accessibilityRole="button" accessibilityLabel="Sesli sor" style={{ height: 52, borderRadius: 26, backgroundColor: renk.vurgu, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <Ikon ad="mikrofon" boyut={20} renk={renk.vurguUstu} kalinlik={2.2} />
              <Yazi kalinlik="ekstra" style={{ color: renk.vurguUstu }}>Sesli sor</Yazi>
            </Pressable>
            <Bildirim metin={bildirim} />
            {yolculukSuruyor ? (
              <Pressable onPress={() => { yolculuguBitir(); router.push('/yolculuklar'); }} accessibilityRole="button" style={{ minHeight: dokunma, alignItems: 'center', justifyContent: 'center' }}>
                <Yazi kalinlik="kalin" style={{ fontSize: 14, ...baglanti }}>Yolculuğu bitir</Yazi>
              </Pressable>
            ) : kaydedildi ? (
              <Link href="/yolculuklar" asChild>
                <Pressable accessibilityRole="link" style={{ minHeight: dokunma, alignItems: 'center', justifyContent: 'center' }}>
                  <Yazi kalinlik="kalin" style={{ fontSize: 14, ...baglanti }}>Yolculuk kaydedildi · Yolculuklarım</Yazi>
                </Pressable>
              </Link>
            ) : null}
            {!yakitli && arac.evdbUrl ? <EvdbBaglantisi url={arac.evdbUrl} /> : null}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
