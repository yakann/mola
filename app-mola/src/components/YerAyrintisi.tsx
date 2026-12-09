// Kullanıcı bir yeri açınca: puan ve açılış saati. Pahalı alanlar yalnızca burada istenir.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { yerAyrintisi } from '../api';
import type { YerBilgisi } from '../data/tipler';
import { renk } from '../theme';
import { Yazi } from './Ogeler';

const stil = { fontSize: 14, color: renk.beyaz };

export function YerAyrintisi({ placeId }: { placeId: string }) {
  const [bilgi, setBilgi] = useState<YerBilgisi | null | undefined>(undefined); // undefined: bekliyor
  useEffect(() => {
    let guncel = true;
    yerAyrintisi(placeId).then((b) => guncel && setBilgi(b));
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
      <Yazi style={{ ...stil, fontSize: 12 }}>Google Maps</Yazi>
    </View>
  );
}
