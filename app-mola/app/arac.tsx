// Araç seçimi: ara, markadan seç ya da değerleri elle gir; "Bu aracı kullan" ile kaydet.
import { useState } from 'react';
import { Linking, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ikon } from '../src/components/Ikon';
import { AnaButon, IkiliSecici, Yazi } from '../src/components/Ogeler';
import { usePlan } from '../src/state/plan';
import { EvdbBaglantisi } from '../src/components/EvdbBaglantisi';
import { EVDB_URL, ORNEK_ARAC, aracAra, elleArac, markayaGore, type Arac, type ElleGirdi } from '../src/lib/arac';
import { yazi, dokunma, telefonGenisligi, useTema, type GorunumSecimi } from '../src/theme';
import { YAKIT_ETIKETI, YAKIT_TIPLERI, yakitGirdisi, type YakitGirdisi } from '../src/lib/yakit';

const sayi = (n: number) => n.toLocaleString('tr-TR');
function useKutu() {
  const { renk, kart } = useTema();
  return { renk, kutu: { ...kart, borderRadius: 12 } };
}
const sutun = { width: '100%', maxWidth: telefonGenisligi, alignSelf: 'center', paddingHorizontal: 18 } as const;

// Seçili sürümün dört bilgisi. Veride olmayan yer tutucuyla kalır.
function Bilgiler({ a }: { a: Arac }) {
  const { renk } = useTema();
  const var_yok = (d: boolean | undefined, ad: string) => (d === undefined ? `[${ad.toLocaleUpperCase('tr-TR')}]` : d ? ad : `${ad} yok`);
  const km = (n: number | undefined) => (n ? `${n} km` : '[KM]');
  const satirlar = [
    ['Otoyol menzili', `ılık ${km(a.menzilKm?.otoyolIlik)} · soğuk ${km(a.menzilKm?.otoyolSoguk)}`],
    ['Hızlı şarj %10–80', `${a.dcDk ?? '[DK]'} dk · ort. ${a.dcOrtKw ?? '[KW]'} kW`],
    ['Şarj soketi', `${a.dcSoket === 'CCS' ? 'CCS2' : (a.dcSoket ?? '[SOKET]')} · ${a.soketYeri ?? '[KONUM]'}`],
    ['Kışın', `${var_yok(a.isiPompasi, 'ısı pompası')} · ${var_yok(a.onIsitma, 'ön ısıtma')}`],
  ];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, paddingLeft: 44, paddingRight: 12, paddingBottom: 8 }}>
      {satirlar.map(([etiket, deger]) => (
        <View key={etiket} style={{ width: '50%', paddingRight: 8 }}>
          <Yazi style={{ fontSize: 12, color: renk.soluk }}>{etiket}</Yazi>
          <Yazi kalinlik="kalin" style={{ fontSize: 13, marginTop: 2 }}>{deger}</Yazi>
        </View>
      ))}
    </View>
  );
}

function AracSatiri({ a, secili, sec }: { a: Arac; secili: boolean; sec: () => void }) {
  const { renk, baglanti } = useTema();
  return (
    <View style={{ backgroundColor: secili ? renk.kartSecili : 'transparent', borderWidth: 2, borderColor: secili ? renk.vurgu : 'transparent', borderRadius: 11 }}>
      <Pressable onPress={sec} accessibilityRole="radio" aria-checked={secili} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 12, paddingVertical: 10 }}>
        <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: secili ? 6 : 2, borderColor: secili ? renk.vurgu : renk.cizgiGri }} />
        <View style={{ flex: 1 }}>
          <Yazi kalinlik={secili ? 'ekstra' : 'kalin'}>{a.ad}</Yazi>
          <Yazi style={{ fontSize: 13, color: renk.soluk, marginTop: 2 }}>
            {sayi(a.bataryaKwh)} kWh kullanılabilir batarya
          </Yazi>
          {secili && a.not ? <Yazi style={{ fontSize: 13, color: renk.soluk, marginTop: 2 }}>{a.not}</Yazi> : null}
        </View>
      </Pressable>
      {secili ? <Bilgiler a={a} /> : null}
      {secili && a.evdbUrl ? (
        <View style={{ paddingLeft: 44, paddingRight: 12, paddingBottom: 8 }}>
          <EvdbBaglantisi url={a.evdbUrl} ek=" · menzil gerçek kullanım tahmini" />
        </View>
      ) : null}
      {secili && a.kaynak && a.kaynak !== a.evdbUrl ? (
        <Pressable onPress={() => Linking.openURL(a.kaynak!)} accessibilityRole="link" accessibilityLabel={`${a.ad} kaynağı`} style={{ paddingLeft: 44, paddingRight: 12, paddingBottom: 12 }}>
          <Yazi kalinlik="orta" style={{ fontSize: 13, ...baglanti }}>
            {a.dogrulama ? `Üretici kaynağı · ${a.dogrulama.split('-').reverse().join('.')} tarihinde okundu` : 'Kaynak: Open EV Data'}
          </Yazi>
        </Pressable>
      ) : null}
    </View>
  );
}

