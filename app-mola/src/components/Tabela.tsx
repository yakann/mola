import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { rozet } from '../theme';

// Gerçek yol tabelası gibi: renkli zemin, içte ince beyaz çerçeve.
// Büyük tabela yalnızca Yolda ekranındaki görülecek yer kartı; başka yerde aynı dilin küçüğü: Rozet.
export type TabelaTuru = 'sarj' | 'yakit' | 'yemek' | 'dinlenme' | 'gezi';

export function Rozet({ tur, boyut = 34, children }: { tur: TabelaTuru; boyut?: number; children: ReactNode }) {
  const r = boyut > 48 ? 10 : 6;
  return (
    <View style={{ width: boyut, height: boyut, borderRadius: r, backgroundColor: rozet[tur], padding: 2 }}>
      <View style={{ flex: 1, borderWidth: 1.5, borderColor: rozet.beyaz, borderRadius: r - 2, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
    </View>
  );
}

type Props = {
  tur: TabelaTuru;
  children: ReactNode;
  yaricap?: number;
  style?: ViewStyle;
};

export function Tabela({ tur, children, yaricap = 12, style }: Props) {
  return (
    <View style={[{ backgroundColor: rozet[tur], padding: 4, borderRadius: yaricap }, style]}>
      <View style={{ borderWidth: 2, borderColor: rozet.beyaz, borderRadius: Math.max(yaricap - 4, 0), paddingHorizontal: 14, paddingVertical: 10 }}>
        {children}
      </View>
    </View>
  );
}
