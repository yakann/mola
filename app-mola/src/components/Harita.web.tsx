// Web haritası: Google. Anahtar ya da sunucu yoksa şematik çizim kalır.
import { Component, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { View } from 'react-native';
import { AdvancedMarker, APILoadingStatus, APIProvider, Map, Polyline, useApiLoadingStatus, useMap } from '@vis.gl/react-google-maps';
import { RotaHaritasi } from './RotaHaritasi';
import { isaretler, type HaritaProps } from './haritaTipi';
import { sunucuVar } from '../api';
import { cizgiCoz } from '../lib/cizgi';
import { kisaAd } from '../lib/kisaAd';
import { renk, yazi } from '../theme';
import { Yazi } from './Ogeler';

const ANAHTAR = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY;
// ponytail: kendi Map ID'miz yoksa Google'ın deneme kimliği; yayına çıkarken .env'e kendi kimliğimiz yazılır.
const HARITA_KIMLIGI = process.env.EXPO_PUBLIC_GOOGLE_MAP_ID || 'DEMO_MAP_ID';

type Yol = { lat: number; lng: number }[];

// Rota değişince tamamı görünsün. Altta önizleme kartına yer bırakılır.
function Sigdir({ yol, altBosluk }: { yol: Yol; altBosluk: number }) {
  const harita = useMap();
  useEffect(() => {
    if (!harita || !yol.length) return;
    const lat = yol.map((p) => p.lat);
    const lng = yol.map((p) => p.lng);
    harita.fitBounds(
      { north: Math.max(...lat), south: Math.min(...lat), east: Math.max(...lng), west: Math.min(...lng) },
      { top: 48, left: 48, right: 48, bottom: altBosluk },
    );
  }, [harita, yol, altBosluk]);
  return null;
}

function Etiketli({ konum, zemin, etiket }: { konum: { lat: number; lng: number }; zemin: string; etiket: string }) {
  return (
    <AdvancedMarker position={konum} title={etiket}>
      <div style={{ background: zemin, color: renk.beyaz, border: `2px solid ${zemin === renk.zemin ? renk.yazi : renk.beyaz}`, borderRadius: 6, padding: '3px 8px', fontFamily: yazi.kalin, fontSize: 13, whiteSpace: 'nowrap', boxShadow: '0 1px 4px rgba(0,0,0,.35)' }}>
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
  const yol = useMemo<Yol>(() => (p.rota ? cizgiCoz(p.rota).map((n) => ({ lat: n.lat, lng: n.lon })) : []), [p.rota]);
  if (!ANAHTAR || !sunucuVar) return <RotaHaritasi duraklar={p.duraklar} nereden={p.nereden} nereye={p.nereye} />;
  const planli = !!p.duraklar;
  const sematik = <RotaHaritasi duraklar={p.duraklar} nereden={p.nereden} nereye={p.nereye} />;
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
      <div style={{ position: 'absolute', inset: 0 }}>
          <Map mapId={HARITA_KIMLIGI} colorScheme="DARK" defaultCenter={{ lat: 39, lng: 33 }} defaultZoom={6} gestureHandling="greedy" disableDefaultUI zoomControl>
            {yol.length ? (
              <>
                {/* Tasarımdaki yol: gri asfalt, ortasında sarı kesikli şerit. Plan yokken yalnızca soluk çizgi. */}
                <Polyline path={yol} strokeColor={planli ? renk.yol : renk.cizgiGri} strokeWeight={planli ? 9 : 5} strokeOpacity={1} />
                {planli ? (
                  <Polyline
                    path={yol}
                    strokeOpacity={0}
                    icons={[{ icon: { path: 'M 0,-1 0,1', strokeColor: renk.vurgu, strokeOpacity: 1, strokeWeight: 2.5, scale: 3 }, offset: '0', repeat: '14px' }]}
                  />
                ) : null}
                <Etiketli konum={yol[0]} zemin={renk.zemin} etiket={kisaAd(p.nereden)} />
                <Etiketli konum={yol[yol.length - 1]} zemin={p.hedefRengi ?? renk.zemin} etiket={kisaAd(p.nereye)} />
              </>
            ) : null}
            {isaretler(p).map((i) => (
              <Etiketli key={i.id} konum={{ lat: i.konum.lat, lng: i.konum.lon }} zemin={i.renk} etiket={i.etiket} />
            ))}
            <Sigdir yol={yol} altBosluk={planli ? 48 : 220} />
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
