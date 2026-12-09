// Şematik rota çizimi: gerçek harita bağlanana kadar.
// Asfalt yol, ortasında sarı şerit; molalar tabela renginde kareler.
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { View } from 'react-native';
import type { Durak } from '../data/tipler';
import { renk, yazi } from '../theme';
import { kisaAd } from '../lib/kisaAd';

const YOL = 'M260 70 C 300 160, 250 230, 330 300 S 470 380, 430 470 S 360 600, 470 720';
// Yol üzerinde sırayla kullanılan işaret noktaları (şematik).
const NOKTALAR = [
  { x: 331, y: 301 },
  { x: 454, y: 389 },
  { x: 433, y: 471 },
  { x: 410, y: 560 },
];

export function RotaHaritasi({ duraklar, nereden, nereye }: { duraklar: Durak[] | null; nereden: string; nereye: string }) {
  const planli = !!duraklar;
  return (
    <View style={{ flex: 1, minHeight: 520, backgroundColor: renk.harita, overflow: 'hidden' }} accessibilityLabel={`${nereden} ile ${nereye} arası rota`}>
      <Svg width="100%" height="100%" viewBox="0 0 820 796" preserveAspectRatio="xMidYMid slice">
        <G fill="none" stroke="#CBD2CB" strokeWidth={1.2}>
          <Path d="M-20 160 C 160 120, 300 210, 480 170 S 760 110, 860 150" />
          <Path d="M-20 320 C 180 280, 320 360, 520 320 S 760 270, 860 300" />
          <Path d="M-20 480 C 140 450, 340 520, 540 470 S 760 430, 860 460" />
          <Path d="M-20 640 C 200 600, 380 680, 560 630 S 760 600, 860 620" />
        </G>
        {planli ? (
          <>
            <Path d={YOL} fill="none" stroke={renk.asfalt} strokeWidth={16} strokeLinecap="round" />
            <Path d={YOL} fill="none" stroke={renk.vurgu} strokeWidth={2.5} strokeDasharray="14 12" />
          </>
        ) : (
          <Path d={YOL} fill="none" stroke="#9AA39E" strokeWidth={10} strokeLinecap="round" strokeDasharray="2 18" />
        )}
        <Circle cx={260} cy={70} r={9} fill={renk.beyaz} stroke={renk.asfalt} strokeWidth={4} />
        <Rect x={457} y={707} width={26} height={26} rx={4} fill={renk.asfalt} stroke={renk.beyaz} strokeWidth={3} />
        {(duraklar ?? []).slice(0, NOKTALAR.length).map((d, i) => {
          const n = NOKTALAR[i];
          return (
            <G key={d.id}>
              <Rect x={n.x - 13} y={n.y - 13} width={26} height={26} rx={6} fill={renk[d.tur]} stroke={renk.beyaz} strokeWidth={3} />
              <SvgText x={n.x + 24} y={n.y + 5} fontSize={15} fontFamily={yazi.kalin} fill={renk.asfalt}>
                {d.tur === 'gezi' ? 'Görülecek yer' : `Mola ${duraklar!.slice(0, i + 1).filter((x) => x.tur === 'sarj').length}`}
              </SvgText>
            </G>
          );
        })}
        <SvgText x={280} y={62} fontSize={15} fontFamily={yazi.kalin} fill={renk.asfalt}>{kisaAd(nereden)}</SvgText>
        <SvgText x={495} y={726} fontSize={15} fontFamily={yazi.kalin} fill={renk.asfalt}>{kisaAd(nereye)}</SvgText>
      </Svg>
    </View>
  );
}
