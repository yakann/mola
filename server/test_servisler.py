"""Dış servis katmanı testleri: internete çıkılmaz, istekler sahte."""

import os
import tempfile
import unittest
from unittest import mock

from fastapi.testclient import TestClient

import google_api
import main
import ortak
from test_main import ISTASYONLAR, TERCIHLER, UZUN_ROTA


class ServisTesti(unittest.TestCase):
    """Sahte anahtar, geçici sayaç dosyası, boş bellek."""

    def setUp(self):
        gecici = tempfile.TemporaryDirectory()
        self.addCleanup(gecici.cleanup)
        for yama in (mock.patch.object(ortak, "SAYAC_YOLU", os.path.join(gecici.name, "sayac.json")),
                     mock.patch.dict(os.environ, {"GOOGLE_SERVER_KEY": "sahte", "TOMTOM_KEY": "sahte"})):
            yama.start()
            self.addCleanup(yama.stop)
        ortak.bellegi_bosalt()
        self.addCleanup(ortak.bellegi_bosalt)
        main.app.dependency_overrides[main.istasyonlar] = lambda: ISTASYONLAR
        self.addCleanup(main.app.dependency_overrides.clear)
        self.api = TestClient(main.app)

    def sahte_istek(self, cevap):
        """google_api'nin dış isteklerini yakalar; cevap(url, govde) döner."""
        self.istekler = []

        def al(url, govde=None, basliklar=None):
            self.istekler.append((url, govde, basliklar))
            return cevap(url, govde)

        yama = mock.patch.object(google_api, "istek", al)
        yama.start()
        self.addCleanup(yama.stop)


def google_cevabi(url, govde):
    if "computeRoutes" in url:
        return {"routes": [{"duration": "21600s", "polyline": {"encodedPolyline": ortak.cizgi_yap(UZUN_ROTA)}}]}
    if url.endswith(":autocomplete"):
        return {"suggestions": [{"placePrediction": {"placeId": "ChIJ-ornek-yer", "text": {"text": "[ADRES]"}}}]}
    return {"location": {"latitude": 40.0, "longitude": 29.0 if "bas" in url else 35.8}}


class CizgiTestleri(unittest.TestCase):
    def test_google_ornegi_ve_gidis_donus(self):
        noktalar = [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]
        self.assertEqual(ortak.cizgi_yap(noktalar), "_p~iF~ps|U_ulLnnqC_mqNvxq`@")
        self.assertEqual(ortak.cizgi_coz("_p~iF~ps|U_ulLnnqC_mqNvxq`@"), noktalar)

    def test_bozuk_cizgi(self):
        for bozuk in ("_p~iF", "abc def", "_p~iF~ps|"):
            with self.assertRaises(ValueError, msg=bozuk):
                ortak.cizgi_coz(bozuk)


class RotaTestleri(ServisTesti):
    def test_anahtar_varsa_google_ve_onizleme_ile_plan_tek_istek(self):
        self.sahte_istek(google_cevabi)
        self.assertEqual(self.api.post("/rota-onizleme", json=TERCIHLER | {"nereye": "Antalya"}).status_code, 200)
        p = self.api.post("/plan", json=TERCIHLER | {"nereye": "Antalya"}).json()
        self.assertEqual(len(self.istekler), 1)
        self.assertIn("computeRoutes", self.istekler[0][0])
        self.assertEqual(p["rota"]["surusDk"], 360)
        self.assertTrue(ortak.cizgi_coz(p["rota"]["cizgi"]))
        self.assertTrue(all("lat" in d["konum"] for d in p["duraklar"]))

    def test_google_hata_verirse_osrm(self):
        def bozuk(url, govde):
            raise ortak.ServisYok

        self.sahte_istek(bozuk)
        with mock.patch.object(main, "fetch_route", return_value=(UZUN_ROTA, 3600)) as osrm:
            self.assertEqual(self.api.post("/rota-onizleme", json=TERCIHLER).json()["surusDk"], 60)
        osrm.assert_called_once()

    def test_gunluk_sinir_dolunca_google_cagrilmaz(self):
        self.sahte_istek(google_cevabi)
        with mock.patch.dict(os.environ, {"GOOGLE_GUNLUK_SINIR": "1"}), \
             mock.patch.object(main, "fetch_route", return_value=(UZUN_ROTA, 3600)):
            self.assertEqual(self.api.post("/rota-onizleme", json=TERCIHLER).json()["surusDk"], 360)
            ortak.bellegi_bosalt()
            self.assertEqual(self.api.post("/rota-onizleme", json=TERCIHLER).json()["surusDk"], 60)
        self.assertEqual(len(self.istekler), 1)

    def test_secilen_adres_oturum_belirteciyle_cozulur(self):
        self.sahte_istek(google_cevabi)
        oturum = "oturum-12345678"
        oneri = self.api.post("/adres-ara", json={"metin": "Kadık", "oturum": oturum}).json()["oneriler"]
        self.assertEqual(oneri, [{"placeId": "ChIJ-ornek-yer", "metin": "[ADRES]"}])
        self.assertEqual(self.istekler[0][1]["sessionToken"], oturum)
        govde = TERCIHLER | {"nereden": "[ADRES]", "nereye": "[ADRES 2]",
                             "neredenYer": {"placeId": "ChIJ-bas-yeri", "oturum": oturum},
                             "nereyeYer": {"placeId": "ChIJ-son-yeri", "oturum": oturum}}
        yanit = self.api.post("/plan", json=govde)
        self.assertEqual(yanit.status_code, 200, yanit.text)
        self.assertIn(f"sessionToken={oturum}", self.istekler[1][0])

    def test_adres_anahtarsiz_bos_ve_bozuk_place_id_reddedilir(self):
        with mock.patch.dict(os.environ, {"GOOGLE_SERVER_KEY": ""}):
            self.assertEqual(self.api.post("/adres-ara", json={"metin": "Kadık", "oturum": "x" * 8}).json(),
                             {"oneriler": []})
        kotu = TERCIHLER | {"neredenYer": {"placeId": "../../baska-yol?a=1", "oturum": "x" * 8}}
        self.assertEqual(self.api.post("/plan", json=kotu).status_code, 422)


if __name__ == "__main__":
    unittest.main()
