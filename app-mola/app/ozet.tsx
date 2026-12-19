// Ekran 2: Plan özeti ve "Yola çık".
import { useState, type ReactNode } from 'react';
import { View, Pressable } from 'react-native';
import { Link, Redirect, useRouter } from 'expo-router';
import { WebKabuk } from '../src/components/WebKabuk';
import { Harita } from '../src/components/Harita';
import { kisaAd as kisa } from '../src/lib/kisaAd';
import { Rozet, type TabelaTuru } from '../src/components/Tabela';
import { Ikon, type IkonAdi } from '../src/components/Ikon';
import { AnaButon, Yazi } from '../src/components/Ogeler';
import { usePlan, tercihOzeti } from '../src/state/plan';
import type { Durak } from '../src/data/tipler';
import { useTema } from '../src/theme';
import { yedekMetni } from '../src/lib/yedek';
import { fiyatMetni, fiyatNotu } from '../src/lib/fiyat';
import { sapmaMetni } from '../src/lib/sapma';
import { dinlenmeMetni, sarjSuresi } from '../src/lib/sure';
import { cikisEtiketi } from '../src/lib/cikis';
import { LpgBildirimi } from '../src/components/LpgBildirimi';
import { YerAyrintisi } from '../src/components/YerAyrintisi';
import { EvdbBaglantisi } from '../src/components/EvdbBaglantisi';
import type { Plan } from '../src/data/tipler';
import { depoMetni, yakitFiyatMetni } from '../src/lib/yakit';

// Zaman çizelgesinin bir satırı: solda saat, sağda mola.
function Satir({ saat, ortala = false, saatRengi, children }: { saat: string; ortala?: boolean; saatRengi?: string; children: ReactNode }) {
  const { renk } = useTema();
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: ortala ? 'center' : 'flex-start' }}>
      <Yazi kalinlik="ekstra" style={{ width: 50, fontSize: 16, color: saatRengi ?? renk.yazi, fontVariant: ['tabular-nums'], paddingTop: ortala ? 0 : 16 }}>{saat}</Yazi>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

function Bilgi({ etiket, deger, vurgulu = false }: { etiket: string; deger: string; vurgulu?: boolean }) {
  const { renk } = useTema();
  return (
    <View style={{ flex: 1 }}>
      <Yazi style={{ fontSize: 12, color: renk.soluk }}>{etiket}</Yazi>
      <Yazi kalinlik="ekstra" style={{ fontSize: 22, color: vurgulu ? renk.baglanti : renk.yazi }}>{deger}</Yazi>
    </View>
  );
}

function MolaBasligi({ tur, ikon, ad, alt, km }: { tur: TabelaTuru; ikon: IkonAdi; ad: string; alt: string; km: number }) {
  const { renk } = useTema();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Rozet tur={tur}>
        <Ikon ad={ikon} boyut={17} kalinlik={2.4} />
      </Rozet>
      <View style={{ flex: 1 }}>
        <Yazi kalinlik="ekstra" style={{ fontSize: 17, lineHeight: 21 }}>{ad}</Yazi>
        <Yazi style={{ fontSize: 14, color: renk.soluk, marginTop: 2 }}>{alt}</Yazi>
      </View>
      <Yazi kalinlik="ekstra" style={{ fontSize: 22 }}>
        {km}
        <Yazi kalinlik="kalin" style={{ fontSize: 13, color: renk.soluk }}> km</Yazi>
      </Yazi>
    </View>
  );
}

function KucukSatir({ ikon, metin }: { ikon: IkonAdi; metin: string }) {
  const { renk } = useTema();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ikon ad={ikon} boyut={14} renk={renk.soluk} />
      <Yazi style={{ flex: 1, fontSize: 13, color: renk.soluk }}>{metin}</Yazi>
    </View>
  );
}

function YemekSatiri({ metin }: { metin: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Rozet tur="yemek" boyut={24}>
        <Ikon ad="yemek" boyut={13} kalinlik={2.4} />
      </Rozet>
      <Yazi kalinlik="orta" style={{ flex: 1, fontSize: 14 }}>{metin}</Yazi>
    </View>
  );
}

function useMolaKarti() {
  return { ...useTema().kart, paddingHorizontal: 16, paddingVertical: 14, gap: 8 };
}

