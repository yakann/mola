"""Dış servis katmanı testleri: internete çıkılmaz, istekler sahte."""

import os
import tempfile
import unittest
from unittest import mock

from fastapi.testclient import TestClient

import fiyat
import google_api
import main
import sinir
import ortak
import tomtom_api
import yol_ustu
from test_main import ISTASYONLAR, TERCIHLER, UZUN_ROTA


class ServisTesti(unittest.TestCase):
    """Sahte anahtar, geçici sayaç dosyası, boş bellek."""

    def setUp(self):
        # Dinlenme molası test_yakit.py içinde sınanır; buradaki testler şarj duraklarına bakar.
        yama = mock.patch.object(main.yakit_plani, "EN_UZUN_SURUS_DK", 10**6)
        yama.start()
        self.addCleanup(yama.stop)
        sinir.sifirla()
        gecici = tempfile.TemporaryDirectory()
        self.addCleanup(gecici.cleanup)
        for yama in (mock.patch.object(ortak, "SAYAC_YOLU", os.path.join(gecici.name, "sayac.json")),
                     mock.patch.dict(os.environ, {"GOOGLE_SERVER_KEY": "sahte", "TOMTOM_KEY": "sahte"})):
            yama.start()
            self.addCleanup(yama.stop)
        ortak.bellegi_bosalt()
        self.addCleanup(ortak.bellegi_bosalt)
        main.app.dependency_overrides[main.istasyonlar] = lambda: ISTASYONLAR
        main.app.dependency_overrides[main.hava_servisi] = lambda: lambda *a: 20.0  # gerçek hava sorulmaz
        main.app.dependency_overrides[main.sapma_servisi] = lambda: []
        main.app.dependency_overrides[main.gezi_servisi] = lambda: lambda *a: None  # GeziTestleri'nde ayrıca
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
        # Dinlenme molası test_yakit.py içinde sınanır; buradaki testler şarj duraklarına bakar.
        yama = mock.patch.object(main.yakit_plani, "EN_UZUN_SURUS_DK", 10**6)
        yama.start()
        self.addCleanup(yama.stop)
        sinir.sifirla()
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
        self.assertEqual(yanit, {"puan": 4.3, "yorumSayisi": 120, "acik": True, "saatler": None, "sapmaDk": None})
        self.assertIn("rating", self.istekler[0][2]["X-Goog-FieldMask"])


def _olay(no, tur, noktalar, gecikme=None):
    return {"geometry": {"type": "LineString", "coordinates": [[lon, lat] for lat, lon in noktalar]},
            "properties": {"id": no, "iconCategory": tur, "delay": gecikme, "from": "[A]", "to": "[B]"}}


class TrafikTestleri(ServisTesti):
    GOVDE = {"cizgi": ortak.cizgi_yap(UZUN_ROTA)}

    def sahte_tomtom(self, olaylar):
        self.adresler = []

        def al(url, govde=None, basliklar=None):
            self.adresler.append(url)
            if olaylar is None:
                raise ortak.ServisYok
            return {"incidents": olaylar}

        yama = mock.patch.object(tomtom_api, "istek", al)
        yama.start()
        self.addCleanup(yama.stop)

    def test_yalniz_rotadaki_olaylar_ve_15_dk_icinde_tek_istek(self):
        self.sahte_tomtom([
            _olay("calisma", 9, [(40.0, 29.5), (40.0, 29.52)], gecikme=300),
            _olay("kaza", 1, [(40.0, 29.2), (40.0, 29.21)]),
            _olay("yan-yol", 9, [(40.0, 29.3), (40.1, 29.3)]),   # yalnızca kesip geçiyor
            _olay("sis", 2, [(40.0, 29.4), (40.0, 29.41)]),      # istenmeyen tür
        ])
        for _ in range(2):
            yanit = self.api.post("/yol-uyarilari", json=self.GOVDE).json()
        self.assertEqual(yanit["kaynak"], "tomtom")
        self.assertEqual([(u["id"], u["tur"], u["gecikmeDk"]) for u in yanit["uyarilar"]],
                         [("kaza", "kaza", None), ("calisma", "calisma", 5)])
        self.assertEqual(len(self.adresler), 1)

    def test_hata_da_15_dk_saklanir(self):
        self.sahte_tomtom(None)
        for _ in range(3):
            self.assertEqual(self.api.post("/yol-uyarilari", json=self.GOVDE).json(),
                             {"kaynak": "yok", "uyarilar": []})
        self.assertEqual(len(self.adresler), 1)

    def test_kutu_tomtom_sinirini_asmaz(self):
        capraz = [[40.0 - i * 0.02, 29.0 + i * 0.03] for i in range(200)]
        parca = tomtom_api._onumuzdeki_parca(capraz, 0)
        self.assertLessEqual(tomtom_api._kutu(parca)[1], tomtom_api.EN_BUYUK_ALAN_KM2)


