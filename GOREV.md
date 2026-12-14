# Görev: yakıt tipi desteği (benzin, dizel, LPG, hibrit)

Önce CLAUDE.md ve NOTLAR.md'yi oku. Tasarım: https://claude.ai/artifact/J97TeJcghNA1rZwoBoym8K ("Gündüz · planla" ekranındaki Elektrik / Benzin, dizel, LPG geçişi; Tasarım dilindeki turuncu akaryakıt rozeti `#B4561C`).

Mola artık yalnızca elektrikli araç için değil. Elektrik akışı **aynen** kalır; diğer yakıtlarda molalar yakıt, yemek ve dinlenme etrafında kurulur.

## Kurallar (değişmedi)
Temkinli ("tahmini", "kesin varırsın" yok, her yakıt molasının yedeği), uydurma değer yok (fiyat bilinmiyorsa ₺[FİYAT]), anahtarlar .env'de, kazıma yok, Google kotalarına dokunma. EPDK'ya günde en çok birer istek; sonuçlar önbellekte.

## 1. Araç ve yakıt tipi
- Araç profiline `yakitTipi`: `elektrik | benzin | dizel | lpg | hibrit`. Varsayılan bugünkü gibi elektrik.
- Elektrik dışı araç: depo (litre) ve ortalama tüketim (L/100 km) **kullanıcıdan**. Bilinmiyorsa tahmin uydurma: alanı zorunlu yap, altında "Aracının kitapçığında ya da yol bilgisayarında yazar" notu. LPG'de LPG deposu ayrıca (çoğu araç LPG + benzin; ikinci depo isteğe bağlı).
- Araç ekranı: önce yakıt tipi (5 büyük seçenek), sonra elektrikte bugünkü liste, diğerlerinde elle giriş.
- Planla: araç kartında "Benzin · [L] depo"; "Çıkışta" alanı elektrikte "%85 batarya", diğerlerinde depo doluluğu (Dolu, 3/4, 1/2, 1/4 ya da %).

## 2. Yakıt verisi
### Fiyat (EPDK, resmi)
- EPDK web servislerini incele (liste: https://www.epdk.gov.tr/Detay/Icerik/3-0-226/web-servisler): `https://apigateway.epdk.gov.tr/petrolBayiSatisFiyatBulten` (petrol bayi satış fiyat bülteni), `https://apigateway.epdk.gov.tr/lpgBayiSatisFiyatBultenGunluk` (LPG günlük), ayrıca `lisansws.epdk.gov.tr/services/bildirimPetrol8FirmaBulten`. Swagger adreslerini (`?swagger`) oku, gerçek alanları NOTLAR'a yaz (sarjIstasyonlari'da olduğu gibi gövdesiz isteğe 400 dönebilir; dikkat).
- Sunucu günde bir çeker (`server/yakit_fiyat.py` → `server/data/`, git'e girmez). Hedef: il + dağıtıcı (marka) + ürün (benzin 95, motorin, otogaz) için fiyat ve tarih.
- Gösterim: "₺[X]/L · [il] [marka] ortalaması, istasyonda farklı olabilir". Bülten bir il/marka için yoksa il ortalaması; o da yoksa ₺[FİYAT].

### İstasyon konumları
- Önce `https://apigateway.epdk.gov.tr/petrolBayilikLisansiSorgula` ve LPG bayilik sorgusunu incele: koordinat ya da yeterli adres var mı? Koordinat varsa resmi kaynak olarak bunu kullan (şarjdaki gibi günde bir çekim).
- Koordinat yoksa: OpenStreetMap (Geofabrik Türkiye dökümü; `amenity=fuel`, `brand`, `fuel:lpg`), git'e girmeyen önbellek. Lisansı (ODbL) ve atıf satırını NOTLAR'a yaz, arayüzde "© OpenStreetMap katkıcıları".
- Google yalnızca kullanıcı bir istasyonu açınca (`/yer`), mevcut kota içinde.

## 3. Plan (elektrik dışı)
- Menzil = depo × doluluk / tüketim. Güvenlik payı: depo **%20**'nin altına inmeden yakıt molası (EV'deki %10–15 kuralının karşılığı).
- Yakıt molası seçimi: rota üstünde (gerçek sapma `sapma.py` ile, karşı şerit atlanır), menzil içinde, "En ucuz yakıt" açıksa bülten fiyatı en düşük olan, değilse yolun doğal yerindeki. LPG araçta otogaz olan istasyon; LPG bitse bile benzinle devam edilebildiğini hesaba kat ama planı LPG'ye göre kur.
- Her yakıt molasının yedeği (önce ya da sonra, menzil içinde).
- Molada dolum: depoyu doldur (varsayım; NOTLAR'a yaz). Süre: 10 dk sabit (varsayım).
- **Yorgunluk molası (bütün araçlar):** 2 saat 15 dk'dan uzun molasız sürüş kalırsa o aralıkta bir dinlenme tesisi molası öner ("15 dk dinlen"); elektrikte zaten şarj molası varsa ekleme.
- Hibrit: benzinli gibi, kullanıcının girdiği tüketimle.
- Hava (soğuk) payı yalnızca elektrikte.

## 4. Ekranlar
- Özet: yakıt molası kartı turuncu rozetle; "~[L] L · ₺[TUTAR] (il ortalaması)"; toplam tahmini yakıt tutarı.
- Yolda: "Sonraki yakıt molası"; batarya çubuğu yerine **depo çubuğu** (şimdi / molada); "Şarj" düğmesi "Yakıt" olur; Yakıt bul ekranı (Şarj ekranının karşılığı: yakındaki istasyonlar, marka, bülten fiyatı, oraya kaçla varılır).
- Acıktım'daki "Şarj da olsun mu?" elektrik dışında "Yakıt da alalım mı?" olur (yanında istasyon olan yerler).

## 5. Deneme ve bitiş
- Testler: menzil ve %20 payı, LPG istasyonu seçimi, yedek, yorgunluk molası, fiyat bülteni ayrıştırma (taklit veriyle), il/marka eşleştirme.
- Web'de İstanbul → Antalya: benzinli (50 L, 6,5 L/100 km, çıkış 1/2) ve LPG'li bir araçla.
- NOTLAR.md (veri kaynakları, alanlar, varsayımlar), önizlemeyi yayınla, commit, push.
