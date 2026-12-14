// Planla ekranında haritanın sol altındaki rota özeti.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { rotayiOnizle, sunucuVar } from '../api';
import type { RotaOnizlemesi } from '../data/tipler';
import type { Arac } from '../lib/arac';
import type { YakitAraci } from '../lib/yakit';
import type { Tercihler } from '../state/plan';
import { sureMetni } from '../lib/sure';
import { cikisCoz, cikisEtiketi } from '../lib/cikis';
import { useTema } from '../theme';
import { Yazi } from './Ogeler';
import { Rozet } from './Tabela';
import { Ikon } from './Ikon';

const buyukBas = (m: string) => m.charAt(0).toLocaleUpperCase('tr-TR') + m.slice(1);

function Deger({ deger, birim }: { deger: string; birim: string }) {
  const { renk } = useTema();
  return (
    <Yazi kalinlik="ekstra" style={{ fontSize: 32, lineHeight: 36 }}>
      {deger}
      <Yazi kalinlik="kalin" style={{ fontSize: 15, color: renk.soluk }}> {birim}</Yazi>
    </Yazi>
  );
}

type Props = {
  yolculuk: Pick<Tercihler, 'nereden' | 'nereye' | 'neredenYer' | 'nereyeYer' | 'cikisYuzde' | 'guc' | 'sarjHedefYuzde' | 'cikisGunu' | 'cikisSaati' | 'cikisTarihi'>;
  arac: Arac;
  yakit?: YakitAraci | null; // doluysa yakıtlı araç
  rotaBulundu: (cizgi: string | undefined) => void; // harita aynı rotayı çizer
  onizlemeBulundu: (o: RotaOnizlemesi) => void; // anahtarların alt yazıları buna göre
};

export function OnizlemeKarti({ yolculuk, arac, yakit, rotaBulundu, onizlemeBulundu }: Props) {
  const { renk, kart } = useTema();
  const { nereden, nereye, neredenYer, nereyeYer, cikisYuzde, guc, sarjHedefYuzde } = yolculuk;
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
      rotayiOnizle({ nereden, nereye, neredenYer, nereyeYer, cikisYuzde, guc, sarjHedefYuzde }, arac, cikis, yakit)
        .then((s) => {
          if (!guncel) return;
          setO(s);
          rotaBulundu(s?.rota?.cizgi);
          if (s) onizlemeBulundu(s); // yazarken eskisi kalır: anahtar titremesin
        })
        .catch(() => {});
    }, 800);
    return () => {
      guncel = false;
      clearTimeout(zaman);
    };
  }, [nereden, nereye, neredenYer, nereyeYer, cikisYuzde, guc, sarjHedefYuzde, cikis, gecerli, arac, yakit, rotaBulundu, onizlemeBulundu]);

  if (!o) return null;
  return (
    <View style={{ position: 'absolute', bottom: 24, left: 24, right: 24, maxWidth: 400, ...kart, borderColor: renk.cizgiKoyu, paddingHorizontal: 22, paddingVertical: 20, gap: 14 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Yazi style={{ fontSize: 13, color: renk.soluk }}>{sunucuVar ? 'Rota önizlemesi' : 'Rota önizlemesi · örnek'}</Yazi>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: renk.guvenliZemin }}>
          <Ikon ad="kalkan" boyut={12} renk={renk.guvenli} kalinlik={2.6} />
          <Yazi kalinlik="ekstra" style={{ fontSize: 12, color: renk.guvenli }}>Temkinli plan</Yazi>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 28 }}>
        <Deger deger={`${o.toplamKm}`} birim="km" />
        <Deger deger={`~${sureMetni(o.surusDk)}`} birim="sürüş" />
      </View>
      {o.varisSaati ? (
        <Yazi style={{ fontSize: 15, lineHeight: 22, color: renk.soluk }}>
          {cikis ? `${buyukBas(cikisEtiketi(cikis))} çıkışla` : 'Şimdi çıkarsan'} tahmini varış{' '}
          <Yazi kalinlik="ekstra" style={{ fontSize: 15, color: renk.baglanti }}>~{o.varisSaati}</Yazi>
        </Yazi>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Rozet tur={yakit ? 'yakit' : 'sarj'} boyut={26}>
          <Ikon ad={yakit ? 'pompa' : 'simsek'} boyut={13} kalinlik={2.8} />
        </Rozet>
        <Yazi style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>
          {yakit ? (
            o.yakitSayisi ? (
              <>
                Bu araçla tahminen <Yazi kalinlik="ekstra" style={{ fontSize: 15 }}>{o.yakitSayisi} yakıt molası</Yazi>
              </>
            ) : (
              'Bu depoyla yakıt molası gerekmeyebilir.'
            )
          ) : o.sarjSayisi ? (
            <>
              Bu araçla tahminen <Yazi kalinlik="ekstra" style={{ fontSize: 15 }}>{o.sarjSayisi} şarj molası</Yazi>
            </>
          ) : (
            'Bu araçla şarj molası gerekmeyebilir.'
          )}
        </Yazi>
      </View>
      {o.sarjSayisi || o.yakitSayisi ? <Yazi style={{ fontSize: 13, color: renk.soluk }}>"Planla"ya basınca molalar seçimlerine göre yerleşir.</Yazi> : null}
    </View>
  );
}
