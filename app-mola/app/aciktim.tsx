// Telefon, yolda: "Acıktım". Şarj da olsun mu? + önümüzdeki yerler.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect } from 'expo-router';
import { KoyuEkran, useYoldaDon } from '../src/components/KoyuEkran';
import { Tabela } from '../src/components/Tabela';
import { IkiliSecici, Yazi } from '../src/components/Ogeler';
import { ornekYemekOnerileri } from '../src/data/ornek';
import { yakindakiYemek } from '../src/api';
import { YerAyrintisi } from '../src/components/YerAyrintisi';
import { useYolUstu } from '../src/lib/useYolUstu';
import { fiyatMetni } from '../src/lib/fiyat';
import type { RotaCizgisi, YemekOnerisi } from '../src/data/tipler';
import { usePlan } from '../src/state/plan';
import { renk } from '../src/theme';

const beyaz = { color: renk.beyaz };

type TabelaProps = { rota?: RotaCizgisi; o: YemekOnerisi; gercek: boolean; acik: boolean; ac: () => void; sec: () => void };

function OneriTabelasi({ rota, o, gercek, acik, ac, sec }: TabelaProps) {
  return (
    <View>
      <Pressable onPress={ac} accessibilityRole="button" aria-expanded={acik}>
        <Tabela tur="yemek" bitisik={o.sarj ? 'ust' : undefined}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 19 }}>{o.ad}</Yazi>
              <Yazi style={{ ...beyaz, fontSize: 15, marginTop: 3 }}>{o.tur}</Yazi>
              <Yazi style={{ ...beyaz, fontSize: 13, marginTop: 3 }}>{gercek ? 'Şu an açık · puan için dokun' : "★ [PUAN] · [SAAT]'e kadar açık"}</Yazi>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 24 }}>{o.ileriKm} km</Yazi>
              <Yazi style={{ ...beyaz, fontSize: 13 }}>{o.sapma}</Yazi>
            </View>
          </View>
        </Tabela>
      </Pressable>
      {o.sarj ? (
        <Tabela tur="sarj" bitisik="alt">
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 15 }}>
              {o.sarj.kw} kW · {fiyatMetni(o.sarj.fiyatTlKwh, o.sarj.fiyatTarihi)}
            </Yazi>
            {o.ikinciMolayiAtlatir ? (
              <View style={{ backgroundColor: renk.vurgu, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
                <Yazi kalinlik="ekstra" style={{ fontSize: 13 }}>2. molayı atlayabilirsin</Yazi>
              </View>
            ) : null}
          </View>
        </Tabela>
      ) : null}
      {acik ? (
        <View style={{ gap: 10, paddingTop: 8 }}>
          {gercek ? <YerAyrintisi placeId={o.id} konum={o.konum} rota={rota} /> : null}
          <Pressable onPress={sec} accessibilityRole="button" style={{ minHeight: 48, borderRadius: 10, backgroundColor: renk.beyaz, alignItems: 'center', justifyContent: 'center' }}>
            <Yazi kalinlik="ekstra">Buraya uğra</Yazi>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export default function Aciktim() {
  const { plan, setAraMola } = usePlan();
  const [sarjDa, setSarjDa] = useState<'evet' | 'hayir'>('evet');
  const [acikYer, setAcikYer] = useState<string | null>(null);
  const don = useYoldaDon();
  const evet = sarjDa === 'evet';
  const liste = useYolUstu(() => yakindakiYemek(plan?.rota, evet), () => ornekYemekOnerileri(evet), `${sarjDa}:${plan?.rota?.cizgi}`);
  if (!plan) return <Redirect href="/" />;

  const oneriler = liste?.yerler ?? [];
  const ikinciSarjVar = plan.duraklar.filter((d) => d.tur === 'sarj').length > 1;
  const ipucu = !evet
    ? 'Planındaki şarj molaları aynen kalır.'
    : ikinciSarjVar && oneriler.some((o) => o.ikinciMolayiAtlatir)
      ? 'Öneririz: yemekteyken şarj edersen planındaki 2. molaya gerek kalmayabilir.'
      : 'Yemek yerken şarj da edersin.';

  return (
    <KoyuEkran baslik="Acıktım" sag="önümüzdeki 40 dk">
      <View style={{ gap: 10 }}>
        <Yazi kalinlik="kalin" style={{ ...beyaz, fontSize: 17 }}>Şarj da olsun mu?</Yazi>
        <IkiliSecici<'evet' | 'hayir'>
          koyu
          etiket="Şarj seçimi"
          deger={sarjDa}
          sec={setSarjDa}
          secenekler={[
            { deger: 'evet', etiket: 'Evet' },
            { deger: 'hayir', etiket: 'Sadece yemek' },
          ]}
        />
        <Yazi style={{ fontSize: 15, lineHeight: 21, color: renk.koyuSoluk }}>{ipucu}</Yazi>
      </View>

      <View style={{ gap: 14 }}>
        {!liste ? <Yazi style={beyaz}>Yerler aranıyor…</Yazi> : null}
        {liste && !oneriler.length ? (
          <Yazi style={beyaz}>{evet ? 'Yanında hızlı şarj olan açık bir yer bulamadık. "Sadece yemek" ile bak.' : 'Önümüzde açık bir yer bulamadık.'}</Yazi>
        ) : null}
        {oneriler.map((o) => (
          <OneriTabelasi
            key={o.id}
            o={o}
            rota={plan.rota}
            gercek={liste!.gercek}
            acik={acikYer === o.id}
            ac={() => setAcikYer(acikYer === o.id ? null : o.id)}
            sec={() => {
              setAraMola(o);
              don();
            }}
          />
        ))}
      </View>

      {liste ? (
        <Yazi style={{ fontSize: 13, color: renk.koyuSoluk }}>
          {liste.gercek ? 'Google Maps · uzaklıklar çıkış noktasından, sapma süreleri tahmini.' : 'Örnek öneriler: gerçek yerler şu an alınamıyor.'}
        </Yazi>
      ) : null}
    </KoyuEkran>
  );
}
