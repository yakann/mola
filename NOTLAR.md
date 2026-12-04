# Notlar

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
- Henüz yapılmamış düğmeler (Kahve, Şarj, Sesli sor, araç "Değiştir") dokununca "henüz hazır değil" diyor.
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

## Karar bekleyenler
1. **Kalıcı barındırma:** Vercel mi Expo (EAS) mi? Seçip terminalde kendin giriş yaparsan (`npx vercel login` ya da `npx eas-cli login`) normal web adresine yayınlanabilir.
2. **Google Maps anahtarı:** Harita şu an şematik. Anahtar oluşturup `app-mola/.env` içine yazman gerekiyor.
3. **Fiyatlar:** EPDK'da yok. Elle girilecek tablo için hangi ağlarla başlayalım?
4. **GOREV.md'de olup bu istekte sayılmayanlar yapılmadı:** `server/` için FastAPI (`/plan`, `/stations/corridor`) ve Yolda ekranında yol çalışması uyarısı.
5. **CLAUDE.md güncel değil:** uygulama artık `app-mola/` altında, komut `python`, "ilk iş" (EPDK alanları) bitti. Dosyaya dokunmadım.

## Diğer
- `npm audit` şablon bağımlılıklarında 3 "moderate" uyarı veriyor; `--force` ile düzeltme sürümleri bozabileceği için çalıştırılmadı.
- `.claude/launch.json`: `mola-web` (geliştirme) ve `mola-onizleme` (tek dosyayı yerelde sunar).
