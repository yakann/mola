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
import { istasyonaRota, sunucuVar, yakindakiSarj, yakindakiYakit } from '../src/api';
import { ORNEK_SARJ_ISTASYONLARI, ORNEK_YAKIT_ISTASYONLARI } from '../src/data/ornek';
import { lpgMetni, yakitFiyatMetni } from '../src/lib/yakit';
import { LpgBildirimi } from '../src/components/LpgBildirimi';
import type { Konum, SarjIstasyonu, SarjRotasi, YakitIstasyonu, Yer } from '../src/data/tipler';

type Istasyon = SarjIstasyonu | YakitIstasyonu;
type Sonuc = { konum?: Konum; istasyonlar: Istasyon[] } | { hata: string };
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

function IstasyonKarti({ s, sec }: { s: Istasyon; sec: () => void }) {
  const { renk, kart, soluk } = useStiller();
  return (
    <Pressable onPress={sec} accessibilityRole="button" style={{ ...kart, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Rozet tur={'kw' in s ? 'sarj' : 'yakit'}>
        <Ikon ad={'kw' in s ? 'simsek' : 'pompa'} boyut={17} kalinlik={2.6} />
      </Rozet>
      <View style={{ flex: 1, gap: 3 }}>
        <Yazi kalinlik="ekstra" style={{ fontSize: 17, lineHeight: 21 }}>{s.ad}</Yazi>
        <Yazi style={soluk}>{'kw' in s ? `${s.kw} kW · ${fiyatMetni(s.fiyatTlKwh, s.fiyatTarihi)}` : `${s.marka ?? '[MARKA]'} · ${yakitFiyatMetni(s)}`}</Yazi>
        {s.yeter ? (
          <Yazi style={soluk}>vardığında tahmini {'kw' in s ? '' : 'depo '}%{s.varisYuzde}</Yazi>
        ) : (
          <View style={{ alignSelf: 'flex-start', backgroundColor: renk.vurgu, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Yazi kalinlik="ekstra" style={{ fontSize: 13, color: renk.vurguUstu }}>{'kw' in s ? 'Bu şarjla yetmeyebilir' : 'Bu depoyla yetmeyebilir'}</Yazi>
          </View>
        )}
        {!('kw' in s) && lpgMetni(s.lpg) ? <Yazi kalinlik="kalin" style={{ fontSize: 13, color: renk.uyari }}>{lpgMetni(s.lpg)}</Yazi> : null}
      </View>
      <Yazi kalinlik="ekstra" style={{ fontSize: 22 }}>{km(s.km)}</Yazi>
    </Pressable>
  );
}

// Seçilen istasyon: haritada rota, yol tarifi Google Maps'te.
function Secilen({ s, baslangic, gps, bataryaYuzde, geri }: { s: Istasyon; baslangic?: Konum; gps: boolean; bataryaYuzde: number; geri: () => void }) {
  const { renk, soluk } = useStiller();
  const { arac, plan, yakit, yakitKaydi } = usePlan();
  const yakitli = plan ? !!plan.yakitTipi : yakitKaydi.tip !== 'elektrik';
  const [rota, setRota] = useState<SarjRotasi | null | undefined>(undefined);
  useEffect(() => {
    let guncel = true;
    if (!baslangic || !s.konum) {
      setRota(null);
      return;
    }
    istasyonaRota(baslangic, s.konum, bataryaYuzde, arac, yakitli ? yakit : null).then((r) => guncel && setRota(r));
    return () => {
      guncel = false;
    };
  }, [s.id]);
  const yeter = rota?.yeter ?? s.yeter;

  return (
    <View style={{ gap: 14 }}>
      <Yazi kalinlik="ekstra" style={{ fontSize: 22 }}>{s.ad}</Yazi>
      <View style={{ height: 300, borderRadius: 14, overflow: 'hidden' }}>
        <Harita duraklar={[]} nereden="Buradasın" nereye={yakitli ? 'Yakıt' : 'Şarj'} rota={rota?.cizgi} hedefRengi={yakitli ? rozet.yakit : rozet.sarj} yukseklik={300} />
      </View>
      <Yazi kalinlik="kalin" style={{ fontSize: 18 }}>
        {rota === undefined
          ? 'Rota çiziliyor…'
          : rota
            ? `${km(rota.km)} · ~${rota.surusDk} dk · vardığında tahmini ${yakitli ? 'depo ' : ''}%${rota.varisYuzde}`
            : `Yaklaşık ${km(s.km)} · rota şu an çizilemiyor`}
      </Yazi>
      {!yeter ? <Yazi kalinlik="kalin" style={{ color: renk.hata }}>Bu {yakitli ? 'depoyla' : 'şarjla'} güvenle yetişemeyebilirsin. Daha yakın bir istasyon seç.</Yazi> : null}
      {!('kw' in s) && s.lpg ? <LpgBildirimi id={s.id} durum={s.lpg} /> : null}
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
  const { arac, batarya: tahmin, plan, yakit, yakitKaydi } = usePlan();
  const yakitli = plan ? !!plan.yakitTipi : yakitKaydi.tip !== 'elektrik';
  const baslik = yakitli ? 'Yakıt' : 'Şarj';
  const konum = useKonum();
  const [elle, setElle] = useState<{ metin: string; yer?: Yer }>({ metin: '' });
  const [batarya, setBatarya] = useState(String(Math.max(1, tahmin)));
  const [ara, setAra] = useState('');
  const [sonuc, setSonuc] = useState<Sonuc | null>(null);
  const [secili, setSecili] = useState<Istasyon | null>(null);

  const yuzde = Number(batarya);
  const gecerli = yuzde >= 1 && yuzde <= 100;
  const nereden = konum ? { konum } : { nereden: elle.metin.trim(), neredenYer: elle.yer };
  const hazir = gecerli && (!yakitli || !!yakit) && (!sunucuVar || !!konum || elle.metin.trim().length >= 3);

  useEffect(() => {
    let guncel = true;
    setSonuc(null);
    if (!hazir) return;
    // Yazma bitince bir kez sorulur.
    const zaman = setTimeout(() => {
      ((!sunucuVar
        ? Promise.resolve({ istasyonlar: yakitli ? ORNEK_YAKIT_ISTASYONLARI : ORNEK_SARJ_ISTASYONLARI })
        : yakitli
          ? yakindakiYakit({ ...nereden, depoYuzde: yuzde, ara: ara.trim() }, yakit!)
          : yakindakiSarj({ ...nereden, bataryaYuzde: yuzde, ara: ara.trim() }, arac)) as Promise<Sonuc>
      ).then((s) => guncel && setSonuc(s));
    }, 600);
    return () => {
      guncel = false;
      clearTimeout(zaman);
    };
  }, [konum, elle, yuzde, ara, arac, yakit, yakitli, hazir]);

  const liste = sonuc && 'istasyonlar' in sonuc ? sonuc : null;

  if (secili) {
    return (
      <KoyuEkran baslik={baslik}>
        <Secilen s={secili} baslangic={konum ?? liste?.konum} gps={!!konum} bataryaYuzde={yuzde} geri={() => setSecili(null)} />
      </KoyuEkran>
    );
  }

  return (
    <KoyuEkran baslik={baslik} sag={yakitli ? 'yakındaki istasyonlar' : 'hızlı istasyonlar'}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Yazi kalinlik="kalin" style={{ flex: 1, fontSize: 17 }}>{yakitli ? 'Deponda şu an (%)' : 'Bataryan şu an (%)'}</Yazi>
        <TextInput value={batarya} onChangeText={(v) => setBatarya(v.replace(/\D/g, '').slice(0, 3))} inputMode="numeric" accessibilityLabel={yakitli ? 'Depo yüzdesi' : 'Batarya yüzdesi'} selectTextOnFocus style={{ ...girdi, width: 96, textAlign: 'center' }} />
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
        {!gecerli ? <Yazi>Yüzdeyi 1 ile 100 arasında yaz.</Yazi> : null}
        {yakitli && !yakit ? <Yazi>Önce Aracın ekranında depo ve tüketimi gir.</Yazi> : null}
        {hazir && !sonuc ? <Yazi>İstasyonlar aranıyor…</Yazi> : null}
        {sonuc && 'hata' in sonuc ? <Yazi>{sonuc.hata}</Yazi> : null}
        {liste && !liste.istasyonlar.length ? <Yazi>Bu aramaya uyan istasyon bulamadık.</Yazi> : null}
        {liste && !ara.trim() && liste.istasyonlar.length && !liste.istasyonlar.some((s) => s.yeter) ? (
          <Yazi kalinlik="kalin" style={{ color: renk.hata }}>Güvenle yetişebileceğin istasyon yok. En yakınları bunlar.</Yazi>
        ) : null}
        {liste?.istasyonlar.map((s) => <IstasyonKarti key={s.id} s={s} sec={() => setSecili(s)} />)}
      </View>

      <Yazi style={{ ...soluk, fontSize: 13 }}>
        {sunucuVar ? `Mesafe ve ${yakitli ? 'depo' : 'batarya'} tahminidir. ${yakitli ? 'İstasyonlar © OpenStreetMap katkıcıları.' : 'İstasyonun boş olup olmadığını bilmiyoruz.'}` : 'Örnek liste: gerçek istasyonlar sunucu bağlanınca gelir.'}
      </Yazi>
      {!yakitli && arac.evdbUrl ? <EvdbBaglantisi url={arac.evdbUrl} /> : null}
    </KoyuEkran>
  );
}
