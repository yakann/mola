// Telefon haritası: react-native-maps, Google sağlayıcı. Web için Harita.web.tsx.
// Henüz cihazda denenmedi: yerel derleme ve app.json'da harita anahtarı gerekir (NOTLAR.md).
import { Platform } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { RotaHaritasi } from './RotaHaritasi';
import { SERIT_BINME, isaretler, seritHedefi, type HaritaProps } from './haritaTipi';
import { cizgiCoz } from '../lib/cizgi';
import { kisaAd } from '../lib/kisaAd';
import { useTema } from '../theme';

export function Harita(p: HaritaProps) {
  const { ad, renk } = useTema();
  const yol = p.rota ? cizgiCoz(p.rota).map((n) => ({ latitude: n.lat, longitude: n.lon })) : [];
  // ponytail: iOS'ta Google sağlayıcı anahtar ve yerel derleme ister (Expo Go'da yok): şimdilik şematik çizim.
  // app.json'a iOS harita anahtarı eklenince bu koşul kalkar.
  if (!yol.length || Platform.OS === 'ios') return <RotaHaritasi duraklar={p.duraklar} nereden={p.nereden} nereye={p.nereye} serit={p.serit} hedef={seritHedefi(p)} />;
  return (
    <MapView
      key={p.rota}
      provider={PROVIDER_GOOGLE}
      userInterfaceStyle={ad === 'gece' ? 'dark' : 'light'}
      mapPadding={p.serit ? { top: 0, right: 0, bottom: SERIT_BINME, left: 0 } : undefined}
      style={{ flex: 1, minHeight: p.yukseklik ?? 520 }}
      initialRegion={bolge(yol)}
      accessibilityLabel={`${kisaAd(p.nereden)} ile ${kisaAd(p.nereye)} arası rota`}
    >
      <Polyline coordinates={yol} strokeColor={p.duraklar ? renk.yol : renk.cizgiGri} strokeWidth={p.duraklar ? 8 : 5} />
      {p.duraklar ? <Polyline coordinates={yol} strokeColor={renk.vurgu} strokeWidth={2} lineDashPattern={[10, 10]} /> : null}
      {p.hedefRengi ? <Marker coordinate={yol[yol.length - 1]} title={p.nereye} pinColor={p.hedefRengi} /> : null}
      {p.konum ? <Marker coordinate={{ latitude: p.konum.lat, longitude: p.konum.lon }} title="Buradasın" pinColor={renk.vurgu} /> : null}
      {isaretler(p).map((i) => (
        <Marker key={i.id} coordinate={{ latitude: i.konum.lat, longitude: i.konum.lon }} title={i.etiket} pinColor={i.renk} />
      ))}
    </MapView>
  );
}

function bolge(yol: { latitude: number; longitude: number }[]) {
  const enlem = yol.map((n) => n.latitude);
  const boylam = yol.map((n) => n.longitude);
  const [g, k, b, d] = [Math.min(...enlem), Math.max(...enlem), Math.min(...boylam), Math.max(...boylam)];
  return { latitude: (g + k) / 2, longitude: (b + d) / 2, latitudeDelta: (k - g) * 1.3 + 0.05, longitudeDelta: (d - b) * 1.3 + 0.05 };
}