// ornek: örnek planda açılacak bir yer yok. Puan ve saat yalnızca dokununca sorulur.
function GeziKarti({ d, ornek }: { d: Durak; ornek: boolean }) {
  const { renk } = useTema();
  const molaKarti = useMolaKarti();
  const [acik, setAcik] = useState(false);
  const baslik = <MolaBasligi tur="gezi" ikon="gezi" ad={d.ad} alt={`+${d.gezi!.sapmaDk} dk sapma · ${d.gezi!.geziDk} dk gezi`} km={d.yolKm} />;
  if (ornek) return <View style={molaKarti}>{baslik}</View>;
  return (
    <View style={molaKarti}>
      <Pressable onPress={() => setAcik(!acik)} accessibilityRole="button" aria-expanded={acik} style={{ gap: 8 }}>
        {baslik}
        <Yazi style={{ fontSize: 13, color: renk.soluk }}>{acik ? 'Google Maps' : 'Google Maps · puan ve saat için dokun'}</Yazi>
      </Pressable>
      {acik ? <YerAyrintisi placeId={d.id} /> : null}
    </View>
  );
}

function DurakKarti({ d, ornek }: { d: Durak; ornek: boolean }) {
  const { renk } = useTema();
  const molaKarti = useMolaKarti();
  if (d.tur === 'gezi' && d.gezi) return <GeziKarti d={d} ornek={ornek} />;
  if (d.dinlenme) {
    const sapmasi = sapmaMetni(d.sapmaDk, d.sapmaTahmini);
    return (
      <View style={molaKarti}>
        <MolaBasligi tur="dinlenme" ikon="tesis" ad={d.ad} alt={dinlenmeMetni(d.dinlenme)} km={d.yolKm} />
        {sapmasi ? <Yazi kalinlik="kalin" style={{ fontSize: 14 }}>{sapmasi}</Yazi> : null}
        {d.dinlenme.yer ? <Yazi style={{ fontSize: 13, color: renk.soluk }}>© OpenStreetMap katkıcıları</Yazi> : null}
      </View>
    );
  }
  if (d.yakit) {
    const y = d.yakit;
    const sapmasi = sapmaMetni(d.sapmaDk, d.sapmaTahmini);
    return (
      <View style={molaKarti}>
        <MolaBasligi tur="yakit" ikon="pompa" ad={d.ad} alt={`${y.dakika} dk · depo %${y.baslangicYuzde} → %${y.bitisYuzde}`} km={d.yolKm} />
        <Yazi kalinlik="kalin" style={{ fontSize: 14 }}>
          ~{y.litre} L · {y.tutarTl != null ? `₺${y.tutarTl.toLocaleString('tr-TR')}${y.fiyatKaynagi === 'il' ? ' (il ortalaması)' : ''}` : '₺[TUTAR]'}
        </Yazi>
        {sapmasi ? <Yazi kalinlik="kalin" style={{ fontSize: 14 }}>{sapmasi}</Yazi> : null}
        {d.yemek ? <YemekSatiri metin={d.yemek} /> : null}
        <Yazi style={{ fontSize: 13, color: renk.soluk }}>{yakitFiyatMetni(y)}</Yazi>
        <KucukSatir ikon="ileri" metin={d.yedek ? yedekMetni(d.yedek) : y.lpg ? 'Menzil içinde LPG kaydı olan yedek istasyon bulamadık.' : 'Menzil içinde yedek istasyon bulamadık.'} />
        {y.lpg ? <LpgBildirimi id={d.id} durum={y.lpg} /> : null}
      </View>
    );
  }
  const s = d.sarj!;
  const sapma = sapmaMetni(d.sapmaDk, d.sapmaTahmini);
  return (
    <View style={molaKarti}>
      <MolaBasligi tur="sarj" ikon="simsek" ad={d.ad} alt={`${sarjSuresi(s.dakika, s.bitisYuzde)} · %${s.baslangicYuzde} → %${s.bitisYuzde}`} km={d.yolKm} />
      {sapma ? <Yazi kalinlik="kalin" style={{ fontSize: 14 }}>{sapma}</Yazi> : null}
      {d.yemek ? <YemekSatiri metin={d.yemek} /> : null}
      <Yazi style={{ fontSize: 13, color: renk.soluk }}>{fiyatMetni(s.fiyatTlKwh, s.fiyatTarihi)}</Yazi>
      {d.yedek ? <KucukSatir ikon="ileri" metin={yedekMetni(d.yedek)} /> : null}
      {d.onIsitmaSaati ? <KucukSatir ikon="termometre" metin={`Saat ${d.onIsitmaSaati}: batarya ön ısıtmayı açmanı hatırlatırız`} /> : null}
    </View>
  );
}

