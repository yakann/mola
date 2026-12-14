// Şematik rota çizimi: gerçek harita bağlanana kadar.
// Zemin, su, yol ve ortasında sarı şerit temadan; molalar rozet renginde kareler.
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { View } from 'react-native';
import type { Durak } from '../data/tipler';
import type { TabelaTuru } from './Tabela';
import { rozet, yazi, useTema } from '../theme';
import { kisaAd } from '../lib/kisaAd';

const YOL = 'M260 70 C 300 160, 250 230, 330 300 S 470 380, 430 470 S 360 600, 470 720';
const SERIT_YOLU = 'M40 220 C 90 160, 150 150, 200 120 S 300 60, 360 25';
// Yol üzerinde sırayla kullanılan işaret noktaları (şematik).
const NOKTALAR = [
  { x: 331, y: 301 },
  { x: 454, y: 389 },
  { x: 433, y: 471 },
  { x: 410, y: 560 },
];

type Props = { duraklar: Durak[] | null; nereden: string; nereye: string; serit?: boolean; hedef?: TabelaTuru };

export function RotaHaritasi({ duraklar, nereden, nereye, serit = false, hedef }: Props) {
  const { renk } = useTema();
  const planli = !!duraklar;
  // Yolda ekranının şeridi: bulunduğun nokta ve sonraki durak.
  if (serit) {
    return (
      <View style={{ flex: 1, backgroundColor: renk.harita, overflow: 'hidden' }} accessibilityLabel="Rotada şu anki konum ve sonraki mola">
        <Svg width="100%" height="100%" viewBox="0 0 390 210" preserveAspectRatio="xMidYMid slice">
          <Path d="M250 0 C 300 50, 390 40, 390 0 Z" fill={renk.su} />
          <G fill="none" stroke={renk.ikincilYol} strokeWidth={1.4}>
            <Path d="M0 70 C 120 50, 240 100, 390 80" />
            <Path d="M0 160 C 140 140, 260 180, 390 150" />
          </G>
          <Path d={SERIT_YOLU} fill="none" stroke={renk.yol} strokeWidth={12} strokeLinecap="round" />
          <Path d={SERIT_YOLU} fill="none" stroke={renk.vurgu} strokeWidth={2.5} strokeDasharray="10 9" />
          <Circle cx={140} cy={152} r={10} fill={renk.yazi} stroke={renk.kart} strokeWidth={4} />
          {hedef ? <Rect x={292} y={46} width={28} height={28} rx={6} fill={rozet[hedef]} stroke={renk.kart} strokeWidth={3} /> : null}
          {hedef === 'sarj' ? <Path d="M308 51l-6 9h5l-2 8 7-11h-5z" fill={rozet.beyaz} /> : null}
        </Svg>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, minHeight: 520, backgroundColor: renk.harita, overflow: 'hidden' }} accessibilityLabel={`${nereden} ile ${nereye} arası rota`}>
      <Svg width="100%" height="100%" viewBox="0 0 820 796" preserveAspectRatio="xMidYMid slice">
        <Path d="M0 0 H 820 V 130 C 700 150, 600 100, 480 130 S 240 190, 0 150 Z" fill={renk.su} />
        <Path d="M0 796 V 730 C 160 690, 300 760, 420 750 S 720 690, 820 720 V 796 Z" fill={renk.su} />
        <G fill="none" stroke={renk.ikincilYol} strokeWidth={1.4}>
          <Path d="M-20 160 C 160 120, 300 210, 480 170 S 760 110, 860 150" />
          <Path d="M-20 320 C 180 280, 320 360, 520 320 S 760 270, 860 300" />
          <Path d="M-20 480 C 140 450, 340 520, 540 470 S 760 430, 860 460" />
          <Path d="M-20 640 C 200 600, 380 680, 560 630 S 760 600, 860 620" />
        </G>
        {planli ? (
          <>
            <Path d={YOL} fill="none" stroke={renk.yol} strokeWidth={18} strokeLinecap="round" />
            <Path d={YOL} fill="none" stroke={renk.vurgu} strokeWidth={3} strokeDasharray="16 14" />
          </>
        ) : (
          <Path d={YOL} fill="none" stroke={renk.cizgiGri} strokeWidth={10} strokeLinecap="round" strokeDasharray="2 18" />
        )}
        <Circle cx={260} cy={70} r={9} fill={renk.zemin} stroke={renk.yazi} strokeWidth={5} />
        <Rect x={457} y={707} width={26} height={26} rx={4} fill={renk.yazi} />
        {(duraklar ?? []).slice(0, NOKTALAR.length).map((d, i) => {
          const n = NOKTALAR[i];
          return (
            <G key={d.id}>
              <Rect x={n.x - 13} y={n.y - 13} width={26} height={26} rx={6} fill={rozet[d.tur]} stroke={rozet.beyaz} strokeWidth={3} />
              <SvgText x={n.x + 24} y={n.y + 5} fontSize={15} fontFamily={yazi.kalin} fill={renk.yazi}>
                {d.tur === 'gezi' ? 'Görülecek yer' : d.tur === 'dinlenme' ? 'Dinlenme' : `Mola ${duraklar!.slice(0, i + 1).filter((x) => x.tur === 'sarj' || x.tur === 'yakit').length}`}
              </SvgText>
            </G>
          );
        })}
        <SvgText x={280} y={62} fontSize={15} fontFamily={yazi.kalin} fill={renk.yazi}>{kisaAd(nereden)}</SvgText>
        <SvgText x={495} y={726} fontSize={15} fontFamily={yazi.kalin} fill={renk.yazi}>{kisaAd(nereye)}</SvgText>
      </Svg>
    </View>
  );
}
