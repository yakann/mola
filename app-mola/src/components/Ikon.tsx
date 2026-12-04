import Svg, { Path, Rect } from 'react-native-svg';

export type IkonAdi = 'simsek' | 'yemek' | 'kahve' | 'mola' | 'gezi' | 'mikrofon' | 'geri' | 'yukari' | 'tuvalet' | 'uyari';

const yollar: Record<IkonAdi, string> = {
  simsek: 'M13 2 4 14h7l-1 8 9-12h-7z',
  yemek: 'M7 3v8a2 2 0 0 0 2 2v8M5 3v5M9 3v5M17 3c-2 0-3 2-3 5s1 5 3 5v8',
  kahve: 'M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1a3 3 0 0 1 0 6h-1',
  mola: 'M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M4 21h16',
  gezi: 'M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6',
  mikrofon: 'M5 11a7 7 0 0 0 14 0M12 18v3',
  geri: 'M15 6l-6 6 6 6',
  yukari: 'M7 20V9l5-5 5 5M12 4v16',
  uyari: 'M12 3 2 20h20zM12 9v5M12 17h.01',
  tuvalet: 'M6 3h.01M6 7a2 2 0 0 0-2 2v5h1v7h2v-7h1V9a2 2 0 0 0-2-2zM18 3h.01M18 7l-3 8h2v6h2v-6h2zM12 3v18',
};

export function Ikon({ ad, boyut = 24, renk = '#FFFFFF', kalinlik = 2 }: { ad: IkonAdi; boyut?: number; renk?: string; kalinlik?: number }) {
  return (
    <Svg width={boyut} height={boyut} viewBox="0 0 24 24" fill="none" stroke={renk} strokeWidth={kalinlik} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ad === 'mikrofon' ? <Rect x={9} y={3} width={6} height={11} rx={3} /> : null}
      <Path d={yollar[ad]} />
    </Svg>
  );
}
