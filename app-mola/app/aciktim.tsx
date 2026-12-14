// Telefon, yolda: "Acıktım". Şarj da olsun mu? + önümüzdeki yerler.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect } from 'expo-router';
import { KoyuEkran, useYoldaDon } from '../src/components/KoyuEkran';
import { Rozet } from '../src/components/Tabela';
import { Ikon } from '../src/components/Ikon';
import { IkiliSecici, Yazi } from '../src/components/Ogeler';
import { ornekYemekOnerileri } from '../src/data/ornek';
import { yakindakiYemek } from '../src/api';
import { YerAyrintisi } from '../src/components/YerAyrintisi';
import { useYolUstu } from '../src/lib/useYolUstu';
import { fiyatMetni } from '../src/lib/fiyat';
import { lpgMetni, yakitFiyatMetni } from '../src/lib/yakit';
import type { RotaCizgisi, YemekOnerisi } from '../src/data/tipler';
import { usePlan } from '../src/state/plan';
import { geceMi } from '../src/lib/cikis';
import { useTema } from '../src/theme';

type KartProps = { rota?: RotaCizgisi; o: YemekOnerisi; gercek: boolean; gece: boolean; acik: boolean; ac: () => void; sec: () => void };

function OneriKarti({ rota, o, gercek, gece, acik, ac, sec }: KartProps) {
  const { renk, kart } = useTema();
  return (
    <View style={{ ...kart, paddingHorizontal: 16, paddingVertical: 14, gap: 10 }}>
      <Pressable onPress={ac} accessibilityRole="button" aria-expanded={acik} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Rozet tur="yemek" boyut={36}>
          <Ikon ad="yemek" boyut={18} kalinlik={2.2} />
        </Rozet>
        <View style={{ flex: 1 }}>
          <Yazi kalinlik="ekstra" style={{ fontSize: 18, lineHeight: 22 }}>{o.ad}</Yazi>
          <Yazi style={{ fontSize: 14, color: renk.soluk, marginTop: 2 }}>{o.tur}</Yazi>
          <Yazi style={{ fontSize: 13, color: renk.soluk, marginTop: 2 }}>{!gercek ? "★ [PUAN] · [SAAT]'e kadar açık" : gece ? 'Açık olduğu doğrulanmadı · saat ve puan için dokun' : 'Şu an açık · puan için dokun'}</Yazi>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Yazi kalinlik="ekstra" style={{ fontSize: 24 }}>
            {o.ileriKm}
            <Yazi kalinlik="kalin" style={{ fontSize: 14, color: renk.soluk }}> km</Yazi>
          </Yazi>
          <Yazi style={{ fontSize: 13, color: renk.soluk }}>{o.sapma}</Yazi>
        </View>
      </Pressable>
      {o.sarj ? (
        <View style={{ borderTopWidth: 1, borderColor: renk.cizgi, paddingTop: 10, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <Rozet tur="sarj" boyut={24}>
            <Ikon ad="simsek" boyut={12} kalinlik={2.8} />
          </Rozet>
          <Yazi kalinlik="orta" style={{ flex: 1, fontSize: 14 }}>
            {o.sarj.kw} kW · {fiyatMetni(o.sarj.fiyatTlKwh, o.sarj.fiyatTarihi)}
          </Yazi>
          {o.ikinciMolayiAtlatir ? (
            <View style={{ backgroundColor: renk.vurgu, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
              <Yazi kalinlik="ekstra" style={{ fontSize: 12, color: renk.vurguUstu }}>2. molayı atlayabilirsin</Yazi>
            </View>
          ) : null}
        </View>
      ) : null}
      {o.yakit ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Rozet tur="yakit" boyut={24}>
            <Ikon ad="pompa" boyut={13} kalinlik={2.4} />
          </Rozet>
          <Yazi kalinlik="orta" style={{ flex: 1, fontSize: 14 }}>
            {o.yakit.marka ?? 'Yanında istasyon'} · {yakitFiyatMetni(o.yakit)}{o.yakit.lpg ? ` · ${lpgMetni(o.yakit.lpg)}` : ''}
          </Yazi>
        </View>
      ) : null}
      {acik ? (
        <View style={{ gap: 10 }}>
          {gercek ? <YerAyrintisi placeId={o.id} konum={o.konum} rota={rota} /> : null}
          <Pressable onPress={sec} accessibilityRole="button" style={{ minHeight: 48, borderRadius: 10, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' }}>
            <Yazi kalinlik="ekstra" style={{ color: renk.vurguUstu }}>Buraya uğra</Yazi>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export default function Aciktim() {
  const { renk } = useTema();
  const { plan, setAraMola, yol } = usePlan();
  const [sorguKm] = useState(yol.km); // liste bu km'den ileriye sorulur
  const rota = plan?.rota && { ...plan.rota, konumKm: sorguKm ?? 0 };
  const [sarjDa, setSarjDa] = useState<'evet' | 'hayir'>('evet');
  const [acikYer, setAcikYer] = useState<string | null>(null);
  const don = useYoldaDon();
  const evet = sarjDa === 'evet';
  // Yemeğe tahminen 20 dk sonra varılır: yoldaysan şimdiye, değilsen çıkış saatine göre.
  const [gece] = useState(() => geceMi(new Date((sorguKm == null && plan?.cikis ? Date.parse(plan.cikis) : Date.now()) + 20 * 60_000)));
  const liste = useYolUstu(() => yakindakiYemek(rota, evet, gece, plan?.yakitTipi), () => ornekYemekOnerileri(evet, !!plan?.yakitTipi), `${sarjDa}:${plan?.rota?.cizgi}`);
  if (!plan) return <Redirect href="/" />;

  const oneriler = liste?.yerler ?? [];
  const yakitli = !!plan.yakitTipi;
  const ikinciSarjVar = plan.duraklar.filter((d) => d.tur === 'sarj').length > 1;
  const ipucu = !evet
    ? `Planındaki ${yakitli ? 'yakıt' : 'şarj'} molaları aynen kalır.`
    : yakitli
      ? 'Yanında akaryakıt istasyonu olan yerleri gösteriyoruz.'
    : ikinciSarjVar && oneriler.some((o) => o.ikinciMolayiAtlatir)
      ? 'Öneririz: yemekteyken şarj edersen planındaki 2. molaya gerek kalmayabilir.'
      : 'Yemek yerken şarj da edersin.';

  return (
    <KoyuEkran baslik="Acıktım" sag="önümüzdeki 40 dk">
      <View style={{ gap: 10 }}>
        <Yazi kalinlik="kalin" style={{ fontSize: 17 }}>{yakitli ? 'Yakıt da alalım mı?' : 'Şarj da olsun mu?'}</Yazi>
        <IkiliSecici<'evet' | 'hayir'>
          etiket={yakitli ? 'Yakıt seçimi' : 'Şarj seçimi'}
          deger={sarjDa}
          sec={setSarjDa}
          secenekler={[
            { deger: 'evet', etiket: 'Evet' },
            { deger: 'hayir', etiket: 'Sadece yemek' },
          ]}
        />
        <Yazi style={{ fontSize: 15, lineHeight: 21, color: renk.soluk }}>{ipucu}</Yazi>
        {gece && liste?.gercek ? (
          <Yazi style={{ fontSize: 14, color: renk.soluk }}>Gece saati: otoyol tesisi ve akaryakıt istasyonlarını gösteriyoruz.</Yazi>
        ) : null}
      </View>

      <View style={{ gap: 14 }}>
        {!liste ? <Yazi style={{ color: renk.yazi }}>Yerler aranıyor…</Yazi> : null}
        {liste && !oneriler.length ? (
          <Yazi style={{ color: renk.yazi }}>{evet ? `Yanında ${yakitli ? 'akaryakıt istasyonu' : 'hızlı şarj'} olan bir yer bulamadık. "Sadece yemek" ile bak.` : gece ? 'Önümüzde bir tesis ya da istasyon bulamadık.' : 'Önümüzde açık bir yer bulamadık.'}</Yazi>
        ) : null}
        {oneriler.map((o) => (
          <OneriKarti
            key={o.id}
            o={o}
            rota={plan.rota}
            gercek={liste!.gercek}
            gece={gece}
            acik={acikYer === o.id}
            ac={() => setAcikYer(acikYer === o.id ? null : o.id)}
            sec={() => {
              setAraMola({ ...o, yolKm: (sorguKm ?? 0) + o.ileriKm });
              don();
            }}
          />
        ))}
      </View>

      {liste ? (
        <Yazi style={{ fontSize: 13, color: renk.soluk }}>
          {liste.gercek ? `Google Maps · uzaklıklar ${sorguKm == null ? 'çıkış noktasından' : 'bulunduğun yerden'}, sapma süreleri tahmini.` : 'Örnek öneriler: gerçek yerler şu an alınamıyor.'}
        </Yazi>
      ) : null}
    </KoyuEkran>
  );
}
