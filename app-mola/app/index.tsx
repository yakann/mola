// Ekran 1: Planla. Nereden, nereye, araç ve "Yolda neler olsun?" seçenekleri.
import { useState } from 'react';
import { TextInput, View, Pressable } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { WebKabuk } from '../src/components/WebKabuk';
import { Harita } from '../src/components/Harita';
import { AdresAlani } from '../src/components/AdresAlani';
import { OnizlemeKarti } from '../src/components/OnizlemeKarti';
import { AnahtarSatiri, AnaButon, IkiliSecici, Yazi } from '../src/components/Ogeler';
import { Ikon, type IkonAdi } from '../src/components/Ikon';
import { GUC_ETIKETI, usePlan, type SarjGucu, type YemekYeri } from '../src/state/plan';
import { PlanHatasi, planiCikar } from '../src/api';
import { GucYetmiyor, Hesaplaniyor, SarjYetmiyor, SunucuHatasi } from '../src/components/Durumlar';
import { EvdbBaglantisi } from '../src/components/EvdbBaglantisi';
import { cikisAlani, type CikisGunu } from '../src/lib/cikis';
import { fiyatNotu } from '../src/lib/fiyat';
import type { RotaOnizlemesi } from '../src/data/tipler';
import { dokunma, yazi, useTema } from '../src/theme';

function Ayrac() {
  const { renk } = useTema();
  return <View style={{ height: 1, backgroundColor: renk.cizgi, marginHorizontal: 16 }} />;
}

function ZamanAlani({ etiket, ornek, deger, degistir }: { etiket: string; ornek: string; deger: string; degistir: (v: string) => void }) {
  const { renk, kart } = useTema();
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, ...kart, borderRadius: 10, paddingHorizontal: 12, minHeight: 54 }}>
      <Yazi style={{ fontSize: 13, color: renk.soluk }}>{etiket}</Yazi>
      <TextInput
        value={deger}
        onChangeText={degistir}
        placeholder={ornek}
        placeholderTextColor={renk.soluk}
        inputMode={etiket === 'Saat' ? 'text' : 'decimal'}
        accessibilityLabel={`Çıkış ${etiket.toLocaleLowerCase('tr-TR')}`}
        style={{ flex: 1, minWidth: 0, minHeight: 44, fontFamily: yazi.ekstra, fontSize: 18, color: renk.yazi }}
      />
    </View>
  );
}

// Nereden-Nereye kartının solu: başlangıç halkası, sarı kesik yol, varış karesi.
function YolCizgisi() {
  const { renk } = useTema();
  return (
    <View aria-hidden style={{ width: 12, alignItems: 'center', paddingVertical: 28 }}>
      <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 3, borderColor: renk.yazi }} />
      <View style={{ flex: 1, width: 0, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: renk.vurgu, marginVertical: 6 }} />
      <View style={{ width: 12, height: 12, borderRadius: 2, backgroundColor: renk.yazi }} />
    </View>
  );
}

