// Ekran 2: Plan özeti ve "Yola çık".
import type { ReactNode } from 'react';
import { View, Pressable } from 'react-native';
import { Link, Redirect } from 'expo-router';
import { WebKabuk } from '../src/components/WebKabuk';
import { Harita } from '../src/components/Harita';
import { kisaAd as kisa } from '../src/lib/kisaAd';
import { Tabela } from '../src/components/Tabela';
import { Ikon } from '../src/components/Ikon';
import { AnaButon, Yazi } from '../src/components/Ogeler';
import { usePlan, tercihOzeti } from '../src/state/plan';
import type { Durak } from '../src/data/tipler';
import { renk } from '../src/theme';
import { yedekMetni } from '../src/lib/yedek';
import { fiyatMetni } from '../src/lib/fiyat';
import { sapmaMetni } from '../src/lib/sapma';
import { cikisEtiketi } from '../src/lib/cikis';
import { EvdbBaglantisi } from '../src/components/EvdbBaglantisi';
import type { Plan } from '../src/data/tipler';

const beyaz = { color: renk.beyaz };

// Zaman çizelgesinin bir satırı: solda saat, sağda mola.
function Satir({ saat, ortala = false, children }: { saat: string; ortala?: boolean; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: ortala ? 'center' : 'flex-start' }}>
      <Yazi kalinlik="ekstra" style={{ width: 50, fontSize: 16, fontVariant: ['tabular-nums'], paddingTop: ortala ? 0 : 12 }}>{saat}</Yazi>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

function Bilgi({ etiket, deger }: { etiket: string; deger: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Yazi style={{ fontSize: 12, color: renk.soluk }}>{etiket}</Yazi>
      <Yazi kalinlik="ekstra" style={{ fontSize: 20 }}>{deger}</Yazi>
    </View>
  );
}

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
  const sapma = sapmaMetni(d.sapmaDk, d.sapmaTahmini);
  return (
    <View>
      <Tabela tur="sarj" bitisik={d.yemek ? 'ust' : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Yazi kalinlik="ekstra" style={{ ...beyaz, fontSize: 20 }}>{d.ad}</Yazi>
            <Yazi style={{ ...beyaz, fontSize: 15, marginTop: 4 }}>
              {s.dakika} dk şarj · %{s.baslangicYuzde} → %{s.bitisYuzde}
            </Yazi>
            {sapma ? <Yazi kalinlik="kalin" style={{ ...beyaz, fontSize: 14, marginTop: 3 }}>{sapma}</Yazi> : null}
            <Yazi style={{ ...beyaz, fontSize: 13, marginTop: 3 }}>{fiyatMetni(s.fiyatTlKwh, s.fiyatTarihi)}</Yazi>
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
      {d.yedek ? <Yazi style={{ fontSize: 13, color: '#4A524F', marginTop: 6 }}>{yedekMetni(d.yedek)}</Yazi> : null}
      {d.onIsitmaSaati ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
          <Ikon ad="termometre" boyut={13} renk="#4A524F" />
          <Yazi style={{ flex: 1, fontSize: 13, color: '#4A524F' }}>Saat {d.onIsitmaSaati}: batarya ön ısıtmayı açmanı hatırlatırız</Yazi>
        </View>
      ) : null}
    </View>
  );
}

function HavaNotu({ plan }: { plan: Plan }) {
  const h = plan.hava;
  if (!h) return null;
  return (
    <>
      {h.soguk ? (
        <View style={{ flexDirection: 'row', gap: 10, backgroundColor: renk.beyaz, borderWidth: 2, borderColor: renk.vurgu, borderRadius: 12, padding: 12 }}>
          <Ikon ad="kar" boyut={20} renk={renk.asfalt} />
          <Yazi style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
            <Yazi kalinlik="ekstra" style={{ fontSize: 14 }}>
              {plan.cikisSaati < '12:00' ? 'Sabah' : 'Yolda'} {h.sicaklikC ?? '[°C]'}{h.sicaklikC != null ? ' °C' : ''} bekleniyor.
            </Yazi>{' '}
            Soğukta bu aracın otoyol menzili ılık havaya göre daha kısa (~{h.menzilKm ?? '[KM]'} km)
            {h.molaOneAlindi ? ', bu yüzden 1. şarj molasını öne aldık.' : '.'}
          </Yazi>
        </View>
      ) : h.sicaklikC == null ? (
        <Yazi style={{ fontSize: 13, color: renk.soluk }}>Hava tahmini alınamadı. Temkinli olmak için soğuk hava tüketimiyle hesapladık.</Yazi>
      ) : null}
      {h.sicaklikC != null ? <Yazi style={{ fontSize: 12, color: renk.soluk, marginTop: -8 }}>Source: Includes weather data from Google.</Yazi> : null}
    </>
  );
}

