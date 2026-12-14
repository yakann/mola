"""Hız sınırı, girdi sınırları, CORS ve hata mesajları. İnternet yok."""

import os
import unittest
from unittest import mock

from fastapi.testclient import TestClient

import main
import sinir
from ortak import cizgi_yap
from test_main import TERCIHLER, UZUN_ROTA


class SinirTestleri(unittest.TestCase):
    def setUp(self):
        # Dinlenme molası test_yakit.py içinde sınanır; buradaki testler şarj duraklarına bakar.
        yama = mock.patch.object(main.yakit_plani, "EN_UZUN_SURUS_DK", 10**6)
        yama.start()
        self.addCleanup(yama.stop)
        sinir.sifirla()
        self.addCleanup(sinir.sifirla)
        self.addCleanup(main.app.dependency_overrides.clear)
        main.app.dependency_overrides[main.istasyonlar] = lambda: []
        self.api = TestClient(main.app)

    def test_genel_sinir_429_turkce_ve_cors_baslikli(self):
        for _ in range(sinir.GENEL_DK):
            self.assertEqual(self.api.post("/stations/corridor", json={}).status_code, 422)
        yanit = self.api.post("/stations/corridor", json={}, headers={"Origin": "http://localhost:8081"})
        self.assertEqual(yanit.status_code, 429)
        self.assertIn("tekrar dene", yanit.json()["detail"])
        self.assertIn("Retry-After", yanit.headers)
        self.assertEqual(yanit.headers["access-control-allow-origin"], "http://localhost:8081")

    def test_plan_dakikada_10_google_gunde_100(self):
        for yol, adet, sure in (("/plan", 10, 60), ("/yer", 100, 86400)):
            sinir.sifirla()
            # 61'er saniye arayla: genel dakika sınırına takılmadan.
            ara = 61 if yol == "/yer" else 1
            for n in range(adet):
                self.assertIsNone(sinir.asildi("1.1.1.1", yol, n * ara), (yol, n))
            son = adet * ara
            self.assertIsNotNone(sinir.asildi("1.1.1.1", yol, son))
            self.assertIsNone(sinir.asildi("2.2.2.2", yol, son))     # başka IP etkilenmez
            self.assertIsNone(sinir.asildi("1.1.1.1", yol, son + sure))  # süre dolunca açılır

    def test_plan_gunde_60_ortak(self):
        for n in range(sinir.PLAN_GUN):
            self.assertIsNone(sinir.asildi("1.1.1.1", ["/plan", "/rota-onizleme"][n % 2], n * 61))
        an = sinir.PLAN_GUN * 61
        self.assertIn("Yarın", sinir.asildi("1.1.1.1", "/plan", an)[0])
        self.assertIsNone(sinir.asildi("2.2.2.2", "/plan", an))
        self.assertIsNone(sinir.asildi("1.1.1.1", "/plan", 86400))

    def test_sarj_uclari_google_kovasinda(self):
        for n in range(sinir.GOOGLE_GUN):
            sinir.asildi("1.1.1.1", ["/yakindaki-sarj", "/istasyona-rota"][n % 2], n * 61)
        for yol in ("/yakindaki-sarj", "/istasyona-rota", "/yer"):
            self.assertIsNotNone(sinir.asildi("1.1.1.1", yol, sinir.GOOGLE_GUN * 61), yol)

    def test_google_uclari_ortak_sayilir(self):
        for n in range(sinir.GOOGLE_GUN):
            sinir.asildi("1.1.1.1", ["/adres-ara", "/tuvaletler"][n % 2], n * 61)
        self.assertIsNotNone(sinir.asildi("1.1.1.1", "/yakindaki-yemek", 100 * 61))
        self.assertIsNone(sinir.asildi("1.1.1.1", "/stations/corridor", 100 * 61))

    def test_x_forwarded_for_yalniz_guvenilir_vekilden(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            self.assertEqual(sinir.istemci_ip("10.0.0.1", "9.9.9.9"), "10.0.0.1")
        with mock.patch.dict(os.environ, {"MOLA_GUVENILIR_VEKIL": "10.0.0.1"}):
            # İstemcinin uydurduğu ilk adres değil, vekilin eklediği son adres.
            self.assertEqual(sinir.istemci_ip("10.0.0.1", "1.2.3.4, 9.9.9.9"), "9.9.9.9")
            self.assertEqual(sinir.istemci_ip("5.5.5.5", "9.9.9.9"), "5.5.5.5")

    def test_turkiye_disi_koordinat_422(self):
        for govde in ({"konum": [52.5, 13.4], "bataryaYuzde": 50}, {"konum": [40.0, 60.0], "bataryaYuzde": 50}):
            yanit = self.api.post("/yakindaki-sarj", json=govde)
            self.assertEqual(yanit.status_code, 422)
            self.assertIn("Türkiye", yanit.json()["detail"])
        yanit = self.api.post("/tuvaletler", json={"cizgi": cizgi_yap([[52.5, 13.4], [52.6, 13.5]]), "surusDk": 60})
        self.assertEqual(yanit.status_code, 422)

    def test_uzun_metin_ve_cok_noktali_cizgi_422(self):
        yanit = self.api.post("/plan", json={**TERCIHLER, "nereden": "a" * 201})
        self.assertEqual(yanit.status_code, 422)
        self.assertNotIn("aaa", yanit.text)  # gönderilen değer geri yazılmaz
        cizgi = cizgi_yap(UZUN_ROTA[:2] * (main.EN_COK_CIZGI_NOKTASI // 2 + 1))
        self.assertLessEqual(len(cizgi), 100_000)
        self.assertEqual(self.api.post("/yol-uyarilari", json={"cizgi": cizgi}).status_code, 422)

    def test_cors_uretimde_yalniz_liste(self):
        self.assertEqual(main.cors_ayari("https://a.example, https://b.example"),
                         {"allow_origins": ["https://a.example", "https://b.example"]})
        self.assertIn("localhost", main.cors_ayari("")["allow_origin_regex"])

    def test_beklenmeyen_hata_ayrinti_sizdirmaz(self):
        def patla():
            raise RuntimeError("gizli-anahtar /Users/x/yol")

        main.app.dependency_overrides[main.istasyonlar] = patla
        with mock.patch("builtins.print") as yaz:
            yanit = self.api.post("/yakindaki-sarj", json={"nereden": "x", "bataryaYuzde": 50})
        self.assertEqual(yanit.status_code, 500)
        self.assertNotIn("gizli", yanit.text + str(yaz.call_args_list))


if __name__ == "__main__":
    unittest.main()
