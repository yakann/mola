import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { renk } from '../theme';

// Gerçek yol tabelası gibi: renkli zemin, içte ince beyaz çerçeve.
// "bitisik" ile iki tabela üst üste yapışık durur (şarj + yemek gibi).
export type TabelaTuru = 'sarj' | 'yemek' | 'gezi';

type Props = {
  tur: TabelaTuru;
  children: ReactNode;
  bitisik?: 'ust' | 'alt'; // 'ust': altına başka tabela yapışık; 'alt': üstüne yapışık
  yaricap?: number;
  style?: ViewStyle;
};

export function Tabela({ tur, children, bitisik, yaricap = 12, style }: Props) {
  const zemin = renk[tur];
  const ust = bitisik === 'alt' ? 0 : yaricap;
  const alt = bitisik === 'ust' ? 0 : yaricap;
  const ic = (r: number) => Math.max(r - 4, 0);
  return (
    <View
      style={[
        {
          backgroundColor: zemin,
          padding: 4,
          borderTopLeftRadius: ust,
          borderTopRightRadius: ust,
          borderBottomLeftRadius: alt,
          borderBottomRightRadius: alt,
        },
        style,
      ]}
    >
      <View
        style={{
          borderWidth: 2,
          borderColor: renk.beyaz,
          borderTopLeftRadius: ic(ust),
          borderTopRightRadius: ic(ust),
          borderBottomLeftRadius: ic(alt),
          borderBottomRightRadius: ic(alt),
          paddingHorizontal: 14,
          paddingVertical: 10,
        }}
      >
        {children}
      </View>
    </View>
  );
}
