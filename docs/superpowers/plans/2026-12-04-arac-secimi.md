# Araç seçimi Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sürücü aracını seçsin ya da elle girsin; plan o araca göre hesaplansın.

**Architecture:** Araç tablosu ve doğrulama uygulamada; sunucu yalnızca üç sayı alır. Seçim cihazda saklanır.

**Tech Stack:** FastAPI + unittest; Expo Router, TypeScript, `node --test`, `@react-native-async-storage/async-storage`.

**Spec:** `docs/superpowers/specs/2026-12-04-arac-secimi-design.md`

## Global Constraints
- `/plan` alanı: `arac?: {bataryaKwh, tuketimKwh100, maksDcKw}`; aralıklar 10–250, 8–45, 20–500.
- Otoyol tüketimi = WLTP birleşik × 1,25. Yalnızca brüt kapasite varsa kullanılabilir = brüt × 0,92.
- Kaynağı bulunamayan model tabloya girmez; operatör sitesi kazınmaz; yeni hesap/ücretli servis yok.
- Seçim yoksa "Örnek araç" (77 kWh, 20 kWh/100 km, 150 kW).
- Arayüz Türkçe; paket `npx expo install` ile.

## Review Focus
1. Ondalık virgülle giriş ("77,4") kabul edilir.
2. Boş, harfli ya da aralık dışı giriş: Türkçe hata, kayıt yok.
3. Saklanan seçim bozuk/eski biçimdeyse uygulama örnek araçla açılır.
4. Araç değişince eski plan silinir.
5. DC gücü 100 kW'ın altındaki araçta 50–100 kW istasyonlar elenmez.

### Task 1: Sunucu araç parametreleri
**Files:** Modify `server/main.py`; Test `server/test_main.py`
**Produces:** `class Arac(BaseModel)`, `Tercihler.arac: Optional[Arac] = None`
- [ ] Testler: `test_kucuk_batarya_daha_cok_durak` (50 kWh, 22, 150 → durak sayısı > 2, her `baslangicYuzde >= 15`); `test_arac_gucu_istasyon_gucunu_sinirlar` (maksDcKw 60 → her durakta `kw == 60`, "yavas" (50 kW) hâlâ elenir, 60 kW istasyon elenmez); `test_arac_aralik_disi_422`; `test_aracsiz_istek_ornek_aracla` (açıkça 77/20/150 ile aynı yanıt).
- [ ] `python -m unittest` → yeni testler FAIL
- [ ] `_sarj_duraklari(adaylar, toplam_km, arac)`; km/% = `bataryaKwh / tuketimKwh100`; istasyon alt gücü `min(EN_AZ_DC_KW, arac.maksDcKw)`.
- [ ] Testler PASS; commit.

### Task 2: Araç tablosu ve doğrulama
**Files:** Create `app-mola/src/data/araclar.ts`, `app-mola/src/lib/arac.ts`, `app-mola/src/lib/arac.test.ts`
**Produces:** `type Arac = {id; ad; bataryaKwh; tuketimKwh100; maksDcKw; kaynak: string|null; dogrulama: string|null; not?: string}`; `ORNEK_ARAC`, `ARACLAR: Arac[]`; `otoyolTuketimi(wlt: number): number` (1 ondalık); `elleArac({ad,batarya,tuketim,guc}: string alanlar): {arac: Arac} | {hata: string}`; `kayittanArac(metin: string|null): Arac` (bozuksa `ORNEK_ARAC`)
- [ ] Üretici sayfa/kataloglarından değerleri doğrula (kaynak + 2026-12-04).
- [ ] Testler: `otoyolTuketimi(16) === 20`; virgüllü giriş → 77.4; `''`, `'abc'`, `'5'` batarya → `hata`; `kayittanArac('{bozuk')` ve eksik alanlı JSON → `ORNEK_ARAC`; tablodaki her satırda `kaynak` `https://` ile başlar, `dogrulama` dolu, değerler sunucu aralığında.
- [ ] FAIL → uygula → `npm test` ve `typecheck` PASS; commit.

### Task 3: Ekran, saklama, istek
**Files:** Create `app-mola/app/arac.tsx`; Modify `src/state/plan.tsx`, `src/api.ts`, `app/index.tsx`, `app/_layout.tsx`, `package.json`
**Consumes:** Task 2
**Produces:** `usePlan().arac`, `usePlan().setArac(a: Arac)` (planı siler, saklar); `planiCikar(t, arac)`
- [ ] `npx expo install @react-native-async-storage/async-storage`
- [ ] `/arac`: radyo listesi (ad, kWh, kW, tahmini otoyol tüketimi), "Listede yok, elle gireceğim" formu, kaynak notu; seçince Planla'ya döner.
- [ ] Planla satırı: `{arac.ad} · {kWh} kWh · şimdi %85`; "Değiştir" → `/arac`.
- [ ] `npm test`, `typecheck`; web'de seç → yenile (seçim durur) → Planla; sunuculu modda durak sayısı araca göre değişir.
- [ ] NOTLAR.md; commit.