class FiyatTestleri(unittest.TestCase):
    def test_depodaki_tablo_okunur(self):
        tablo = fiyat.tablo()
        self.assertGreaterEqual(len(tablo), 10)
        for kayit in tablo.values():
            self.assertEqual(set(kayit), {"marka", "acTlKwh", "dcTlKwh", "sonDogrulama"})

    def test_fiyat_yalniz_tarihle_birlikte(self):
        tablo = {"zes": {"dcTlKwh": 2.0, "sonDogrulama": "2026-12-10"},
                 "trugo": {"dcTlKwh": 2.0, "sonDogrulama": None},
                 "otojet": {"dcTlKwh": "2", "sonDogrulama": "2026-12-10"}}
        self.assertEqual(fiyat.bul(tablo, "ZES"), {"fiyatTlKwh": 2.0, "fiyatTarihi": "2026-12-10"})
        for marka in ("Trugo", "Otojet", "bilinmeyen", None):
            self.assertEqual(fiyat.bul(tablo, marka), {"fiyatTlKwh": None}, marka)


class PlanFiyatTestleri(ServisTesti):
    def setUp(self):
        # Dinlenme molası test_yakit.py içinde sınanır; buradaki testler şarj duraklarına bakar.
        yama = mock.patch.object(main.yakit_plani, "EN_UZUN_SURUS_DK", 10**6)
        yama.start()
        self.addCleanup(yama.stop)
        sinir.sifirla()
        super().setUp()
        os.environ["GOOGLE_SERVER_KEY"] = ""
        main.app.dependency_overrides[main.rota_servisi] = lambda: lambda bas, son: (UZUN_ROTA, 6 * 3600)

    def test_fiyat_varsa_durakta_ve_toplamda(self):
        main.app.dependency_overrides[main.sapma_servisi] = lambda: []
        main.app.dependency_overrides[main.fiyatlar] = lambda: {
            "[marka]": {"dcTlKwh": 10, "sonDogrulama": "2026-12-10"}}
        p = self.api.post("/plan", json=TERCIHLER).json()
        sarj = [d["sarj"] for d in p["duraklar"] if "sarj" in d]
        self.assertTrue(all(s["fiyatTlKwh"] == 10 and s["fiyatTarihi"] == "2026-12-10" for s in sarj))
        kwh = sum((s["bitisYuzde"] - s["baslangicYuzde"]) / 100 * 77 for s in sarj)
        self.assertEqual(p["sarjTutariTl"], round(kwh * 10))

    def test_fiyat_yoksa_null(self):
        main.app.dependency_overrides[main.sapma_servisi] = lambda: []
        main.app.dependency_overrides[main.fiyatlar] = lambda: {}
        p = self.api.post("/plan", json=TERCIHLER).json()
        self.assertIsNone(p["sarjTutariTl"])
        self.assertTrue(all(d["sarj"]["fiyatTlKwh"] is None for d in p["duraklar"] if "sarj" in d))


