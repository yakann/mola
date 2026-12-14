// Telefon, yolda: "Şarj". Şarjın azalınca: yetişebileceğin hızlı istasyonlar, tek dokunuşla yol tarifi.
import { useEffect, useState } from 'react';
import { Linking, Pressable, TextInput, View } from 'react-native';
import * as Location from 'expo-location';
import { KoyuEkran } from '../src/components/KoyuEkran';
import { Rozet } from '../src/components/Tabela';
import { Ikon } from '../src/components/Ikon';
import { Harita } from '../src/components/Harita';
import { AdresAlani } from '../src/components/AdresAlani';
import { Yazi } from '../src/components/Ogeler';
import { istasyonaRota, sunucuVar, yakindakiSarj } from '../src/api';
import { ORNEK_SARJ_ISTASYONLARI } from '../src/data/ornek';
import type { Konum, SarjAramasi, SarjIstasyonu, SarjRotasi, Yer } from '../src/data/tipler';
import { usePlan } from '../src/state/plan';
import { fiyatMetni } from '../src/lib/fiyat';
import { EvdbBaglantisi } from '../src/components/EvdbBaglantisi';
import { yolTarifiAdresi } from '../src/lib/yolTarifi';
import { rozet, yazi, useTema } from '../src/theme';

function useStiller() {
  const { renk, kart } = useTema();
  return {
    renk,
    kart,
    soluk: { fontSize: 14, color: renk.soluk },
    girdi: { minHeight: 48, borderRadius: 10, backgroundColor: renk.kart, borderWidth: 1, borderColor: renk.cizgi, paddingHorizontal: 14, fontFamily: yazi.orta, fontSize: 17, color: renk.yazi },
  };
}
const km = (n: number) => `${n.toLocaleString('tr-TR')} km`;

// Telefonun konumu. null: izin yok ya da alınamadı; undefined: bekleniyor.
function useKonum(): Konum | null | undefined {
  const [konum, setKonum] = useState<Konum | null | undefined>(undefined);
  useEffect(() => {
    let guncel = true;
    (async () => {
      const izin = await Location.requestForegroundPermissionsAsync();
      if (!izin.granted) return null;
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      return { lat: coords.latitude, lon: coords.longitude };
    })()
      .catch(() => null)
      .then((k) => guncel && setKonum(k));
    return () => {
      guncel = false;
    };
  }, []);
  return konum;
}

