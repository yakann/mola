"""Gerçek sapma testleri: rota servisi taklit, internet yok."""

import os
import tempfile
import unittest
from datetime import datetime
from unittest import mock

from fastapi.testclient import TestClient

import google_api
import main
import sinir
import ortak
import sapma
from corridor import haversine
from ortak import ServisYok, cizgi_yap
from test_main import TERCIHLER, UZUN_ROTA, _istasyon

BAS = _istasyon("bas", 29.0, kw=0, il="İSTANBUL", ilce="Kadıköy")
SON = _istasyon("son", 35.8, kw=0, il="ANTALYA", ilce="Muratpaşa")
IKI = _istasyon("iki", 33.6)


class SahteRota:
    """1 km = 1 dk. "karsi" boylamlarındaki istasyona uğramak 20 dk fazladan sürer."""

    def __init__(self, *karsi):
        self.karsi, self.cagrilar = set(karsi), []

    def __call__(self, noktalar):
        self.cagrilar.append(noktalar)
        bacaklar = []
        for a, b in zip(noktalar, noktalar[1:]):
            km = haversine((a["lat"], a["lon"]), (b["lat"], b["lon"]))
            ek = 20 * 60 if b.get("dur") and b["lon"] in self.karsi else 0
            bacaklar.append((km * 60 + ek, km * 1000))
        return bacaklar


