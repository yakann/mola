// Yolculuklarım: biten yolculuklar ve toplamlar. Yalnızca cihazda; sunucuya hiçbir şey gitmez.
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ikon } from '../src/components/Ikon';
import { Yazi } from '../src/components/Ogeler';
import { usePlan } from '../src/state/plan';
import { kisaAd } from '../src/lib/kisaAd';
import { sureMetni } from '../src/lib/sure';
import { YAKIT_ETIKETI } from '../src/lib/yakit';
import { saatMetni, tarihMetni, toplamlar, type Yolculuk } from '../src/lib/yolculuk';
import { dokunma, telefonGenisligi, useTema } from '../src/theme';

const sutun = { width: '100%', maxWidth: telefonGenisligi, alignSelf: 'center', paddingHorizontal: 18 } as const;
const DURAK_ADI = { sarj: 'Şarj', yakit: 'Yakıt', gezi: 'Görülecek yer', dinlenme: 'Dinlenme' } as const;
const sayi = (n: number) => n.toLocaleString('tr-TR');

function Toplam({ deger, etiket }: { deger: string; etiket: string }) {
  const { kart } = useTema();
  return (
    <View style={{ ...kart, flex: 1, padding: 12, gap: 2 }}>
      <Yazi kalinlik="ekstra" style={{ fontSize: 22 }}>{deger}</Yazi>
      <Yazi style={{ fontSize: 13, opacity: 0.75 }}>{etiket}</Yazi>
    </View>
  );
}

