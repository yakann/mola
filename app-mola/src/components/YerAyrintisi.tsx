// Kullanıcı bir yeri açınca: puan ve açılış saati. Pahalı alanlar yalnızca burada istenir.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { yerAyrintisi } from '../api';
import type { Konum, RotaCizgisi, YerBilgisi } from '../data/tipler';
import { useTema } from '../theme';
import { Yazi } from './Ogeler';

export function YerAyrintisi({ placeId, konum, rota }: { placeId: string; konum?: Konum; rota?: RotaCizgisi }) {
  const { renk } = useTema();
  const stil = { fontSize: 14, color: renk.yazi };
  const [bilgi, setBilgi] = useState<YerBilgisi | null | undefined>(undefined); // undefined: bekliyor
  useEffect(() => {
    let guncel = true;
    yerAyrintisi(placeId, konum, rota).then((b) => guncel && setBilgi(b));
    return () => {
      guncel = false;
    };
  }, [placeId]);

  if (bilgi === undefined) return <Yazi style={stil}>Bilgi alınıyor…</Yazi>;
  if (!bilgi) return <Yazi style={stil}>Puan ve saat bilgisi şu an alınamıyor.</Yazi>;
  return (
    <View style={{ gap: 3 }}>
      <Yazi style={stil}>
        {bilgi.puan != null ? `★ ${bilgi.puan.toLocaleString('tr-TR')} · ${bilgi.yorumSayisi ?? 0} yorum` : 'Henüz puan yok'}
        {bilgi.acik == null ? '' : bilgi.acik ? ' · şu an açık' : ' · şu an kapalı'}
      </Yazi>
      <Yazi style={stil}>{bilgi.saatler ?? 'Açılış saati bilinmiyor'}</Yazi>
      {konum && rota ? (
        <Yazi style={stil}>
          {bilgi.sapmaDk == null ? 'Sapma tahmini: gerçek yol sorulamadı' : bilgi.sapmaDk ? `Gerçek yolla +${bilgi.sapmaDk} dk sapma` : 'Gerçek yolla sapma yok'}
        </Yazi>
      ) : null}
      <Yazi style={{ ...stil, fontSize: 12 }}>Google Maps</Yazi>
    </View>
  );
}
