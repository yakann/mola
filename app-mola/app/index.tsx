// Ekran 1: Planla. Nereden, nereye, araç ve "Yolda neler olsun?" seçenekleri.
import { useState } from 'react';
import { TextInput, View, Pressable } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { WebKabuk } from '../src/components/WebKabuk';
import { RotaHaritasi } from '../src/components/RotaHaritasi';
import { OnizlemeKarti } from '../src/components/OnizlemeKarti';
import { AnahtarSatiri, AnaButon, IkiliSecici, Yazi } from '../src/components/Ogeler';
import { usePlan, type YemekYeri } from '../src/state/plan';
import { planiCikar } from '../src/api';
import { renk, yazi } from '../src/theme';

function Ayrac() {
  return <View style={{ height: 1, backgroundColor: '#E1E4E0', marginHorizontal: 16 }} />;
}

function Alan({ etiket, deger, degistir }: { etiket: string; deger: string; degistir: (v: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 56 }}>
      <Yazi style={{ fontSize: 13, color: renk.soluk, width: 56 }}>{etiket}</Yazi>
      <TextInput
        value={deger}
        onChangeText={degistir}
        accessibilityLabel={etiket}
        style={{ flex: 1, fontFamily: yazi.orta, fontSize: 17, color: renk.asfalt, paddingVertical: 12 }}
      />
    </View>
  );
}

export default function Planla() {
  const { tercihler: t, guncelle, arac, setPlan } = usePlan();
  const router = useRouter();
  const [hata, setHata] = useState<string | null>(null);
  const [bekliyor, setBekliyor] = useState(false);

  async function planla() {
    if (!t.nereden.trim() || !t.nereye.trim()) {
      setHata('Nereden ve nereye alanlarını doldur.');
      return;
    }
    setHata(null);
    setBekliyor(true);
    try {
      setPlan(await planiCikar(t, arac));
      router.push('/ozet');
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'Plan çıkarılamadı. Bağlantını kontrol edip tekrar dene.');
    } finally {
      setBekliyor(false);
    }
  }

  const panel = (
    <>
      <Yazi kalinlik="ekstra" style={{ fontSize: 26 }}>Nereye gidiyoruz?</Yazi>

      <View style={{ backgroundColor: renk.beyaz, borderWidth: 1, borderColor: renk.cizgi, borderRadius: 12 }}>
        <Alan etiket="Nereden" deger={t.nereden} degistir={(v) => guncelle({ nereden: v })} />
        <View style={{ borderTopWidth: 2, borderStyle: 'dashed', borderColor: renk.cizgi, marginHorizontal: 16 }} />
        <Alan etiket="Nereye" deger={t.nereye} degistir={(v) => guncelle({ nereye: v })} />
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: -8 }}>
        <Yazi style={{ flex: 1, fontSize: 15 }}>{arac.ad} · {arac.bataryaKwh.toLocaleString('tr-TR')} kWh · şimdi %85</Yazi>
        <Link href="/arac" asChild>
          <Pressable accessibilityRole="link" style={{ paddingVertical: 10 }}>
            <Yazi kalinlik="orta" style={{ fontSize: 15, color: renk.sarj }}>Değiştir</Yazi>
          </Pressable>
        </Link>
      </View>

      <View style={{ gap: 10 }}>
        <Yazi kalinlik="ekstra" style={{ fontSize: 18 }}>Yolda neler olsun?</Yazi>
        <View style={{ backgroundColor: renk.beyaz, borderWidth: 1, borderColor: renk.cizgi, borderRadius: 12 }}>
          <AnahtarSatiri baslik="Yemek molası" aciklama="Kapalıysa yemek yeri önermeyiz" acik={t.yemek} degistir={() => guncelle({ yemek: !t.yemek })} />
          {t.yemek ? (
            <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 8 }}>
              <Yazi kalinlik="orta" style={{ fontSize: 14, color: '#4A524F' }}>Yemek nerede olsun?</Yazi>
              <IkiliSecici<YemekYeri>
                etiket="Yemek yeri"
                deger={t.yemekYeri}
                sec={(d) => guncelle({ yemekYeri: d })}
                secenekler={[
                  { deger: 'sarjla-ayni', etiket: 'Şarjla aynı yerde' },
                  { deger: 'iyi-bir-yer', etiket: 'İyi bir yer olsun' },
                ]}
              />
              <Yazi style={{ fontSize: 14, color: renk.soluk }}>
                {t.yemekYeri === 'sarjla-ayni'
                  ? 'Şarj ederken yemek yersin, ayrıca durmazsın.'
                  : 'Meşhur bir yer için rotadan biraz sapabiliriz; şarj ayrı yerde olabilir.'}
              </Yazi>
            </View>
          ) : null}
          <Ayrac />
          <AnahtarSatiri baslik="Dinlenme tesisi" aciklama="Tuvaleti, mescidi, oturacak yeri olan yerler" acik={t.dinlenme} degistir={() => guncelle({ dinlenme: !t.dinlenme })} />
          <Ayrac />
          <AnahtarSatiri baslik="En ucuz şarj" aciklama="Yol biraz uzasa da ucuz istasyonları seçeriz" acik={t.enUcuzSarj} degistir={() => guncelle({ enUcuzSarj: !t.enUcuzSarj })} />
          <Ayrac />
          <AnahtarSatiri baslik="Görülecek yerler" aciklama="Yol üstündeki tarihi ve doğal yerleri öneririz" acik={t.gorulecekYerler} degistir={() => guncelle({ gorulecekYerler: !t.gorulecekYerler })} />
        </View>
      </View>

      <View style={{ marginTop: 'auto', gap: 8 }}>
        {hata ? <Yazi style={{ color: '#A12B1F', fontSize: 15 }}>{hata}</Yazi> : null}
        <AnaButon etiket={bekliyor ? 'Planlanıyor…' : 'Planla'} onPress={bekliyor ? undefined : planla} />
      </View>
    </>
  );

  const harita = (
    <View style={{ flex: 1 }}>
      <RotaHaritasi duraklar={null} nereden={t.nereden} nereye={t.nereye} />
      <OnizlemeKarti nereden={t.nereden} nereye={t.nereye} arac={arac} />
    </View>
  );

  return <WebKabuk panel={panel} harita={harita} />;
}
