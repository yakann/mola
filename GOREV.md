# Görev: yarım işi bitir + fiyat ve görülecek yerler (yapılacaklar 8, 9)

Önce CLAUDE.md ve NOTLAR.md'yi oku. Tasarım: https://claude.ai/artifact/J97TeJcghNA1rZwoBoym8K

## Kurallar (değişmedi)
Menzilde temkinli (varışta %10–15 pay, "tahmini"), uydurma değer yok (yer tutucu köşeli parantez), anahtarlar yalnızca .env'de, kazıma yok, Google kotalarına dokunma (NOTLAR "Sınırlar").

## 0. Yarım kalan telefon işi
Çalışma dizininde commit'lenmemiş değişiklikler var (telefonda sunucu adresi, "Molada kaça kadar şarj edeceksin?" %70/80/90/100, `hesap.mola_dk`, %80 üstü yavaşlama).
- Gözden geçir, eksik testleri tamamla, testleri ve typecheck'i çalıştır.
- Sunucu varsayılanı (70) ile uygulama varsayılanı (80) farklı: ikisini 80'de birleştir (istek gelmezse 80).
- `YAVAS_GUC_ORANI` yer tutucu: NOTLAR'da "ölçülmedi" kalsın; Özet'te %80 üstü hedefte şarj süresinin yanında "~" ile tahmini olduğu belli olsun.
- Ayrı commit, push.

## 1. Fiyatlar (madde 8)
Fiyatları Mahmut girecek (`server/data/fiyatlar.json`). Kod tarafı:
- Fiyatı bilinen istasyon oranı rota boyunca düşükse (ör. adayların %30'undan azı) "En ucuz şarj" seçili olsa bile Özet'te tek satır: "Fiyat bilgisi sınırlı: [N] istasyondan [M]'inin fiyatı biliniyor." Planla'da anahtarın alt yazısı da bunu söylesin.
- Fiyat tablosu tamamen boşsa "En ucuz şarj" anahtarı Planla'da gizlensin (seçim saklı kalsın).
- `fiyatlar.json`'a bir doğrulama betiği ya da testi: her satırda sayı ve tarih birlikte; tarih 60 günden eskiyse uyarı (fiyat gösterilmeye devam eder, yanında "son doğrulama [tarih]").

## 2. Görülecek yerler (madde 9)
Şu an her planda örnek "[GÖRÜLECEK YER]" var. Gerçek veriye geç:
- "Görülecek yerler" açıksa plan başına **en çok bir** Google Places Text Search (New) isteği: rotanın ortasındaki parça boyunca (rota yanlılığı ile) "tarihi yer, müze, doğal güzellik" türleri (`tourist_attraction`, `museum`, `historical_landmark`, `park` gibi; belgeden doğrula). İstenen alanlar Pro sınıfını aşmasın (ad, konum, tür, `place_id`); puan ve saat yalnızca kullanıcı açınca (`/yer`).
- Seçim: gerçek sapması (`sapma.py`, en çok 1 ek rota isteği) 20 dk'yı geçmeyen, rotanın ortasına en yakın 1 yer. Bulunamazsa gezi durağı hiç eklenmez (örnek yer koyma) ve Özet'te "Yol üstünde uygun görülecek yer bulunamadı" yazar.
- Gezi süresi yer türüne göre basit tablo (müze 60 dk, tarihi yer 40, park/manzara 20); NOTLAR'a "varsayım" diye yaz.
- Google'dan yalnızca `place_id` cihaza kaydedilsin; ad ve konum oturum içinde.
- Anahtar yoksa / kota dolduysa: gezi durağı eklenmez, Planla'da "görülecek yer önerisi şu an yok" notu.
- Kota hesabı: NOTLAR "F. Google istek sayısı" tablosuna ekle.

## 3. Gece varılan molalar (madde 9)
Şu an gece yemek molasında "[GECE AÇIK YEMEK YERİ]" yazıyor.
- Moladaki tahmini varış saati 22:00–06:00 arasındaysa yemek önerisini "24 saat açık" tesislere yönelt (otoyol tesisi, akaryakıt istasyonu) ve gerçek açılış saati doğrulanmadıysa "Açık olduğu doğrulanmadı" yaz. Açılış saatini toplu çekmek pahalı (Enterprise); yalnızca kullanıcı yeri açınca `/yer` ile göster.

## Bitirince
- `cd server && python -m unittest`, `npm --prefix app-mola test`, `npm --prefix app-mola run typecheck`.
- Önizlemeyi yeniden yayınla, NOTLAR.md güncelle, her başlık ayrı commit, push.
