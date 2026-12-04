// Araç seçimi: tablodan seç ya da değerleri elle gir.
import { useState } from 'react';
import { Linking, Pressable, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { WebKabuk } from '../src/components/WebKabuk';
import { RotaHaritasi } from '../src/components/RotaHaritasi';
import { AnaButon, Yazi } from '../src/components/Ogeler';
import { usePlan } from '../src/state/plan';
import { ARACLAR, ORNEK_ARAC, elleArac, type Arac, type ElleGirdi } from '../src/lib/arac';
import { renk, yazi, dokunma } from '../src/theme';

const sayi = (n: number) => n.toLocaleString('tr-TR');
const kutu = { backgroundColor: renk.beyaz, borderWidth: 1, borderColor: renk.cizgi, borderRadius: 12 } as const;

function AracSatiri({ a, secili, sec }: { a: Arac; secili: boolean; sec: () => void }) {
  return (
    <View style={{ ...kutu, borderWidth: secili ? 2 : 1, borderColor: secili ? renk.sarj : renk.cizgi }}>
      <Pressable onPress={sec} accessibilityRole="radio" aria-checked={secili} style={{ paddingHorizontal: 16, paddingVertical: 12, minHeight: dokunma }}>
        <Yazi kalinlik="kalin" style={{ fontSize: 17 }}>{a.ad}</Yazi>
        <Yazi style={{ fontSize: 14, color: renk.soluk, marginTop: 2 }}>
          {sayi(a.bataryaKwh)} kWh · {sayi(a.maksDcKw)} kW DC · otoyolda tahminen {sayi(a.tuketimKwh100)} kWh/100 km
        </Yazi>
        {a.not ? <Yazi style={{ fontSize: 13, color: renk.soluk, marginTop: 2 }}>{a.not}</Yazi> : null}
      </Pressable>
      {a.kaynak ? (
        <Pressable onPress={() => Linking.openURL(a.kaynak!)} accessibilityRole="link" accessibilityLabel={`${a.ad} kaynağı`} style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <Yazi kalinlik="orta" style={{ fontSize: 13, color: renk.sarj }}>Üretici sayfası · {a.dogrulama!.split('-').reverse().join('.')} tarihinde okundu</Yazi>
        </Pressable>
      ) : null}
    </View>
  );
}

function Giris({ etiket, deger, degistir, sayisal = true }: { etiket: string; deger: string; degistir: (v: string) => void; sayisal?: boolean }) {
  return (
    <View style={{ gap: 4 }}>
      <Yazi kalinlik="orta" style={{ fontSize: 14, color: renk.soluk }}>{etiket}</Yazi>
      <TextInput
        value={deger}
        onChangeText={degistir}
        accessibilityLabel={etiket}
        inputMode={sayisal ? 'decimal' : 'text'}
        style={{ ...kutu, fontFamily: yazi.orta, fontSize: 17, color: renk.asfalt, paddingHorizontal: 12, minHeight: 48 }}
      />
    </View>
  );
}

const metne = (a: Arac): ElleGirdi => ({ ad: a.ad, batarya: sayi(a.bataryaKwh), tuketim: sayi(a.tuketimKwh100), guc: sayi(a.maksDcKw) });

export default function AracSec() {
  const { arac, setArac, tercihler: t } = usePlan();
  const router = useRouter();
  const [elle, setElle] = useState(arac.id === 'elle');
  const [girdi, setGirdi] = useState<ElleGirdi>(arac.id === 'elle' ? metne(arac) : { ad: '', batarya: '', tuketim: '', guc: '' });
  const [hata, setHata] = useState<string | null>(null);

  const don = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const sec = (a: Arac) => {
    setArac(a);
    don();
  };
  const yaz = (alan: keyof ElleGirdi) => (v: string) => setGirdi((g) => ({ ...g, [alan]: v }));
  const kaydet = () => {
    const s = elleArac(girdi);
    if ('hata' in s) setHata(s.hata);
    else sec(s.arac);
  };

  const panel = (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <Yazi kalinlik="ekstra" style={{ flex: 1, fontSize: 26 }}>Aracın hangisi?</Yazi>
        <Pressable onPress={don} accessibilityRole="button" style={{ paddingVertical: 10 }}>
          <Yazi kalinlik="orta" style={{ fontSize: 15, color: renk.sarj }}>Geri</Yazi>
        </Pressable>
      </View>
      <Yazi style={{ fontSize: 14, color: renk.soluk, marginTop: -8 }}>
        Tüketim ve kullanılabilir kapasite tutucu tahmindir. Hava, eğim ve hız sonucu değiştirir.
      </Yazi>

      <View accessibilityRole="radiogroup" accessibilityLabel="Araç" style={{ gap: 10 }}>
        {[ORNEK_ARAC, ...ARACLAR].map((a) => (
          <AracSatiri key={a.id} a={a} secili={a.id === arac.id} sec={() => sec(a)} />
        ))}
      </View>

      <Pressable onPress={() => setElle(!elle)} accessibilityRole="button" aria-expanded={elle} style={{ minHeight: dokunma, justifyContent: 'center' }}>
        <Yazi kalinlik="kalin" style={{ color: renk.sarj }}>Listede yok, elle gireceğim</Yazi>
      </Pressable>
      {elle ? (
        <View style={{ gap: 12 }}>
          <Giris etiket="Araç adı (isteğe bağlı)" deger={girdi.ad} degistir={yaz('ad')} sayisal={false} />
          <Giris etiket="Kullanılabilir batarya (kWh)" deger={girdi.batarya} degistir={yaz('batarya')} />
          <Giris etiket="Otoyol tüketimi (kWh/100 km)" deger={girdi.tuketim} degistir={yaz('tuketim')} />
          <Giris etiket="En yüksek DC şarj gücü (kW)" deger={girdi.guc} degistir={yaz('guc')} />
          {hata ? <Yazi style={{ color: '#A12B1F', fontSize: 15 }}>{hata}</Yazi> : null}
          <AnaButon etiket="Bu aracı kullan" onPress={kaydet} />
        </View>
      ) : null}
    </>
  );

  return <WebKabuk panel={panel} harita={<RotaHaritasi duraklar={null} nereden={t.nereden} nereye={t.nereye} />} />;
}