export default function Ozet() {
  const { plan, tercihler, araMola, arac } = usePlan();
  if (!plan) return <Redirect href="/" />;

  const molaSayisi = plan.duraklar.filter((d) => d.tur === 'sarj').length;
  const geziSayisi = plan.duraklar.filter((d) => d.tur === 'gezi').length;
  const baslik = [molaSayisi ? `${molaSayisi} şarj molası` : '', geziSayisi ? `${geziSayisi} görülecek yer` : ''].filter(Boolean).join(', ');

  const panel = (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Yazi kalinlik="ekstra" style={{ fontSize: 26 }}>
            {kisa(plan.nereden)} → {kisa(plan.nereye)}
          </Yazi>
          <Yazi style={{ fontSize: 15, color: renk.soluk, marginTop: 6 }}>{tercihOzeti(tercihler)}</Yazi>
        </View>
        <Link href="/" asChild>
          <Pressable accessibilityRole="link" style={{ paddingVertical: 10 }}>
            <Yazi kalinlik="orta" style={{ color: renk.sarj, fontSize: 15 }}>Düzenle</Yazi>
          </Pressable>
        </Link>
      </View>

      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', gap: 8, backgroundColor: renk.beyaz, borderWidth: 1, borderColor: renk.cizgi, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14 }}>
          <Bilgi etiket={plan.cikis ? `Çıkış · ${cikisEtiketi(plan.cikis).slice(0, -6)}` : 'Çıkış'} deger={plan.cikisSaati} />
          <Bilgi etiket="Tahmini varış" deger={plan.varisSaati} />
          <Bilgi etiket="Yol" deger={`${plan.toplamKm ?? '[KM]'} km`} />
        </View>
        <HavaNotu plan={plan} />
        {!molaSayisi ? (
          <View style={{ backgroundColor: renk.beyaz, borderWidth: 1, borderColor: renk.cizgi, borderRadius: 14, padding: 16, gap: 10 }}>
            <Tabela tur="sarj" yaricap={10}>
              <Yazi kalinlik="ekstra" style={beyaz}>Şarj molası gerekmiyor</Yazi>
            </Tabela>
            <Yazi style={{ fontSize: 14, color: '#4A524F' }}>
              {kisa(plan.nereden)} → {kisa(plan.nereye)}, {plan.toplamKm ?? '[KM]'} km.
              {plan.varisYuzde != null ? ` Varışta tahmini %${plan.varisYuzde}.` : ''} İstersen yolda "Acıktım" ile yemek molası ekleyebilirsin.
            </Yazi>
          </View>
        ) : null}
        {baslik ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
            <Yazi kalinlik="ekstra" style={{ fontSize: 20 }}>{baslik}</Yazi>
            {molaSayisi ? <Yazi style={{ fontSize: 14, color: renk.soluk }}>şarj {plan.sarjTutariTl != null ? `tahminen ₺${plan.sarjTutariTl}` : '₺[TUTAR]'}</Yazi> : null}
          </View>
        ) : null}
        <View accessibilityLabel="Molalar" style={{ gap: 12 }}>
          <Satir saat={plan.cikisSaati} ortala>
            <Yazi style={{ fontSize: 15 }}>{kisa(plan.nereden)} · çıkışta %{plan.cikisYuzde}</Yazi>
          </Satir>
          {plan.duraklar.map((d) => (
            <Satir key={d.id} saat={d.varisSaati}>
              <DurakTabelasi d={d} />
            </Satir>
          ))}
          <Satir saat={plan.varisSaati} ortala>
            <Yazi style={{ fontSize: 15 }}>
              {kisa(plan.nereye)} · {plan.varisYuzde != null ? `varışta tahmini %${plan.varisYuzde}` : 'tahmini varış'}
            </Yazi>
          </Satir>
        </View>
        <Yazi style={{ fontSize: 13, color: renk.soluk }}>Saatler trafik ve şarj hızına göre değişebilir; yolda güncellenir.</Yazi>
        {tercihler.yemek && tercihler.yemekYeri === 'iyi-bir-yer' ? (
          <Yazi style={{ fontSize: 14, color: renk.soluk }}>
            Ayrı bir yemek yeri bu örnek planda henüz yok; yolda "Acıktım" ile bakabilirsin.
          </Yazi>
        ) : null}
        {arac.evdbUrl ? <EvdbBaglantisi url={arac.evdbUrl} ek=" · menzil ve tüketim tahmindir" /> : null}
        {plan.ornekVeri ? (
          <Yazi style={{ fontSize: 13, color: renk.soluk }}>Örnek plan: batarya, saat ve yemek bilgisi gerçek hesap değil. Yola çıkmadan istasyonları kontrol et.</Yazi>
        ) : null}
      </View>

      <View style={{ marginTop: 'auto' }}>
        <AnaButon etiket="Yola çık" href="/yolda" />
      </View>
    </>
  );

  return <WebKabuk panel={panel} harita={<Harita duraklar={plan.duraklar} nereden={plan.nereden} nereye={plan.nereye} rota={plan.rota?.cizgi} araMola={araMola} />} />;
}
