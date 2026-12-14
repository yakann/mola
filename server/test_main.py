"""İnternetsiz API testleri: EPDK'ya ve OSRM'ye hiç gidilmez, istasyonlar sahte."""

import os
import unittest
from datetime import datetime
from unittest import mock

from fastapi.testclient import TestClient

import main
import sinir

# 1 derece boylam bu enlemde ~85 km: batıdan doğuya ~580 km'lik düz bir rota.
UZUN_ROTA = [[40.0, 29.0 + i * 0.1] for i in range(69)]


def _istasyon(no, boylam, kw=180.0, il=None, ilce=None, enlem=40.0):
    return {"id": no, "name": f"İstasyon {no}", "brand": "[MARKA]", "lat": enlem, "lon": boylam,
            "city": il, "district": ilce, "address": "[ADRES]", "sockets": [], "max_dc_kw": kw}


# ~290 km: rotanın ortasında, sahte görülecek yer.
YER = {"id": "ChIJ-gezi-ornek", "ad": "Gezi yeri", "lat": 40.0, "lon": 32.4, "route_km": 290.0, "geziDk": 40,
       "sapmaDk": 8, "ek_km": 4.0}

ISTASYONLAR = [
    _istasyon("bas", 29.0, kw=0, il="İSTANBUL", ilce="Kadıköy"),
    _istasyon("yavas", 31.0, kw=50),          # ~170 km: güç yetersiz
    _istasyon("bir", 31.6),                   # ~221 km
    _istasyon("iki", 33.6),                   # ~392 km
    _istasyon("uzak", 33.6, enlem=40.3),      # rotadan ~33 km
    _istasyon("son", 35.8, kw=0, il="ANTALYA", ilce="Muratpaşa"),
]

TERCIHLER = {"nereden": "İstanbul, Kadıköy", "nereye": "Antalya, Kaleiçi", "yemek": True,
             "yemekYeri": "sarjla-ayni", "dinlenme": False, "enUcuzSarj": True, "gorulecekYerler": True}


class Saglik(unittest.TestCase):
    def test_surum(self):
        sinir.sifirla()
        y = TestClient(main.app).get("/saglik").json()
        self.assertEqual(y["surum"], y["diskSurum"])

    def test_test_dosyasi_surumu_degistirmez(self):
        yol = os.path.join(os.path.dirname(os.path.abspath(main.__file__)), "test_gecici_surum.py")
        once = main._surum()
        self.addCleanup(os.remove, yol)
        with open(yol, "w") as f:
            f.write("# gecici")
        self.assertEqual(main._surum(), once)


