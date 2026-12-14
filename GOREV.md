# Görev: yakıt verisini sağlamlaştır (fiyat, dinlenme tesisi, LPG, il)

Önce CLAUDE.md ve NOTLAR.md'yi oku ("Yakıt tipi desteği" bölümü). Kurallar aynı: temkinli dil, uydurma değer yok, kazıma yok, EPDK'ya günde en az istek, Google kotalarına dokunma.

## 1. EPDK il fiyat servisi
14 Aralık gecesi `petrolPiyasasiIllereGoreAkaryakitFiyatlari` ve `lpgPiyasasiIllereGoreFiyatlari` İstanbul için gövde `null` döndü.
- Önce **tek** istekle dene: `python yakit_fiyat.py --il 34`. Yanıtı (başlıklar dahil) NOTLAR'a özetle.
- Yine boşsa istek biçimini swagger'a göre tek tek kontrol et: alan adı büyük/küçük harf (`ilPlakaKodu` / `ilPlakakodu`), sayı mı metin mi ("34" / 34 / "034"), tarih alanı gerekiyor mu ve biçimi ("gg.aa.yyyy"), `Content-Type`. Her deneme ayrı gün hakkı yiyebilir: en çok 3 deneme, sonra dur ve NOTLAR'a yaz.
- LPG yanıtının gerçek alan adlarını ham yanıttan (`yakit_fiyat.json.lpg.ham`) okuyup `ayristir`'ı sabitle, testine gerçek örneği koy.
- Fiyat satırı geldiğinde gerçek sunucuyla İstanbul → Antalya benzinli planında Özet'te fiyatın göründüğünü doğrula.

## 2. Dinlenme molası gerçek tesiste
Şu an "Dinlenme tesisi molası" yalnızca bir km noktası.
- OSM dökümünden dinlenme yerlerini çıkar: `highway=services` ve `highway=rest_area` (nokta ya da alan; alansa merkez). `server/osm_istasyon.py` aynı geçişte `data/dinlenme_yerleri.json` da yazsın (adı, konum, tür, varsa `toilets`, `amenity` bilgileri).
- `yakit.dinlenme_ekle`: hedef km'nin ±25 km'sinde rota üstündeki (gerçek sapma, karşı şerit atlanır) en yakın tesisi seç; yoksa akaryakıt istasyonu; o da yoksa bugünkü gibi adsız km noktası ve "Yakında dinlenme tesisi bulunamadı" notu.
- Özet ve Yolda'da dinlenme molası gerçek adı ve rozetiyle (mavi tesis rozeti) görünsün.

## 3. LPG kapsamı
OSM'de 12.181 istasyonun yalnız 1.098'inde `fuel:lpg=yes` var.
- LPG araç planında önce `fuel:lpg=yes` istasyonlar. Menzil içinde hiç yoksa: etiketsiz ama otogaz satan büyük dağıtıcıların istasyonları (marka listesini NOTLAR'a yaz; uydurma değil, dağıtıcıların otogaz markalarından) "LPG muhtemelen var, doğrulanmadı" etiketiyle aday olsun.
- Böyle seçilen durak için plan başına **en çok 2** Google isteğiyle doğrula (yer adı/türü otogaz geçiyor mu); doğrulanamazsa etiket kalsın ve bir yedek mutlaka `fuel:lpg=yes` olsun. İstek sayısını NOTLAR "F. Google istek sayısı" tablosuna ekle.
- Kullanıcı Tuvalet'teki gibi tek dokunuşla "Burada LPG var / yok" bildirebilsin (yalnızca cihazda saklansın; sunucuya gönderme kararı bekliyor).

## 4. İstasyonun ili
Şu an en yakın şarj istasyonunun ilinden alınıyor.
- OSM'den il sınırlarını (`boundary=administrative`, `admin_level=4`) bir kez çıkar, sadeleştir, `data/il_sinirlari.json` (git'e girmez). Nokta-poligon ile il bul; sınır dışı/bulunamazsa bugünkü yöntem yedek.
- `ilPlakaKodu` eşlemesini il adlarıyla test et (81 il).

## 5. Küçükler
- Google web anahtarında hangi yerel port gerekiyorsa NOTLAR'a yaz (Mahmut ya da Claude anahtara ekler); denemede kullandığın portu sabitle.
- `localhost:8000`'deki eski sunucu sorunu: `npm run web` ile birlikte sunucunun da yeniden başladığını ya da sürümünün yanıtta göründüğünü sağla (`/saglik` ucu sürüm/commit döndürsün, uygulama farklıysa geliştirme modunda uyarsın).

## Bitirince
- Testler ve typecheck. Gerçek sunucuyla benzinli ve LPG'li İstanbul → Antalya; dinlenme tesislerinin adları, LPG adayları, il eşleşmesi.
- NOTLAR.md güncelle, her başlık ayrı commit, push.
