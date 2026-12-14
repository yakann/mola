# Görev: gündüz ve gece teması, yeni Planla alanları, Yolda düzeni

Önce CLAUDE.md ve NOTLAR.md'yi oku. Tasarım: https://claude.ai/artifact/J97TeJcghNA1rZwoBoym8K
- Üst sıra: gece teması (7 ekran). Alt sıra: "Gündüz · planla", "Gündüz · yolda" ve "Tasarım dili · gündüz ve gece".
- Tasarım dili kartındaki renkler ve kurallar esastır. Davranış değişmiyor; yalnızca görünüm ve aşağıdaki alanlar.

## 1. İki tema
- `theme.ts`: aynı anahtarlarla iki renk takımı (`gunduz`, `gece`) ve bir `useTema()` kancası. Bileşenler renkleri yalnızca buradan alsın.
  - Gündüz: zemin `#F5F1E8`, kart `#FFFDF8`, seçili `#EFEADF`, çizgi `#DCD8CF`, koyu çizgi `#CFCAC0`, yazı `#101B2D`, soluk `#5B6678`, ikinci yazı `#3E4A5C`, vurgu `#F5C84C` (üstünde yazı `#101B2D`), başlık vurgusu `#C8472B`, güvenli `#1F5C49` (zemin `#E3F2EC`), harita zemini `#E8E3D6`, su `#BFDCDF`, yol `#101B2D` + sarı kesik çizgi.
  - Gece: bugünkü gece yolu değerleri (`#1B1F22`, `#23282C`, ...), vurgu `#F2C230`, uyarı kenarı `#F46E52`.
  - Mola rozetleri iki temada aynı: şarj `#00704A`, yemek/tesis/tuvalet `#1F5AA6`, görülecek yer `#6B3E26`, akaryakıt `#B4561C` (şimdilik kullanılmıyor).
  - Linkler gündüzde sarı değil: lacivert yazı, sarı alt çizgi (kontrast).
  - `kontrast.test.ts` iki takımı da denetlesin.
- **Seçim:** Otomatik (varsayılan) / Gündüz / Gece. Otomatik: güneş doğuşu ve batışına göre; konum izni varsa bulunulan yer, yoksa Ankara. Hesap cihazda (küçük bir güneş hesabı fonksiyonu ya da hafif bir paket; ağ isteği yok). Seçim cihazda saklansın. Ayar yeri: Aracım ekranının altında "Görünüm".
- Tema geçişi Yolda ekranında aniden yanıp sönmesin: en çok dakikada bir kontrol.
- Google haritası: `colorScheme` (LIGHT/DARK) ile temaya göre; mevcut Map ID ile çalışmıyorsa NOTLAR'a yaz, ikinci bir Map ID gerekiyorsa Mahmut'a sor. Şematik harita da iki temada.
- `app.json` `userInterfaceStyle`: `automatic`.

## 2. Yazı tipi
- Overpass yerine **Manrope** (400–800) bütün arayüzde. Büyük başlıklarda tek kelime vurgusu için **Source Serif 4** eğik 600 (yalnızca Planla başlığı: "Nereye *gidiyoruz?*"). `@expo-google-fonts/manrope` ve `@expo-google-fonts/source-serif-4` (`npx expo install`).

## 3. Planla
- **"Ne zaman?" ve "Çıkışta"** yan yana iki alan (dar ekranda alt alta). Ne zaman: takvim simgesi + "Yarın, 08:00" + ok; dokununca altında panel: Şimdi / Bugün / Yarın / Başka gün + saat (+ Başka günde tarih). Çıkışta: batarya simgesi + "%85 batarya" + ok; dokununca yüzde seçimi (bugünkü giriş). Eski alt alta seçim düzeni kalkar.
- **Araç kartı:** solda araç simgesi kutusu, model adı, altında "Elektrik · [kWh] batarya", sağda "Değiştir" ve ok; kartın tamamı Araç ekranını açar. Araç satırındaki yüzde yazısı kalkar.
- Rota önizleme kartında "Temkinli plan" rozeti (kalkan simgesi, güvenli rengi).
- Yakıt tipi geçişi (Elektrik / Benzin, dizel, LPG) tasarımda var ama **bu görevde ekleme**: yakıt tipi desteği ayrı görev olacak.

## 4. Yolda (iki temada aynı düzen: "Gündüz · yolda" ekranı)
- Üstte harita şeridi (~210 px; rota, bulunduğun nokta, sonraki durak), altında haritaya hafifçe binen "Sonraki mola" kartı: rozet + "Sonraki mola · tahmini" + tesis adı; büyük km, dakika, varış saati; **tek batarya çubuğu** (dolu kısım şimdiki yüzde, ince dikey çizgi molada tahmini yüzde) ve altında "Şimdi %X / Molada %Y"; ayırıcı çizgi altında "Güvenli payla varman bekleniyor" (ya da düşük batarya uyarısı) ve yedek satırı.
- Yol uyarısı kartın altında tek satır (uyarı simgesi + metin).
- Altta: Acıktım (mavi, büyük), Kahve / Tuvalet / Şarj (kart), Sesli sor (sarı).
- Görülecek yer kartı ("Uğrayalım / Bu sefer geç") yaklaşınca kartla düğmeler arasında görünür.
- Gece temasında aynı düzen gece renkleriyle; bugünkü büyük yeşil tabela bu kartla değişir.

## Bitirince
- Testler ve typecheck; web'de 390 ve 1280 genişlikte iki temada her ekrana bak.
- Önizlemeyi yeniden yayınla, NOTLAR.md güncelle, commit at, push et.
