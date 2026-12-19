# RoadFuel — uzun yol için mola planlayıcı

Eski çalışma adı Mola; klasör ve depo adları (app-mola, yakann/mola) şimdilik değişmiyor.

Türkiye'deki EV sürücüleri için: rotaya ve araca göre şarj duraklarını seçer, yemek / dinlenme / görülecek yer molalarını bunlarla birleştirir, yolda "Acıktım", "Tuvalet" gibi tek dokunuşlu isteklerle planı yeniden hesaplar.

## Kaynaklar (önce bunlara bak)
- Proje planı (araştırma, kararlar, riskler, yol haritası): https://claude.ai/artifact/Dd99iNjWD4b9thvNKLMeKz
- Ekran tasarımı (7 ekran: Planla, Özet, Yolda, Acıktım, Tuvalet, Araç, Durumlar): https://claude.ai/artifact/J97TeJcghNA1rZwoBoym8K
- Akış ve veri kaynakları (whiteboard): https://claude.ai/artifact/QZnJvW3sP3HTpJF6jxyF2L

## Verilmiş kararlar
- Ön yüz: Expo (React Native + TypeScript), Expo Router. Önce web, sonra iOS/Android, aynı kod.
- Sunucu: Python FastAPI (`server/`). Veritabanı: Supabase (PostGIS).
- Ekranlar: Web 1 Planla (nereden/nereye, araç, "Yolda neler olsun?" anahtarları: yemek molası [şarjla aynı yerde / iyi bir yer olsun], dinlenme tesisi, en ucuz şarj, görülecek yerler) → Web 2 Özet ve "Yola çık" → Telefon: Yolda (sonraki mola tabelası, batarya şeridi, görülecek yer "Uğrayalım / Bu sefer geç", Acıktım, Kahve, Tuvalet, Şarj, sesli sor) → Acıktım (şarj da olsun mu?, öneriler).
- Tasarım dili Türk yol tabelaları, gündüz ve gece teması (`app-mola/src/theme.ts`; bileşenler rengi yalnızca `useTema()` ile alır): yeşil = şarj, mavi = yemek, kahverengi = görülecek yer, sarı = seçili / ana eylem. Yazı tipi Manrope; Planla başlığında tek kelime Source Serif 4 eğik. Mola renkleri rozettir (içte beyaz çerçeve) ve iki temada aynı; büyük tabela yalnızca Yolda'daki görülecek yer kartı.
- Harita Google olmalı: Google Places/Routes verisi Google dışı haritada gösterilemez; Google'dan yalnızca place_id süresiz saklanabilir.

## Yolda anlık bilgiler (plana yeni eklendi)
- Yol çalışması / kaza: TomTom Traffic Incidents API Türkiye'yi kapsıyor, ayda 2.500 sorgu ücretsiz; alternatif HERE trafik API'si (rota koridoru ile). KGM'nin API'si yok. TomTom/HERE verisini Google haritasında göstermenin koşullara uygunluğu doğrulanmadı.
- "Tuvalet" butonu (Yolda ekranındaki "Mola" yerine): önümüzdeki yerleri dakika olarak gösterir; adaylar akaryakıt istasyonu, otoyol tesisi, cami, AVM. Veri: OSM (Geofabrik Türkiye dökümü) + Google açılış saatleri; temizlik bilgisi kullanıcı bildirimiyle.

## Veri
- İstasyonlar: EPDK API `https://apigateway.epdk.gov.tr/sarjIstasyonlari/` — anahtarsız, **gövdesi `{}` olan GET** ister (gövdesiz istek 400). Kota çok sıkı (günde ~1 tam indirme, aşınca 429). Uygulama doğrudan çağırmaz; sunucu günde bir çeker ve saklar (`server/epdk_fetch.py` → `server/data/`, git'e girmez). Deneme için yeniden çekme; önbelleği kullan.
- EPDK yanıtında **fiyat ve canlı doluluk alanı yok** (4 Aralık 2026 çekimiyle doğrulandı). Alanlar: `sarjIstasyonuNo, sarjIstasyonuAdi, marka, adres, enlem, boylam, hizmetSekli, soketler[soketTipi=AC|DC, soketTuru, soketGucu]`. Özel (`OZEL`) istasyonlar elenir; il/ilçe adresin sonundan okunur. Ayrıntı: NOTLAR.md.
- Operatör sitelerinden kazıma yapma (hukuki risk). Fiyatlar başta elle, "son doğrulama tarihi" ile.
- KVKK: işletmeci alanında kişi adı olabilir, saklanmıyor. Konum kişisel veri; rotaları sunucuda saklama.
- Rota: `server/corridor.py` şu an OSRM genel demo sunucusunu kullanıyor — yalnızca prototip. Üründe kendi OSRM/Valhalla sunucumuz.
- Ücretsiz katman tuzakları: Open-Meteo ve GraphHopper bulutun ücretsiz katmanı ticari kullanıma kapalı; Nominatim genel sunucusunda yazarken öneri yasak.

## Kod ve komutlar
Mac'te Python komutu `python3` (Windows'ta `python`). Sunucu paketleri `server/.venv` içinde (git'e girmez):
`python3 -m venv server/.venv` ve `server/.venv/bin/pip install -r server/requirements.txt`.

- `app-mola/`: Expo uygulaması (SDK 58). Ekranlar `app/` (Planla, Özet, Yolda, Acıktım, Tuvalet, Yolculuklarım), ortak kod `src/`. Sunucu varsa gerçek veri (Google harita/rota/yerler, TomTom uyarıları, EPDK istasyonları); yoksa örnek veri ve şematik harita. Paket eklerken `npx expo install`.
  - Geliştirme: `npm --prefix app-mola run web`
  - Kontrol: `npm --prefix app-mola test` ve `npm --prefix app-mola run typecheck`
  - Tek dosyalık web önizlemesi: `npm --prefix app-mola run onizleme` → `app-mola/onizleme/index.html`
  - `.env` dosyası `app-mola/` içinde (örnek: `app-mola/.env.example`).
- `server/`: EPDK çekme, rota koridoru, Google ve TomTom istekleri. Anahtarlar `server/.env` (örnek: `server/.env.example`); fiyatlar elle `server/data/fiyatlar.json`. Testler: `cd server` içinde `.venv/bin/python -m unittest`.
  - Yakıt (benzin, dizel, LPG, hibrit): `python osm_istasyon.py` istasyonları OSM dökümünden çıkarır (© OpenStreetMap katkıcıları, ODbL); `python yakit_fiyat.py` günde bir 12 ilin EPDK fiyatını çeker. Ayrıntı: NOTLAR.md.
  - LPG lisansı: `python lpg_lisans.py --en-cok 9` EPDK LPG bayilik lisanslarını çeker (`server/data/lpg_lisans.json`); sonra `python osm_istasyon.py` istasyonlarla eşleştirir. Günde en çok 10 EPDK isteği; 429 gelirse dur.
- Önizleme adresi (yalnızca sahibine açık): https://claude.ai/artifact/Dk2sM7QLe7yprrqrewoEQL
- Yapılanlar, bilinen sınırlar ve "Karar bekleyenler": NOTLAR.md.

## Çalışma tarzı
- Kullanıcıyla Türkçe konuş.
- Yer tutucu veriler köşeli parantezle ([TESİS ADI], ₺[FİYAT]); uydurma fiyat veya tesis adı yazma.
- Batarya tahmininde tutucu ol: varışta %10–15 güvenlik payı, yedek istasyon göster, "kesin varırsın" deme.
