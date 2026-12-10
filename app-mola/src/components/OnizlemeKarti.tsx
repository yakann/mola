// Planla ekranında haritanın sol altındaki rota özeti.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { rotayiOnizle, sunucuVar } from '../api';
import type { RotaOnizlemesi } from '../data/tipler';
import type { Arac } from '../lib/arac';
import type { Tercihler } from '../state/plan';
import { sureMetni } from '../lib/sure';
import { cikisCoz, cikisEtiketi } from '../lib/cikis';
import { renk } from '../theme';
import { Yazi } from './Ogeler';

const buyukBas = (m: string) => m.charAt(0).toLocaleUpperCase('tr-TR') + m.slice(1);

function Deger({ deger, etiket }: { deger: string; etiket: string }) {
  return (
    <View>
      <Yazi kalinlik="ekstra" style={{ fontSize: 24 }}>{deger}</Yazi>
      <Yazi style={{ fontSize: 13, color: renk.soluk }}>{etiket}</Yazi>
    </View>
  );
}

type Props = {
  yolculuk: Pick<Tercihler, 'nereden' | 'nereye' | 'neredenYer' | 'nereyeYer' | 'cikisYuzde' | 'guc' | 'cikisGunu' | 'cikisSaati' | 'cikisTarihi'>;
  arac: Arac;
  rotaBulundu: (cizgi: string | undefined) => void; // harita aynı rotayı çizer
};

export function OnizlemeKarti({ yolculuk, arac, rotaBulundu }: Props) {
  const { nereden, nereye, neredenYer, nereyeYer, cikisYuzde, guc } = yolculuk;
  const secim = cikisCoz({ gun: yolculuk.cikisGunu, saat: yolculuk.cikisSaati, tarih: yolculuk.cikisTarihi });
  const cikis = 'iso' in secim ? secim.iso : undefined;
  const gecerli = 'iso' in secim; // yarım yazılmış saat için rota sorulmaz
  const [o, setO] = useState<RotaOnizlemesi | null>(null);
  useEffect(() => {
    let guncel = true;
    setO(null);
    rotaBulundu(undefined);
    if (!nereden.trim() || !nereye.trim() || !gecerli) return;
    // Her tuşta rota sorulmasın: yazma bitince bir kez.
    const zaman = setTimeout(() => {
      rotayiOnizle({ nereden, nereye, neredenYer, nereyeYer, cikisYuzde, guc }, arac, cikis)
        .then((s) => {
          if (!guncel) return;
          setO(s);
          rotaBulundu(s?.rota?.cizgi);
        })
        .catch(() => {});
    }, 800);
    return () => {
      guncel = false;
      clearTimeout(zaman);
    };
  }, [nereden, nereye, neredenYer, nereyeYer, cikisYuzde, guc, cikis, gecerli, arac, rotaBulundu]);

  if (!o) return null;
  return (
    <View style={{ position: 'absolute', bottom: 24, left: 24, right: 24, maxWidth: 360, backgroundColor: renk.beyaz, borderWidth: 1, borderColor: renk.cizgi, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 16, gap: 10 }}>
      <Yazi style={{ fontSize: 13, color: renk.soluk }}>{sunucuVar ? 'Rota önizlemesi' : 'Rota önizlemesi · örnek'}</Yazi>
      <View style={{ flexDirection: 'row', gap: 24 }}>
        <Deger deger={`${o.toplamKm} km`} etiket="yol" />
        <Deger deger={`~${sureMetni(o.surusDk)}`} etiket="molasız sürüş" />
      </View>
      {o.varisSaati ? (
        <Yazi style={{ fontSize: 14, lineHeight: 20 }}>
          {cikis ? `${buyukBas(cikisEtiketi(cikis))} çıkışla` : 'Şimdi çıkarsan'} tahmini varış{' '}
          <Yazi kalinlik="ekstra" style={{ fontSize: 14 }}>~{o.varisSaati}</Yazi>
        </Yazi>
      ) : null}
      <Yazi style={{ fontSize: 14, lineHeight: 20 }}>
        {o.sarjSayisi ? (
          <>
            Bu araçla tahminen <Yazi kalinlik="ekstra" style={{ fontSize: 14 }}>{o.sarjSayisi} şarj molası</Yazi> gerekiyor. "Planla"ya basınca molalar seçimlerine göre yerleşir.
          </>
        ) : (
          'Bu araçla şarj molası gerekmeyebilir.'
        )}
      </Yazi>
    </View>
  );
}
