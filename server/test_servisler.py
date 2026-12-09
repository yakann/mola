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


def _yer(no, boylam, enlem=40.0, ad="[YER]"):
    return {"id": f"ChIJ-ornek-{no}", "displayName": {"text": ad}, "location": {"latitude": enlem, "longitude": boylam},
            "primaryTypeDisplayName": {"text": "Lokanta"}}


class YolUstuTestleri(ServisTesti):
    # UZUN_ROTA ~587 km; 360 dk sürüş: 40 dk ≈ 65 km ≈ 0,76 boylam derecesi.
    GOVDE = {"cizgi": ortak.cizgi_yap(UZUN_ROTA), "surusDk": 360}

    def setUp(self):
        super().setUp()
        self.yerler = [_yer("sarjli", 29.4), _yer("sarjsiz", 29.2), _yer("uzakta", 29.3, enlem=40.2),
                       _yer("ileride", 33.0)]
        self.sahte_istek(lambda url, govde: {"places": self.yerler})
        istasyon = {"id": "a", "lat": 40.001, "lon": 29.4, "max_dc_kw": 150}
        main.app.dependency_overrides[main.istasyonlar] = lambda: [istasyon]

    def test_yemek_yalniz_ucuz_alanlar_ve_yakindakiler(self):
        yanit = self.api.post("/yakindaki-yemek", json=self.GOVDE | {"sarjDa": False}).json()
        self.assertEqual(yanit["kaynak"], "google")
        self.assertEqual([y["id"] for y in yanit["yerler"]], ["ChIJ-ornek-sarjsiz", "ChIJ-ornek-sarjli"])
        url, govde, basliklar = self.istekler[0]
        self.assertEqual(basliklar["X-Goog-FieldMask"], google_api.ARAMA_ALANLARI)
        for pahali in ("rating", "userRatingCount", "OpeningHours"):
            self.assertNotIn(pahali, basliklar["X-Goog-FieldMask"])
        self.assertTrue(govde["openNow"])
        # Google'a yalnızca önümüzdeki 40 dakikalık parça gider.
        parca = ortak.cizgi_coz(govde["searchAlongRouteParameters"]["polyline"]["encodedPolyline"])
        self.assertLess(parca[-1][1], 30.0)

    def test_sarj_da_olsun_yalniz_istasyonu_olanlar_ve_ikinci_kez_google_yok(self):
        self.api.post("/yakindaki-yemek", json=self.GOVDE | {"sarjDa": False})
        yerler = self.api.post("/yakindaki-yemek", json=self.GOVDE | {"sarjDa": True}).json()["yerler"]
        self.assertEqual([y["id"] for y in yerler], ["ChIJ-ornek-sarjli"])
        self.assertEqual(yerler[0]["sarj"]["kw"], 150)
        self.assertEqual(len(self.istekler), 1)  # aynı rota 10 dk bellekte

    def test_tuvalet_dort_tur_dort_istek_tekrarsiz(self):
        yanit = self.api.post("/tuvaletler", json=self.GOVDE).json()
        self.assertEqual(len(self.istekler), 4)
        self.assertEqual({i[1]["includedType"] for i in self.istekler},
                         {"gas_station", "rest_stop", "mosque", "shopping_mall"})
        idler = [y["id"] for y in yanit["yerler"]]
        self.assertEqual(len(idler), len(set(idler)))
        self.assertEqual([y["dakika"] for y in yanit["yerler"]], sorted(y["dakika"] for y in yanit["yerler"]))

    def test_sinir_dolunca_ornek(self):
        with mock.patch.dict(os.environ, {"GOOGLE_GUNLUK_SINIR": "0"}):
            self.assertEqual(self.api.post("/tuvaletler", json=self.GOVDE).json(), {"kaynak": "ornek", "yerler": []})
        self.assertEqual(self.istekler, [])

    def test_bozuk_cizgi_422(self):
        self.assertEqual(self.api.post("/tuvaletler", json={"cizgi": "bozuk ", "surusDk": 60}).status_code, 422)

    def test_puan_yalniz_yer_acilinca(self):
        self.sahte_istek(lambda url, govde: {"rating": 4.3, "userRatingCount": 120,
                                             "currentOpeningHours": {"openNow": True}})
        yanit = self.api.post("/yer", json={"placeId": "ChIJ-ornek-sarjli"}).json()
        self.assertEqual(yanit, {"puan": 4.3, "yorumSayisi": 120, "acik": True, "saatler": None})
        self.assertIn("rating", self.istekler[0][2]["X-Goog-FieldMask"])


if __name__ == "__main__":
    unittest.main()