class ApiTestleri(unittest.TestCase):
    def setUp(self):
        # Dinlenme molası test_yakit.py içinde sınanır; buradaki testler şarj duraklarına bakar.
        yama = mock.patch.object(main.yakit_plani, "EN_UZUN_SURUS_DK", 10**6)
        yama.start()
        self.addCleanup(yama.stop)
        sinir.sifirla()
        self.rota_istekleri = []
        self.rota = UZUN_ROTA

        def sahte_rota(bas, son):
            self.rota_istekleri.append((bas, son))
            return self.rota, 6 * 3600  # 360 dk molasız sürüş

        main.app.dependency_overrides[main.istasyonlar] = lambda: ISTASYONLAR
        main.app.dependency_overrides[main.rota_servisi] = lambda: sahte_rota
        main.app.dependency_overrides[main.simdi] = lambda: datetime(2026, 12, 9, 8, 0)
        main.app.dependency_overrides[main.fiyatlar] = lambda: {}
        main.app.dependency_overrides[main.hava_servisi] = lambda: lambda *a: 20.0  # ılık
        main.app.dependency_overrides[main.sapma_servisi] = lambda: []
        main.app.dependency_overrides[main.otogaz_servisi] = lambda: lambda s: False
        main.app.dependency_overrides[main.dinlenme_yerleri] = lambda: lambda: []
        main.app.dependency_overrides[main.yakit_istasyonlari] = lambda: lambda: []
        main.app.dependency_overrides[main.gezi_servisi] = lambda: lambda *a: dict(YER)
        self.addCleanup(main.app.dependency_overrides.clear)
        self.api = TestClient(main.app)

    def plan(self, **degisiklik):
        return self.api.post("/plan", json={**TERCIHLER, **degisiklik})

    def test_plan_uygulamanin_bekledigi_bicimde(self):
        yanit = self.plan()
        self.assertEqual(yanit.status_code, 200, yanit.text)
        p = yanit.json()
        self.assertEqual(p["cikisYuzde"], 85)
        self.assertEqual(set(p), {"nereden", "nereye", "toplamKm", "toplamDk", "sarjTutariTl", "cikis", "cikisYuzde",
                                  "cikisSaati", "varisSaati", "varisYuzde", "duraklar", "hava", "ornekVeri", "rota",
                                  "surusDk", "fiyatBilgisi", "gezi"})
        self.assertIs(p["ornekVeri"], True)
        self.assertEqual(p["nereden"], "İstanbul, Kadıköy")
        self.assertIsNone(p["sarjTutariTl"])
        self.assertAlmostEqual(p["toplamKm"], 579, delta=3)

    def test_yeniden_plan_o_anki_noktadan(self):
        yanit = self.plan(nereden="Bulunduğun konum", neredenKonum=[40.0, 30.0])
        self.assertEqual(yanit.status_code, 200, yanit.text)
        self.assertEqual(self.rota_istekleri[0][0], (40.0, 30.0))
        self.assertEqual(self.plan(neredenKonum=[52.0, 13.0]).status_code, 422)

    def test_yuksek_sarj_hedefi_daha_az_ama_uzun_mola(self):
        arac = {"bataryaKwh": 45, "tuketimKwh100": 20, "maksDcKw": 150, "ortDcKw": 100}
        ek = [_istasyon(f"ara{i}", 30.0 + i * 0.3) for i in range(19)]
        main.app.dependency_overrides[main.istasyonlar] = lambda: ISTASYONLAR + ek
        sarjlar = lambda hedef: [d["sarj"] for d in self.plan(gorulecekYerler=False, arac=arac, sarjHedefYuzde=hedef)
                                 .json()["duraklar"]]
        az, cok = sarjlar(70), sarjlar(100)
        self.assertLess(len(cok), len(az))
        self.assertEqual({s["bitisYuzde"] for s in cok}, {100})
        # %80 üstü yavaş: %20 → %100, %20 → %80'in iki katından uzun.
        a = main.Arac(**arac)
        self.assertGreater(main.hesap.mola_dk(a, 150, 20, 100), 2 * main.hesap.mola_dk(a, 150, 20, 80))
        self.assertEqual(self.plan(sarjHedefYuzde=101).status_code, 422)

    def test_hedef_gonderilmezse_80(self):
        sarjlar = [d["sarj"] for d in self.plan().json()["duraklar"] if d["tur"] == "sarj"]
        self.assertEqual({s["bitisYuzde"] for s in sarjlar}, {80})

    def test_yavaslama_yalniz_80_ustunde_ve_dc(self):
        a = main.Arac(bataryaKwh=50, tuketimKwh100=20, maksDcKw=100, ortDcKw=100)
        dk = main.hesap.mola_dk
        self.assertEqual(dk(a, 100, 20, 80), 18)                  # 30 kWh, 100 kW
        self.assertEqual(dk(a, 100, 80, 90), 10)                  # 5 kWh, 30 kW
        self.assertEqual(dk(a, 100, 20, 100, yavaslar=False), 24)  # AC: düz hesap

    def test_gezi_duragi_bulunamazsa_ya_da_servis_yoksa_eklenmez(self):
        p = self.plan().json()
        gezi = [d for d in p["duraklar"] if d["tur"] == "gezi"]
        self.assertEqual((p["gezi"], [d["id"] for d in gezi]), ("var", ["ChIJ-gezi-ornek"]))

        def yok(*a):
            raise main.ServisYok

        for servis, durum in ((lambda *a: None, "bulunamadi"), (yok, "yok")):
            main.app.dependency_overrides[main.gezi_servisi] = lambda: servis
            p = self.plan().json()
            self.assertEqual((p["gezi"], [d for d in p["duraklar"] if d["tur"] == "gezi"]), (durum, []))
        self.assertNotIn("gezi", self.plan(gorulecekYerler=False).json())

    def test_gezi_sapmasi_bataryadan_duser(self):
        duz = self.plan(gorulecekYerler=False).json()
        main.app.dependency_overrides[main.gezi_servisi] = lambda: lambda *a: YER | {"ek_km": 19.25}  # %5
        # Yer iki şarj molası arasında: sapma ikinci molaya varışı düşürür.
        varislar = lambda p: [d["sarj"]["baslangicYuzde"] for d in p["duraklar"] if d["tur"] == "sarj"]
        self.assertEqual(varislar(self.plan().json()), [varislar(duz)[0], varislar(duz)[1] - 5])

    def test_gece_varilan_yemek_molasi_dogrulanmadi_der(self):
        yemek = lambda: next(d["yemek"] for d in self.plan(gorulecekYerler=False).json()["duraklar"] if "yemek" in d)
        self.assertEqual(yemek(), "[YEMEK YERİ], şarjla aynı sürede")
        main.app.dependency_overrides[main.simdi] = lambda: datetime(2026, 12, 9, 21, 0)
        self.assertIn("Açık olduğu doğrulanmadı", yemek())

    def test_muze_ve_tarihi_yer_yalniz_ziyaret_saatlerinde(self):
        main.app.dependency_overrides[main.simdi] = lambda: datetime(2026, 12, 9, 20, 0)
        gezi = lambda p: [d["varisSaati"] for d in p["duraklar"] if d["tur"] == "gezi"]
        p = self.plan().json()
        self.assertEqual((p["gezi"], gezi(p)), ("bulunamadi", []))
        self.assertEqual(p["toplamDk"], self.plan(gorulecekYerler=False).json()["toplamDk"])
        main.app.dependency_overrides[main.gezi_servisi] = lambda: lambda *a: YER | {"geziDk": 20}  # park
        self.assertEqual(len(gezi(self.plan().json())), 1)

    def test_saatler_surus_ve_mola_surelerinden(self):
        p = self.plan().json()
        saat = lambda dk: f"{(8 * 60 + dk) // 60 % 24:02d}:{(8 * 60 + dk) % 60:02d}"
        molada = 0
        for d in p["duraklar"]:
            yolda = round(396 * d["yolKm"] / p["toplamKm"])  # 360 dk + trafik payı
            self.assertEqual(d["varisSaati"], saat(yolda + molada), d["id"])
            molada += d["sarj"]["dakika"] if d["tur"] == "sarj" else d["gezi"]["sapmaDk"] + d["gezi"]["geziDk"]
        self.assertGreater(molada, 48)  # şarj ve gezi süreleri sayıldı
        self.assertEqual(p["cikisSaati"], "08:00")
        self.assertEqual(p["toplamDk"], 396 + molada)
        self.assertEqual(p["varisSaati"], saat(396 + molada))

    def test_saat_gece_yarisini_gecer(self):
        main.app.dependency_overrides[main.simdi] = lambda: datetime(2026, 12, 9, 23, 30)
        self.rota = UZUN_ROTA[:11]
        p = self.plan(gorulecekYerler=False).json()
        self.assertEqual((p["cikisSaati"], p["varisSaati"], p["toplamDk"]), ("23:30", "06:06", 396))

    def _yedekli(self, *ek):
        main.app.dependency_overrides[main.istasyonlar] = lambda: ISTASYONLAR + list(ek)
        # Ortalama gücü yüksek araç: 180 kW'lık istasyon 120'liğe tercih edilir.
        arac = {"bataryaKwh": 77, "tuketimKwh100": 20, "maksDcKw": 150, "ortDcKw": 150}
        return {d["id"]: d.get("yedek") for d in self.plan(gorulecekYerler=False, arac=arac).json()["duraklar"]}

    def test_yedek_en_yakin_uygun_istasyon(self):
        # "bir" ~221 km: ~8 km sonrası 120 kW, ~34 km öncesi 180 kW, ~4 km sonrası yavaş.
        yedek = self._yedekli(_istasyon("sonra", 31.7, kw=120), _istasyon("once", 31.2, kw=110),
                              _istasyon("yavas2", 31.65, kw=50))["bir"]
        self.assertEqual(yedek, {"ad": "İstasyon sonra", "farkKm": 8, "kw": 120, "sapmaTahmini": True})

    def test_yedek_geride_olabilir(self):
        yedek = self._yedekli(_istasyon("once", 31.4, kw=110))["bir"]
        self.assertEqual((yedek["ad"], yedek["farkKm"]), ("İstasyon once", -17))

    def test_batarya_yetmiyorsa_yedek_yok(self):
        # ~290 km'deki istasyona %85 ile %15 payın altında varılır.
        self.assertIsNone(self._yedekli(_istasyon("cok-ileride", 32.4, kw=120))["bir"])

    def test_rota_onizleme(self):
        govde = {"nereden": "İstanbul, Kadıköy", "nereye": "Antalya"}
        yanit = self.api.post("/rota-onizleme", json=govde)
        self.assertEqual(yanit.status_code, 200, yanit.text)
        p = yanit.json()
        self.assertEqual(set(p), {"toplamKm", "surusDk", "sarjSayisi", "varisSaati", "rota", "fiyatBilgisi",
                                  "geziOnerisi"})
        self.assertEqual(p["fiyatBilgisi"], {"tabloBos": True, "toplam": 2, "bilinen": 0})
        self.assertAlmostEqual(p["toplamKm"], 579, delta=3)
        self.assertEqual((p["surusDk"], p["sarjSayisi"]), (360, 2))
        kucuk = {**govde, "arac": {"bataryaKwh": 45, "tuketimKwh100": 22, "maksDcKw": 150}}
        self.assertGreater(self.api.post("/rota-onizleme", json=kucuk).json()["sarjSayisi"], 2)
        self.rota = UZUN_ROTA[:11]
        self.assertEqual(self.api.post("/rota-onizleme", json=govde).json()["sarjSayisi"], 0)
        self.assertEqual(self.api.post("/rota-onizleme", json={**govde, "nereye": "Bilinmezköy"}).status_code, 422)

    def test_dusuk_sarjla_ilk_molaya_yetmiyor(self):
        yanit = self.plan(cikisYuzde=20)
        self.assertEqual(yanit.status_code, 422, yanit.text)
        d = yanit.json()["detail"]
        self.assertEqual(d["kod"], "sarj-yetmiyor")
        self.assertIn("%20", d["mesaj"])
        # Çıkışa en yakın hızlı istasyonlar; DC'si olmayan sayılmaz.
        yakin = d["yakinIstasyonlar"]
        self.assertEqual([y["ad"] for y in yakin], ["İstasyon yavas", "İstasyon bir", "İstasyon iki"])
        self.assertEqual(set(yakin[0]), {"ad", "km", "kw"})
        self.assertAlmostEqual(yakin[0]["km"], 170, delta=3)

    def test_dolu_batarya_ile_de_istasyon_yoksa_genel_hata(self):
        main.app.dependency_overrides[main.istasyonlar] = lambda: [ISTASYONLAR[0], ISTASYONLAR[-1]]
        self.assertIsInstance(self.plan(cikisYuzde=20).json()["detail"], str)

    def test_cikis_sarji_plani_degistirir(self):
        self.rota = UZUN_ROTA[:11]  # ~85 km
        p = self.plan(cikisYuzde=60, gorulecekYerler=False).json()
        self.assertEqual((p["cikisYuzde"], p["duraklar"]), (60, []))
        self.assertLess(p["varisYuzde"], 60)
        for bozuk in (0, 101):
            self.assertEqual(self.plan(cikisYuzde=bozuk).status_code, 422)

    def test_hedefin_ustunde_varilan_istasyonda_durulmaz(self):
        # %100 ile ~43. km'ye ~%89 ile varılır: orada "%70'e şarj" eksi süre verirdi.
        main.app.dependency_overrides[main.istasyonlar] = lambda: ISTASYONLAR + [_istasyon("erken", 29.5, kw=500)]
        duraklar = self.plan(cikisYuzde=100).json()["duraklar"]
        self.assertNotIn("erken", [d["id"] for d in duraklar])
        self.assertTrue(all(d["sarj"]["dakika"] > 0 for d in duraklar if d["tur"] == "sarj"))

    def test_duraklar_koridordaki_hizli_istasyonlardan(self):
        duraklar = self.plan().json()["duraklar"]
        sarj = [d for d in duraklar if d["tur"] == "sarj"]
        self.assertEqual([d["id"] for d in sarj], ["bir", "iki"])
        self.assertEqual(sarj[0]["ad"], "İstasyon bir")
        self.assertIsNone(sarj[0]["sarj"]["fiyatTlKwh"])
        self.assertEqual(sarj[0]["sarj"]["kw"], 150)  # araç sınırı (örnek) uygulanır
        self.assertEqual([d["yolKm"] for d in duraklar], sorted(d["yolKm"] for d in duraklar))

    def test_batarya_tahmini_guvenlik_payinin_altina_inmez(self):
        p = self.plan().json()
        for d in p["duraklar"]:
            if d["tur"] == "sarj":
                self.assertGreaterEqual(d["sarj"]["baslangicYuzde"], 15)
                self.assertGreater(d["sarj"]["bitisYuzde"], d["sarj"]["baslangicYuzde"])
        self.assertGreaterEqual(p["varisYuzde"], 15)

    def test_yemek_yer_tutucu_ve_yalniz_sarjla_ayni_secilince(self):
        sarj = [d for d in self.plan().json()["duraklar"] if d["tur"] == "sarj"]
        self.assertEqual(sarj[0]["yemek"], "[YEMEK YERİ], şarjla aynı sürede")
        self.assertNotIn("yemek", sarj[1])
        for degisiklik in ({"yemek": False}, {"yemekYeri": "iyi-bir-yer"}):
            duraklar = self.plan(**degisiklik).json()["duraklar"]
            self.assertFalse(any("yemek" in d for d in duraklar))

    def test_gorulecek_yer_istege_bagli(self):
        gezi = [d for d in self.plan().json()["duraklar"] if d["tur"] == "gezi"]
        self.assertEqual([d["ad"] for d in gezi], ["Gezi yeri"])
        duraklar = self.plan(gorulecekYerler=False).json()["duraklar"]
        self.assertEqual({d["tur"] for d in duraklar}, {"sarj"})

    def test_kisa_yolda_sarj_molasi_yok(self):
        self.rota = UZUN_ROTA[:11]  # ~85 km
        p = self.plan(gorulecekYerler=False).json()
        self.assertEqual(p["duraklar"], [])
        self.assertGreaterEqual(p["varisYuzde"], 15)

    def test_menzil_icinde_istasyon_yoksa_plan_uydurulmaz(self):
        main.app.dependency_overrides[main.istasyonlar] = lambda: [ISTASYONLAR[0], ISTASYONLAR[-1]]
        yanit = self.plan()
        self.assertEqual(yanit.status_code, 422)
        self.assertIn("istasyon", yanit.json()["detail"])

    def test_yer_adlari_istasyon_verisinden_cozulur(self):
        self.plan(nereden="istanbul kadikoy", nereye="Antalya")
        self.assertEqual(self.rota_istekleri[0], ((40.0, 29.0), (40.0, 35.8)))

    # --- araç seçimi ---

    def test_aracsiz_istek_ornek_aracla(self):
        ornek = {"bataryaKwh": 77, "tuketimKwh100": 20, "maksDcKw": 150}
        self.assertEqual(self.plan().json(), self.plan(arac=ornek).json())

    def test_kucuk_batarya_daha_cok_durak_ister(self):
        main.app.dependency_overrides[main.istasyonlar] = lambda: ISTASYONLAR + [
            _istasyon(f"ara{i}", 29.0 + i * 0.5) for i in range(1, 14)]
        sarj = lambda p: [d for d in p["duraklar"] if d["tur"] == "sarj"]
        buyuk = sarj(self.plan().json())
        kucuk = self.plan(arac={"bataryaKwh": 45, "tuketimKwh100": 22, "maksDcKw": 150}).json()
        self.assertGreater(len(sarj(kucuk)), len(buyuk))
        for d in sarj(kucuk):
            self.assertGreaterEqual(d["sarj"]["baslangicYuzde"], 15)
        self.assertGreaterEqual(kucuk["varisYuzde"], 15)

    def test_arac_gucu_siniri_ve_dusuk_guclu_arac(self):
        # 65 kW'lık araç 60 kW'lık istasyonu kullanamaz sanılmasın: alt sınır araca iner.
        main.app.dependency_overrides[main.istasyonlar] = lambda: ISTASYONLAR + [_istasyon("orta", 31.8, kw=70)]
        p = self.plan(arac={"bataryaKwh": 77, "tuketimKwh100": 20, "maksDcKw": 65}).json()
        sarj = [d for d in p["duraklar"] if d["tur"] == "sarj"]
        self.assertEqual(sarj[0]["id"], "orta")
        self.assertTrue(all(d["sarj"]["kw"] <= 65 for d in sarj))
        self.assertNotIn("yavas", [d["id"] for d in sarj])  # 50 kW < 65 kW

    def test_arac_aralik_disi(self):
        for bozuk in ({"bataryaKwh": 5, "tuketimKwh100": 20, "maksDcKw": 150},
                      {"bataryaKwh": 77, "tuketimKwh100": 0, "maksDcKw": 150},
                      {"bataryaKwh": 77, "tuketimKwh100": 20, "maksDcKw": 9000},
                      {"bataryaKwh": 77}):
            self.assertEqual(self.plan(arac=bozuk).status_code, 422, bozuk)

    def test_bilinmeyen_yer(self):
        yanit = self.plan(nereye="Bilinmezköy")
        self.assertEqual(yanit.status_code, 422)
        self.assertIn("Bilinmezköy", yanit.json()["detail"])
        self.assertEqual(self.rota_istekleri, [])

    def test_rota_alinamazsa_502(self):
        def bozuk(bas, son):
            raise OSError("bağlantı yok")

        main.app.dependency_overrides[main.rota_servisi] = lambda: bozuk
        self.assertEqual(self.plan().status_code, 502)

    def test_koridor_verilen_rotayla(self):
        yanit = self.api.post("/stations/corridor", json={"rota": UZUN_ROTA, "yalnizDc": True, "minKw": 100})
        self.assertEqual(yanit.status_code, 200, yanit.text)
        veri = yanit.json()
        self.assertEqual([s["id"] for s in veri["istasyonlar"]], ["bir", "iki"])
        self.assertIn("route_km", veri["istasyonlar"][0])
        self.assertEqual(self.rota_istekleri, [])

    def test_koridor_baslangic_ve_bitisle(self):
        yanit = self.api.post("/stations/corridor", json={"baslangic": [40.0, 29.0], "bitis": [40.0, 35.8]})
        self.assertEqual(yanit.status_code, 200, yanit.text)
        self.assertEqual(len(self.rota_istekleri), 1)

    def test_koridor_eksik_ya_da_bozuk_girdi(self):
        for govde in ({}, {"baslangic": [40.0, 29.0]}, {"rota": [[40.0, 29.0]]},
                      {"rota": [[400.0, 29.0], [40.0, 30.0]]}, {"rota": UZUN_ROTA, "maxKm": 500}):
            self.assertEqual(self.api.post("/stations/corridor", json=govde).status_code, 422, govde)

    def test_koordinat_adres_satirinda_kabul_edilmez(self):
        # KVKK: adres satırı sunucu günlüğüne düşer; konum yalnızca gövdede gelir.
        self.assertEqual(self.api.get("/stations/corridor?baslangic=40,29").status_code, 405)

    def test_web_icin_cors(self):
        izinli = self.api.options("/plan", headers={"Origin": "http://localhost:8081",
                                                    "Access-Control-Request-Method": "POST",
                                                    "Access-Control-Request-Headers": "content-type"})
        self.assertEqual(izinli.headers.get("access-control-allow-origin"), "http://localhost:8081")
        yabanci = self.api.options("/plan", headers={"Origin": "http://ornek.invalid",
                                                     "Access-Control-Request-Method": "POST"})
        self.assertNotIn("access-control-allow-origin", yabanci.headers)


class IstasyonDosyasiTestleri(unittest.TestCase):
    def test_dosya_yoksa_503_ve_epdk_cagrilmaz(self):
        with mock.patch.object(main, "STATIONS_PATH", "olmayan-dosya.json"):
            yanit = TestClient(main.app).post("/stations/corridor", json={"rota": UZUN_ROTA})
        self.assertEqual(yanit.status_code, 503)
        self.assertNotIn("data/", yanit.json()["detail"])  # iç adres yazılmaz


if __name__ == "__main__":
    unittest.main()