function IstasyonKarti({ s, sec }: { s: SarjIstasyonu; sec: () => void }) {
  const { renk, kart, soluk } = useStiller();
  return (
    <Pressable onPress={sec} accessibilityRole="button" style={{ ...kart, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Rozet tur="sarj">
        <Ikon ad="simsek" boyut={17} kalinlik={2.6} />
      </Rozet>
      <View style={{ flex: 1, gap: 3 }}>
        <Yazi kalinlik="ekstra" style={{ fontSize: 17, lineHeight: 21 }}>{s.ad}</Yazi>
        <Yazi style={soluk}>{s.kw} kW · {fiyatMetni(s.fiyatTlKwh, s.fiyatTarihi)}</Yazi>
        {s.yeter ? (
          <Yazi style={soluk}>vardığında tahmini %{s.varisYuzde}</Yazi>
        ) : (
          <View style={{ alignSelf: 'flex-start', backgroundColor: renk.vurgu, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Yazi kalinlik="ekstra" style={{ fontSize: 13, color: renk.vurguUstu }}>Bu şarjla yetmeyebilir</Yazi>
          </View>
        )}
      </View>
      <Yazi kalinlik="ekstra" style={{ fontSize: 22 }}>{km(s.km)}</Yazi>
    </Pressable>
  );
}

// Seçilen istasyon: haritada rota, yol tarifi Google Maps'te.
function Secilen({ s, baslangic, gps, bataryaYuzde, geri }: { s: SarjIstasyonu; baslangic?: Konum; gps: boolean; bataryaYuzde: number; geri: () => void }) {
  const { renk, soluk } = useStiller();
  const { arac } = usePlan();
  const [rota, setRota] = useState<SarjRotasi | null | undefined>(undefined);
  useEffect(() => {
    let guncel = true;
    if (!baslangic || !s.konum) {
      setRota(null);
      return;
    }
    istasyonaRota(baslangic, s.konum, bataryaYuzde, arac).then((r) => guncel && setRota(r));
    return () => {
      guncel = false;
    };
  }, [s.id]);
  const yeter = rota?.yeter ?? s.yeter;

  return (
    <View style={{ gap: 14 }}>
      <Yazi kalinlik="ekstra" style={{ fontSize: 22 }}>{s.ad}</Yazi>
      <View style={{ height: 300, borderRadius: 14, overflow: 'hidden' }}>
        <Harita duraklar={[]} nereden="Buradasın" nereye="Şarj" rota={rota?.cizgi} hedefRengi={rozet.sarj} yukseklik={300} />
      </View>
      <Yazi kalinlik="kalin" style={{ fontSize: 18 }}>
        {rota === undefined
          ? 'Rota çiziliyor…'
          : rota
            ? `${km(rota.km)} · ~${rota.surusDk} dk · vardığında tahmini %${rota.varisYuzde}`
            : `Yaklaşık ${km(s.km)} · rota şu an çizilemiyor`}
      </Yazi>
      {!yeter ? <Yazi kalinlik="kalin" style={{ color: renk.baglanti }}>Bu şarjla güvenle yetişemeyebilirsin. Daha yakın bir istasyon seç.</Yazi> : null}
      {s.konum ? (
        <Pressable
          onPress={() => Linking.openURL(yolTarifiAdresi(s.konum!, gps ? undefined : baslangic))}
          accessibilityRole="link"
          style={{ minHeight: 60, borderRadius: 30, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' }}
        >
          <Yazi kalinlik="ekstra" style={{ fontSize: 18, color: renk.vurguUstu }}>Google Maps ile yola çık</Yazi>
        </Pressable>
      ) : (
        <Yazi style={soluk}>Örnek istasyon: yol tarifi sunucu bağlanınca açılır.</Yazi>
      )}
      <Pressable onPress={geri} accessibilityRole="button" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Yazi kalinlik="kalin">Listeye dön</Yazi>
      </Pressable>
    </View>
  );
}

export default function Sarj() {
  const { renk, kart, soluk, girdi } = useStiller();
  const { arac, batarya: tahmin } = usePlan();
  const konum = useKonum();
  const [elle, setElle] = useState<{ metin: string; yer?: Yer }>({ metin: '' });
  const [batarya, setBatarya] = useState(String(Math.max(1, tahmin)));
  const [ara, setAra] = useState('');
  const [sonuc, setSonuc] = useState<SarjAramasi | { hata: string } | null>(null);
  const [secili, setSecili] = useState<SarjIstasyonu | null>(null);

  const yuzde = Number(batarya);
  const gecerli = yuzde >= 1 && yuzde <= 100;
  const nereden = konum ? { konum } : { nereden: elle.metin.trim(), neredenYer: elle.yer };
  const hazir = gecerli && (!sunucuVar || !!konum || elle.metin.trim().length >= 3);

  useEffect(() => {
    let guncel = true;
    setSonuc(null);
    if (!hazir) return;
    // Yazma bitince bir kez sorulur.
    const zaman = setTimeout(() => {
      (sunucuVar
        ? yakindakiSarj({ ...nereden, bataryaYuzde: yuzde, ara: ara.trim() }, arac)
        : Promise.resolve({ istasyonlar: ORNEK_SARJ_ISTASYONLARI })
      ).then((s) => guncel && setSonuc(s));
    }, 600);
    return () => {
      guncel = false;
      clearTimeout(zaman);
    };
  }, [konum, elle, yuzde, ara, arac, hazir]);

  const liste = sonuc && 'istasyonlar' in sonuc ? sonuc : null;

  if (secili) {
    return (
      <KoyuEkran baslik="Şarj">
        <Secilen s={secili} baslangic={konum ?? liste?.konum} gps={!!konum} bataryaYuzde={yuzde} geri={() => setSecili(null)} />
      </KoyuEkran>
    );
  }

  return (
    <KoyuEkran baslik="Şarj" sag="hızlı istasyonlar">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Yazi kalinlik="kalin" style={{ flex: 1, fontSize: 17 }}>Bataryan şu an (%)</Yazi>
        <TextInput value={batarya} onChangeText={(v) => setBatarya(v.replace(/\D/g, '').slice(0, 3))} inputMode="numeric" accessibilityLabel="Batarya yüzdesi" selectTextOnFocus style={{ ...girdi, width: 96, textAlign: 'center' }} />
      </View>

      {sunucuVar && !konum ? (
        <View style={{ gap: 8 }}>
          <Yazi style={soluk}>{konum === undefined ? 'Konumun bekleniyor… İstersen yazabilirsin.' : 'Konumunu alamadık. Neredesin?'}</Yazi>
          <View style={{ ...kart, borderRadius: 10, paddingHorizontal: 14 }}>
            <AdresAlani etiket="Konum" deger={elle.metin} degistir={(metin, yer) => setElle({ metin, yer })} />
          </View>
        </View>
      ) : null}

      <TextInput value={ara} onChangeText={setAra} placeholder="İl, marka ya da ad ara" placeholderTextColor={renk.soluk} accessibilityLabel="İstasyon ara" style={girdi} />

      <View style={{ gap: 12 }}>
        {!gecerli ? <Yazi>Batarya yüzdesini 1 ile 100 arasında yaz.</Yazi> : null}
        {hazir && !sonuc ? <Yazi>İstasyonlar aranıyor…</Yazi> : null}
        {sonuc && 'hata' in sonuc ? <Yazi>{sonuc.hata}</Yazi> : null}
        {liste && !liste.istasyonlar.length ? <Yazi>Bu aramaya uyan hızlı istasyon bulamadık.</Yazi> : null}
        {liste && !ara.trim() && liste.istasyonlar.length && !liste.istasyonlar.some((s) => s.yeter) ? (
          <Yazi kalinlik="kalin" style={{ color: renk.baglanti }}>Güvenle yetişebileceğin istasyon yok. En yakınları bunlar.</Yazi>
        ) : null}
        {liste?.istasyonlar.map((s) => <IstasyonKarti key={s.id} s={s} sec={() => setSecili(s)} />)}
      </View>

      <Yazi style={{ ...soluk, fontSize: 13 }}>
        {sunucuVar ? 'Mesafe ve batarya tahminidir. İstasyonun boş olup olmadığını bilmiyoruz.' : 'Örnek liste: gerçek istasyonlar sunucu bağlanınca gelir.'}
      </Yazi>
      {arac.evdbUrl ? <EvdbBaglantisi url={arac.evdbUrl} /> : null}
    </KoyuEkran>
  );
}