function HavaNotu({ plan }: { plan: Plan }) {
  const { renk } = useTema();
  const h = plan.hava;
  if (!h) return null;
  return (
    <>
      {h.soguk ? (
        <View style={{ flexDirection: 'row', gap: 10, borderWidth: 2, borderColor: renk.uyari, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 }}>
          <Ikon ad="kar" boyut={22} renk={renk.uyari} />
          <Yazi style={{ flex: 1, fontSize: 14, lineHeight: 20, color: renk.solukAcik }}>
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
  const { renk, kart, baglanti } = useTema();
  const { plan, tercihler, araMola, arac, yolculukBaslat } = usePlan();
  const router = useRouter();
  if (!plan) return <Redirect href="/" />;

  const yakitli = !!plan.yakitTipi;
  const tur = yakitli ? 'yakit' : 'sarj';
  const ad = yakitli ? 'Yakıt' : 'Şarj';
  const seviye = (y: number) => (yakitli ? `depo %${y}` : `%${y}`);
  const molaSayisi = plan.duraklar.filter((d) => d.tur === tur).length;
  const dinlenmeSayisi = plan.duraklar.filter((d) => d.tur === 'dinlenme').length;
  const geziSayisi = plan.duraklar.filter((d) => d.tur === 'gezi').length;
  const baslik = [molaSayisi ? `${molaSayisi} ${ad.toLocaleLowerCase('tr-TR')} molası` : '', dinlenmeSayisi ? `${dinlenmeSayisi} dinlenme` : '', geziSayisi ? `${geziSayisi} görülecek yer` : ''].filter(Boolean).join(', ');

  const panel = (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Yazi kalinlik="ekstra" style={{ fontSize: 28, lineHeight: 32 }}>
            {kisa(plan.nereden)} → {kisa(plan.nereye)}
          </Yazi>
          <Yazi style={{ fontSize: 15, color: renk.soluk, marginTop: 6 }}>{tercihOzeti({ ...tercihler, enUcuzSarj: tercihler.enUcuzSarj && !plan.fiyatBilgisi?.tabloBos }, yakitli)}</Yazi>
        </View>
        <Link href="/" asChild>
          <Pressable accessibilityRole="link" style={{ paddingVertical: 10 }}>
            <Yazi kalinlik="orta" style={{ ...baglanti, fontSize: 15 }}>Düzenle</Yazi>
          </Pressable>
        </Link>
      </View>

      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', gap: 8, ...kart, paddingHorizontal: 16, paddingVertical: 14 }}>
          <Bilgi etiket={plan.cikis ? `Çıkış · ${cikisEtiketi(plan.cikis).slice(0, -6)}` : 'Çıkış'} deger={plan.cikisSaati} />
          <Bilgi vurgulu etiket="Tahmini varış" deger={plan.varisSaati} />
          <Bilgi etiket="Yol" deger={`${plan.toplamKm ?? '[KM]'} km`} />
        </View>
        <HavaNotu plan={plan} />
        {plan.uyari ? (
          <View role="alert" style={{ borderWidth: 2, borderColor: renk.uyari, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 }}>
            <Yazi style={{ fontSize: 14 }}>{plan.uyari}</Yazi>
          </View>
        ) : null}
        {plan.gezi === 'bulunamadi' || plan.gezi === 'yok' ? (
          <Yazi style={{ fontSize: 14, color: renk.soluk }}>
            {plan.gezi === 'yok' ? 'Görülecek yer önerisi şu an yok.' : 'Yol üstünde uygun görülecek yer bulunamadı.'}
          </Yazi>
        ) : null}
        {tercihler.enUcuzSarj && molaSayisi && fiyatNotu(plan.fiyatBilgisi) ? (
          <Yazi style={{ fontSize: 14, color: renk.soluk }}>{fiyatNotu(plan.fiyatBilgisi)}</Yazi>
        ) : null}
        {!molaSayisi ? (
          <View style={{ ...kart, padding: 16, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Rozet tur={tur} boyut={30}>
                <Ikon ad={yakitli ? 'pompa' : 'simsek'} boyut={15} kalinlik={2.6} />
              </Rozet>
              <Yazi kalinlik="ekstra" style={{ flex: 1, fontSize: 18 }}>{ad} molası gerekmiyor</Yazi>
            </View>
            <Yazi style={{ fontSize: 14, color: renk.soluk }}>
              {kisa(plan.nereden)} → {kisa(plan.nereye)}, {plan.toplamKm ?? '[KM]'} km.
              {plan.varisYuzde != null ? ` Varışta tahmini ${seviye(plan.varisYuzde)}.` : ''} İstersen yolda "Acıktım" ile yemek molası ekleyebilirsin.
            </Yazi>
          </View>
        ) : null}
        {baslik ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
            <Yazi kalinlik="ekstra" style={{ fontSize: 18 }}>{baslik}</Yazi>
            {molaSayisi ? (
              <Yazi style={{ fontSize: 14, color: renk.soluk }}>
                {ad.toLocaleLowerCase('tr-TR')} {(yakitli ? plan.yakitTutariTl : plan.sarjTutariTl) != null ? `tahminen ₺${(yakitli ? plan.yakitTutariTl : plan.sarjTutariTl)!.toLocaleString('tr-TR')}` : '₺[TUTAR]'}
              </Yazi>
            ) : null}
          </View>
        ) : null}
        <View accessibilityLabel="Molalar" style={{ gap: 12 }}>
          <Satir saat={plan.cikisSaati} saatRengi={renk.soluk} ortala>
            <Yazi style={{ fontSize: 15 }}>{kisa(plan.nereden)} · çıkışta {yakitli ? depoMetni(plan.cikisYuzde).toLocaleLowerCase('tr-TR') : `%${plan.cikisYuzde}`}</Yazi>
          </Satir>
          {plan.duraklar.map((d) => (
            <Satir key={d.id} saat={d.varisSaati}>
              <DurakKarti d={d} ornek={d.id === 'g1'} />
            </Satir>
          ))}
          <Satir saat={plan.varisSaati} saatRengi={renk.baglanti} ortala>
            <Yazi style={{ fontSize: 15 }}>
              {kisa(plan.nereye)} · {plan.varisYuzde != null ? `varışta tahmini ${seviye(plan.varisYuzde)}` : 'tahmini varış'}
            </Yazi>
          </Satir>
        </View>
        <Yazi style={{ fontSize: 13, color: renk.soluk }}>Saatler {yakitli ? 'trafiğe' : 'trafik ve şarj hızına'} göre değişebilir; yolda güncellenir.</Yazi>
        {tercihler.yemek && tercihler.yemekYeri === 'iyi-bir-yer' ? (
          <Yazi style={{ fontSize: 14, color: renk.soluk }}>
            Ayrı bir yemek yeri bu örnek planda henüz yok; yolda "Acıktım" ile bakabilirsin.
          </Yazi>
        ) : null}
        {!yakitli && arac.evdbUrl ? <EvdbBaglantisi url={arac.evdbUrl} ek=" · menzil ve tüketim tahmindir" /> : null}
        {plan.ornekVeri ? (
          <Yazi style={{ fontSize: 13, color: renk.soluk }}>Örnek plan: {yakitli ? 'depo' : 'batarya'}, saat ve yemek bilgisi gerçek hesap değil. Yola çıkmadan istasyonları kontrol et.</Yazi>
        ) : null}
      </View>

      <View style={{ marginTop: 'auto' }}>
        <AnaButon etiket="Yola çık" onPress={() => { yolculukBaslat(); router.push('/yolda'); }} />
      </View>
    </>
  );

  return <WebKabuk panel={panel} harita={<Harita duraklar={plan.duraklar} nereden={plan.nereden} nereye={plan.nereye} rota={plan.rota?.cizgi} araMola={araMola} />} />;
}
