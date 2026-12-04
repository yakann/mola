# Mola — elektrikli araçla uzun yol için mola planlayıcı

Türkiye'deki EV sürücüleri için: rotaya ve araca göre şarj duraklarını seçer, yemek / dinlenme / görülecek yer molalarını bunlarla birleştirir, yolda "Acıktım", "Tuvalet" gibi tek dokunuşlu isteklerle planı yeniden hesaplar.

## Kaynaklar (önce bunlara bak)
- Proje planı (araştırma, kararlar, riskler, yol haritası): https://claude.ai/artifact/Dd99iNjWD4b9thvNKLMeKz
- Ekran tasarımı (4 ekran): https://claude.ai/artifact/J97TeJcghNA1rZwoBoym8K
- Akış ve veri kaynakları (whiteboard): https://claude.ai/artifact/QZnJvW3sP3HTpJF6jxyF2L

## Verilmiş kararlar
- Ön yüz: Expo (React Native + TypeScript), Expo Router. Önce web, sonra iOS/Android, aynı kod.
- Sunucu: Python FastAPI (`server/`). Veritabanı: Supabase (PostGIS).
- Ekranlar: Web 1 Planla (nereden/nereye, araç, "Yolda neler olsun?" anahtarları: yemek molası [şarjla aynı yerde / iyi bir yer olsun], dinlenme tesisi, en ucuz şarj, görülecek yerler) → Web 2 Özet ve "Yola çık" → Telefon: Yolda (sonraki mola tabelası, batarya şeridi, görülecek yer "Uğrayalım / Bu sefer geç", Acıktım, Kahve, Tuvalet, Şarj, sesli sor) → Acıktım (şarj da olsun mu?, öneriler).
- Tasarım dili Türk yol tabelaları: yeşil #00704A = şarj, mavi #1F5AA6 = yemek, kahverengi #6B3E26 = görülecek yer, sarı #F2C230 = vurgu, asfalt #23272A. Yazı tipi Overpass. Tabelalar renkli zemin + içte beyaz çerçeve.
- Harita Google olmalı: Google Places/Routes verisi Google dışı haritada gösterilemez; Google'dan yalnızca place_id süresiz saklanabilir.

## Yolda anlık bilgiler (plana yeni eklendi)
- Yol çalışması / kaza: TomTom Traffic Incidents API Türkiye'yi kapsıyor, ayda 2.500 sorgu ücretsiz; alternatif HERE trafik API'si (rota koridoru ile). KGM'nin API'si yok. TomTom/HERE verisini Google haritasında göstermenin koşullara uygunluğu doğrulanmadı.
- "Tuvalet" butonu (Yolda ekranındaki "Mola" yerine): önümüzdeki yerleri dakika olarak gösterir; adaylar akaryakıt istasyonu, otoyol tesisi, cami, AVM. Veri: OSM (Geofabrik Türkiye dökümü) + Google açılış saatleri; temizlik bilgisi kullanıcı bildirimiyle.

## Veri
- İstasyonlar: EPDK API `https://apigateway.epdk.gov.tr/sarjIstasyonlari/` — anahtarsız, kota çok sıkı (günde ~1 tam indirme, aşınca 429). Uygulama doğrudan çağırmaz; sunucu günde bir çeker ve saklar (`server/epdk_fetch.py`).
- Fiyat ve canlı doluluk EPDK API'sinde yok gibi (açık kaynak projelere göre). İLK İŞ: `python3 server/epdk_fetch.py --show-keys` ile gerçek alanlara bak; `normalize()` içindeki alan adlarını düzelt.
- Operatör sitelerinden kazıma yapma (hukuki risk). Fiyatlar başta elle, "son doğrulama tarihi" ile.
- KVKK: işletmeci alanında kişi adı olabilir, saklanmıyor. Konum kişisel veri; rotaları sunucuda saklama.
- Rota: `server/corridor.py` şu an OSRM genel demo sunucusunu kullanıyor — yalnızca prototip. Üründe kendi OSRM/Valhalla sunucumuz.
- Ücretsiz katman tuzakları: Open-Meteo ve GraphHopper bulutun ücretsiz katmanı ticari kullanıma kapalı; Nominatim genel sunucusunda yazarken öneri yasak.

## Klasördeki taslak kod (çalıştırılmadı, test edilmedi)
- `server/`: EPDK çekme, rota koridoru süzme, internetsiz testler (`python3 -m unittest test_corridor` geçiyor).
- `app/`, `src/`: Expo Router taslağı — Planla, Özet, Yolda ekranları, tema, Tabela bileşeni, örnek veri. `app/aciktim.tsx` eksik. Paketler kurulmadı; projeyi `npx create-expo-app` ile kurup bu dosyaları taşımak ve sürümleri `npx expo install` ile eşlemek gerekiyor.

## Çalışma tarzı
- Kullanıcıyla Türkçe konuş.
- Yer tutucu veriler köşeli parantezle ([TESİS ADI], ₺[FİYAT]); uydurma fiyat veya tesis adı yazma.
- Batarya tahmininde tutucu ol: varışta %10–15 güvenlik payı, yedek istasyon göster, "kesin varırsın" deme.
