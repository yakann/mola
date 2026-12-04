# Claude Code için görev (ben yokken)

Önce CLAUDE.md'yi ve içindeki tasarım bağlantısını oku. Sonra şunları sırayla yap:

1. **EPDK verisi.** `python server/epdk_fetch.py --show-keys` çalıştır (kota sıkı: yalnızca BİR kez). Gerçek alan adlarına göre `normalize()` içindeki `FIELD_CANDIDATES` listelerini düzelt. Fiyat veya soket durumu alanı var mı, NOTLAR.md'ye yaz.
2. **Expo projesi.** `npx create-expo-app@latest app-mola --template blank-typescript` ile kur. Paketleri `npx expo install` ile ekle: expo-router, react-native-safe-area-context, react-native-screens, expo-linking, expo-constants, expo-status-bar, react-native-web, react-dom, @expo/metro-runtime, expo-font, @expo-google-fonts/overpass, react-native-svg. `package.json` içinde `"main": "expo-router/entry"` yap. Taslaktaki `app/`, `src/` ve `app.json` dosyalarını taşı.
3. **Ekranları tamamla.** Tasarıma uygun olarak:
   - eksik `app/aciktim.tsx` ekranı (şarj da olsun mu? seçimi + öneriler)
   - Yolda ekranında "Mola" butonu yerine "Tuvalet" butonu ve açılan "en yakın tuvalet" listesi (dakika olarak, yalnızca önümüzdekiler)
   - Yolda ekranında yol çalışması uyarısı için yer (şimdilik örnek veriyle)
4. **Çalıştır ve kontrol et.** `npx expo start --web` ile her ekranı aç, konsol hatalarını düzelt, telefon genişliğinde de bak.
5. **Sunucu.** `server/` için küçük bir FastAPI uygulaması yaz: `/plan` (tercihleri alıp şimdilik koridordaki istasyonlarla örnek plan döndürür) ve `/stations/corridor`. Uygulama `EXPO_PUBLIC_API_URL` varsa buna bağlansın.
6. **Kayıt tut.** Her adımın sonunda git commit at ve NOTLAR.md'ye ne yaptığını, nerede takıldığını yaz.
7. **Yayınla.** Her şey çalışınca web sürümünü önizleme adresine yayınla (`npx expo export -p web`, sonra giriş yapılmış olan barındırma servisiyle). Adresi NOTLAR.md'ye yaz.

## Kurallar
- Ücretli bir servise üye olma, ödeme bilgisi girme, yeni hesap açma.
- API anahtarı yoksa örnek veriyle devam et; anahtarı koda yazma, yalnızca `.env`.
- Operatör sitelerinden veri kazıma.
- EPDK'yı tekrar tekrar çağırma; tek çekimi `server/data/` altında sakla.
- Yer tutucuları ([TESİS ADI], ₺[FİYAT]) gerçek veri gibi doldurma.
- Takıldığın ve benim kararımı gerektiren şeyleri NOTLAR.md'de "Karar bekleyenler" başlığına yaz, sonra başka işe geç.
