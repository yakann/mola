# Görev: Yolda canlı konum + açıkta kalan Google uçları (yapılacaklar listesi 6, karar 9)

Önce CLAUDE.md ve NOTLAR.md'yi oku. Tasarım: https://claude.ai/artifact/J97TeJcghNA1rZwoBoym8K (Telefon · yolda).

## Kurallar
- Menzilde temkinli: varışta %10–15 pay, "kesin varırsın" yok, batarya hep "tahmini".
- **Konum telefonda kalır.** Sunucuya yalnızca kullanıcı bir şey istediğinde (Acıktım, Tuvalet, Şarj, yeniden planla) ve yalnızca rota üzerindeki km (`konumKm`) ya da o anki nokta gider. Konum günlüğe ve diske yazılmaz.
- Uydurma değer yok.

## A. Karar 9: Google'a giden bütün uçlar IP sınırında
- `/yakindaki-sarj` ve `/istasyona-rota` da `sinir.py` `GOOGLE_GUN` kovasına girsin (IP başına günde 100, ortak).
- `/plan` ve `/rota-onizleme` için dakika sınırına ek olarak IP başına günde 60.
- Sınırlar tablosunu (NOTLAR.md) güncelle, testlerini yaz. Karar 9'u kapat.

## B. Yolda canlı konum
1. **Konum izni ve takip** (`expo-location`, Şarj ekranında zaten var): Yolda ekranı açılınca izin iste. İzin varsa ön planda `watchPositionAsync` (yaklaşık 10 sn ya da 100 m'de bir, `Balanced`). Ekrandan çıkınca durdur. Arka plan takibi yok.
   - İzin yoksa ya da konum gelmiyorsa bugünkü davranış sürer (plan değerleri) ve küçük bir satır: "Konum kapalı: değerler plana göre."
2. **Rota üzerindeki yer:** Planın rota çizgisi oturum boyunca bellekte duruyor (cihaza kaydedilmiyor; böyle kalsın). Konumu çizgiye izdüşür, `konumKm` hesapla. Saf fonksiyon olarak `src/lib/konum.ts` içine yaz, birim testleri olsun (düz çizgi, kıvrım, rotanın başı/sonu, sıçrayan GPS).
   - Geri gitmeyi engelle: `konumKm` ancak 300 m'den fazla geriye düşerse geriye alınsın (GPS titremesi).
3. **Sonraki mola tabelası:** kalan km = durak km − `konumKm`; kalan dakika = kalan km için plandaki ortalama hız (rota süresi / rota km, trafik payı dahil); varış saati = şimdi + kalan dk. Geçilen durak (konumKm > durak km + 1) otomatik "geçildi" sayılsın, sıradaki gösterilsin.
4. **Batarya tahmini:** çıkış yüzdesi (ya da kullanıcının elle girdiği son yüzde ve o anki konumKm) − aradaki km × plan tüketimi (soğuk/ılık dahil) / batarya. "Molada tahmini %X" de buna göre. Elle giriş her zaman önceliklidir ve yeni başlangıç noktası olur.
   - Tahmin, molaya varışta %15'in altına inerse tabela altında sarı uyarı: "Tahmine göre molaya %[X] ile varırsın. Yedek: [YEDEK ADI], [KM] km." Yedek yoksa en yakın DC istasyonu için Şarj ekranına bağlantı.
5. **Rotadan çıkış:** konum çizgiye 500 m'den uzak ve bu 60 sn sürüyorsa: "Rotadan çıktın" kartı + "Yeniden planla" düğmesi (o anki konumdan, aynı tercihlerle `/plan`; çıkış yüzdesi = güncel tahmin). Otomatik yeniden planlama yok (kota).
6. **Yol üstü istekleri:** Acıktım, Tuvalet ve yol uyarısı isteği artık `konumKm` olarak canlı değeri göndersin (sunucu zaten destekliyor). Yol uyarısı ve öneri listelerindeki dakikalar böylece "önümüzdeki" olur.
7. **Ön ısıtma hatırlatması:** Planlı şarj molasına tahmini 20 dk kala Yolda ekranında tek satırlık uyarı (bugün plan saatine göre; artık canlı kalan dakikaya göre).

## C. Deneme
- Web'de konum taklidiyle (tarayıcı geliştirici araçları > Sensors ya da testte taklit servis) İstanbul → Antalya planında: ilerleme, durak geçme, düşük batarya uyarısı, rotadan çıkış.
- Gerçek telefonda denenmediyse NOTLAR'a açıkça yaz.

## Bitirince
- `npm --prefix app-mola test`, `npm --prefix app-mola run typecheck`, `cd server && python -m unittest`.
- Önizlemeyi yeniden üret ve yayınla, NOTLAR.md güncelle, commit at, push et.
