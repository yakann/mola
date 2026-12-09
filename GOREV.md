# Claude Code için görev: tasarım güncellemesini koda aktar (9 Aralık 2026)

Önce CLAUDE.md'yi, NOTLAR.md'yi ve güncel tasarımı oku: https://claude.ai/artifact/J97TeJcghNA1rZwoBoym8K
Tasarımda 7 ekran var: Planla (web), Özet (web), Yolda, Acıktım, Tuvalet, Araç seçimi, Durum ekranları.
Önceki görevlerin (EPDK, Expo kurulumu, Acıktım, Tuvalet, sunucu, araç seçimi) hepsi yapıldı; bu görev tasarımdaki yenilikleri ekliyor.

Sırayla:

1. **Saat bilgisi (sunucu + Özet).** Bu, en önemli eksik.
   - `server/main.py`: `/plan` yanıtına çıkış saati, tahmini varış saati ve her durak için tahmini varış saati ekle. Sürüş süresini OSRM yanıtındaki `duration` alanından al; mola sürelerini (şarj, gezi) ekle. `toplamDk` doldurulsun. Saatler "tahmini"dir; arayüzde öyle yazılsın.
   - Özet ekranı: üstte "Çıkış / Tahmini varış / Yol" üçlüsü; mola listesi solda saat sütunu olan bir zaman çizelgesi (çıkış satırı, molalar, varış satırı). Altta: "Saatler trafik ve şarj hızına göre değişebilir; yolda güncellenir."
2. **Yedek istasyon.**
   - `Plan` biçimine (`app-mola/src/data/tipler.ts` ve sunucu) her şarj durağı için isteğe bağlı `yedek` alanı ekle: ad, yoldaki km farkı ("9 km sonra" / "14 km önce"), DC kW.
   - Sunucu: aynı koridorda, seçilen istasyondan önceki ya da sonraki en yakın uygun istasyonu seç; batarya buna da yetmiyorsa yedek gösterme.
   - Özet'te tabelanın altında, Yolda'da sonraki mola tabelasının içinde tek satır: "Yedek: [ad], 9 km sonra · 120 kW".
3. **Planla: rota önizleme kartı.** Haritanın sol altında kart: km, molasız sürüş süresi, "Bu araçla tahminen N şarj molası gerekiyor". Gerekirse sunucuya hafif bir `/rota-onizleme` ucu ekle (OSRM süresi + kaba şarj sayısı).
4. **Yolda.** Sonraki mola tabelasına "· varış 10:40" gibi saat; yedek satırı; batarya metni "molada tahmini %41". Yol çalışması uyarısı ve Tuvalet düğmesi zaten var, tasarımla görsel olarak eşleştir.
5. **Acıktım.** Başlık "Acıktım", sağda "önümüzdeki 40 dk". Her öneride puan ve kapanış saati satırı ("★ [PUAN] · 23:00'e kadar açık"; örnek veride yer tutucu). "2. molayı atlarsın" → "2. molayı atlayabilirsin"; öneri metni "gerek kalmayabilir".
6. **Tuvalet.** Her yerde temizlik rozeti ("Temiz · 2 sa önce bildirildi" / "Henüz bildirim yok"). Şarj olan yerde altta yeşil şerit ("Şarj da var · 10 dk eklenebilir"). En altta "Son durduğun yer nasıldı?" + Temiz / İdare eder / Kullanılmaz; şimdilik bildirimi cihazda sakla, sunucuya gönderme.
7. **Araç seçimi.** Tasarıma yaklaştır: arama kutusu, markaya göre gruplar, seçili sürüm vurgulu, "Listede yok mu? Elle gir" açılır bölümü, altta "Bu aracı kullan".
8. **Durum ekranları.** Uygulamada bu dört durumu tasarımdaki gibi göster: plan hesaplanıyor; bu şarjla ilk molaya yetmiyor (Şarjı güncelle / Yakın istasyonlar); şarj molası gerekmiyor; sunucuya ulaşılamadı (Tekrar dene / Kayıtlı plan).
9. **Kontrol.** Testler, typecheck, web'de 1280 ve 390 genişlikte tüm akış. Konsol hatası kalmasın.
10. **Kayıt ve yayın.** Her adımda commit; NOTLAR.md'ye ne yapıldığını ve "Karar bekleyenler"i yaz; önizlemeyi yeniden üret ve yayınla; en sonda `git push`.

## Kurallar
- Ücretli bir servise üye olma, ödeme bilgisi girme, yeni hesap açma.
- API anahtarı yoksa örnek veriyle devam et; anahtarı koda yazma, yalnızca `.env`.
- Operatör sitelerinden veri kazıma. EPDK'yı tekrar çağırma; `server/data/` önbelleğini kullan (laptopta yoksa yalnızca BİR kez çek).
- Yer tutucuları ([TESİS ADI], ₺[FİYAT], [PUAN]) gerçek veri gibi doldurma; puan ve açılış saati için veri uydurma.
- Batarya ve saat konusunda tutucu dil: "tahmini", "atlayabilirsin"; "kesin varırsın" yok.
- Benim kararımı gerektiren şeyleri NOTLAR.md'de "Karar bekleyenler" başlığına yaz, sonra başka işe geç.