class GeceYemegiTestleri(ServisTesti):
    def test_gece_tesis_ve_istasyon_aranir_acik_suzgeci_yok(self):
        yer = {"id": "ChIJ-tesis-ornek", "displayName": {"text": "Tesis"},
               "location": {"latitude": 40.0, "longitude": 29.2}}
        self.sahte_istek(lambda url, govde: {"places": [yer]})
        govde = {"cizgi": ortak.cizgi_yap(UZUN_ROTA), "surusDk": 360, "sarjDa": False, "gece": True}
        yanit = self.api.post("/yakindaki-yemek", json=govde).json()
        self.assertEqual([y["id"] for y in yanit["yerler"]], ["ChIJ-tesis-ornek"])  # iki aramada da çıktı: bir kez
        self.assertEqual(sorted(g["includedType"] for _, g, _ in self.istekler), ["gas_station", "rest_stop"])
        self.assertFalse(any("openNow" in g for _, g, _ in self.istekler))
        self.istekler.clear()
        self.api.post("/yakindaki-yemek", json=govde | {"gece": False})
        self.assertEqual([(g["includedType"], g.get("openNow")) for _, g, _ in self.istekler], [("restaurant", True)])


def _gezi_yeri(kimlik, tur, boylam, enlem=40.0):
    return {"id": kimlik, "displayName": {"text": f"Yer {kimlik}"}, "types": [tur, "point_of_interest"],
            "location": {"latitude": enlem, "longitude": boylam}}


class GeziTestleri(ServisTesti):
    """Rota 29.0 → 35.8; ortası 32.4."""

    def ara(self, yerler, *sapmalar):
        """sapmalar: sıralı adayların dakikası. Sahte rota servisi A → yer bacağına ekler."""
        self.sahte_istek(lambda url, govde: {"places": yerler})
        self.rota_cagrilari = []

        def rota(noktalar):
            self.rota_cagrilari.append(noktalar)
            bacaklar = [(600.0, 5000.0)] * (len(noktalar) - 1)
            for i, dk in enumerate(sapmalar):
                bacaklar[5 * i] = (600.0 + dk * 60, 5000.0 + dk * 1000)
            bacaklar[2::5] = [(0.0, 0.0)] * len(bacaklar[2::5])
            return [(sn if i % 5 != 3 else 1200.0, m if i % 5 != 3 else 10000.0) for i, (sn, m) in enumerate(bacaklar)]

        return yol_ustu.gezi(UZUN_ROTA, [rota])

    def test_ortaya_en_yakin_ve_sapmasi_uygun_tek_istekle(self):
        yerler = [_gezi_yeri("uzak", "museum", 33.0), _gezi_yeri("orta", "museum", 32.4),
                  _gezi_yeri("yakin", "park", 32.6), _gezi_yeri("otel", "hotel", 32.4),
                  _gezi_yeri("bastaki", "museum", 29.5)]
        g = self.ara(yerler, 25, 12, 1)  # sıra: orta, yakin, uzak; ortadakinin sapması uzun
        self.assertEqual((g["id"], g["sapmaDk"], g["geziDk"]), ("yakin", 12, 20))
        self.assertAlmostEqual(g["ek_km"], 12)
        self.assertEqual((len(self.istekler), len(self.rota_cagrilari)), (1, 1))
        url, govde, basliklar = self.istekler[0]
        self.assertEqual(basliklar["X-Goog-FieldMask"], "places.id,places.displayName,places.location,places.types")
        self.assertLess(len(govde["searchAlongRouteParameters"]["polyline"]["encodedPolyline"]), 200)

    def test_uygun_yoksa_none_anahtar_yoksa_servis_yok(self):
        self.assertIsNone(self.ara([_gezi_yeri("orta", "museum", 32.4)], 21))
        ortak.bellegi_bosalt()
        self.assertIsNone(self.ara([]))
        self.assertEqual(self.rota_cagrilari, [])
        ortak.bellegi_bosalt()
        os.environ.pop("GOOGLE_SERVER_KEY")
        self.assertFalse(google_api.kullanilabilir())
        with self.assertRaises(ortak.ServisYok):
            yol_ustu.gezi(UZUN_ROTA, [])


if __name__ == "__main__":
    unittest.main()
