# Araç seçimi: kısa tasarım (2026-12-04, kullanıcı onayladı)

**Niyet:** Plan şu an herkese aynı örnek araçla çıkıyor (77 kWh, ~20 kWh/100 km, 150 kW). Sürücü kendi aracını seçsin; duraklar ve batarya tahmini ona göre hesaplansın.

**Hedefler:** Türkiye'de çok satılan modellerden seçim; listede yoksa elle giriş; seçim cihazda saklanır; `/plan` aracı alır.
**Hedef olmayanlar:** şarj eğrisi, hava/eğim etkisi, araçtan canlı batarya, başlangıç yüzdesini değiştirme (%85 örnek kalır).
**Başarısızlık sayılır:** doğrulanmamış değeri doğrulanmış gibi göstermek; iyimser tahmin.

## Yaklaşımlar
1. **Küçük doğrulanmış tablo + elle giriş (seçildi).** Az model, ama her satırın kaynağı ve doğrulama tarihi var.
2. OpenEV Data'nın tamamını almak: çok model, Togg yok, yüzlerce doğrulanmamış satır.
3. Ücretli API (API Ninjas, EV Database): ücretli üyelik kuralına takılıyor.

## Kararlar
- Araç alanları: ad, kullanılabilir batarya (kWh), en yüksek DC güç (kW), otoyol tüketimi (kWh/100 km), kaynak adresi, doğrulama tarihi.
- Değerler üretici sayfası/kataloğundan. Kaynağı bulunamayan model tabloya girmez. Yalnızca brüt kapasite yayımlanmışsa satırda belirtilir ve tutucu pay düşülür. Operatör siteleri kazınmaz.
- Otoyol tüketimi = WLTP birleşik tüketim × 1,25 (tutucu pay; ölçüm değil, tahmin diye gösterilir).
- Tablo uygulamada durur (`app-mola/src/data/araclar.ts`); sunucu yalnızca sayıları alır: `arac: {bataryaKwh, tuketimKwh100, maksDcKw}` (isteğe bağlı; yoksa örnek araç). Sunucu aralık denetler.
- Varsayılan: seçim yapılmadıysa "Örnek araç" ve ekranda öyle yazar.
- Ekran: Planla'daki "Değiştir" → `/arac` (liste + "Listede yok, elle gireceğim"). Saklama: `@react-native-async-storage/async-storage`.
- Sunucusuz (örnek veri) modda plan sabit kalır; Özet bunu zaten "Örnek plan" diye söyler.

## Doğrulama sırasında eklenen kurallar (yapanın kararı)
- Okunan üretici sayfaları kapasitenin net mi brüt mü olduğunu yazmıyor: hepsi brüt sayılır (kullanılabilir = × 0,92).
- Resmi WLTP tüketimi yoksa: tüketim = kapasite ÷ WLTP menzil × 100 × 1,15 (şarj kaybı payı), sonra × 1,25. Satırda "menzilden hesaplandı" yazar.
- Tesla için okunabilen resmi sayfada gereken değerler bulunamadı; tabloya girmedi. Togg değerleri resmi katalog PDF'lerinden alındı; DC gücü %20–80 şarj süresinden geri hesaplandı.

## Yapana bırakılan
Dosya bölümlenmesi, doğrulama sınırları, ekran yerleşimi (mevcut bileşenlerle).
