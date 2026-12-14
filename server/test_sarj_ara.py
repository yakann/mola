"""Yolda şarj arama: internete çıkılmaz."""

import unittest
from unittest import mock

from fastapi.testclient import TestClient

import main
import sinir
import ortak
from test_main import UZUN_ROTA, _istasyon

# 40. enlemde 0,1 boylam ≈ 8,5 km kuş uçuşu ≈ 11 km yol. Örnek araç: 1% ≈ 3,85 km.
ISTASYONLAR = [
    _istasyon("yakin", 29.1, kw=180, il="BURSA", ilce="Nilüfer"),
    _istasyon("orta", 29.2, kw=60),
    _istasyon("uzak", 31.0, kw=300, il="ESKİŞEHİR"),
    _istasyon("ac", 29.05, kw=0),
]


class SarjAramaTestleri(unittest.TestCase):
    def setUp(self):
        # Dinlenme molası test_yakit.py içinde sınanır; buradaki testler şarj duraklarına bakar.
        yama = mock.patch.object(main.yakit_plani, "EN_UZUN_SURUS_DK", 10**6)
        yama.start()
        self.addCleanup(yama.stop)
        sinir.sifirla()
        main.app.dependency_overrides[main.istasyonlar] = lambda: ISTASYONLAR
        main.app.dependency_overrides[main.fiyatlar] = lambda: {}
        main.app.dependency_overrides[main.rota_servisi] = lambda: lambda bas, son: (UZUN_ROTA[:3], 900)
        self.addCleanup(main.app.dependency_overrides.clear)
        self.api = TestClient(main.app)

    def ara(self, **govde):
        return self.api.post("/yakindaki-sarj", json={"konum": [40.0, 29.0], "bataryaYuzde": 18} | govde)

    def test_yalniz_yetisilen_hizli_istasyonlar_yakindan_uzaga(self):
        liste = self.ara().json()["istasyonlar"]
        self.assertEqual([s["id"] for s in liste], ["yakin", "orta"])  # AC ve 220 km ötedeki yok
        self.assertTrue(all(s["yeter"] and 10 <= s["varisYuzde"] < 18 for s in liste))

    def test_hicbirine_yetmiyorsa_en_yakinlar_uyariyla(self):
        liste = self.ara(bataryaYuzde=10).json()["istasyonlar"]
        self.assertEqual(liste[0]["id"], "yakin")
        self.assertTrue(all(not s["yeter"] for s in liste))

    def test_ad_ya_da_il_aramasi_uzaktakini_de_bulur(self):
        liste = self.ara(ara="eskisehir").json()["istasyonlar"]
        self.assertEqual([(s["id"], s["yeter"]) for s in liste], [("uzak", False)])

    def test_konum_yazarak(self):
        yanit = self.ara(konum=None, nereden="Bursa, Nilüfer")
        self.assertEqual(yanit.status_code, 200, yanit.text)
        self.assertAlmostEqual(yanit.json()["konum"]["lon"], 29.1)
        self.assertEqual(self.ara(konum=None, nereden="Bilinmezköy").status_code, 422)

    def test_istasyona_rota(self):
        yanit = self.api.post("/istasyona-rota",
                              json={"baslangic": [40.0, 29.0], "bitis": [40.0, 29.2], "bataryaYuzde": 18}).json()
        self.assertEqual(set(yanit), {"km", "surusDk", "cizgi", "varisYuzde", "yeter"})
        self.assertEqual(yanit["surusDk"], 15)
        self.assertTrue(yanit["yeter"])

    def test_kisa_rotanin_virajlari_korunur(self):
        # ~85 m'de bir köşe yapan 700 m'lik yol.
        zikzak = [[40.0 + (i % 2) * 0.0005, 29.0 + i * 0.001] for i in range(9)]
        main.app.dependency_overrides[main.rota_servisi] = lambda: lambda bas, son: (zikzak, 120)
        yanit = self.api.post("/istasyona-rota",
                              json={"baslangic": zikzak[0], "bitis": zikzak[-1], "bataryaYuzde": 50}).json()
        self.assertEqual(len(ortak.cizgi_coz(yanit["cizgi"])), len(zikzak))


if __name__ == "__main__":
    unittest.main()
