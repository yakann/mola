// Web haritası: Google. Anahtar ya da sunucu yoksa şematik çizim kalır.
import { Component, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { View } from 'react-native';
import { AdvancedMarker, APILoadingStatus, APIProvider, Map, Polyline, useApiLoadingStatus, useMap } from '@vis.gl/react-google-maps';
import { RotaHaritasi } from './RotaHaritasi';
import { SERIT_BINME, isaretler, seritHedefi, type HaritaProps } from './haritaTipi';
import { sunucuVar } from '../api';
import { cizgiCoz } from '../lib/cizgi';
import { kisaAd } from '../lib/kisaAd';
import { rozet, yazi, useTema } from '../theme';
import { Yazi } from './Ogeler';

const ANAHTAR = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY;
// ponytail: kendi Map ID'miz yoksa Google'ın deneme kimliği; yayına çıkarken .env'e kendi kimliğimiz yazılır.
const HARITA_KIMLIGI = process.env.EXPO_PUBLIC_GOOGLE_MAP_ID || 'DEMO_MAP_ID';

type Yol = { lat: number; lng: number }[];

// Rota değişince tamamı görünsün. Altta önizleme kartına yer bırakılır.
function Sigdir({ yol, ustBosluk = 48, altBosluk }: { yol: Yol; ustBosluk?: number; altBosluk: number }) {
  const harita = useMap();
  useEffect(() => {
    if (!harita || !yol.length) return;
    const lat = yol.map((p) => p.lat);
    const lng = yol.map((p) => p.lng);
    harita.fitBounds(
      { north: Math.max(...lat), south: Math.min(...lat), east: Math.max(...lng), west: Math.min(...lng) },
      { top: ustBosluk, left: 48, right: 48, bottom: altBosluk },
    );
  }, [harita, yol, ustBosluk, altBosluk]);
  return null;
}

function Etiketli({ konum, zemin, etiket }: { konum: { lat: number; lng: number }; zemin: string; etiket: string }) {
  const { renk } = useTema();
  // Başlangıç ve varış sayfa renginde, molalar rozet renginde.
  const notr = zemin === renk.kart;
  return (
    <AdvancedMarker position={konum} title={etiket}>
      <div style={{ background: zemin, color: notr ? renk.yazi : rozet.beyaz, border: `2px solid ${notr ? renk.yazi : rozet.beyaz}`, borderRadius: 6, padding: '3px 8px', fontFamily: yazi.kalin, fontSize: 13, whiteSpace: 'nowrap', boxShadow: '0 1px 4px rgba(0,0,0,.35)' }}>
        {etiket}
      </div>
    </AdvancedMarker>
  );
}

// Anahtar reddedilirse (yanlış adres kısıtı gibi) harita kütüphanesi hata fırlatır:
// bütün ekran gitmesin, şematik çizime dönülsün.
class Koru extends Component<{ yedek: ReactNode; children: ReactNode }, { hata: boolean }> {
  state = { hata: false };
  static getDerivedStateFromError() {
    return { hata: true };
  }
  render() {
    return this.state.hata ? this.props.yedek : this.props.children;
  }
}

// Anahtar reddedilince Google yalnızca window.gm_authFailure'ı çağırır; kütüphanenin durumu değişmiyor.
let reddedildi = false;
const dinleyenler = new Set<() => void>();
if (typeof window !== 'undefined') {
  (window as { gm_authFailure?: () => void }).gm_authFailure = () => {
    reddedildi = true;
    dinleyenler.forEach((d) => d());
  };
}
const dinle = (d: () => void) => {
  dinleyenler.add(d);
  return () => {
    dinleyenler.delete(d);
  };
};

function Yuklenebildiyse({ yedek, children }: { yedek: ReactNode; children: ReactNode }) {
  const durum = useApiLoadingStatus();
  const red = useSyncExternalStore(dinle, () => reddedildi, () => false);
  return red || durum === APILoadingStatus.FAILED ? yedek : children;
}

export function Harita(p: HaritaProps) {
  const { ad, renk } = useTema();
  const yol = useMemo<Yol>(() => (p.rota ? cizgiCoz(p.rota).map((n) => ({ lat: n.lat, lng: n.lon })) : []), [p.rota]);
  // Şeritte bütün rota değil, bulunduğun nokta ile sonraki durak görünsün.
  // Dizi yalnızca değerler değişince yenilenir: yoksa her çizimde harita yeniden ortalanır.
  const hedef = p.serit ? isaretler(p)[0]?.konum : undefined;
  const odak = useMemo<Yol>(
    () => (yol.length && hedef ? [p.konum ? { lat: p.konum.lat, lng: p.konum.lon } : yol[0], { lat: hedef.lat, lng: hedef.lon }] : yol),
    [yol, hedef?.lat, hedef?.lon, p.konum?.lat, p.konum?.lon],
  );
  if (!ANAHTAR || !sunucuVar) return <RotaHaritasi duraklar={p.duraklar} nereden={p.nereden} nereye={p.nereye} serit={p.serit} hedef={seritHedefi(p)} />;
  const planli = !!p.duraklar;
  const sematik = <RotaHaritasi duraklar={p.duraklar} nereden={p.nereden} nereye={p.nereye} serit={p.serit} hedef={seritHedefi(p)} />;
  const yedek = (
    <View style={{ flex: 1 }}>
      {sematik}
      <View role="status" style={{ position: 'absolute', top: 16, left: 16, right: 16, backgroundColor: renk.kart, borderRadius: 8, borderWidth: 1, borderColor: renk.cizgiKoyu, padding: 10 }}>
        <Yazi style={{ fontSize: 14 }}>Google haritası açılamadı; şematik çizim gösteriliyor.</Yazi>
      </View>
    </View>
  );
  const google = (
    <View style={{ flex: 1, minHeight: p.yukseklik ?? 520, backgroundColor: renk.harita }} accessibilityLabel={`${kisaAd(p.nereden)} ile ${kisaAd(p.nereye)} arası rota`}>
      {/* Yolda kartı haritanın altına biner: Google logosu ve telif satırı kapanmasın diye harita kartın üstünde biter. */}
      <div style={{ position: 'absolute', inset: 0, bottom: p.serit ? SERIT_BINME : 0 }}>
          <Map mapId={HARITA_KIMLIGI} colorScheme={ad === 'gece' ? 'DARK' : 'LIGHT'} defaultCenter={{ lat: 39, lng: 33 }} defaultZoom={6} gestureHandling="greedy" disableDefaultUI zoomControl={!p.serit}>
            {yol.length ? (
              <>
                {/* Tasarımdaki yol: gece gri asfalt, gündüz lacivert; ortasında sarı kesikli şerit. Plan yokken yalnızca soluk çizgi. */}
                <Polyline path={yol} strokeColor={planli ? renk.yol : renk.cizgiGri} strokeWeight={planli ? 9 : 5} strokeOpacity={1} />
                {planli ? (
                  <Polyline
                    path={yol}
                    strokeOpacity={0}
                    icons={[{ icon: { path: 'M 0,-1 0,1', strokeColor: renk.vurgu, strokeOpacity: 1, strokeWeight: 2.5, scale: 3 }, offset: '0', repeat: '14px' }]}
                  />
                ) : null}
                <Etiketli konum={yol[0]} zemin={renk.kart} etiket={kisaAd(p.nereden)} />
                <Etiketli konum={yol[yol.length - 1]} zemin={p.hedefRengi ?? renk.kart} etiket={kisaAd(p.nereye)} />
              </>
            ) : null}
            {isaretler(p).map((i) => (
              <Etiketli key={i.id} konum={{ lat: i.konum.lat, lng: i.konum.lon }} zemin={i.renk} etiket={i.etiket} />
            ))}
            {p.konum ? (
              <AdvancedMarker position={{ lat: p.konum.lat, lng: p.konum.lon }} title="Buradasın">
                <div style={{ width: 14, height: 14, borderRadius: 9, background: renk.yazi, border: `3px solid ${renk.kart}` }} />
              </AdvancedMarker>
            ) : null}
            <Sigdir yol={odak} ustBosluk={p.serit ? 40 : 48} altBosluk={p.serit ? 24 : planli ? 48 : 220} />
          </Map>
      </div>
    </View>
  );
  return (
    <APIProvider apiKey={ANAHTAR} language="tr" region="TR">
      <Koru yedek={yedek}>
        <Yuklenebildiyse yedek={yedek}>{google}</Yuklenebildiyse>
      </Koru>
    </APIProvider>
  );
}
