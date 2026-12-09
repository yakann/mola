// Telefon, yolda: "Acıktım". Şarj da olsun mu? + önümüzdeki yerler.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect } from 'expo-router';
import { KoyuEkran, useYoldaDon } from '../src/components/KoyuEkran';
import { Tabela } from '../src/components/Tabela';
import { IkiliSecici, Yazi } from '../src/components/Ogeler';
import { ornekYemekOnerileri } from '../src/data/ornek';
import type { YemekOnerisi } from '../src/data/tipler';
import { usePlan } from '../src/state/plan';
import { renk } from '../src/theme';

const beyaz = { color: renk.beyaz };

function OneriTabelasi({ o, sec }: { o: YemekOnerisi; sec: () => void }) {
  return (
    <Pressable onPress={sec} accessibilityRole="button">
      <Tabela tur="yemek" bitisik={o.sarj ? 'ust' : undefined}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 19 }}>{o.ad}</Yazi>
            <Yazi style={{ ...beyaz, fontSize: 15, marginTop: 3 }}>{o.tur}</Yazi>
            {/* ponytail: puan ve kapanış saati için kaynak yok; veri gelince YemekOnerisi'ne alan eklenir. */}
            <Yazi style={{ ...beyaz, fontSize: 13, marginTop: 3 }}>★ [PUAN] · [SAAT]'e kadar açık</Yazi>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 24 }}>{o.ileriKm} km</Yazi>
            <Yazi style={{ ...beyaz, fontSize: 13 }}>{o.sapma}</Yazi>
          </View>
        </View>
      </Tabela>
      {o.sarj ? (
        <Tabela tur="sarj" bitisik="alt">
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 15 }}>
              {o.sarj.kw} kW · ₺{o.sarj.fiyatTlKwh ?? '[FİYAT]'}/kWh
            </Yazi>
            {o.ikinciMolayiAtlatir ? (
              <View style={{ backgroundColor: renk.vurgu, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
                <Yazi kalinlik="ekstra" style={{ fontSize: 13 }}>2. molayı atlayabilirsin</Yazi>
              </View>
            ) : null}
          </View>
        </Tabela>
      ) : null}
    </Pressable>
  );
}

export default function Aciktim() {
  const { plan, setAraMola } = usePlan();
  const [sarjDa, setSarjDa] = useState<'evet' | 'hayir'>('evet');
  const don = useYoldaDon();
  if (!plan) return <Redirect href="/" />;

  const oneriler = ornekYemekOnerileri(sarjDa === 'evet');
  const ikinciSarjVar = plan.duraklar.filter((d) => d.tur === 'sarj').length > 1;
  const ipucu =
    sarjDa === 'hayir'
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
        {oneriler.map((o) => (
          <OneriTabelasi
            key={o.id}
            o={o}
            sec={() => {
              setAraMola(o);
              don();
            }}
          />
        ))}
      </View>

      {plan.ornekVeri ? (
        <Yazi style={{ fontSize: 13, color: renk.koyuSoluk }}>Örnek öneriler: gerçek yerler sunucu bağlanınca gelecek.</Yazi>
      ) : null}
    </KoyuEkran>
  );
}