// "Ne zaman?" ve "Çıkışta": dokununca altında panel açılan alan. Dar ekranda alt alta.
function SecimAlani({ etiket, ikon, deger, okunan, acik, onPress }: { etiket: string; ikon: IkonAdi; deger: string; okunan: string; acik: boolean; onPress: () => void }) {
  const { renk, kart } = useTema();
  return (
    <View style={{ flexGrow: 1, flexBasis: 180, gap: 6 }}>
      <Yazi kalinlik="ekstra" style={{ fontSize: 12, letterSpacing: 0.5, color: renk.soluk }}>{etiket}</Yazi>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={okunan}
        aria-expanded={acik}
        style={{ ...kart, borderRadius: 12, borderColor: acik ? renk.baglanti : renk.cizgi, minHeight: 54, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <Ikon ad={ikon} boyut={20} renk={renk.yazi} />
        <Yazi kalinlik="kalin" style={{ flex: 1 }}>{deger}</Yazi>
        <Ikon ad="sag" boyut={16} renk={renk.soluk} kalinlik={2.4} />
      </Pressable>
    </View>
  );
}

// Ekranda zayıftan güçlüye.
const SIRA: SarjGucu[] = ['ac', 'dc', '120', '180'];
const GUC_ACIKLAMASI: Record<SarjGucu, string> = {
  ac: 'Yavaş şarj: her mola saatler sürebilir.',
  dc: 'Bütün hızlı istasyonlar. Hızlı olanları öne alırız.',
  '120': 'Yalnızca 120 kW ve üstü istasyonlar.',
  '180': 'Yalnızca 180 kW ve üstü istasyonlar. Sayıları daha az.',
};

export default function Planla() {
  const { renk, kart } = useTema();
  const [zamanAcik, setZamanAcik] = useState(false);
  const { tercihler: t, guncelle, arac, plan, setPlan, kayitli, kayitliPlaniAc } = usePlan();
  const router = useRouter();
  const [hata, setHata] = useState<PlanHatasi | null>(null);
  const [bekliyor, setBekliyor] = useState(false);
  const [sarjMetni, setSarjMetni] = useState<string | null>(null); // null: giriş kapalı
  const [onizlemeRotasi, setOnizlemeRotasi] = useState<string>();
  const [onizleme, setOnizleme] = useState<RotaOnizlemesi>(); // bilinmiyorsa anahtarlar olduğu gibi
  const fiyatBilgisi = onizleme?.fiyatBilgisi;
  const geziYok = onizleme?.geziOnerisi === false || plan?.gezi === 'yok';

  const sarjYaz = (v: string) => {
    const rakam = v.replace(/\D/g, '').slice(0, 3);
    setSarjMetni(rakam);
    const n = Number(rakam);
    if (n >= 1 && n <= 100) {
      guncelle({ cikisYuzde: n });
      setHata(null);
    }
  };

  // ek: öneri kabul edilince, ekran güncellenmeden yeni seçimle sorulur.
  async function planla(ek: Partial<typeof t> = {}) {
    if (!t.nereden.trim() || !t.nereye.trim()) {
      setHata(new PlanHatasi('Nereden ve nereye alanlarını doldur.', 'diger'));
      return;
    }
    setHata(null);
    setBekliyor(true);
    try {
      setPlan(await planiCikar({ ...t, ...ek }, arac));
      router.push('/ozet');
    } catch (e) {
      setHata(e instanceof PlanHatasi ? e : new PlanHatasi('Plan çıkarılamadı. Tekrar dene.', 'sunucu'));
    } finally {
      setBekliyor(false);
    }
  }

  const zamanMetni = cikisAlani({ gun: t.cikisGunu, saat: t.cikisSaati, tarih: t.cikisTarihi });

  const panel = (
    <>
      <Yazi kalinlik="ekstra" style={{ fontSize: 32, lineHeight: 38 }}>
        Nereye <Yazi style={{ fontFamily: yazi.serif, fontSize: 32, color: renk.baslikVurgu }}>gidiyoruz?</Yazi>
      </Yazi>

      <View style={{ ...kart, flexDirection: 'row', gap: 14, paddingHorizontal: 16, paddingVertical: 4 }}>
        <YolCizgisi />
        <View style={{ flex: 1 }}>
          <AdresAlani etiket="Nereden" deger={t.nereden} degistir={(v, yer) => guncelle({ nereden: v, neredenYer: yer })} />
          <View style={{ height: 1, backgroundColor: renk.cizgi }} />
          <AdresAlani etiket="Nereye" deger={t.nereye} degistir={(v, yer) => guncelle({ nereye: v, nereyeYer: yer })} />
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <SecimAlani
          etiket="Ne zaman?"
          ikon="takvim"
          deger={zamanMetni}
          okunan={`Ne zaman: ${zamanMetni}, değiştir`}
          acik={zamanAcik}
          onPress={() => {
            setZamanAcik(!zamanAcik);
            setSarjMetni(null);
          }}
        />
        <SecimAlani
          etiket="Çıkışta"
          ikon="batarya"
          deger={`%${t.cikisYuzde} batarya`}
          okunan={`Çıkışta şarj yüzde ${t.cikisYuzde}, değiştir`}
          acik={sarjMetni !== null}
          onPress={() => {
            setSarjMetni(sarjMetni === null ? String(t.cikisYuzde) : null);
            setZamanAcik(false);
          }}
        />
      </View>

      {zamanAcik ? (
        <View style={{ ...kart, borderRadius: 12, padding: 12, gap: 10, marginTop: -12 }}>
          <IkiliSecici<CikisGunu>
            etiket="Çıkış günü"
            icte
            deger={t.cikisGunu}
            sec={(d) => {
              guncelle({ cikisGunu: d });
              setHata(null);
            }}
            secenekler={[
              { deger: 'simdi', etiket: 'Şimdi' },
              { deger: 'bugun', etiket: 'Bugün' },
              { deger: 'yarin', etiket: 'Yarın' },
              { deger: 'baska', etiket: 'Başka gün' },
            ]}
          />
          {t.cikisGunu !== 'simdi' ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {t.cikisGunu === 'baska' ? (
                <ZamanAlani etiket="Gün" ornek="14.12.2026" deger={t.cikisTarihi} degistir={(v) => { guncelle({ cikisTarihi: v }); setHata(null); }} />
              ) : null}
              <ZamanAlani etiket="Saat" ornek="08:00" deger={t.cikisSaati} degistir={(v) => { guncelle({ cikisSaati: v }); setHata(null); }} />
            </View>
          ) : null}
          <Yazi style={{ fontSize: 14, color: renk.soluk }}>
            {t.cikisGunu === 'simdi'
              ? 'Hemen çıkıyorsun. Bataryayı aracından okuyamadığımız için "Çıkışta" yüzdesini kontrol et.'
              : 'Mola saatlerini ve yoldaki hava durumunu bu saate göre hesaplarız.'}
          </Yazi>
        </View>
      ) : null}

      {sarjMetni !== null ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -12 }}>
          <Yazi style={{ flex: 1, fontSize: 15 }}>Çıkışta şarj (%)</Yazi>
          <TextInput
            value={sarjMetni}
            onChangeText={sarjYaz}
            autoFocus
            inputMode="numeric"
            accessibilityLabel="Çıkışta şarj yüzdesi"
            style={{ width: 96, minHeight: dokunma, backgroundColor: renk.kart, borderWidth: 1, borderColor: renk.cizgi, borderRadius: 8, paddingHorizontal: 12, fontFamily: yazi.orta, fontSize: 17, color: renk.yazi }}
          />
        </View>
      ) : null}

      <Link href="/arac" asChild>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Aracı değiştir: ${arac.ad}`}
          style={{ ...kart, borderRadius: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -8 }}
        >
          <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: renk.kartSecili, alignItems: 'center', justifyContent: 'center' }}>
            <Ikon ad="araba" boyut={22} renk={renk.yazi} />
          </View>
          <View style={{ flex: 1 }}>
            <Yazi kalinlik="ekstra">{arac.ad}</Yazi>
            <Yazi style={{ fontSize: 13, color: renk.soluk, marginTop: 2 }}>Elektrik · {arac.bataryaKwh.toLocaleString('tr-TR')} kWh batarya</Yazi>
          </View>
          <Yazi kalinlik="kalin" style={{ fontSize: 14, color: renk.soluk }}>Değiştir</Yazi>
          <Ikon ad="sag" boyut={16} renk={renk.soluk} kalinlik={2.4} />
        </Pressable>
      </Link>

      {arac.evdbUrl ? <View style={{ marginTop: -16 }}><EvdbBaglantisi url={arac.evdbUrl} /></View> : null}

      <View style={{ gap: 8 }}>
        <Yazi kalinlik="ekstra" style={{ fontSize: 15 }}>Hangi güçte şarj edelim?</Yazi>
        <IkiliSecici<SarjGucu>
          etiket="Şarj gücü"
          deger={t.guc}
          sec={(g) => {
            guncelle({ guc: g });
            setHata(null);
          }}
          secenekler={SIRA.map((g) => ({ deger: g, etiket: GUC_ETIKETI[g] }))}
        />
        <Yazi style={{ fontSize: 14, color: renk.soluk }}>{GUC_ACIKLAMASI[t.guc]}</Yazi>
      </View>

      <View style={{ gap: 8 }}>
        <Yazi kalinlik="ekstra" style={{ fontSize: 15 }}>Molada kaça kadar şarj edeceksin?</Yazi>
        <IkiliSecici<string>
          etiket="Moladaki şarj hedefi"
          deger={String(t.sarjHedefYuzde)}
          sec={(y) => {
            guncelle({ sarjHedefYuzde: Number(y) });
            setHata(null);
          }}
          secenekler={['70', '80', '90', '100'].map((y) => ({ deger: y, etiket: `%${y}` }))}
        />
        <Yazi style={{ fontSize: 14, color: renk.soluk }}>Yüksek hedef: daha az mola, ama her mola daha uzun. %80'den sonra şarj yavaşlar.</Yazi>
      </View>

      <View style={{ gap: 10 }}>
        <Yazi kalinlik="ekstra" style={{ fontSize: 15 }}>Yolda neler olsun?</Yazi>
        <View style={kart}>
          <AnahtarSatiri tur="yemek" ikon="yemek" baslik="Yemek molası" aciklama="Kapalıysa yemek yeri önermeyiz" acik={t.yemek} degistir={() => guncelle({ yemek: !t.yemek })} />
          {t.yemek ? (
            <View style={{ paddingLeft: 64, paddingRight: 16, paddingBottom: 14, gap: 8 }}>
              <Yazi kalinlik="orta" style={{ fontSize: 14, color: renk.solukAcik }}>Yemek nerede olsun?</Yazi>
              <IkiliSecici<YemekYeri>
                etiket="Yemek yeri"
                icte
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
          <AnahtarSatiri tur="yemek" ikon="tesis" baslik="Dinlenme tesisi" aciklama="Tuvaleti, mescidi, oturacak yeri olan yerler" acik={t.dinlenme} degistir={() => guncelle({ dinlenme: !t.dinlenme })} />
          <Ayrac />
          {fiyatBilgisi?.tabloBos ? null : ( // hiç fiyat yoksa anahtar gizli; seçim saklı kalır
            <>
              <AnahtarSatiri tur="sarj" ikon="simsek" baslik="En ucuz şarj" aciklama={fiyatNotu(fiyatBilgisi) ?? 'Yol biraz uzasa da ucuz istasyonları seçeriz'} acik={t.enUcuzSarj} degistir={() => guncelle({ enUcuzSarj: !t.enUcuzSarj })} />
              <Ayrac />
            </>
          )}
          <AnahtarSatiri tur="gezi" ikon="gezi" baslik="Görülecek yerler" aciklama={geziYok ? 'Görülecek yer önerisi şu an yok' : 'Yol üstündeki tarihi ve doğal yerleri öneririz'} acik={t.gorulecekYerler} degistir={() => guncelle({ gorulecekYerler: !t.gorulecekYerler })} />
        </View>
      </View>

      <View style={{ marginTop: 'auto', gap: 8 }}>
        {bekliyor ? (
          <Hesaplaniyor />
        ) : hata?.tur === 'sarj-yetmiyor' ? (
          <SarjYetmiyor mesaj={hata.message} yakin={hata.yakin} sarjiGuncelle={() => {
              setSarjMetni(String(t.cikisYuzde));
              setZamanAcik(false);
            }} />
        ) : hata?.tur === 'guc-yetmiyor' && hata.oneri ? (
          <GucYetmiyor
            mesaj={hata.message}
            etiket={GUC_ETIKETI[hata.oneri]}
            oneriyiKullan={() => {
              guncelle({ guc: hata.oneri });
              planla({ guc: hata.oneri });
            }}
          />
        ) : hata?.tur === 'sunucu' ? (
          <SunucuHatasi
            mesaj={hata.message}
            tekrarDene={() => planla()}
            kayitliAc={
              kayitli
                ? () => {
                    kayitliPlaniAc();
                    router.push('/ozet');
                  }
                : undefined
            }
          />
        ) : hata ? (
          <Yazi style={{ color: renk.hata, fontSize: 15 }}>{hata.message}</Yazi>
        ) : null}
        <AnaButon etiket={bekliyor ? 'Planlanıyor…' : 'Planla'} onPress={bekliyor ? undefined : () => planla()} />
      </View>
    </>
  );

  const harita = (
    <View style={{ flex: 1 }}>
      <Harita duraklar={null} nereden={t.nereden} nereye={t.nereye} rota={onizlemeRotasi} />
      <OnizlemeKarti yolculuk={t} arac={arac} rotaBulundu={setOnizlemeRotasi} onizlemeBulundu={setOnizleme} />
    </View>
  );

  return <WebKabuk panel={panel} harita={harita} />;
}
