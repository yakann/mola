import Svg, { Path, Rect } from 'react-native-svg';

export type IkonAdi = 'simsek' | 'yemek' | 'kahve' | 'mola' | 'gezi' | 'mikrofon' | 'geri' | 'yukari' | 'tuvalet' | 'uyari' | 'kar' | 'termometre' | 'tesis' | 'ara' | 'ileri';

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
  kar: 'M12 2v20M4.9 6l14.2 12M19.1 6 4.9 18M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5',
  termometre: 'M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z',
  tesis: 'M4 18h16M6 18v-4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4M8 12V8a4 4 0 0 1 8 0v4',
  ara: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  ileri: 'M4 12h12M12 6l6 6-6 6',
  tuvalet: 'M6 3h6v9H6zM4 12h16a6 6 0 0 1-6 6h-3v3H8v-3',
};

export function Ikon({ ad, boyut = 24, renk = '#FFFFFF', kalinlik = 2 }: { ad: IkonAdi; boyut?: number; renk?: string; kalinlik?: number }) {
  return (
    <Svg width={boyut} height={boyut} viewBox="0 0 24 24" fill="none" stroke={renk} strokeWidth={kalinlik} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ad === 'mikrofon' ? <Rect x={9} y={3} width={6} height={11} rx={3} /> : null}
      <Path d={yollar[ad]} />
    </Svg>
  );
}