function Giris({ etiket, deger, degistir, ornek, sayisal = true }: { etiket: string; deger: string; degistir: (v: string) => void; ornek: string; sayisal?: boolean }) {
  const { renk } = useTema();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
      <Yazi style={{ flex: 1, fontSize: 14 }}>{etiket}</Yazi>
      <TextInput
        value={deger}
        onChangeText={degistir}
        accessibilityLabel={etiket}
        placeholder={ornek}
        placeholderTextColor={renk.soluk}
        inputMode={sayisal ? 'decimal' : 'text'}
        style={{ width: sayisal ? 96 : 150, minHeight: dokunma, borderWidth: 1, borderColor: renk.cizgi, borderRadius: 8, paddingHorizontal: 10, backgroundColor: renk.zemin, fontFamily: yazi.orta, fontSize: 16, color: renk.yazi }}
      />
    </View>
  );
}

const metne = (a: Arac): ElleGirdi => ({ ad: a.ad, batarya: sayi(a.bataryaKwh), tuketim: sayi(a.tuketimKwh100), guc: sayi(a.maksDcKw) });
const BOS: ElleGirdi = { ad: '', batarya: '', tuketim: '', guc: '' };

export default function AracSec() {
  const { renk, kutu } = useKutu();
  const { secim: gorunum, sec: setGorunum } = useTema();
  const { arac, setArac, yakitKaydi, setYakit } = usePlan();
  const [tip, setTip] = useState(yakitKaydi.tip);
  const yaziyla = (n?: number) => (n ? sayi(n) : '');
  const [depoGirdi, setDepoGirdi] = useState<YakitGirdisi>({ depo: yaziyla(yakitKaydi.depoL), tuketim: yaziyla(yakitKaydi.tuketimL100), benzin: yaziyla(yakitKaydi.benzinDepoL) });
  const depoYaz = (alan: keyof YakitGirdisi) => (v: string) => {
    setDepoGirdi((g) => ({ ...g, [alan]: v }));
    setHata(null);
  };
  const router = useRouter();
  const [secim, setSecim] = useState<Arac | null>(null); // null: kayıtlı araç
  const secili = secim ?? arac;
  const [arama, setArama] = useState('');
  const [acikMarka, setAcikMarka] = useState<string | null>(null);
  const [elle, setElle] = useState(arac.id === 'elle');
  const [girdi, setGirdi] = useState<ElleGirdi>(arac.id === 'elle' ? metne(arac) : BOS);
  const [hata, setHata] = useState<string | null>(null);

  const { liste, fazla } = aracAra(arama, secili);
  const gruplar = markayaGore(liste, ''); // süzme aracAra'da yapıldı
  const seciliMarka = secili.marka ?? secili.ad.split(' ')[0];
  const acikMi = (marka: string) => !!arama.trim() || (acikMarka ?? seciliMarka) === marka;
  const acikGruplar = gruplar.filter(([m]) => acikMi(m));
  const kapaliGruplar = gruplar.filter(([m]) => !acikMi(m));
  const don = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const yaz = (alan: keyof ElleGirdi) => (v: string) => {
    setGirdi((g) => ({ ...g, [alan]: v }));
    setHata(null);
  };
  const sec = (a: Arac) => {
    setSecim(a);
    setElle(false);
    setHata(null);
  };
  const kullan = () => {
    if (tip !== 'elektrik') {
      const s = yakitGirdisi(tip, depoGirdi);
      if ('hata' in s) return setHata(s.hata);
      if (JSON.stringify(s.kayit) !== JSON.stringify({ ...yakitKaydi, sonTip: undefined })) setYakit(s.kayit); // aynıysa plan silinmesin
      return don();
    }
    if (yakitKaydi.tip !== 'elektrik') setYakit({ ...yakitKaydi, tip: 'elektrik', sonTip: yakitKaydi.tip });
    // Elle giriş açık ve bir değer yazılmışsa o geçerli; yoksa listeden seçilen.
    if (elle && (girdi.batarya || girdi.tuketim || girdi.guc)) {
      const s = elleArac(girdi);
      if ('hata' in s) return setHata(s.hata);
      setArac(s.arac);
    } else if (secili.id !== arac.id) {
      setArac(secili); // aynı araç yeniden seçilince eldeki plan silinmesin
    }
    don();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: renk.zemin }}>
      <ScrollView contentContainerStyle={{ ...sutun, paddingTop: 20, paddingBottom: 16, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable onPress={don} accessibilityRole="button" accessibilityLabel="Geri" style={{ ...kutu, width: dokunma, height: dokunma, borderRadius: dokunma / 2, alignItems: 'center', justifyContent: 'center' }}>
            <Ikon ad="geri" boyut={20} renk={renk.yazi} kalinlik={2.2} />
          </Pressable>
          <Yazi kalinlik="ekstra" style={{ fontSize: 26 }}>Aracın</Yazi>
        </View>

        <View accessibilityRole="radiogroup" accessibilityLabel="Yakıt tipi" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {YAKIT_TIPLERI.map((y) => {
            const secildiMi = y === tip;
            return (
              <Pressable
                key={y}
                onPress={() => {
                  setTip(y);
                  setHata(null);
                }}
                accessibilityRole="radio"
                aria-checked={secildiMi}
                style={{ ...kutu, flexGrow: 1, flexBasis: 130, minHeight: 60, borderWidth: 2, borderColor: secildiMi ? renk.vurgu : renk.cizgi, backgroundColor: secildiMi ? renk.kartSecili : renk.kart, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
              >
                <Ikon ad={y === 'elektrik' ? 'simsek' : 'pompa'} boyut={18} renk={renk.yazi} />
                <Yazi kalinlik={secildiMi ? 'ekstra' : 'kalin'}>{YAKIT_ETIKETI[y]}</Yazi>
              </Pressable>
            );
          })}
        </View>

        {tip !== 'elektrik' ? (
          <View style={{ ...kutu, padding: 14, gap: 10 }}>
            <Giris etiket={tip === 'lpg' ? 'LPG deposu (litre)' : 'Depo (litre)'} deger={depoGirdi.depo} degistir={depoYaz('depo')} ornek="—" />
            <Giris etiket="Ortalama tüketim (L/100 km)" deger={depoGirdi.tuketim} degistir={depoYaz('tuketim')} ornek="—" />
            {tip === 'lpg' ? <Giris etiket="Benzin deposu (litre, isteğe bağlı)" deger={depoGirdi.benzin} degistir={depoYaz('benzin')} ornek="—" /> : null}
            <Yazi style={{ fontSize: 13, color: renk.soluk }}>Aracının kitapçığında ya da yol bilgisayarında yazar.</Yazi>
          </View>
        ) : (
        <>
        <View style={{ ...kutu, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}>
          <Ikon ad="ara" boyut={20} renk={renk.soluk} />
          <TextInput
            value={arama}
            onChangeText={setArama}
            accessibilityLabel="Araç ara"
            placeholder="Marka ya da model ara"
            placeholderTextColor={renk.soluk}
            style={{ flex: 1, minWidth: 0, minHeight: 50, fontFamily: yazi.orta, fontSize: 16, color: renk.yazi }}
          />
        </View>

        {acikGruplar.map(([marka, araclar]) => (
          <View key={marka} style={{ gap: 8 }}>
            <Pressable onPress={() => setAcikMarka('')} accessibilityRole="button" aria-expanded style={{ minHeight: dokunma, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Yazi kalinlik="kalin" style={{ fontSize: 14, color: renk.soluk }}>{marka}</Yazi>
              <Yazi style={{ fontSize: 14, color: renk.soluk }}>{araclar.length} sürüm</Yazi>
            </Pressable>
            <View accessibilityRole="radiogroup" accessibilityLabel={`${marka} sürümleri`} style={{ ...kutu, padding: 4, gap: 2 }}>
              {araclar.map((a) => (
                <AracSatiri key={a.id} a={a} secili={!elle && a.id === secili.id} sec={() => sec(a)} />
              ))}
            </View>
          </View>
        ))}
        {kapaliGruplar.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {kapaliGruplar.map(([marka]) => (
              <Pressable
                key={marka}
                onPress={() => setAcikMarka(marka)}
                accessibilityRole="button"
                aria-expanded={false}
                style={{ ...kutu, borderRadius: 22, minHeight: dokunma, paddingHorizontal: 16, justifyContent: 'center' }}
              >
                <Yazi kalinlik="kalin" style={{ fontSize: 15 }}>{marka}</Yazi>
              </Pressable>
            ))}
          </View>
        ) : null}
        {fazla ? <Yazi style={{ color: renk.soluk }}>Daha çok sonuç var. Model adını da yaz.</Yazi> : null}
        {gruplar.length === 0 ? <Yazi style={{ color: renk.soluk }}>Bu adla araç bulamadık. Aşağıdan elle girebilirsin.</Yazi> : null}
        {!arama.trim() ? (
          <View style={{ ...kutu, padding: 4 }}>
            <AracSatiri a={ORNEK_ARAC} secili={!elle && secili.id === ORNEK_ARAC.id} sec={() => sec(ORNEK_ARAC)} />
          </View>
        ) : null}

        <View style={{ ...kutu, paddingHorizontal: 14 }}>
          <Pressable onPress={() => setElle(!elle)} accessibilityRole="button" aria-expanded={elle} style={{ minHeight: 52, justifyContent: 'center' }}>
            <Yazi kalinlik="kalin">Listede yok mu? Elle gir</Yazi>
          </Pressable>
          {elle ? (
            <View style={{ gap: 10, paddingBottom: 14 }}>
              <Giris etiket="Araç adı (isteğe bağlı)" deger={girdi.ad} degistir={yaz('ad')} ornek="Aracım" sayisal={false} />
              <Giris etiket="Kullanılabilir batarya (kWh)" deger={girdi.batarya} degistir={yaz('batarya')} ornek="77" />
              <Giris etiket="Otoyol tüketimi (kWh/100 km)" deger={girdi.tuketim} degistir={yaz('tuketim')} ornek="19" />
              <Giris etiket="En yüksek DC gücü (kW)" deger={girdi.guc} degistir={yaz('guc')} ornek="150" />
            </View>
          ) : null}
        </View>

        </>
        )}

        <View style={{ gap: 8 }}>
          <Yazi kalinlik="ekstra" style={{ fontSize: 15 }}>Görünüm</Yazi>
          <IkiliSecici<GorunumSecimi>
            etiket="Görünüm"
            deger={gorunum}
            sec={setGorunum}
            secenekler={[
              { deger: 'otomatik', etiket: 'Otomatik' },
              { deger: 'gunduz', etiket: 'Gündüz' },
              { deger: 'gece', etiket: 'Gece' },
            ]}
          />
          <Yazi style={{ fontSize: 13, color: renk.soluk }}>Otomatik: güneş doğunca gündüz, batınca gece.</Yazi>
        </View>
      </ScrollView>

      <View style={{ ...sutun, paddingTop: 8, paddingBottom: 20, gap: 8 }}>
        {hata ? <Yazi style={{ color: renk.hata, fontSize: 15 }}>{hata}</Yazi> : null}
        <Yazi style={{ fontSize: 13, color: renk.soluk }}>Menzil ve tüketim tahmindir.</Yazi>
        {tip === 'elektrik' && liste.some((a) => a.evdbUrl) ? <EvdbBaglantisi url={EVDB_URL} /> : null}
        <AnaButon etiket="Bu aracı kullan" onPress={kullan} />
      </View>
    </SafeAreaView>
  );
}
