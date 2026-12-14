// Plan çıkarılırken ve çıkarılamayınca gösterilen kartlar.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, View } from 'react-native';
import type { YakinIstasyon } from '../data/tipler';
import { useTema } from '../theme';
import { Ikon } from './Ikon';
import { Yazi } from './Ogeler';

function useDurum() {
  const { renk, kart } = useTema();
  return { renk, durumKarti: { ...kart, padding: 16, gap: 10 }, aciklama: { fontSize: 14, color: renk.soluk } };
}

// Asfalt şerit üstünde akan sarı çizgiler; "hareketi azalt" açıksa durur.
function AkanYol() {
  const { renk } = useTema();
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let dongu: Animated.CompositeAnimation | null = null;
    let bitti = false;
    AccessibilityInfo.isReduceMotionEnabled().then((azalt) => {
      if (azalt || bitti) return;
      dongu = Animated.loop(Animated.timing(x, { toValue: -26, duration: 900, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }));
      dongu.start();
    });
    return () => {
      bitti = true;
      dongu?.stop();
    };
  }, [x]);
  return (
    <View aria-hidden style={{ height: 12, borderRadius: 6, backgroundColor: renk.yol, overflow: 'hidden', justifyContent: 'center' }}>
      <Animated.View style={{ flexDirection: 'row', gap: 12, width: 1040, transform: [{ translateX: x }] }}>
        {Array.from({ length: 40 }, (_, i) => (
          <View key={i} style={{ width: 14, height: 2.5, backgroundColor: renk.vurgu }} />
        ))}
      </Animated.View>
    </View>
  );
}

export function Hesaplaniyor() {
  const { durumKarti, aciklama } = useDurum();
  return (
    <View role="status" style={durumKarti}>
      <AkanYol />
      <Yazi kalinlik="ekstra" style={{ fontSize: 18 }}>Plan hesaplanıyor</Yazi>
      <Yazi style={aciklama}>Rotadaki istasyonlar aracına ve seçimlerine göre karşılaştırılıyor.</Yazi>
    </View>
  );
}

function Dugme({ etiket, ana = false, onPress }: { etiket: string; ana?: boolean; onPress: () => void }) {
  const { renk } = useTema();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{ flex: 1, minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: ana ? renk.vurgu : renk.cizgiKoyu, backgroundColor: ana ? renk.vurgu : 'transparent', alignItems: 'center', justifyContent: 'center' }}
    >
      <Yazi kalinlik="kalin" style={{ fontSize: 15, color: ana ? renk.vurguUstu : renk.yazi }}>{etiket}</Yazi>
    </Pressable>
  );
}

export function SarjYetmiyor({ mesaj, yakin, sarjiGuncelle, yakit = false }: { mesaj: string; yakin: YakinIstasyon[]; sarjiGuncelle: () => void; yakit?: boolean }) {
  const { renk, durumKarti, aciklama } = useDurum();
  const [acik, setAcik] = useState(false);
  return (
    <View role="alert" style={{ ...durumKarti, borderWidth: 2, borderColor: renk.uyari }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Ikon ad="uyari" renk={renk.uyari} />
        <Yazi kalinlik="ekstra" style={{ flex: 1, fontSize: 18 }}>{yakit ? 'Bu depoyla ilk molaya yetmiyor' : 'Bu şarjla ilk molaya yetmiyor'}</Yazi>
      </View>
      <Yazi style={aciklama}>{mesaj}</Yazi>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Dugme ana etiket={yakit ? 'Depoyu güncelle' : 'Şarjı güncelle'} onPress={sarjiGuncelle} />
        <Dugme etiket="Yakın istasyonlar" onPress={() => setAcik(!acik)} />
      </View>
      {acik ? (
        <View style={{ gap: 6 }}>
          {yakin.map((y, i) => (
            <Yazi key={i} style={{ fontSize: 14 }}>
              {y.ad} · {y.km} km{y.kw ? ` · ${y.kw} kW` : ''}
            </Yazi>
          ))}
          <Yazi style={{ fontSize: 13, color: renk.soluk }}>
            {yakin.length ? 'Uzaklıklar çıkış noktasından kuş uçuşu; yol daha uzun olabilir.' : yakit ? 'Yakında bildiğimiz akaryakıt istasyonu yok.' : 'Yakında bildiğimiz hızlı şarj istasyonu yok.'}
          </Yazi>
        </View>
      ) : null}
    </View>
  );
}

// Seçilen şarj gücüyle yol çıkmıyor: nedeni ve işe yarayan seçeneği söyle.
export function GucYetmiyor({ mesaj, etiket, oneriyiKullan }: { mesaj: string; etiket: string; oneriyiKullan: () => void }) {
  const { renk, durumKarti, aciklama } = useDurum();
  return (
    <View role="alert" style={{ ...durumKarti, borderWidth: 2, borderColor: renk.uyari }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Ikon ad="uyari" renk={renk.uyari} />
        <Yazi kalinlik="ekstra" style={{ flex: 1, fontSize: 18 }}>Bu şarj gücüyle yol tamamlanmıyor</Yazi>
      </View>
      <Yazi style={aciklama}>{mesaj}</Yazi>
      <View style={{ flexDirection: 'row' }}>
        <Dugme ana etiket={`${etiket} ile planla`} onPress={oneriyiKullan} />
      </View>
    </View>
  );
}

export function SunucuHatasi({ mesaj, tekrarDene, kayitliAc }: { mesaj: string; tekrarDene: () => void; kayitliAc?: () => void }) {
  const { durumKarti, aciklama } = useDurum();
  return (
    <View role="alert" style={durumKarti}>
      <Yazi kalinlik="ekstra" style={{ fontSize: 18 }}>Plan şu an hesaplanamadı</Yazi>
      <Yazi style={aciklama}>
        {mesaj}
        {kayitliAc ? ' Son planın cihazında duruyor.' : ''}
      </Yazi>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Dugme ana etiket="Tekrar dene" onPress={tekrarDene} />
        {kayitliAc ? <Dugme etiket="Kayıtlı plan" onPress={kayitliAc} /> : null}
      </View>
    </View>
  );
}