class SapmaTestleri(unittest.TestCase):
    def setUp(self):
        # Dinlenme molası test_yakit.py içinde sınanır; buradaki testler şarj duraklarına bakar.
        yama = mock.patch.object(main.yakit_plani, "EN_UZUN_SURUS_DK", 10**6)
        yama.start()
        self.addCleanup(yama.stop)
        sinir.sifirla()
        ortak.bellegi_bosalt()
        self.addCleanup(ortak.bellegi_bosalt)
        self.addCleanup(main.app.dependency_overrides.clear)
        o = main.app.dependency_overrides
        o[main.rota_servisi] = lambda: lambda bas, son: (UZUN_ROTA, 6 * 3600)
        o[main.simdi] = lambda: datetime(2026, 12, 9, 8, 0)
        o[main.fiyatlar] = lambda: {}
        o[main.hava_servisi] = lambda: lambda *a: 20.0
        self.api = TestClient(main.app)

    def plan(self, istasyonlar, *servisler):
        main.app.dependency_overrides[main.istasyonlar] = lambda: [BAS, SON, *istasyonlar]
        main.app.dependency_overrides[main.sapma_servisi] = lambda: list(servisler)
        yanit = self.api.post("/plan", json={**TERCIHLER, "gorulecekYerler": False})
        self.assertEqual(yanit.status_code, 200, yanit.text)
        return yanit.json()

    def test_karsi_seritteki_istasyon_atlanir(self):
        adaylar = [_istasyon("yakin", 31.5), _istasyon("karsi", 31.6), IKI]
        self.assertEqual(self.plan(adaylar)["duraklar"][0]["id"], "karsi")  # servis yokken seçilirdi
        rota = SahteRota(31.6)
        duraklar = self.plan(adaylar, rota)["duraklar"]
        self.assertEqual(duraklar[0]["id"], "yakin")
        self.assertEqual((duraklar[0]["sapmaDk"], duraklar[0]["sapmaTahmini"]), (0, False))
        self.assertNotIn("İstasyon karsi", [d.get("yedek", {}).get("ad") for d in duraklar])

    def test_baska_aday_yoksa_kalir_ve_suresi_saate_eklenir(self):
        adaylar = [_istasyon("karsi", 31.6), IKI]
        once = self.plan(adaylar)
        sonra = self.plan(adaylar, SahteRota(31.6))
        ilk = sonra["duraklar"][0]
        self.assertEqual((ilk["id"], ilk["sapmaDk"], ilk["sapmaTahmini"]), ("karsi", 20, False))
        self.assertGreaterEqual(sonra["toplamDk"] - once["toplamDk"], 20)

    def test_servis_yoksa_kus_ucusu_tahmin(self):
        def kota_dolu(noktalar):
            raise ServisYok

        def kapali(noktalar):
            raise OSError

        ilk = self.plan([_istasyon("bir", 31.6, enlem=40.015), IKI], kota_dolu, kapali)["duraklar"][0]
        self.assertEqual((ilk["id"], ilk["sapmaTahmini"]), ("bir", True))
        self.assertGreater(ilk["sapmaDk"], 0)

    def test_google_yoksa_ikinci_servis(self):
        def kota_dolu(noktalar):
            raise ServisYok

        yedek_servis = SahteRota()
        ilk = self.plan([_istasyon("bir", 31.6), IKI], kota_dolu, yedek_servis)["duraklar"][0]
        self.assertFalse(ilk["sapmaTahmini"])

    def test_plan_basina_en_cok_8_istek(self):
        boylamlar = [30.6 + i * 0.05 for i in range(100)]
        adaylar = [_istasyon(f"i{i}", b) for i, b in enumerate(boylamlar) if b < 35.6]
        rota = SahteRota(*boylamlar)  # hepsi "karşı şeritte": sürekli yeni aday denenir
        self.plan(adaylar, rota)
        self.assertLessEqual(len(rota.cagrilar), sapma.ISTEK_SINIRI)
        self.assertGreater(len(rota.cagrilar), 2)

    def test_uzun_yolda_butun_duraklar_olculur_olculemeyen_yedek_isaretli(self):
        adaylar = [_istasyon(f"i{n}", 29.2 + n * 0.05) for n in range(128)]
        arac = {"bataryaKwh": 26, "tuketimKwh100": 25, "maksDcKw": 100}  # çok sık mola
        main.app.dependency_overrides[main.istasyonlar] = lambda: [BAS, SON, *adaylar]
        main.app.dependency_overrides[main.sapma_servisi] = lambda: [SahteRota()]
        duraklar = self.api.post("/plan", json={**TERCIHLER, "gorulecekYerler": False, "arac": arac,
                                               "sarjHedefYuzde": 70}).json()["duraklar"]
        self.assertGreater(len(duraklar), 9)  # tek istek parçasından fazla
        self.assertFalse(any(d["sapmaTahmini"] for d in duraklar))
        for d in duraklar:
            self.assertIn("sapmaTahmini", d.get("yedek", {"sapmaTahmini": False}))

    def test_ayni_istasyon_bellekten(self):
        rota = SahteRota()
        adaylar = [_istasyon("bir", 31.6), IKI]
        self.plan(adaylar, rota)
        adet = len(rota.cagrilar)
        self.plan(adaylar, rota)
        self.assertEqual(len(rota.cagrilar), adet)

    def test_yer_acilinca_gercek_sapma(self):
        main.app.dependency_overrides[main.sapma_servisi] = lambda: [SahteRota(31.6)]
        govde = {"placeId": "ChIJ-ornek-yer", "konum": [40.0, 31.6], "cizgi": cizgi_yap(UZUN_ROTA)}
        with mock.patch.object(google_api, "yer_ayrinti", return_value={"puan": None}):
            self.assertEqual(self.api.post("/yer", json=govde).json()["sapmaDk"], 20)


class GoogleBacaklariTestleri(unittest.TestCase):
    def test_istasyon_yolun_tarafiyla_rota_noktasi_yonuyle(self):
        gonderilen = []

        def sahte(url, govde, basliklar):
            gonderilen.append(govde)
            return {"routes": [{"legs": [{"duration": "90s", "distanceMeters": 1500}, {}]}]}

        with tempfile.TemporaryDirectory() as k, \
                mock.patch.object(ortak, "SAYAC_YOLU", os.path.join(k, "sayac.json")), \
                mock.patch.dict(os.environ, {"GOOGLE_SERVER_KEY": "sahte"}), mock.patch.object(google_api, "istek", sahte):
            a = {"lat": 40.0, "lon": 31.0, "yon": 90}
            bacaklar = google_api.bacaklar([a, {"lat": 40.0, "lon": 31.1, "dur": True}, a])
        self.assertEqual(bacaklar, [(90.0, 1500), (0.0, 0)])
        [istasyon] = gonderilen[0]["intermediates"]
        self.assertTrue(istasyon["sideOfRoad"] and istasyon["vehicleStopover"])
        self.assertEqual(gonderilen[0]["origin"]["location"]["heading"], 90)
        self.assertNotIn("sideOfRoad", gonderilen[0]["origin"])


if __name__ == "__main__":
    unittest.main()