// Onay sorarak silme: web'de Alert çalışmaz, o yüzden satır içinde sorulur.
function SilButonu({ etiket, onay, sil }: { etiket: string; onay: string; sil: () => void }) {
  const { renk, baglanti } = useTema();
  const [soruyor, setSoruyor] = useState(false);
  if (!soruyor) {
    return (
      <Pressable onPress={() => setSoruyor(true)} accessibilityRole="button" style={{ minHeight: dokunma, justifyContent: 'center' }}>
        <Yazi kalinlik="kalin" style={{ fontSize: 14, ...baglanti }}>{etiket}</Yazi>
      </Pressable>
    );
  }
  return (
    <View style={{ gap: 6, paddingVertical: 4 }}>
      <Yazi kalinlik="kalin" style={{ fontSize: 14, color: renk.hata }}>{onay}</Yazi>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={sil} accessibilityRole="button" style={{ flex: 1, minHeight: dokunma, borderRadius: 10, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' }}>
          <Yazi kalinlik="ekstra" style={{ fontSize: 15, color: renk.vurguUstu }}>Evet, sil</Yazi>
        </Pressable>
        <Pressable onPress={() => setSoruyor(false)} accessibilityRole="button" style={{ flex: 1, minHeight: dokunma, borderRadius: 10, borderWidth: 2, borderColor: renk.cizgiGri, alignItems: 'center', justifyContent: 'center' }}>
          <Yazi kalinlik="kalin" style={{ fontSize: 15 }}>Vazgeç</Yazi>
        </Pressable>
      </View>
    </View>
  );
}

function Kayit({ y, acik, ac, sil }: { y: Yolculuk; acik: boolean; ac: () => void; sil: () => void }) {
  const { renk, kart } = useTema();
  const ozet = [y.planKm != null ? `${sayi(Math.round(y.planKm))} km` : null, sureMetni(y.sureDk), `${y.molaSayisi} mola`].filter(Boolean).join(' · ');
  return (
    <View style={{ ...kart, padding: 14, gap: 8 }}>
      <Pressable onPress={ac} accessibilityRole="button" aria-expanded={acik} style={{ minHeight: dokunma, gap: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <Yazi style={{ fontSize: 13, opacity: 0.75 }}>{tarihMetni(y.baslangic)}</Yazi>
          <View style={{ borderWidth: 1.5, borderColor: renk.cizgiGri, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Yazi kalinlik="kalin" style={{ fontSize: 12 }}>{YAKIT_ETIKETI[y.yakit] ?? y.yakit}</Yazi>
          </View>
        </View>
        <Yazi kalinlik="ekstra" style={{ fontSize: 18 }}>{kisaAd(y.nereden)} → {kisaAd(y.nereye)}</Yazi>
        <Yazi style={{ fontSize: 14, color: renk.soluk }}>{ozet}</Yazi>
      </Pressable>
      {acik ? (
        <View style={{ gap: 6, borderTopWidth: 1, borderColor: renk.cizgi, paddingTop: 10 }}>
          <Yazi style={{ fontSize: 14 }}>Çıkış {saatMetni(y.baslangic)} · Varış {saatMetni(y.bitis)}{y.arac ? ` · ${y.arac}` : ''}</Yazi>
          {y.duraklar.length ? (
            y.duraklar.map((d, i) => (
              <Yazi key={i} style={{ fontSize: 14 }}>{i + 1}. {DURAK_ADI[d.tur] ?? d.tur}</Yazi>
            ))
          ) : (
            <Yazi style={{ fontSize: 14, color: renk.soluk }}>Mola yapılmadı.</Yazi>
          )}
          <SilButonu etiket="Bu kaydı sil" onay="Bu yolculuk silinsin mi?" sil={sil} />
        </View>
      ) : null}
    </View>
  );
}

export default function Yolculuklar() {
  const { renk, kart, baglanti } = useTema();
  const { yolculuklar, yolculukSil } = usePlan();
  const router = useRouter();
  const [acik, setAcik] = useState<string | null>(null);
  const t = toplamlar(yolculuklar);
  const don = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: renk.zemin }}>
      <ScrollView contentContainerStyle={{ ...sutun, paddingTop: 20, paddingBottom: 24, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable onPress={don} accessibilityRole="button" accessibilityLabel="Geri" style={{ ...kart, borderRadius: dokunma / 2, width: dokunma, height: dokunma, alignItems: 'center', justifyContent: 'center' }}>
            <Ikon ad="geri" boyut={20} renk={renk.yazi} kalinlik={2.2} />
          </Pressable>
          <Yazi kalinlik="ekstra" style={{ fontSize: 26 }}>Yolculuklarım</Yazi>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Toplam deger={sayi(t.sayi)} etiket="yolculuk" />
          <Toplam deger={`${sayi(t.km)} km`} etiket="toplam yol" />
          <Toplam deger={sayi(t.mola)} etiket="mola" />
        </View>

        {yolculuklar.length === 0 ? (
          <View style={{ ...kart, padding: 18, gap: 8 }}>
            <Yazi kalinlik="kalin" style={{ fontSize: 16 }}>Henüz yolculuk yok. İlk planını yap.</Yazi>
            <Link href="/" asChild>
              <Pressable accessibilityRole="link" style={{ minHeight: dokunma, justifyContent: 'center' }}>
                <Yazi kalinlik="kalin" style={{ fontSize: 15, ...baglanti }}>Planla'ya git</Yazi>
              </Pressable>
            </Link>
          </View>
        ) : (
          <>
            {yolculuklar.map((y) => (
              <Kayit key={y.id} y={y} acik={acik === y.id} ac={() => setAcik(acik === y.id ? null : y.id)} sil={() => yolculukSil(y.id)} />
            ))}
            <SilButonu etiket="Tümünü sil" onay="Bütün yolculuklar silinsin mi? Geri alınamaz." sil={() => { yolculukSil(null); setAcik(null); }} />
          </>
        )}
        <Yazi style={{ fontSize: 13, color: renk.soluk }}>Kayıtlar yalnızca bu cihazda durur; sunucuya gönderilmez. Konum izi saklanmaz. Km, plandaki km'dir.</Yazi>
      </ScrollView>
    </SafeAreaView>
  );
}
