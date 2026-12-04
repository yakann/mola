// Ekran 2: Plan özeti ve "Yola çık".
import { View, Pressable } from 'react-native';
import { Link, Redirect } from 'expo-router';
import { WebKabuk } from '../src/components/WebKabuk';
import { RotaHaritasi } from '../src/components/RotaHaritasi';
import { Tabela } from '../src/components/Tabela';
import { Ikon } from '../src/components/Ikon';
import { AnaButon, Yazi } from '../src/components/Ogeler';
import { usePlan, tercihOzeti } from '../src/state/plan';
import type { Durak } from '../src/data/tipler';
import { renk } from '../src/theme';

const beyaz = { color: renk.beyaz };

function DurakTabelasi({ d }: { d: Durak }) {
  if (d.tur === 'gezi' && d.gezi) {
    return (
      <Tabela tur="gezi">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Ikon ad="gezi" boyut={22} />
          <View style={{ flex: 1 }}>
            <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 18 }}>{d.ad}</Yazi>
            <Yazi style={{ ...beyaz, fontSize: 14, marginTop: 3 }}>+{d.gezi.sapmaDk} dk sapma · {d.gezi.geziDk} dk gezi</Yazi>
          </View>
          <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 22 }}>{d.yolKm} km</Yazi>
        </View>
      </Tabela>
    );
  }
  const s = d.sarj!;
  return (
    <View>
      <Tabela tur="sarj" bitisik={d.yemek ? 'ust' : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 20 }}>{d.ad}</Yazi>
            <Yazi style={{ ...beyaz, fontSize: 15, marginTop: 4 }}>
              {s.dakika} dk şarj · %{s.baslangicYuzde} → %{s.bitisYuzde}
            </Yazi>
          </View>
          <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 26 }}>{d.yolKm} km</Yazi>
        </View>
      </Tabela>
      {d.yemek ? (
        <Tabela tur="yemek" bitisik="alt">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ikon ad="yemek" boyut={18} />
            <Yazi kalinlik="orta" style={{ ...beyaz, fontSize: 15 }}>{d.yemek}</Yazi>
          </View>
        </Tabela>
      ) : null}
    </View>
  );
}

export default function Ozet() {
  const { plan, tercihler } = usePlan();
  if (!plan) return <Redirect href="/" />;

  const molaSayisi = plan.duraklar.filter((d) => d.tur === 'sarj').length;
  const geziSayisi = plan.duraklar.filter((d) => d.tur === 'gezi').length;
  const molaMetni = molaSayisi ? `${molaSayisi} mola` : 'Şarj molası yok';
  const baslik = geziSayisi ? `${molaMetni}${molaSayisi ? ' ve' : ','} ${geziSayisi} görülecek yer` : molaMetni;

  const panel = (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Yazi kalinlik="ekstra" style={{ fontSize: 26 }}>
            {plan.nereden.split(',').pop()?.trim()} → {plan.nereye.split(',').pop()?.trim()}
          </Yazi>
          <Yazi style={{ fontSize: 15, color: renk.soluk, marginTop: 6 }}>{tercihOzeti(tercihler)}</Yazi>
        </View>
        <Link href="/" asChild>
          <Pressable accessibilityRole="link" style={{ paddingVertical: 10 }}>
            <Yazi kalinlik="orta" style={{ color: renk.sarj, fontSize: 15 }}>Düzenle</Yazi>
          </Pressable>
        </Link>
      </View>

      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
          <Yazi kalinlik="ekstra" style={{ fontSize: 22 }}>{baslik}</Yazi>
          <Yazi style={{ fontSize: 14, color: renk.soluk }}>
            {plan.toplamKm ?? '[KM]'} km · şarj ₺{plan.sarjTutariTl ?? '[TUTAR]'}
          </Yazi>
        </View>
        <View style={{ gap: 12 }}>
          {plan.duraklar.map((d) => (
            <DurakTabelasi key={d.id} d={d} />
          ))}
        </View>
        {plan.varisYuzde != null ? (
          <Yazi style={{ fontSize: 14, color: renk.soluk }}>
            {plan.nereye.split(',').pop()?.trim()} varışında tahmini batarya: %{plan.varisYuzde}
          </Yazi>
        ) : null}
        {tercihler.yemek && tercihler.yemekYeri === 'iyi-bir-yer' ? (
          <Yazi style={{ fontSize: 14, color: renk.soluk }}>
            Ayrı bir yemek yeri bu örnek planda henüz yok; yolda "Acıktım" ile bakabilirsin.
          </Yazi>
        ) : null}
        {plan.ornekVeri ? (
          <Yazi style={{ fontSize: 13, color: renk.soluk }}>Örnek plan: batarya, süre ve yemek bilgisi gerçek hesap değil. Yola çıkmadan istasyonları kontrol et.</Yazi>
        ) : null}
      </View>

      <View style={{ marginTop: 'auto' }}>
        <AnaButon etiket="Yola çık" href="/yolda" />
      </View>
    </>
  );

  return <WebKabuk panel={panel} harita={<RotaHaritasi duraklar={plan.duraklar} nereden={plan.nereden} nereye={plan.nereye} />} />;
}
