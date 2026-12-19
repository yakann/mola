# Notlar

> **18 Aralık 2026:** Marka adı Mola → **RoadFuel** (roadfuel.store). Eski bölümler çalışma adıyla yazıldı, olduğu gibi bırakıldı. Klasör ve depo adları (`app-mola`, `yakann/mola`), Google Map ID adı (`mola-web`), cihaz anahtarları (`mola.*`), `MOLA_*` ortam değişkenleri ve `.claude/launch.json` adları şimdilik değişmedi. Kalan "Mola" geçişlerinin hepsi Türkçe "mola" kelimesi (yemek molası, `araMola`, `MolaBasligi`, `Molalar` vb.), `theme.ts` yorumu ve geçmiş notlar; marka olarak geçen yer kalmadı.

## 1. EPDK verisi (4 Aralık 2026)

### Ne yapıldı
- `python server/epdk_fetch.py --show-keys` çalıştırıldı. Bu bilgisayarda komut `python`; `python3` yok.
- İlk istek **400 Bad Request** döndü. Nedeni: uç nokta, gövdesinde `{}` olan bir **GET** bekliyor. Bunu açık kaynak istemcilerden öğrendim (resmi belge bulamadım: github.com/fuhayer/evnavi-epdk-data, github.com/alierenozzy/sarj-data). İstek düzeltildi, **ikinci istek başarılı** oldu. EPDK'ya toplam 2 istek gitti, yalnızca 1 tam indirme yapıldı.
- Yanıt `server/data/` altında saklanıyor (git'e girmiyor). Sonraki çalıştırmalar 23 saat boyunca önbellekten okuyor.

### Gerçek alanlar
Üst düzey: `statusCode, statusDescription, message, columnNames, numRows, result, elapsedTime, errors, data`

İstasyon: `sarjIstasyonuNo, sarjIstasyonuAdi, marka, adres, enlem, boylam, hizmetSekli (HALKA_ACIK | OZEL), yesilSarjIstasyonuMu, sarjAgiIsletmecisiUnvan, sarjAgiIsletmecisiLisansNo, olumluGorusVerenDagitimSirketiLisansNo, olumluGorusVerenDagitimSirketiLisansUnvani, dagitimSirketiOlumluGorusBelgeNumarasi, soketler` (`columnNames` içinde ayrıca `sarjIstasyonuIsletmecisi` var; kişi adı olabildiği için diske yazılmadan atılıyor)

Soket: `soketNo, soketTipi (AC | DC), soketTuru (AC_TYPE2 | DC_CCS | DC_CHADEMO), soketGucu (metin, kW)`

### Fiyat ve soket durumu
- **Fiyat alanı yok.**
- **Canlı doluluk / soket durumu alanı yok.**

### Sayılar
- 17.349 kayıt; 13.340 halka açık (4.009 özel istasyon elendi).
- 50.887 soket: 28.600 AC, 22.287 DC (63'ü CHAdeMO).
- Halka açıkların 8.137'sinde DC var, 6.325'inde en az 100 kW.

### `normalize()` değişiklikleri
- `FIELD_CANDIDATES` gerçek adlara indirildi. Eski kodda `soketTipi` soket türü sanılıyordu; aslında AC/DC bilgisi.
- Özel (`OZEL`) istasyonlar eleniyor.
- İl/ilçe ayrı alan değil; adresin sonundaki `İlçe / İL` kısmından okunuyor. 81 il çözümleniyor, 11 istasyonda il boş. İki kelimelik ilçe adlarında yalnızca son kelime alınır.
- KVKK: işletmeci kişi alanı ham önbelleğe de yazılmıyor.
- Testler gerçek biçime göre yenilendi (`cd server; python -m unittest test_corridor`, 5 test geçiyor).

### Dikkat
- Güç değerlerinde şüpheliler var (DC 720 kW, AC 120 kW gibi). Uygulamada araç gücüyle sınırlamak gerekir.
- İstanbul–Ankara koridorunda (OSRM demo sunucusu, 2 km, ≥100 kW) 430 istasyon çıkıyor.

## 2. Expo projesi ve eksik ekranlar

### Ne yapıldı
- `npx create-expo-app@latest app-mola --template blank-typescript` (Expo SDK 58); paketler `npx expo install` ile eklendi. Taslak `app/`, `src/`, `app.json`, `.env.example` → `app-mola/`.
- Şablonun getirdiği `App.tsx`, `index.ts`, `LICENSE` ve `.claude/settings.json` (bir Claude eklentisini açıyordu) silindi.
- **Acıktım** (`app-mola/app/aciktim.tsx`): "Şarj da olsun mu?" seçimi, mavi + yeşil tabela önerileri. Öneriye dokununca Yolda ekranında "senin seçtiğin" mola olarak görünür; "Vazgeç, plana dön" ile geri alınır.
- **Tuvalet** (`app-mola/app/tuvalet.tsx`): "Mola" düğmesinin yerine; yalnızca önümüzdeki yerler, dakikaya göre sıralı.
- Henüz yapılmamış düğmeler (Kahve, Şarj, Sesli sor) dokununca "henüz hazır değil" diyor.
- Tasarımdan bilinçli sapma: "2. molayı atlarsın" → "atlayabilirsin" (batarya konusunda tutucu dil kuralı).
- Kontrol: `npm test` (2 test), `npm run typecheck`, `npx expo-doctor` (20/20).

## 3. Web'de kontrol (390×844 ve 1280×860)

Çalıştırma: `npm --prefix app-mola run web`

Gezilen akış: Planla → Özet → Yola çık → Yolda → Acıktım (iki seçim) → öneri seçme / vazgeçme → Uğrayalım → Tuvalet → geri; plansız `/aciktim` adresi Planla'ya yönleniyor.

Bulunup düzeltilenler:
- Konsol hatası: ikonlardaki `accessible={false}` web'de DOM'a yazılıyordu.
- Harita yazıları Overpass yerine tırnaklı yedek yazı tipiyle çıkıyordu.
- Anahtar ve seçicilerin açık/kapalı durumu ekran okuyucuya gitmiyordu (`aria-checked`).
- Sayfa dili `en` idi, `tr` yapıldı.
- "Tuvalet" düğmesi bağlantı adresini düğmeye geçirmiyordu.
- "İyi bir yer olsun" seçilse de örnek plan "şarjla aynı sürede" yemek gösteriyordu.
- Plan yokken Yolda ekranı boş bir mola gösteriyordu; artık Planla'ya yönleniyor.

Bilinen sınırlar:
- Plan yalnızca bellekte: sayfa yenilenince Planla'ya dönülür.
- Yolda ekranındaki 48 km, 32 dk, %54, %41, 12 km ve tüm öneri/tuvalet süreleri örnek değer.
- Harita şematik çizim (Google anahtarı yok).
- Tasarımdaki üst menü (Yolculuklarım, Aracım) eklenmedi; o ekranlar yok.
- Gerçek telefonda / iOS-Android'de denenmedi.

## 4. Git
Depo bu oturumda açıldı (`main`). Her adım ayrı commit: `git log --oneline`. Uzak depo yok, hiçbir yere push edilmedi.

## 5. Önizleme yayını

**Adres:** https://claude.ai/artifact/Dk2sM7QLe7yprrqrewoEQL
(claude.ai üzerinde, yalnızca sana açık. Başkasıyla paylaşmak istersen sayfanın paylaş menüsünden.)

- Bu bilgisayarda Expo/Vercel/Netlify girişi yoktu; hesap açmadan yapılabilen tek yol buydu.
- Güncellemek: `npm --prefix app-mola run onizleme` → `app-mola/onizleme/index.html` üretilir (JavaScript ve 4 yazı tipi gömülü) → aynı adrese yeniden yayınlanır.
- Sayfada yalnızca örnek veri var; EPDK verisi ve anahtar yok.
- Tek dosya yerel sunucuda uçtan uca denendi (konsol hatası yok). **claude.ai çerçevesi içinde açılışı ben göremedim**; ilk açışta kontrol et.
- Bunun için `app.json`'da `asyncRoutes` kapatıldı (web paketi tek dosya).
- Tarayıcı adres çubuğu ekranlarla birlikte değişmez; paylaşılan bağlantı hep Planla'dan açılır.
- 2026-12-04, ikinci yayın (`2e9e185` sürümü, yol çalışması uyarısı dahil, sunucusuz örnek veri): yerelde telefon boyutunda Planla → Özet → Yolda → Tuvalet / Acıktım denendi, Yolda ve Acıktım'da konsol hatası görülmedi.

## 6. Sunucu (FastAPI)

### Ne yapıldı
- `server/main.py`: `POST /plan` (gövde: uygulamadaki `Tercihler`, yanıt: `Plan`, `ornekVeri: true`) ve `POST /stations/corridor` (`rota` ya da `baslangic`+`bitis`; `maxKm`, `yalnizDc`, `minKw`).
- İstasyonlar yalnızca `server/data/stations.json` dosyasından; EPDK çağrılmıyor.
- Kurulum ve çalıştırma (`server/` içinde): `python -m pip install -r requirements.txt`, sonra `python -m uvicorn main:app --port 8000`.
- Uygulamayı bağlamak: `app-mola/.env` içine `EXPO_PUBLIC_API_URL=http://localhost:8000`. Deneme için oluşturup sildim; dosya durursa tek dosyalık önizleme de bu adresi gömer.
- CORS: `localhost` ve `127.0.0.1` (her port); başka adresler `MOLA_CORS` ortam değişkeniyle.
- KVKK: rota saklanmıyor, istek gövdesi günlüğe yazılmıyor. Koordinatlar adres satırına düşmesin diye `/stations/corridor` de POST.

### Örnek plan nasıl kuruluyor
- Yer adı dış servise sorulmuyor: istasyon verisindeki il/ilçenin orta noktası ("Kaleiçi" ilçe olmadığı için Antalya geneli).
- Rotadan en çok 2 km (kuş uçuşu), en az 100 kW DC. Örnek araç: 77 kWh, ~20 kWh/100 km, çıkış %85, hedef %70, varış en az %20, güç en çok 150 kW.
- İstasyon adları ve km'ler EPDK verisinden; batarya ve şarj süresi bu sabitlerden; yemek, görülecek yer, fiyat yer tutucu; `toplamDk` boş.
- Menzil içinde istasyon yoksa plan uydurulmuyor, hata dönüyor.

### Takıldığım yerler
- FastAPI 0.165.1, `opentelemetry-api` 1.46.0 ile her istekte `TypeError` veriyor; `requirements.txt` içinde `<1.46` sabitlendi. Paketler genel Python'a kuruldu (sanal ortam yok).
- `.claude/launch.json` dosyasına sunucu girdisi ekleyen komutu izin denetimi reddetti; dosyaya dokunulmadı. Denemede sunucuyu uygulamanın Terminal panelinde çalıştırıp sonra kapattım.
- Testlerde `httpx` için kullanımdan kalkma uyarısı çıkıyor (Starlette `httpx2` öneriyor).

## 7. Yol çalışması uyarısı
- Yolda ekranında sonraki mola tabelasının altında sarı çerçeveli kutu; yalnızca önümüzdeki en yakın uyarı. Veri örnek: `[YOL KESİMİ]`, 22 km, gecikme bilinmiyor.
- Sunucu planında gerçek istasyon adı göründüğü için sabit "48 km · 32 dk · %54 · %41 · 12 km" değerleri kaldırıldı: ekran planın çıkış anını gösteriyor (yoldaki km, çıkışta %85, plandaki varış yüzdesi). Bölüm 3'teki ilgili sınır geçersiz.
- Şarj molası gerekmeyen planlar için Özet ve Yolda metinleri eklendi; sunucunun hata nedeni Planla ekranında Türkçe görünüyor.

## 8. Kontrol (sunucuyla)
- `cd server; python -m unittest`, `npm --prefix app-mola test`, `npm --prefix app-mola run typecheck`: geçiyor.
- Web: İstanbul, Kadıköy → Antalya, Kaleiçi: Planla → Özet → Yola çık; 664 km, 3 şarj molası, varışta tahmini %44. Yolda ekranı telefon genişliğinde bakıldı, konsolda hata yok. Bilinmeyen yer hata mesajı veriyor. Rota OSRM demo sunucusundan.

### Sunucuda eksikler
- ~~Sapma kuş uçuşu~~ 12 Aralık 2026'da şarj durakları için gerçek sapma eklendi (bkz. "Karşı şeritteki istasyon").
- "En ucuz şarj" ve "Dinlenme tesisi" seçimleri planı etkilemiyor.

## Araç seçimi (2026-12-04)

Tasarım: `docs/superpowers/specs/2026-12-04-arac-secimi-design.md`, plan: `docs/superpowers/plans/`.

- Planla → "Değiştir" → `/arac`: örnek araç, 14 sürüm (6'sı Togg), elle giriş. Seçim cihazda saklanır; `/plan` batarya, tüketim ve DC gücünü alır. Tablo `app-mola/src/lib/arac.ts` (plandaki ayrı `data/araclar.ts` yerine tek dosya).
- Modeller: BYD Atto 2, Sealion 7 (2 sürüm), Hyundai Kona Standart, Kia EV3 (2 batarya), Renault 5, Renault Megane. Değerler üretici sitelerinden otomatik okumayla alındı (4 Aralık 2026); **elle bir kez karşılaştırılmalı**.
- Hiçbir sayfa kapasitenin net/brüt olduğunu yazmıyor: × 0,92. Resmi WLTP tüketimi olmayanlarda menzilden hesap (× 1,15 × 1,25). Kia EV3'te sürüm eşlemesi okunamadı, en yüksek tüketim alındı; DC 101/128 kW eşlemesi batarya boyuna göre varsayım.
- Togg (T10X ve T10F, standart / uzun menzil / 4More): resmi katalog PDF'lerinden (`trumore-cdn.togg.cloud`, teknik veriler sayfası, kullanıcı onayıyla indirildi, depoya girmedi). Kapasite brüt diye yazıyor (52,4 / 89,6 kWh), tüketim resmi WLTP. Katalog 180 kW'ı şarj noktası gücü olarak veriyor; araç DC gücü %20–80 = 26,5 dk süresinden geri hesaplandı (standart 100, uzun menzil 172 kW).
- **Tabloda yok:** Tesla ve Volvo (site 403), KGM ve Mini (site açılmadı), Atto 3 (kWh yok), Seal ve Inster (DC gücü yok).
- Aramada ayrıca Open EV Data (CDLA-Permissive-2.0, v1.24.0) araçları çıkar: `server/arac_cek.py` → `app-mola/src/data/araclar.json` (700 araç; Togg, Kia, MG yok). Değerler elle doğrulanmadı; tüketim WLTP menzilinden. ev-database.org otomatik toplamayı yasaklıyor, kullanılmadı.
- Denendi (web, telefon boyutu): BYD Atto 2 seçimi sayfa yenilenince duruyor ve istekte gidiyor; İstanbul→Antalya 7 şarj molası, varış %22 (geçici 8001 sunucusuyla). Elle girişte aralık dışı değer reddedildi, "77,4" kabul edildi.
- Sınır: şarj hedefi her araçta %70, küçük bataryada mola sayısı artıyor. Sunucusuz örnek veri modunda araç planı değiştirmez. Önizleme adresi araç seçimiyle yeniden yayınlandı (4 Aralık 2026, sunucusuz örnek veri: araç seçilebiliyor ama plan değişmiyor); yerelde Togg seçimi → Planla → Özet denendi, konsol hatası görülmedi.

### 9. Kontrol (9 Aralık 2026, Mac)
- `server`: 35 test, `app-mola`: 20 test ve typecheck geçiyor.
- Sunucuyla, 390 genişlikte (İstanbul → Antalya, gerçek istasyonlar ve OSRM): Planla önizleme kartı, Özet, Yolda, Tuvalet (bildirim), Acıktım, Araç seçimi, "ilk molaya yetmiyor", "şarj molası gerekmiyor" (Konya → Karaman), "sunucuya ulaşılamadı" ve "Kayıtlı plan". 1280 genişlikte Planla ve Özet.
- Tek dosyalık önizlemede 1280 genişlikte: Planla, Özet, Yolda, Tuvalet, Acıktım, Araç; konsol hatası yok.
- Geliştirme modunda tek konsol hatası, API sunucusu kapalıyken denenen isteklerin "bağlantı reddedildi" satırı.
- "Plan hesaplanıyor" kartı çok kısa göründüğü için ekranda ayrıca yakalanıp bakılmadı.
- Gerçek telefonda / iOS-Android'de denenmedi.
- Önizleme 9 Aralık 2026'da aynı adrese yeniden yayınlandı (sunucusuz örnek veri). claude.ai çerçevesi içinde açılışı ayrıca kontrol edilmedi.

## Karar bekleyenler
0. ~~Push bekliyor~~ 12 Aralık 2026: commit'ler olduğu gibi push edildi (Mahmut'un kararı). `evdb-araclar.json` güncel sürümde yok ama git geçmişinde herkese açık (`5ca2e91`, `7d23cbc`). Temizlemek artık geçmişi yeniden yazmayı ve force push gerektirir.
1. **Kalıcı barındırma:** Vercel mi Expo (EAS) mi? Seçip terminalde kendin giriş yaparsan (`npx vercel login` ya da `npx eas-cli login`) normal web adresine yayınlanabilir.
2. ~~Google Maps anahtarı~~ `http://localhost:8090/*` anahtara eklendi; harita açılıyor. Yayın adresi belli olunca onu da eklemek gerekecek.
3. **Fiyatlar:** `server/data/fiyatlar.json` hazır; fiyatları ben gireceğim.
4. ~~Sunucu girdisi~~ 9 Aralık 2026'da eklendi (`mola-sunucu`). Eski not: `mola-sunucu` onaylandı ama yan oturum `.claude/` klasörünü düzenleyemiyor. `.claude/launch.json` içindeki `configurations` listesine: `{"name": "mola-sunucu", "runtimeExecutable": "python", "runtimeArgs": ["-m", "uvicorn", "main:app", "--app-dir", "server", "--host", "127.0.0.1", "--port", "8000"], "port": 8000}`

5. ~~8081 portu~~ Bu Mac'te 8081'i Docker tutuyor; `mola-web` 9 Aralık 2026'da 8090'a alındı.
6. ~~Çıkış saati~~ Eklendi (bkz. "Kalkış saati ve araç verisi").
7. **Tuvalet temizlik bildirimleri:** Sunucuya ne zaman ve nasıl gönderilsin (hesap, kötüye kullanım, KVKK)?
8. ~~Üst menü~~ 19 Aralık 2026: "Yolculuklarım" ekranı yapıldı ve menüye (Planla, Aracım, Yolculuklarım) eklendi. Bkz. "Yolculuklarım".
9. ~~IP sınırı dışında kalan Google uçları~~ 12 Aralık 2026'da kapatıldı: Google'a giden bütün uçlar IP sınırında (bkz. "Sınırlar").
10. **Google Console kotaları yeterli mi?** En dar olan SearchText günde 100: bir Tuvalet listesi 4 istek, yani günde yaklaşık 25 liste (bütün kullanıcılar). Tek IP bunu tek başına bitirebilir. ComputeRoutes 300, gerçek sapmayla yaklaşık 33–60 plana yeter. Kotalara dokunmadım; artırılsın mı?
11. ~~Map ID~~ 12 Aralık 2026: Google Cloud'da "Mola" projesinde `mola-web` oluşturuldu (JavaScript, Vector): `1eadaadfa08213db23aa59d8`. `app-mola/.env` içine yazıldı; sunucuyla denendi, harita koyu açıldı. Yayın ortamında da `EXPO_PUBLIC_GOOGLE_MAP_ID` verilmeli. Özel stil bağlanmadı, koyu görünüm Google'ın varsayılanı.
12. ~~EPDK fiyat isteği sayısı~~ 14 Aralık 2026: günde birden fazla isteğe izin verildi (Mahmut). Günde 12 il çekiliyor; 81 il 7 günde yenileniyor.
13. ~~LPG marka listesi~~ 19 Aralık 2026: EPDK dağıtıcı listesine göre güncellendi. Shell (Shell & Turcas Petrol), Aytemiz, Milangaz (Likitgaz) ve Termo (Termopet) otogaz pazarlayan LPG dağıtıcı lisansı taşıyor; TotalEnergies için ayrı lisans yok ama Aygaz lisansında `Totalgaz` markası kayıtlı. Hepsi `yakit.OTOGAZ_MARKALARI`'na eklendi ("aday" sayılır). **BP** 70 dağıtıcı arasında yok: listede değil. Bunlar "marka otogaz satabilir" kanıtıdır; tek tek istasyonun sattığı anlamına gelmez, o yüzden aday kalır.
14. ~~LPG yedeği~~ 15 Aralık 2026: benzinle yetişilen daha uzak yedek gösteriliyor.
15. **LPG bildirimi:** Sunucuya gönderilsin mi?
16. **EPDK il fiyatı:** İki servis veri vermiyor. EPDK'ya yazılsın mı?

## Diğer
- `npm audit` şablon bağımlılıklarında 3 "moderate" uyarı veriyor; `--force` ile düzeltme sürümleri bozabileceği için çalıştırılmadı.
- `.claude/launch.json`: `mola-web` (geliştirme) ve `mola-onizleme` (tek dosyayı yerelde sunar).

## Tasarım güncellemesi (9 Aralık 2026)

Mac'te yapıldı. EPDK bu bilgisayarda bir kez çekildi: 17.353 kayıt, 13.321 halka açık istasyon.

### 1. Saat bilgisi
- `/plan` artık `cikisSaati`, `varisSaati`, `toplamDk` ve her durakta `varisSaati` döndürüyor. Çıkış = isteğin geldiği an (Türkiye saati).
- Sürüş süresi OSRM `duration`; yol boyunca eşit dağılmış sayılıyor. Şarj ve gezi (sapma + gezi) süreleri ekleniyor. Trafik yok.
- Özet: Çıkış / Tahmini varış / Yol kutusu ve saat sütunlu zaman çizelgesi.
- Sunucusuz örnek veride saatler tasarımdaki örnek değerler (08:00 → 17:05, 664 km).

### 2. Yedek istasyon
- Her şarj durağında isteğe bağlı `yedek`: ad, `farkKm` (artı ileride, eksi geride), DC kW. Özet'te tabelanın altında, Yolda'da tabelanın içinde.
- Seçim: aynı koridorda yolda en yakın uygun istasyon. Yedeğe %15'in altında varılacaksa gösterilmiyor.
- Sınır: yedekten şarj edip bir sonraki durağa yetişip yetişmeyeceği ayrıca hesaplanmıyor.

### 3. Rota önizleme kartı
- Planla'da haritanın sol altında: km, molasız sürüş süresi, tahmini şarj molası sayısı. Yazma bitince 0,8 sn sonra sorulur; alınamazsa kart gizlenir.
- Sunucu: `POST /rota-onizleme`. Şarj sayısı istasyonlara bakmadan menzilden hesaplanıyor; planla farklı çıkabilir.
- Sunucusuz modda kart "örnek" yazıyor ve sabit değer gösteriyor.

### 4. Yolda
- Sonraki mola tabelasında tahmini varış saati ve yedek satırı; batarya metni "molada tahmini %…". Uyarı kutusu ve Tuvalet simgesi tasarıma göre.
- Görülecek yer plan saatlerine zaten dahil: "Bu sefer geç" denince sonraki molanın saati o kadar erkene alınıyor.

### 5. Acıktım
- Başlık ve "önümüzdeki 40 dk"; her öneride "★ [PUAN] · [SAAT]'e kadar açık" yer tutucusu. "Atlayabilirsin" metni zaten vardı.

### 6. Tuvalet
- Temizlik rozeti, şarj şeridi, "Son durduğun yer nasıldı?". Bildirim yalnızca cihazda (`mola.tuvaletBildirim`).
- Konum olmadığı için "son durduğun yer" listedeki ilk yer. Rozet ve "10 dk eklenebilir" örnek değer.

### 7. Araç seçimi
- Arama kutusu, markaya göre açılır gruplar, seçili sürüm yeşil; "Listede yok mu? Elle gir"; altta "Bu aracı kullan".
- Tasarımdaki "gerçek tüketimine göre düzeltilir" cümlesi yazılmadı: böyle bir özellik yok.

### 8. Durum ekranları
- **Hesaplanıyor:** Planla'da akan yol şeridi ("hareketi azalt" açıksa durur). Tasarımdaki "430 istasyon" sayısı yazılmadı: sonuç gelmeden bilinmiyor.
- **İlk molaya yetmiyor:** Bunun için çıkış şarjı artık değiştirilebiliyor (Planla'da "şimdi %85"). Sunucu `cikisYuzde` alıyor; 422 ile `kod: "sarj-yetmiyor"` ve çıkışa en yakın 3 DC istasyonu (kuş uçuşu) döndürüyor.
- **Şarj molası gerekmiyor:** Özet ve Yolda'da.
- **Sunucuya ulaşılamadı:** "Tekrar dene" / "Kayıtlı plan". Son plan cihazda (`mola.plan`); sunucuda rota saklanmıyor.
- Düzeltilen hata: yüksek çıkış şarjında, %70'in üstünde varılan istasyon seçilip eksi şarj süresi çıkabiliyordu.
- Sunucusuz modda %20 ve altı "yetmiyor" ekranını örnek istasyonla gösterir; "sunucuya ulaşılamadı" ekranı yalnızca sunucu ayarlıyken görülür.

## Gerçek veri (10 Aralık 2026)

Anahtarlar `app-mola/.env` ve `server/.env` içinde; ikisi de `.gitignore`'da (doğrulandı: `git check-ignore`). Koda, commit'e ve bu dosyaya yazılmıyor.

### A. Rota ve adres arama (sunucu)
- `GOOGLE_SERVER_KEY` varsa rota Google Routes'tan (trafiksiz süre), hata ya da kota dolunca OSRM demo sunucusundan. Aynı rota 10 dk bellekte.
- `POST /adres-ara`: Places Autocomplete (New), oturum belirteciyle. Seçilen yer `/plan` içinde `neredenYer: {placeId, oturum}` olarak gelir; koordinatı Place Details ile alınır ve oturum kapanır.
- Günlük Google sınırı 500 istek (`GOOGLE_GUNLUK_SINIR` ile değişir). Sayaç `server/data/sayac.json`; sunucu yeniden başlasa da sayı durur. Google verisi diske yazılmaz.
- `server/.env` yalnızca sunucu gerçekten başlarken okunur; testler gerçek anahtar kullanmaz.

### B. Harita ve adres önerisi (uygulama)
- Web: `@vis.gl/react-google-maps` (`src/components/Harita.web.tsx`). Planlı rota koyu yol + sarı kesikli şerit; işaretler tabela renginde (yeşil şarj, mavi yemek, kahverengi görülecek yer).
- Anahtar ya da sunucu yoksa şematik çizim. Anahtar reddedilirse de şematik çizime döner ve bunu ekranda yazar.
- Nereden/Nereye yazarken adres önerisi çıkar. Cihaza kaydedilen planda rota çizgisi tutulmaz.
- Harita kimliği `.env` içindeki `EXPO_PUBLIC_GOOGLE_MAP_ID`; boşsa `DEMO_MAP_ID` (bkz. Karar bekleyenler 11).
- **Telefon:** `src/components/Harita.tsx` aynı arayüzle `react-native-maps` (Google) kullanır ama **cihazda denenmedi**. Gerekenler: `app.json`'a `react-native-maps` eklentisi ve Android/iOS harita anahtarları, sonra yerel derleme (`npx expo run:ios` ya da EAS).
- Tek dosyalık önizleme harita anahtarı olmadan üretilir; sayfada anahtar bulunursa betik durur.

### C. Yemek ve tuvalet
- `POST /yakindaki-yemek` (önümüzdeki 40 dk, açık restoranlar) ve `POST /tuvaletler` (60 dk; akaryakıt, dinlenme tesisi, cami, AVM): Places Text Search (New) + rota boyunca arama. Google'a yalnızca rotanın önümüzdeki parçası gider.
- İlk listede yalnızca ad, konum, tür. "Açık mı" yemekte arama süzgeci (`openNow`) olarak veriliyor; alan olarak istemek bütün aramayı pahalı fiyat sınıfına taşırdı. Tuvalette süzgeç yok: cami ve istasyonların çoğunda saat bilgisi eksik, hepsi elenirdi.
- Puan, yorum sayısı ve açılış saati yalnızca kullanıcı bir yeri açınca (`POST /yer`).
- Listedeki sapma süresi kendi hesabımız: rotaya kuş uçuşu uzaklık × 2 × 1,3, 40 km/sa; "~" ile yazılır. Karşı yöndeki yer listede "rota üstünde" görünebilir; yer açılınca gerçek sapma sorulur.
- "Yanında şarj var" EPDK verisinden: yemekte 500 m, tuvalette 300 m içinde DC istasyon.
- Aynı rota 10 dk bellekte. Anahtar yoksa, günlük sınır dolunca ya da Google cevap vermezse uygulama örnek listeyi gösterip bunu yazar.
- Konum olmadığı için uzaklık ve dakikalar çıkış noktasından.

### D. Yol çalışması ve kaza (TomTom)
- `POST /yol-uyarilari`: rotanın önümüzdeki ~80 km'si için TomTom Incident Details v5 (kaza, yol kapalı, yol çalışması). Yolda ekranındaki sarı kutu en yakınını gösterir.
- Aynı rota 15 dakikada en çok bir kez sorulur (hata alınsa da). Aylık sayaç 2.500'de durur.
- Bir olayın en az iki noktası rotaya 150 m'den yakınsa sayılır. Karşı şeritteki olay da görünebilir.
- Uyarı yalnızca yazı kutusunda; haritaya çizilmiyor. TomTom verisini Google haritalı bir uygulamada göstermenin koşulları hâlâ doğrulanmadı.

### E. Fiyat tablosu
- **Fiyatları ben gireceğim.** Dosya: `server/data/fiyatlar.json` (git'e giriyor; `server/data/` içindeki diğer dosyalar girmiyor).
- EPDK verisinde hızlı şarj istasyonu en çok olan 20 operatör hazır; `acTlKwh`, `dcTlKwh` ve `sonDogrulama` boş.
- Fiyat yalnızca sayı ve tarih birlikte doluysa gösterilir; yoksa arayüz ₺[FİYAT] yazar. Bütün molaların fiyatı biliniyorsa Özet toplam tutarı da gösterir.
- Planlar DC şarj kullanıyor; `acTlKwh` şimdilik gösterilmiyor. Sunucu dosyayı her istekte okur; yeniden başlatmak gerekmez.

### F. Google istek sayısı (12 Aralık 2026'da yeniden ölçüldü)
İstanbul Kadıköy → Antalya Kaleiçi, sunucu sayacıyla:

| Adım | Google isteği |
|---|---|
| İki adresi yazmak (3 + 3 öneri isteği) | 6 |
| Rota önizlemesi (2 adres koordinatı + 1 rota) | 3 |
| Plan, gerçek sapma (örnek araç, 4 şarj durağı; rota bellekten) | 4 |
| Plan, gerçek sapma (küçük batarya, 10 şarj durağı): sınır | 8 |
| Görülecek yerler açıkken plana eklenen: 1 yer araması (SearchText) + 1 sapma rotası | 2 |
| Acıktım ("Evet" ve "Sadece yemek" arasında geçiş dahil) | 1 |
| Bir yeri açmak (puan, saat 1 + gerçek sapma 2) | 3 |
| Tuvalet (4 yer türü) | 4 |
| LPG planı: etiketsiz durağı doğrulamak (SearchText), plan başına en çok 2 | 0–2 |
| Dinlenme tesisinin sapması (ComputeRoutes, 15 Aralık 2026), plan başına en çok 4 | 0–4 |

- **Görülecek yerler açıkken (varsayılan) aşağıdaki sayılara plan başına 2 eklenir.** SearchText günlük 100: plan başına 1, Acıktım 1, Tuvalet 4.
- **Bir plan + bir Acıktım + bir Tuvalet: 18 istek** (adres önerisinden seçerek; 10 duraklı yolda 22). Hazır yazılı adresle: 10 istek (10 duraklı yolda 14).
- Bunun **ComputeRoutes** olanı: plan başına 5–9 (1 rota + 4–8 sapma), yer açma başına 2. Console'daki günlük 300 sınırı yaklaşık 33–60 plana yeter.
- Günlük 500 sunucu sınırı yaklaşık 25–35 tam akışa yeter. Harita yüklemeleri tarayıcıdan gider ve bu sayaca girmez.
- Sapma isteklerinde `sideOfRoad`, `vehicleStopover`, `heading` ve 10'dan çok ara nokta var. Google bunları **Compute Routes Pro** ücret sınıfından sayıyor (belgeden, 12 Aralık 2026). Pro sınıfının ücretsiz miktarına ve fiyatına bakılmadı.
- Oturum içinde yazılan öneri istekleri, seçim yapılınca Google tarafında tek oturum olarak ücretlenir.
- TomTom: bir yolculukta 1 istek (15 dk içinde tekrarı bellekten).

### G. Kontrol (10 Aralık 2026)
- `server`: 55 test, `app-mola`: 23 test ve typecheck geçiyor. Tek dosyalık önizleme derleniyor, içinde anahtar yok. Bu sefer yayınlanmadı.
- Gerçek anahtarlarla denendi: adres önerisi, Google rotası, istasyonlar, restoranlar ve puan, tuvalet adayları, TomTom uyarısı (web, 1280 ve telefon genişliği).
- Google haritası anahtar izni eklendikten sonra denendi (1280 genişlik): rota çizgisi (koyu yol + sarı kesikli şerit) ve tabela renginde mola işaretleri görünüyor. Anahtar reddedildiğinde şematik çizime dönmeme hatası düzeltildi.
- Hâlâ örnek: görülecek yerler, şarj durağındaki "[YEMEK YERİ]" satırı, anlık konum.
- Cihaza kaydedilen son planda, Google önerisinden seçilen adres metni de duruyor. Google koşulları için yalnızca `place_id` saklamaya geçilmeli mi, bakılacak.


## Yolda şarj arama (10 Aralık 2026)
Yolda → "Şarj" düğmesi `app/sarj.tsx` ekranını açar.

- Konum telefondan alınır (`expo-location`). İzin yoksa kullanıcı adres yazar. Konum sunucuda saklanmaz.
- Liste yalnızca hızlı (DC) istasyonları, yakından uzağa gösterir. Varışta tahmini %10 kalmıyorsa istasyon listeye girmez. Hiçbiri yetmiyorsa en yakın 3 tanesi uyarıyla görünür.
- Listedeki mesafe tahmindir (kuş uçuşu × 1,3). Bir istasyon seçilince gerçek rota hesaplanır.
- Arama kutusu ad, marka, il ve ilçede arar.
- "Google Maps ile yola çık" yol tarifini Google Maps'te açar.
- Sunucu: `POST /yakindaki-sarj`, `POST /istasyona-rota`. Testler: `server/test_sarj_ara.py`.
- Denendi: web, telefon genişliği, adres yazarak. Gerçek telefonda ve konum izni verilmiş halde denenmedi.
- Bilinmeyen: istasyonun doluluk durumu ve fiyatı. "En ucuz şarj" anahtarı hâlâ etkisiz.

## Kalkış saati ve araç verisi (10 Aralık 2026)

### Yapılanlar
- Planla: "Ne zaman çıkıyorsun?" (Şimdi / Bugün / Yarın / Başka gün), varsayılan Yarın 08:00. Rota kartında tahmini varış.
- `/plan` ve `/rota-onizleme` `cikis` alır (ISO 8601; dilimsizse Türkiye saati). Geçmiş saat 400.
- Araç verisi üç kaynaktan birleşir: elle tablo > EV Database > Open EV Data. Her alanın kaynağı `alanKaynaklari` içinde (`kaynak`, `kaynak_url`, `son_dogrulama`). Kod: `app-mola/src/lib/arac.ts`.
- Soğuk/ılık tüketim, araca göre şarj süresi, DC soketine göre istasyon süzme, ön ısıtma hatırlatması, Araç ekranında dört bilgi, Yolda'da batarya elle güncellenir.
- Fiyatı bilinen istasyonlarda ucuz olan öne alınır ("En ucuz şarj" açıkken).

### Varsayımlar (yer tutucu, ölçülmedi)
- **Kış payı:** aracın soğuk tüketimi bilinmiyorsa ılık tüketim × 1,25 (`hesap.KIS_PAYI`).
- **Trafik payı:** sürüş süresi × 1,10 (`main.TRAFIK_PAYI`). Google'a `departureTime` gönderilmiyor: trafikli süre Pro ücret kalemine geçebilir; belgeler bu konuda net değil.
- 10 °C ve altı soğuk, 15 °C ve üstü ılık, arası doğrusal. Sıcaklık bilinmiyorsa soğuk.

### Hava verisi kararı
- Google Weather API. "Weather Usage Essentials": ayda 10.000 istek ücretsiz, sonrası 1.000 istek 0,15 $ (10 Aralık 2026'da belgeden okundu). Open-Meteo ücretsiz katmanı ticari kullanıma kapalı.
- Yolun üç noktasındaki en düşük sıcaklık kullanılır. Aylık sayaç 9.000'de durur. Yanıt yalnızca bellekte 1 saat durur.
- Gösterildiği yerde "Source: Includes weather data from Google." yazar.
- Weather API sunucu anahtarının izinli API listesine eklendi (Places, Routes, Weather). Gerçek yanıtla denendi: İstanbul → Antalya planında 1 °C okundu.

### Sınırlar
- **EV Database:** 1.540 araç. 51'i araç sayfasından (tam veri), 1.489'u ana listenin kartlarından (`server/data/evdb_liste.html.gz`, tek istek). Araç sayfaları 429 verdiği için inemiyor; EV Database'den veri dosyası ya da hız izni istenmeli.
- Kart verisinde soğuk tüketim, gerçek menzil, %10–80 süresi, soket yeri ve en yüksek DC gücü yok. Otoyol tüketimi = genel verim × 1,12 (`evdb_donustur.OTOYOL_ORANI`; 51 araçta ortanca 1,085). DC gücü yerine %10–80 ortalaması yazılır; başka kaynak en yüksek gücü biliyorsa o geçerli.
- Open EV Data araçlarında soğuk tüketim, gerçek menzil ve %10–80 süresi yok; ekranda [KM], [DK] yazar.
- Açılış saatine göre yer seçimi yok (gece molaları için bkz. "Gece varılan molalar").
- Yolda "Şarj" araması hâlâ ılık tüketimle hesaplar.
- Ön ısıtma uyarısı yalnızca Yolda ekranı açıkken görünür; bildirim gönderilmez.

### Sonra yapılır
- Soket konumuyla park ipucu: "Soketin sağ arkada; istasyona geri park et."
- Evde şarj planı: "08:00'de %100 için aracı 23:30'da tak."
- Römork anahtarı: tüketime pay (önce kaynak bulunacak), çekme limiti yoksa uyarı.
- Kullanıcının kendi tüketimini öğrenip veriyle harmanlama.

## Şarj gücü seçimi
- Planla: "Hangi güçte şarj edelim?" → AC / DC (varsayılan) / 120 kW+ / 180 kW+. `/plan` ve `/rota-onizleme` `guc` alır.
- DC: önce 100 kW ve üstü; yol çıkmazsa bütün DC istasyonları.
- AC: aracın AC gücüyle hesaplanır (bilinmiyorsa 11 kW, `main.AC_VARSAYILAN_KW`). Fiyat tablosu DC olduğu için AC'de fiyat gösterilmez.
- Seçimle yol tamamlanmıyorsa sunucu alt seçenekleri dener (180 → 120 → DC → AC) ve ilk işe yarayanı nedeniyle döndürür (`kod: "guc-yetmiyor"`). AC seçiliyken DC önerilir. Sorun düşük çıkış şarjıysa AC önerilmez.
- Sunucusuz önizlemede seçim sonucu değiştirmez.

## Veri izni, karşı şerit ve sınırlar (12 Aralık 2026)

### 1. EV Database verisi yayından çıktı
- **Karar (12 Aralık 2026):** EV Database'in genel kullanım izni otomatik toplamayı kapsamıyor (elle kopyalama var, otomatik toplama yok). Yazılı onay ya da veri dosyası gelene kadar verisi kullanılmıyor.
- `evdb-araclar.json` `git rm` ile kaldırıldı. Yerel kopya `server/data/evdb-araclar.json` (git'e girmez). `evdb_donustur.py` artık oraya yazar.
- `evdb_cek.py`, `EVDB_IZIN=yazili` yoksa hiç istek atmadan çıkar.
- Araç listesi: elle tablo + Open EV Data. Birleştirme kodu (`alanKaynaklari`, kaynak önceliği) duruyor; onay gelince `arac.ts` içindeki `EVDB` listesi yeniden doldurulur.
- Dosya git geçmişinde duruyor; temizlemek geçmişi yeniden yazmayı gerektirir, Mahmut'a sorulacak (bkz. "Karar bekleyenler" 0).
- "Kalkış saati ve araç verisi" bölümündeki EV Database sayıları (1.540 araç) artık geçerli değil.

### 2. Karşı şeritteki istasyon (gerçek sapma)
- Kod: `server/sapma.py`. İstasyondan 5 km önceki rota noktası (A) → istasyon → 5 km sonraki nokta (B), doğrudan A → B ile karşılaştırılır. 9 istasyona kadar tek istek çiftinde zincirlenir.
- Sıra: Google Routes (`intermediates`, `sideOfRoad`, `vehicleStopover`), olmazsa OSRM (`approaches=curb`), o da olmazsa kuş uçuşu tahmin ("sapma tahmini" yazar).
- `SAPMA_SINIR_DK` = 12 (`main.py`), istek sınırı 8 (`sapma.ISTEK_SINIRI`), bellek 10 dk.
- Gerçek sapma saat hesabına ve bataryaya girer: fazladan yol da tüketim sayılır.
- **Başka aday yoksa** uzun sapmalı istasyon planda kalır ve "+X dk sapma" yazar. Planı hiç çıkarmamak yerine bunu seçtim.
- İstek sınırı dolunca ölçülemeyen yedek "sapma tahmini" diye işaretlenir. Duraklar yedeklerden önce ölçülür.
- **`sideOfRoad` denemesi (12 Aralık 2026):** İstanbul (Tuzla) ↔ Bolu, karşılıklı "Güney/Kuzey OHT" çiftleri (Sevindikli, İzmit, Adapazarı, Akyazı). Hepsi rota çizgisine 40–90 m uzaklıkta, yani kuş uçuşu ayırt edemiyor.

| Doğuya giderken | Sevindikli | İzmit | Adapazarı | Akyazı |
|---|---|---|---|---|
| Güney (kendi tarafı), Google | 5 dk | 4 dk | 3 dk | 3 dk |
| Kuzey (karşı taraf), Google | 35 dk | 30 dk | 21 dk | 27 dk |
| Kuzey (karşı taraf), OSRM | 28 dk | 34 dk | 24 dk | 31 dk |

  Batıya giderken sonuç ters döndü (Kuzey 3–6 dk, Güney 21–35 dk). **`sideOfRoad` olmadan da sonuç aynı çıktı** (yalnız İzmit Güney 4 → 3 dk). Bu örneklerde ayrımı yapan `sideOfRoad` değil: istasyon koordinatı kendi tarafındaki tesis yoluna oturuyor. Koordinatı yolun ortasına yakın bir istasyonda `sideOfRoad` fark yaratır mı, denenmedi.
- Gerçek plan denemesi (küçük batarya, İstanbul → Antalya): Orhangazi ve Bursa'da karşı taraftaki istasyonlar 14–44 dk ile atlandı.
- Yemek ve tuvalet listesi tahmin ("~"); yer açılınca (`/yer`) gerçek sapma sorulur.
- Sınırlar: Google yoksa `/yer` sapması Google'dan gelen yer koordinatıyla OSRM'ye sorulur (Google koşullarına uygunluğu doğrulanmadı). Sapma ölçümü trafiksiz. Yol üstünde şarj arama (`/yakindaki-sarj`) hâlâ kuş uçuşu.

### 3. Sınırlar ve korumalar
- Hız sınırı `server/sinir.py` (bellekte, ek paket yok). Aşınca 429 ve Türkçe mesaj; uygulama her ekranın üstünde gösterir (`SinirUyarisi`).
- Sunucu `--no-proxy-headers` ile çalıştırılmalı: yoksa uvicorn, 127.0.0.1'den gelen istekte `X-Forwarded-For`'u kendisi okur. `.claude/launch.json` yalnızca yerel denemede kullanılıyor, değiştirilmedi.
- `MOLA_CORS` ayarlıysa yalnızca o adresler; boşsa localhost. `server/.env` içinden de okunur.
- Beklenmeyen hatada yanıt sade bir Türkçe cümle; günlüğe yalnızca hata türü ve dosya:satır yazılır.
- Gerçek sunucuyla web'de denendi: Planla → Özet → Yolda → Tuvalet → yer açma ("Gerçek yolla +5 dk sapma") ve 429 şeridi.

## Sınırlar

| Ne | Kaç | Nerede ayarlanır |
|---|---|---|
| IP başına, bütün uçlar | 60 istek/dk | `server/sinir.py` `GENEL_DK` |
| IP başına, `/plan` + `/rota-onizleme` (ortak) | 10 istek/dk | `sinir.py` `PLAN_DK` |
| IP başına, `/plan` + `/rota-onizleme` (ortak) | 60 istek/24 saat | `sinir.py` `PLAN_GUN` |
| IP başına, `/adres-ara` + `/yakindaki-yemek` + `/tuvaletler` + `/yer` + `/yakindaki-sarj` + `/istasyona-rota` (ortak) | 100 istek/24 saat | `sinir.py` `GOOGLE_GUN` |
| Güvenilen vekil (`X-Forwarded-For`) | boş = kapalı | `MOLA_GUVENILIR_VEKIL` (vekil IP'leri) |
| CORS | liste ya da localhost | `MOLA_CORS` |
| Google, sunucu toplamı | 500/gün | `GOOGLE_GUNLUK_SINIR` |
| TomTom | 2.500/ay | `tomtom_api.AYLIK_SINIR` |
| Hava | 9.000/ay | `HAVA_AYLIK_SINIR` |
| Sapma için ek rota isteği | 8/plan | `sapma.ISTEK_SINIRI` |
| En uzun sapma | 12 dk | `main.SAPMA_SINIR_DK` |
| Koordinat kutusu | enlem 34–44, boylam 24–47 | `main.ENLEM_ARALIGI`, `BOYLAM_ARALIGI` |
| Adres metni | 200 karakter (öneri araması 120) | `main.py` modelleri |
| Şarj araması metni | 80 karakter | `SarjAramaIstegi.ara` |
| Rota çizgisi | 100.000 karakter, 10.000 nokta | `main.py`, `EN_COK_CIZGI_NOKTASI` |
| Koridor rotası | 50.000 nokta | `KoridorIstegi.rota` |

Google Cloud Console kotaları (proje mola-517221, 12 Aralık 2026'da ayarlandı; Console'dan değişir):

| API | Günlük kota |
|---|---|
| Maps JavaScript: harita yükleme | 300 |
| Places (New): Autocomplete | 300 |
| Places (New): GetPlace | 100 |
| Places (New): SearchText | 100 |
| Places (New): SearchNearby | 50 |
| Places (New): GetPhotoMedia | 10 |
| Routes: ComputeRoutes | 300 |
| Routes: ComputeRouteMatrix | 50 |
| Weather: her kullanım türü | 300 |

### Kontrol (12 Aralık 2026)
- `server`: 114 test, `app-mola`: 35 test ve typecheck geçiyor.
- Önizleme yeniden yayınlanmadı.

## Gece yolu teması (12 Aralık 2026)

Yalnızca görünüm değişti. Renkler `app-mola/src/theme.ts` içinde.

### Yapılanlar
- Yedi ekranın hepsi koyu temada. Tasarımda olmayan Şarj ekranı ve hız sınırı uyarısı da aynı temaya geçti.
- Tabela renkleri artık rozet (`Rozet`). Büyük tabela yalnızca Yolda ekranında (`Tabela`).
- Sarı: seçili olan ya da ana eylem.
- Araç seçimi: açık markanın sürümleri kartta, diğer markalar "çip" olarak durur.
- Web'de sarı odak çizgisi ve koyu kaydırma çubuğu (`app/_layout.tsx`). `app.json` içinde `userInterfaceStyle: dark`.
- Kontrast: `src/lib/kontrast.test.ts` her yazı/zemin çiftini 4.5:1 için denetler.

### Tasarımdan farklar
- Tuvalet bildirimi: tasarımda "Temiz" baştan sarı. Uygulamada yalnızca seçilen düğme sarı olur.
- Üst menüde "Yolculuklarım" yok (bkz. Karar bekleyenler 8).
- Uygulamada olup tasarımda olmayan alanlar (şarj gücü seçimi, fiyat satırı, örnek veri notları) korundu.

### Kontrol
- `app-mola`: 36 test ve typecheck geçiyor. `server`: 114 test geçiyor.
- Tek dosyalık önizlemede 390 ve 1280 genişlikte ekranlara bakıldı. Her ekran iki genişlikte ayrı ayrı görülmedi: Planla, Özet ve Araç iki genişlikte, telefon ekranları yalnızca 390'da.
- Durum kartlarından yalnızca "Bu şarjla ilk molaya yetmiyor" ekranda görüldü. "Plan hesaplanıyor" ve "Plan şu an hesaplanamadı" aynı stili kullanır ama açılmadı.
- Google haritası koyu renkte açıldı (sunucuyla; önce `DEMO_MAP_ID`, sonra `mola-web` kimliğiyle).
- Telefon haritasındaki `userInterfaceStyle="dark"` **cihazda denenmedi**.
- Önizleme aynı adrese yeniden yayınlandı. claude.ai çerçevesi içindeki açılışı görmedim.

## Yolda canlı konum (12 Aralık 2026)

### Yapılanlar
- Yolda açıkken ön planda konum takibi (`src/lib/useKonumTakibi.ts`). Başka ekrana geçince durur, arka planda takip yok. İzin yalnızca planda rota çizgisi varsa istenir.
- Hesaplar `src/lib/konum.ts` içinde, testleri `konum.test.ts`. Konum yalnızca bellekte; cihaza ve sunucu günlüğüne yazılmaz.
- Canlı kalan km ve dakika, geçilen durağın atlanması, tahmini batarya, %15 uyarısı, "Rotadan çıktın" + "Yeniden planla", canlı ön ısıtma hatırlatması.
- Acıktım, Tuvalet ve yol uyarısı `konumKm` gönderir. Liste, ekran açıldığı andaki km'ye göredir.
- Yeniden planlamada `/plan` `neredenKonum` alır; `/plan` yanıtına `surusDk` (trafik payı dahil) eklendi.
- "Şarj" ekranındaki batarya artık tahmini güncel değerle açılır.
- Web'de `expo-location` takibi yerine tarayıcının `watchPosition`'ı kullanılır: expo'nun web kodu (58.0) kendi takip numarasını tarayıcınınkiyle eşleştiriyor, farklı numarada konum gelmiyor.

### Varsayımlar ve görevden farklar
- **Planlı şarj molası geçildiyse hedef yüzdeye kadar şarj edildi sayılır.** Aksi halde tahmin ilk moladan sonra anlamsız olurdu. Ekranda yazıyor. Şarj etmeden geçtiysen yüzdeyi elle gir.
- İstasyona varınca (şarjdan önce) girilen yüzde planın hedefini ezer: şarjdan sonra tekrar girmek gerekir.
- Düşük batarya uyarısında yedek yalnızca önümüzdeyse, moladan daha uzak değilse ve oraya %10 ile yetişiliyorsa yazılır. Yoksa Şarj ekranı bağlantısı çıkar.
- Sırada mola yoksa aynı uyarı varış için de gösterilir.
- Canlı varış saati, "Bu sefer geç" denmediyse moladan önceki gezi süresini de içerir.
- Tahmin, sapmanın fazladan yolunu ve sonradan değişen havayı saymaz.

### Bilinen sınırlar
- Çıkıştan önce rotadan 500 m'den uzaktaysan da 60 sn sonra "Rotadan çıktın" kartı görünür.
- Kayıtlı planda rota çizgisi yok: canlı takip çalışmaz.
- `/rota-onizleme` de 60/gün plan hakkından yer: adres değiştirdikçe hak azalır.

### Kontrol
- `server`: 117 test, `app-mola`: 43 test ve typecheck geçiyor.
- Web, sunucuyla, **sahte `navigator.geolocation`** ile (İstanbul → Antalya, gerçek istasyonlar): ilerleme, durak geçme, elle yüzde ve sarı uyarı, rotadan çıkış, yeniden planlama (422 ve başarılı), Acıktım'a `konumKm` gitmesi.
- Ön ısıtma hatırlatmasının canlı hali ekranda görülmedi. Tuvalet'in `konumKm` göndermesi ekranda denenmedi. İzin reddi ayrıca denenmedi.
- **Gerçek telefonda ve gerçek GPS ile denenmedi.**
- Önizleme aynı adrese yeniden yayınlandı (sunucusuz örnek veri: canlı takip yok, "Konum kapalı" satırı görünür). Yerelde Yolda'ya kadar açıldı, konsol hatası yok; claude.ai çerçevesi içinde açılışı görmedim.

## Telefon denemesi ve geri bildirim (12 Aralık 2026)
- iPhone'da TestFlight üzerinden kişisel Expo Go (`eas go`) ile açıldı; plan telefonda çıktı.
- Telefonda `localhost` yerine Expo sunucusunun çalıştığı bilgisayarın adresi kullanılır (`src/api.ts`).
- iOS'ta harita şematik: Google sağlayıcı için iOS anahtarı ve yerel derleme gerekir.
- Planla: "Molada kaça kadar şarj edeceksin?" (%70/80/90/100, varsayılan %80; sunucu da göndermeyen istekte %80 sayar). `/plan` ve `/rota-onizleme` `sarjHedefYuzde` alır.
- **Yer tutucu:** %80 üstünde güç, ortalamanın 0,3'ü sayılır (`hesap.YAVAS_GUC_ORANI`); ölçülmedi. Özet'te %80 üstü hedefte şarj süresi "~" ile yazılır.

## Fiyat bilgisi sınırlıyken (12 Aralık 2026)
- `/plan` ve `/rota-onizleme` `fiyatBilgisi` döndürür: rota koridorundaki aday istasyon sayısı, fiyatı bilinen sayısı, tablonun boş olup olmadığı.
- Bilinen oranı %30'un altındaysa Planla'da anahtarın alt yazısı ve Özet'te tek satır bunu söyler. Metin "[M] tanesinin" diye yazıldı: her sayıda ek doğru kalsın.
- Tabloda hiç geçerli DC fiyatı yoksa "En ucuz şarj" anahtarı gizlenir; seçim saklı kalır. **Bugün tablo boş, yani sunucuya bağlı uygulamada anahtar görünmüyor.** Sunucusuz örnek veride görünür.
- Denetim: `cd server` içinde `.venv/bin/python fiyat.py`. Testler de dosyayı denetler; 60 günden eski fiyat uyarı verir, hata vermez.
- Fiyatın yanında artık "son doğrulama [tarih]" yazar.

## Görülecek yerler (12 Aralık 2026)
- "Görülecek yerler" açıksa plan başına bir Places Text Search (New): rotanın ortasındaki parça (%35–65) boyunca "tarihi yer, müze, doğal güzellik". Alanlar `id, displayName, location, types` (Pro). Tür süzgeci yanıtın üstünde: `includedType` tek tür alıyor.
- Rotaya kuş uçuşu 8 km'den uzak olanlar elenir. Ortaya en yakın 5 adayın sapması tek rota isteğinde ölçülür (`sapma.tek_istekte`). 20 dk'yı geçmeyen ilki seçilir.
- Sapmanın fazladan yolu bataryadan düşülür. Bu yer yolu imkânsız kılıyorsa plan yersiz kurulur.
- **Varsayım (gezi süresi):** müze ve galeri 60 dk; tarihi yer ve anıt 40; park ve manzara 20; yalnızca `tourist_attraction` olan 40.
- Cihaza yalnızca `place_id` yazılır (`lib/kayit.ts` `saklanacakPlan`). Kayıtlı planda ad "Görülecek yer" olur.
- Anahtar ya da sunucu kotası yoksa durak eklenmez; Planla ve Özet "görülecek yer önerisi şu an yok" yazar.
- Sunucusuz örnek veride `[GÖRÜLECEK YER]` durağı duruyor: bütün plan örnek.
- Gerçek Google ile bir kez denendi (İstanbul → Antalya): Kütahya Jeoloji Müzesi, +14 dk; planın tamamı 7 Google isteği.
- Müze ve tarihi yer (tourist_attraction dahil), tahmini varış 09:00–18:00 dışındaysa plana eklenmez (**varsayım**, `main.ZIYARET_SAATLERI`). Park ve manzara her saatte eklenir. Elenen yerin yerine başka aday aranmaz; Özet "uygun görülecek yer bulunamadı" yazar.
- **Bilinen sınır:** gerçek açılış saatine ve kapalı günlere bakılmıyor.

## Gece varılan molalar (12 Aralık 2026)
- Plandaki yemek molasına 22:00–06:00 arasında varılıyorsa satır otoyol tesisi ya da akaryakıt istasyonuna yönlendirir ve "Açık olduğu doğrulanmadı" yazar. Plan için ek Google isteği yok.
- "Acıktım" gece saatinde restoran yerine dinlenme tesisi ve akaryakıt istasyonu arar (`openNow` süzgeci yok). Kartta "Açık olduğu doğrulanmadı" yazar; saat yalnızca yer açılınca (`/yer`) gelir. Gece bir Acıktım 1 yerine 2 SearchText harcar.
- Gece saati: yoldaysan şimdi + 20 dk, değilsen çıkış saati + 20 dk (20 dk varsayım).
- "24 saat açık" bilgisi elimizde yok; tesis türü yalnızca bir olasılık.

## Kontrol: görev 0–3 (12 Aralık 2026)
- `server`: 129 test, `app-mola`: 48 test ve typecheck geçiyor.
- Gerçek sunucu ve anahtarlarla web'de denendi: Planla (anahtar gizleme), Özet (`~` süre, gerçek görülecek yer, puan ve saat açma, gece metni), Acıktım (gece listesi). Harita bu denemede şematikti: deneme portu anahtarın izinli adreslerinde yok.
- Ekranda görülmeyenler: "Fiyat bilgisi sınırlı" satırı (fiyat tablosu boş), "bulunamadı" ve "öneri şu an yok" notları, telefon genişliği. Bunlar yalnızca testlerle denetlendi ya da hiç denetlenmedi.
- Gerçek telefonda denenmedi.
- Önizleme aynı adrese yeniden yayınlandı (sunucusuz örnek veri). claude.ai çerçevesi içinde açılışı görmedim.

## İnceleme düzeltmeleri (14 Aralık 2026, `518cdf2` sonrası)
- Yolda haritası artık her çizimde yeniden ortalanmıyor; kaydırma korunuyor (yerel sunucuda Google haritasıyla denendi).
- Rotadan çıkınca "Molada %" ve "Güvenli payla varman bekleniyor" gizleniyor. Canlı konum olmadığı için ekranda denenmedi.
- Gündüz temasında Şarj ekranı uyarıları kırmızı (`renk.hata`); düşük batarya metni "şarj molasına" diyor; "şarjı güncelle" zaman panelini kapatıyor.

## Gündüz ve gece teması (14 Aralık 2026, GOREV.md)

### Yapılanlar
- `theme.ts`: `gunduz` ve `gece` takımları, `useTema()`. Sağlayıcı `src/state/tema.tsx`, güneş hesabı `src/lib/gunes.ts` (ağ isteği yok).
- Görünüm seçimi Aracım ekranının altında: Otomatik / Gündüz / Gece; cihazda `mola.gorunum`. Otomatik dakikada bir bakar. Konum yalnızca izin önceden verilmişse okunur (30 dakikada bir), yoksa Ankara.
- Yazı tipi Manrope; Planla başlığında Source Serif 4 eğik. Overpass paketi kaldırıldı.
- Planla: "Ne zaman?" ve "Çıkışta" alanları, yeni araç kartı, "Temkinli plan" rozeti.
- Yolda: harita şeridi, "Sonraki mola" kartı, tek batarya çubuğu, tek satır yol uyarısı. Büyük yeşil tabela kalktı.
- Google haritası `colorScheme` ile iki temada da mevcut Map ID ile çalıştı (gerçek sunucuyla web'de denendi). İkinci Map ID gerekmedi.

### Tasarımdan ve görevden farklar
- Yakıt tipi geçişi eklenmedi (görev gereği).
- Gündüzde bağlantılar, varış saati ve odak çizgisi lacivert (sarı açık zeminde okunmuyor); bağlantıların alt çizgisi sarı. Telefonda alt çizgi rengi yalnızca iOS'ta uygulanır.
- Görülecek yer kartı: canlı konum varsa 50 km kala çıkar (**varsayım**, `yolda.tsx` `GEZI_YAKIN_KM`); konum yoksa eskisi gibi hep görünür.
- Yol uyarısı tek satır olduğu için yol kesiminin adı artık yazmıyor; tür, km, gecikme ve kaynak duruyor.
- "Güvenli payla varman bekleniyor" yalnızca tahmin %15 ve üstüyse yazar; elle girilen yüzde planla uyuşmuyorsa yazmaz.
- Yolda şeridinde Google haritası kartın üstünde biter: logo ve telif satırı kapanmasın.
- Yolda ekranı açıldığında bir harita yüklemesi daha sayılır (Console kotası günde 300).

### Kontrol
- `app-mola`: 54 test ve typecheck geçiyor. `server`: testler geçiyor (sunucu kodu değişmedi).
- Tek dosyalık önizlemede altı ekran ve Şarj, 390 ve 1280 genişlikte, iki temada açıldı; konsolda hata yok.
- Durum kartları (hesaplanıyor, yetmiyor, sunucu hatası) yeni temada **ekranda görülmedi**.
- Otomatik seçim yalnızca testlerle denetlendi. Telefon haritası ve telefonda görünüm **denenmedi**.
- Denemede Terminal'de çalışan sunucunun planında görülecek yer adı `[GÖRÜLECEK YER]` geldi; sunucu eski kodla açık kalmış olabilir, yeniden başlatıp bak.
- Önizleme aynı adrese yeniden yayınlandı (sunucusuz örnek veri). claude.ai çerçevesi içinde açılışı görülmedi.

## Yakıt tipi desteği: benzin, dizel, LPG, hibrit (14 Aralık 2026, GOREV.md)

### EPDK servislerinin gerçek alanları
Swagger: `https://apigateway.epdk.gov.tr/<ad>?swagger`. Hepsi JSON gövdeli GET. İlk incelemede her veri servisine 1 istek gitti.

| Servis | Gövde | Yanıt alanları | Denenen istek |
|---|---|---|---|
| `petrolPiyasasiIllereGoreAkaryakitFiyatlari` | `{"ilPlakaKodu":6}` | `GecerlilikTarihi, YakitTipi, Il, Marka, OrtalamaFiyat` (swagger) | `{}` → 200, gövde `null` |
| `lpgPiyasasiIllereGoreFiyatlari` | `{"ilPlakakodu":60,"yururlulukTarihi":"19.08.2025"}` | swagger'da **örnek yanıt yok** | yalnız tarih → 400 (iki alan da zorunlu) |
| `petrol8FirmaBulten` | `{"yururlulukTarihi":"13.12.2026"}` | `YakitTipi, Birim, ortalamaFiyat` (yalnız ülke geneli) | 200 |
| `petrolBayiSatisFiyatBulten` | `{"raporTarihi":"..."}` | `Tarih, Yakıt, Ölçü Birimi, Fiyat` (il ve marka yok) | yalnız swagger |
| `lpgBayiSatisFiyatBultenGunluk` | `{"raporTarihi":"..."}` | aynı sütunlar (il ve marka yok) | yalnız swagger |
| `petrolBayilikLisansiSorgula`, `lpgBayilikLisansiSorgula` | `bayiLisansNo, dagiticiLisansNo, lisansDurumu[], vergiNo, unvan, tarih aralıkları` | örnek yanıt yok; koordinat **doğrulanmadı** | 400 "dagiticiLisansNo Alanı Zorunludur." |

- `lisansws.epdk.gov.tr/services/bildirimPetrol8FirmaBulten` vb. SOAP: WSDL'de yalnız `genelSorgu` var, parametreleri belgesiz. Kullanılmadı.
- **LPG il yanıtının alan adları doğrulanmadı.** `yakit_fiyat.ayristir` olası adları dener; hiçbir satır çıkmazsa ham yanıt `data/yakit_fiyat.json.lpg.ham` dosyasına yazılır. İlk gerçek çalıştırmadan sonra bakılmalı.

### Veri kaynakları
- **Fiyat:** yukarıdaki iki "illere göre" servisi. `server/yakit_fiyat.py` her çalışmada sıradaki 12 il için il başına 1 petrol + 1 LPG isteği gönderir. Aynı il aynı gün ikinci kez sorulmaz. Bir serviste hata ya da boş yanıt gelirse o servis o gün durur.
- **İstasyon:** lisans servisleri tek istekte liste vermiyor ve koordinat doğrulanamadı. Kaynak OpenStreetMap (Geofabrik Türkiye dökümü, `amenity=fuel`; `brand`, `fuel:lpg`). Lisans **ODbL 1.0**; atıf "© OpenStreetMap katkıcıları" (Şarj/Yakıt ekranında yazıyor).
- **Google:** yeni istek türü yok; yalnız kullanıcı bir istasyonu açınca mevcut rota isteği gider.

### Komutlar
```
cd server
.venv/bin/pip install -r requirements.txt        # osmium eklendi
curl -L -o data/osm/turkey-latest.osm.pbf https://download.geofabrik.de/europe/turkey-latest.osm.pbf
.venv/bin/python osm_istasyon.py                 # → data/yakit_istasyonlari.json (git'e girmez)
.venv/bin/python yakit_fiyat.py                  # günde bir (12 il); --il 34 ile tek il
```
- Günlük çalıştırma henüz zamanlanmadı (cron yok).

### Varsayımlar (ölçülmedi)
- Yakıt molasında depo tam doldurulur; mola sabit 10 dakika.
- Depo %20'nin altına inmeden mola; yedek istasyon için alt sınır %15 (`server/yakit.py`).
- 2 sa 15 dk'dan uzun molasız sürüşe 15 dakikalık dinlenme eklenir (elektrikli dahil). Molanın yeri adlandırılmaz.
- LPG araçta benzin deposu yarı dolu sayılır; plan yine LPG'ye göre kurulur, uyarı yazar.
- Hibrit benzin gibi hesaplanır. Soğuk hava katsayısı yalnız elektrikli araçta.
- 7 günden eski fiyat gösterilmez. Markanın ili yoksa il ortalaması; o da yoksa ₺[FİYAT].
- İstasyonun ili OSM il sınırından bulunur (bkz. "4. İstasyonun ili").

### Sınırlar
- EPDK kotası bilinmiyor. 14 Aralık 2026 23:30'da iki il servisi de (İstanbul) gövde olarak `null` döndürdü; günün kotası dolmuş ya da istek biçimi yanlış olabilir. Ertesi gün yeniden denenmeli. O zamana kadar ₺[FİYAT] görünür.
- `fuel:lpg` etiketi olmayan istasyon LPG araca önerilmez; OSM kapsamı eksikse LPG rotasında boşluk çıkabilir.
- Uygulamadaki sunucusuz örnek veri yer tutucudur.

### Kontrol (14 Aralık 2026)
- `server`: 148 test. `app-mola`: 58 test ve typecheck. Hepsi geçiyor.
- OSM dökümü: 12.181 istasyon; 1.098'inde `fuel:lpg=yes`, 4'ünde "no", 11.079'unda etiket yok. 6.791'inde marka yok. Adı olmayan istasyon "Akaryakıt istasyonu" yazar.
- Gerçek sunucuyla İstanbul → Antalya (690 km, yarım depo):
  - Benzin 50 L, 6,5: 230. km'de 1 yakıt molası (depo %20), 3 dinlenme, varışta depo %40. Web'de de denendi.
  - LPG 40 L, 8,5: 113. ve 455. km'de 2 yakıt molası, 2 dinlenme. Yalnız API ile denendi.
- Sunucusuz önizlemede Planla, Aracım, Özet, Yolda, Yakıt ve Acıktım yakıtlı akışla açıldı.
- **Denenmedi:** gerçek EPDK fiyat satırı (bugünkü istek hakkı doldu; her fiyat ₺[FİYAT]), gerçek sunucuyla Yakıt ve Acıktım ekranları, Google haritasında turuncu işaretler (deneme portu anahtarda izinli değil), gerçek telefon, gece teması.
- `localhost:8000`'de eski kodla açık bir sunucu vardı. Yeni özellik için sunucuyu yeniden başlat.
- Önizleme aynı adrese yeniden yayınlandı.

## Yakıt verisini sağlamlaştırma (15 Aralık 2026, GOREV.md)

### 1. EPDK il fiyat servisi: hâlâ veri yok
15 Aralık 00:06'da 3 istek atıldı (görevdeki sınır). İstekler `curl` ile elle gönderildi; yanıt başlıkları böyle görülebildi.

| # | Servis | Gövde | Yanıt |
|---|---|---|---|
| 1 | petrol | `{"ilPlakaKodu":34}` | 200, `application/json`, 4 bayt: `null`, 2,9 sn |
| 2 | LPG | `{"ilPlakakodu":34,"yururlulukTarihi":"19.08.2025"}` | **500**, gövde `null`, 30,2 sn |
| 3 | petrol | `{"ilPlakakodu":34}` | 400, `ilPlakaKodu alanı zorunludur.`, 0,2 sn |

- Başlıklarda kota ya da hız sınırı bilgisi yok. Yalnız `apinizer-correlation-id` ve güvenlik başlıkları var.
- 3. istek: petrol servisinde alan adı `ilPlakaKodu` (büyük K), zorunlu ve doğru yazıyoruz. Yani `null`, alan adından değil.
- **Tahmin (doğrulanmadı):** EPDK'nın arka servisi veri döndüremiyor. 2. istekteki 500 ve 30 sn bekleme zaman aşımına benziyor.
- Denenmeyenler: metin kodu (`"34"`, `"034"`), petrol isteğine tarih alanı, başka `Content-Type`.
- LPG yanıtının alan adları **hâlâ doğrulanmadı**: `ayristir` ve testleri değişmedi, gerçek örnek eklenemedi.
- Özet'te gerçek fiyat **görülmedi**; fiyatlar ₺[FİYAT].
- Sonraki adım: mesai saatinde tek `python yakit_fiyat.py --il 34`. Yine boşsa EPDK'ya yazıyla sorulmalı.

### 2. Dinlenme molası gerçek tesiste
- `osm_istasyon.py` aynı geçişte `server/data/dinlenme_yerleri.json` yazar (git'e girmez): `highway=services` ve `rest_area`; alansa merkez. 15 Aralık: 804 yer, 345'inin adı var. İlişki (relation) olarak çizilenler atlanır.
- Seçim (`yakit.tesis_sec`): hedef km'nin ±25 km'sinde, rotaya 2 km'den yakın en yakın 3 tesisin sapması ölçülür; 6 dk'yı geçen (karşı şerit) atlanır. Tesis yoksa akaryakıt istasyonu; o da yoksa adsız km noktası ve "Yakında dinlenme tesisi bulunamadı".
- **Varsayım:** 6 dk sınırı. Bu kısa sapma batarya ve depo hesabına girmez.
- Rota servisi sapmayı ölçemezse aday yine seçilir ve "sapma tahmini" yazar; o durumda karşı şeritte olabilir.
- Plan başına en çok 4 ek ComputeRoutes isteği (ayrı sınır). Elektrikli planda akaryakıt dosyası yoksa yalnız tesis aranır.

### 3. LPG kapsamı
- Plan önce `fuel:lpg=yes` istasyonlardan seçer. Menzil içinde hiç yoksa etiketsiz ama markası otogaz satan istasyon aday olur: "LPG muhtemelen var, doğrulanmadı". `fuel:lpg=no` hiç aday olmaz.
- LPG planında yedek yalnız `fuel:lpg=yes` istasyondur. LPG payıyla yetişilen yoksa ve benzin deposu girildiyse, benzinle yetişilen daha uzaktaki yazılır ("benzine geçmen gerekebilir", Mahmut'un kararı, 15 Aralık 2026). O da yoksa kart "LPG kaydı olan yedek istasyon bulamadık" der.
- **Marka listesi** (`yakit.OTOGAZ_MARKALARI`), 15 Aralık 2026'da şirket sitelerinden:

| Marka | Kaynak |
|---|---|
| Aygaz, Mogaz, Lipetgaz | kurumsal.aygaz.com.tr/otogaz |
| Opet, Sunpet (Aygaz otogaz satar) | kurumsal.aygaz.com.tr/otogaz/duyurular/aygaz-100-oktan (arama özeti; sayfa ayrıca açılmadı) |
| Petrol Ofisi (PO/gaz) | petrolofisi.com.tr |
| Türkiye Petrolleri | tppd.com.tr |
| Lukoil | lukoil.com.tr |
| İpragaz | ipragaz.com.tr |

- **Listede yok:** Shell, BP, Aytemiz, TotalEnergies, Milangaz. Şirket sayfasından doğrulayamadım (sayfa açılmadı ya da ürün listesi gelmedi). Shell'in 838 istasyonundan yalnız 57'sinde LPG etiketi var; doğrulanırsa listeye eklemek kapsamı büyütür.
- Google doğrulaması: seçilen ilk 2 etiketsiz durakta, noktanın ~150 m çevresinde "otogaz" araması. İstasyon adında otogaz/LPG/marka geçerse "LPG: Google Maps adında otogaz geçiyor". Google'ın otogaz yer türü yok, bu yüzden yalnız ad.
- "Burada LPG var / LPG yok" düğmeleri Özet, Yolda ve Yakıt ekranında. Bildirim yalnız cihazda (`mola.lpgBildirim`) ve planı değiştirmez.

### 4. İstasyonun ili
- `server/il.py`: OSM'den 81 il sınırı (`admin_level=4`, `ISO3166-2`), ~100 m sadeleştirme, nokta-poligon. `osm_istasyon.py` yoksa bir kez çıkarır (`data/il_sinirlari.json`, git'e girmez; yenilemek için sil). Yeni adım betiği yaklaşık 3,5 dk yaptı (yalnız ilk çalıştırmada).
- 12.181 istasyonun 12.159'unun ili sınırdan; 22'si sınır dışında, en yakın şarj istasyonundan. Eski yönteme göre **399 istasyonun ili değişti** (ör. 21'i Adana → Osmaniye).
- Plaka eşlemesi `il.ILLER`; 81 il testte, EPDK istasyon verisindeki il adlarının hepsi eşleşiyor. EPDK fiyat yanıtındaki `Il` yazımı görülmediği için onunla eşleşme doğrulanmadı.
- Şarj istasyonlarında EPDK adresindeki il ile sınırdan bulunan il karşılaştırıldı: 13.310 istasyonun 13.249'unda aynı. Farkların nedenine bakılmadı.

### 5. Küçükler
- **Web portu 8090.** `npm run web` artık bu portu kullanır. Google web anahtarının izinli adresi: `http://localhost:8090/*` (12 Aralık'ta eklendi). Başka portta harita şematiktir. `127.0.0.1:8090` ayrı adrestir, izinli listede olup olmadığına bakılmadı.
- **`GET /saglik`** → `surum` (sunucu açılırken `*.py` özeti), `diskSurum` (şu anki dosyalar), `commit`. Uygulama geliştirme modunda ikisi farklıysa ya da uç yoksa "Sunucuyu yeniden başlat" uyarısı gösterir. Sunucu kendiliğinden yeniden başlamaz.

### Kontrol (15 Aralık 2026)
- `server`: 157 test. `app-mola`: 60 test ve typecheck. Hepsi geçiyor.
- **Gerçek sunucu kodu, gerçek anahtar ve veriler** (ağ portu olmadan, `TestClient` ile), İstanbul Kadıköy → Antalya Kaleiçi, 690 km, yarım depo:
  - Benzin 50 L, 6,5: 230. km'de yakıt (il: Bilecik). Dinlenme: 113. km "Dinlenme tesisi" (OSM'de adı yok), 406. km "Koruluk Tesisleri", 520. km "Aypa Dinleme Tesisleri". Üçünün sapması ölçüldü (1–2 dk).
  - LPG 40 L, 8,5: 113. km Shell (Bursa), 455. km Opet (Afyonkarahisar). İkisi de OSM'de LPG kayıtlı.
  - LPG 20 L, 11 (kısa menzil): 6 yakıt molası, hepsi kayıtlı.
  - Koridorda 55 kayıtlı LPG istasyonu ve 93 aday var; en uzun kayıtlı boşluk 129 km. **Bu rotada planlar adaya hiç ihtiyaç duymadı**; aday seçimi yalnız testlerle denetlendi.
  - Google doğrulaması 2 gerçek Petrol Ofisi adayında denendi: ikisinde de arama boş döndü. Doğrulama uygulamada seyrek başarılı olabilir.
  - İl eşleşmesi: Kadıköy ve Tuzla → İstanbul, Gebze → Kocaeli, Kaleiçi → Antalya, Bolu → Bolu.
- Web (8090): Özet ve Yolda kartları, gerçek plana benzeyen **sahte yanıtla** görüldü (8000'de eski sunucu açık olduğu için). Sürüm uyarısı o eski sunucuda çıktı.
- **Görülmeyenler:** Yakıt (arama) ve Acıktım ekranlarındaki LPG etiketi, Özet'te gerçek fiyat, gerçek telefon, gündüz teması.
- Yapılacak: 8000'deki eski sunucuyu kapatıp yeniden başlat.
- Tek dosyalık önizleme yeniden yayınlanmadı.

### İnceleme düzeltmeleri (15 Aralık 2026)
- LPG planı: benzin yedeği artık her boşlukta yeniden dolu sayılmaz. LPG payını aşan km yedekten düşülür; yedek biterse plan kurulmaz. Uyarı ilk geçiş km'sini söyler.
- LPG Google doğrulaması: yalnız istasyonun 75 m içindeki sonuç sayılır (**varsayım**). İstek sayısı aynı; `places.location` alanı eklendi. Gerçek Google ile denenmedi.
- `/saglik` sürüm özeti `test_*.py` dosyalarını saymaz.


## Temizlik (18 Aralık 2026, GOREV.md)

### Eski sunucu
- 8000 portunda dinleyen süreç yoktu (`lsof` boş); durdurulacak bir şey çıkmadı. `mola-sunucu` ayarıyla başlatıldı. `/saglik`: `surum` = `diskSurum` = `fa93004cee`, `commit` = `2c4da89`.

### Önizleme
- `npm --prefix app-mola run onizleme` ile `app-mola/onizleme/index.html` yeniden üretildi (2,30 MB, başlık RoadFuel). Dosya `.gitignore` içinde, commit edilmez. Yayınlanmadı. Betiğin harita anahtarı kontrolü hata vermedi.

### Diğer: npm audit (yalnız rapor)
- `npm audit`: 6 orta (moderate) uyarı, iki zincir (görevde 3 yazıyordu). Hiçbir paket güncellenmedi, `--force` kullanılmadı.
- `minimatch` (DoS) ← `@expo/fingerprint` ← `expo`. Expo CLI / derleme aracı; uygulama paketine girmiyor. Ama dev bağımlılığı değil, `expo` doğrudan bağımlılık (`--omit=dev` de aynı sonucu verir).
- `css-what` ← `css-select` ← `react-native-svg`. Uygulama yalnız sabit `Path/Circle/Rect/Text` çizer (`Ikon.tsx`, `RotaHaritasi.tsx`), CSS ayrıştıran `SvgCss/SvgXml/SvgUri` kullanılmıyor; güvensiz girdi bu koda ulaşmıyor.
- Önerilen `--force` düzeltmesi `react-native-svg@10` ve `expo@52` sürümlerine **geri** döner; uygulanmaz. Çözüm yeni Expo / react-native-svg sürümünde gelecek.

## LPG lisans verisi (19 Aralık 2026, GOREV.md)

### 1. Keşif: 9 EPDK isteği (bugünkü sınır 10)
| # | İstek | Sonuç |
|---|---|---|
| 1 | `GET /` | 404 `ApiProxy is not found`: servis listesi yok |
| 2 | `lpgDagiticiLisansiSorgula?swagger` | 200. Tahminle bulundu; gövde alanları: `lisansNo, lisansDurumu[], vergiNo, unvan, lisansBaslangicTarihiMin/Max, lisansBitisTarihiMin/Max` |
| 3 | `lpgBayilikLisansiSorgula?swagger` | 200. Alanlar aynı + `bayiLisansNo, dagiticiLisansNo` |
| 4 | dağıtıcı, gövde `{}` | 401: `lisansDurumu` zorunlu; değerler `ONAYLANDI, SONLANDIRILDI, IPTAL_EDILDI, IADE_EDILDI, FAALIYETI_GECICI_DURDURULDU` |
| 5 | dağıtıcı, `{"lisansDurumu":["ONAYLANDI"]}` | 200, 0,4 sn, 53 KB: **70 yürürlükte dağıtıcı**, hepsinde `yurtIciOtogaz=1` |
| 6 | bayilik, Aygaz + `ONAYLANDI` | 200, 1,9 sn, 1,3 MB: **2.028 bayi** |
| 7–8 | bayilik, Petrol Ofisi ve İpragaz | 200: 2.038 ve 408 bayi |
| 9 | bayilik, Likitgaz | **429**; durdum, yeniden denemedim |

- **Dağıtıcı yanıtı:** `il, ilce (çoğu boş), adres, baslangicTarihi, bitisTarihi, lisansDurumu, lisansNo, lisansSahibiUnvani, vergiNo, faaliyetTuruBilgisi, pazarlamaFaaliyeti{yurtIciOtogaz,...}, markaTescilBelgesi[{markaAdi}]`.
- **Bayilik yanıtı:** `dagitimSirketi, il, ilce, tesisAdresi, lisansNo, lisansDurumu, lisansSahibi, vergiNo, baslangicTarihi, bitisTarihi, dagiticiIleYapilanSozlesme{Baslangic,Bitis}Tarihi, ...`. **İl, ilçe ve adres var, koordinat yok.** Adres "Mahalle Cadde No (Ada, Pafta, Parsel)" biçiminde.
- Bayilik servisi dağıtıcı başına tek yanıtta bütün bayileri veriyor (sayfalama yok).
- **Sınır:** yanıtta lisansın otogaz mı tüp mü bayiliği olduğu yazmıyor. Adres bir akaryakıt istasyonuyla eşleştiği için otogaz sayıldı (**varsayım**).
- Ham yanıtlar (unvan, vergi no içerir) işlendikten sonra diskten silindi.

### 2. `server/lpg_lisans.py`
- Dağıtıcı listesi (1 istek) + dağıtıcı başına 1 bayilik isteği. Aralarında 3 sn. Bir dağıtıcı 7 gün içinde yeniden sorulmaz; hata ya da 429'da o çalıştırma durur. `--en-cok N` o gün atılacak en çok istek sayısı.
- Çıktı `server/data/lpg_lisans.json` (git'e girmez): `no, durum, dagiticiNo, dagitici, il, ilce, adres` (parsel atılmış). **`lisansSahibi` ve `vergiNo` hiç okunmuyor**, bellekte bile eşleştirmede kullanılmadı. Yalnız yürürlükte ve bitiş tarihi geçmemiş lisanslar.
- **Şu an dosyada yalnız 3 dağıtıcı var** (Aygaz, Petrol Ofisi, İpragaz; 4.474 lisans). 67 dağıtıcı bekliyor: bugün hak bitti. Her gün `python lpg_lisans.py --en-cok 9` kalanları tamamlar (yaklaşık 8 gün); 429 gelirse ertesi güne bırak. Tam çekim yaklaşık 70 istektir.

### 3. Eşleştirme (`server/lpg_eslestir.py`)
- **Marka eşlemesi yapılmadı.** Görevdeki "Aygaz → Aygaz/Mogaz" varsayımı tutmuyor: Aygaz'ın 2.028 bayisinin istasyonlarının çoğu Opet ya da Sunpet tabelalı (örneklerde Opet çıktı); Shell istasyonu İpragaz gazı satabilir. Marka yalnız eşleşmeden sonra bilgi.
- **Kural:** aynı il + ilçe + mahalle + cadde adı (ek sözcükler ve Türkçe harf farkı atılır) ve bu anahtara uyan **tek** istasyon; iki tarafta da kapı no varsa aynı olmalı. Birden çok aday, kapı no farkı ya da eksik adres: eşleşmez.
- OSM tarafı için `osm_istasyon.py` artık `addr:district/neighbourhood/street/housenumber` alıyor (`ilce, mahalle, cadde, no`). Bunlar yalnız 1.185 istasyonda (%9,7) tam dolu.
- Eşleşen istasyona `lpgKaynak: "epdk"` ve `lpg: true` yazılır (OSM'deki `fuel:lpg=no`yu da geçer). Kalanlar: `"osm"` (`fuel:lpg=yes`), `"aday"` (marka otogaz satıyor), yoksa boş. `yakit.lpg_kaynagi()` alan yoksa aynı değeri türetir.
- **Plan:** LPG araçta kaynak sırası `epdk` > `osm` > `aday`. `aday` hâlâ yalnız kayıtlı istasyon yoksa seçilir; yedek yalnız `lpg=true` (epdk ya da osm) olur. Aynı fiyat (ya da fiyat yok) durumunda epdk kayıtlı istasyon, sapma kısa olandan önce gelir; fiyatı daha ucuz olan ve menzilde kayıtlı istasyon yine önde. Kaynağı kısa menzilde zorlamak yolu uzatırdı, yapılmadı.
- **Metin:** Özet/Yolda/Yakıt: "EPDK lisansı kayıtlı" / "OSM'de kayıtlı" / "LPG muhtemelen var, doğrulanmadı". (Acıktım'daki yakıt satırı yalnız doğrulanmamışı yazıyordu; değişmedi.)

### 4. Ölçüm (3 dağıtıcıyla, yani eksik veri)
- 4.474 lisans; 3.703'ünün adresinden mahalle + cadde okundu. **245 lisans eşleşti, 244 istasyon** (kalan ~4.230 lisans eşleşmedi). Bu 244'ün 196'sında OSM zaten `fuel:lpg=yes` diyordu, **48'i yeni** kayıt. LPG kayıtlı istasyon 1.098 → 1.146.
- Eşleşmeyen lisansların il dağılımı en çok: İstanbul 232, Ankara 213, İzmir 170, Antalya 168, Konya 152, Mersin 117, Manisa 115, Bursa 114, Balıkesir 112, Şanlıurfa 107 (81 ilin hepsinde var). Neden: OSM istasyonlarının %90'ında adres yok.
- Rota kapsamı (OSRM demo, rotaya 2 km, `lpg=true` istasyonlar):

| Rota | Önce | Sonra | Yalnız EPDK |
|---|---|---|---|
| İstanbul–Antalya (666 km) | 50 istasyon, en uzun boşluk 129 km | 56 istasyon, 129 km | 16 istasyon, 210 km |
| Ankara–Antalya (528 km) | 36 istasyon, 158 km | 37 istasyon, 158 km | 11 istasyon, 252 km |

  Kapsam neredeyse değişmedi, en uzun boşluk aynı. Sebep: eksik 67 dağıtıcı ve OSM'de adres yokluğu. Şu hâliyle EPDK verisi OSM'in yerine geçmiyor, onu pekiştiriyor (196 istasyonun etiketi doğrulandı).
- Eşleşen kayıtları gözle denetledim (8 örnek): hepsinde ilçe, mahalle, cadde ve kapı no tutuyordu. Yanlış eşleşme oranı ölçülmedi.

### 5. Sonraki adım
- **Durum (19 Aralık, ikinci oturum): bekleyen dağıtıcı sayısı 67.** O gün 9 istek atılmıştı ve Likitgaz'da 429 gelmişti; kural gereği yeni istek atılmadı, veri ve ölçümler yukarıdakiyle aynı. **20 Aralık'ta devam:** `cd server && .venv/bin/python lpg_lisans.py --en-cok 10` (liste 7 günden eskiyse 1 istek listeye gider). Her gün en çok 10 istekle yaklaşık 7 gün sürer; 429 gelirse dur. Her çekimden sonra `python osm_istasyon.py`, sonra rota kapsamını yeniden ölç.
- Kalan 67 dağıtıcıyı çek, sonra `python osm_istasyon.py` (30 sn; yeniden eşleştirir) ve kapsamı yeniden ölç.
- Asıl darboğaz OSM adresi. Lisans adresinden koordinat bulmak (geocoding) Google'ın Places/Geocoding verisini kalıcı saklamak olur: koşullara aykırı, yapılmadı. EPDK'ya CİMER'den yapılan başvuru (18 Aralık) koordinatlı liste getirirse eşleştirme gerekmez.

### Kontrol
- `server`: 169 test, `app-mola`: 60 test ve typecheck geçiyor.
- Ekranda denenmedi: yeni "EPDK lisansı kayıtlı" metni yalnız testle denetlendi. Sunucuyu yeniden başlatmak gerekir (`/saglik` sürüm uyarısı verir).

## Yolculuklarım (19 Aralık 2026, GOREV.md)

Yalnızca cihazda. Sunucuya hiçbir şey gitmez.

### Yapılanlar
- **Kayıt:** Özet'te "Yola çık" yolculuğu başlatır. Biter: Yolda'da canlı konum hedefe 1 km kala kendiliğinden ya da "Yolculuğu bitir" ile (kayıt sayfasına geçer). Biten kayıt `mola.yolculuklar` anahtarında (önek aynı); en yeni üstte, en çok 500 kayıt.
- **Saklananlar:** tarih (başlangıç/bitiş anı, saatler İstanbul saatiyle yazılır), nereden/nereye (kullanıcının yazdığı ad), yakıt tipi, araç adı (yalnız elektrikte), planlanan km, mola sayısı, süre, yapılan molaların türü ve sırası. **Konum izi, istasyon/yer adı ve place_id saklanmaz.**
- **Ekran `app/yolculuklar.tsx`:** üstte yolculuk sayısı / toplam km / toplam mola; altta liste (tarih, "Çankaya → Kaleiçi", km · süre · mola, yakıt rozeti); kayda dokununca çıkış/varış saati, araç ve duraklar (sıra + tür). Tek kaydı ve tümünü silme satır içinde onay sorar (web'de `Alert` çalışmaz). Boş durum: "Henüz yolculuk yok. İlk planını yap." + Planla bağlantısı. Renkler `useTema()`'den.
- Menü: `WebKabuk` üst menüsüne "Yolculuklarım". Mantık `src/lib/yolculuk.ts` (testleri `yolculuk.test.ts`), durum `src/state/plan.tsx`.
- `tsconfig.json`'a `allowImportingTsExtensions` eklendi: Node testleri `.ts` uzantılı içe aktarma ister, lib dosyaları birbirini bu yolla çağırabilsin diye.

### Varsayımlar ve sınırlar
- **Süre** gerçek geçen süredir (başlangıçtan bitişe), plan süresi değil.
- **Mola sayısı:** canlı konum varsa geçilen planlı duraklar; hedefe varınca hepsi. Konum yoksa (düğmeyle bitirme, konum izni yok) **plandaki bütün duraklar yapıldı sayılır** (varsayım). "Bu sefer geç" denen görülecek yer sayılmaz. Acıktım ile seçilen ara mola sayılmaz.
- Yolculuk yalnızca bellekte başlar: uygulama ya da sayfa yolculuk sürerken kapanırsa o yolculuk kaydedilmez.
- Yolda yeniden planlanırsa yolculuk sürer ama mola sayısı yalnız son plana göre hesaplanır; km ilk plandan kalır. Araç ya da yakıt değişirse başlamış yolculuk atılır.
- Yolculukta kullanılan km planlanan km'dir; GPS ile ölçülen değil.

### Kontrol
- `app-mola`: 68 test (8'i yeni: başlat/bitir, toplamlar, silme, bozuk veri) ve typecheck geçiyor. `server`: 169 test geçiyor.
- Web'de (sunucusuz, kayıtlı planla; Google haritası bu portta şematik): Planla menüsü → Özet → Yola çık → Yolda "Yolculuğu bitir" → Yolculuklarım: toplamlar (1 / 500 km / 3), kayıt, detay (çıkış, varış, 1. Şarj 2. Dinlenme 3. Şarj), "Vazgeç", silme onayı ve boş durum görüldü; `localStorage` anahtarında konum yok. Gündüz temasında bakıldı.
- **Görülmedi:** gece teması, telefon genişliği, hedefe 1 km kala kendiliğinden bitiş (canlı konum gerekir; yalnızca `variyor()` testiyle denetlendi), gerçek telefon.
