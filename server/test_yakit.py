"""Yakıt molaları, dinlenme molası ve fiyat bülteni: internetsiz, sahte veriyle."""

import json
import os
import tempfile
import unittest
from datetime import date, datetime
from unittest import mock

from fastapi.testclient import TestClient

import il
import main
import osm_istasyon
import sinir
import yakit
import yakit_fiyat
import yol_ustu
from test_main import ISTASYONLAR, TERCIHLER, UZUN_ROTA

# 40 L, 8 L/100 km: dolu depo 500 km, yüzde başına 5 km.
ARAC = yakit.YakitAraci(yakitTipi="benzin", depoL=40, tuketimL100=8)


def _ist(no, km, lpg=None, marka="Opet", sapma=0.0):
    return {"id": no, "name": f"İstasyon {no}", "brand": marka, "route_km": km, "detour_km": sapma, "lpg": lpg,
            "city": "BOLU", "lat": 40.0, "lon": 29.0 + km / 85}


def _secilen(sonuc):
    return [m["istasyon"]["id"] for m in sonuc[0]]


class Molalar(unittest.TestCase):
    def test_depo_yuzde_20nin_altina_inmeden_mola(self):
        # %50 ile menzil (50-20)*5 = 150 km; 160'taki istasyon seçilemez.
        sonuc = yakit.molalar([_ist("a", 140), _ist("b", 160), _ist("c", 450)], 500, ARAC, 50)
        self.assertEqual(_secilen(sonuc), ["a"])
        self.assertGreaterEqual(sonuc[0][0]["varis"], yakit.PAY_YUZDE)
        self.assertEqual(sonuc[1], 28)  # dolumdan sonra 360 km: 100 - 72

    def test_yetiyorsa_mola_yok(self):
        self.assertEqual(yakit.molalar([_ist("a", 100)], 300, ARAC, 100), ([], 40, None))

    def test_yetisilemezse_hata(self):
        with self.assertRaises(yakit.Yetmiyor) as h:
            yakit.molalar([_ist("a", 200)], 500, ARAC, 50)
        self.assertTrue(h.exception.ilk)

    def test_yedek_onde_ya_da_sonra_menzil_icinde(self):
        m = yakit.molalar([_ist("a", 100), _ist("b", 140), _ist("c", 400)], 500, ARAC, 50)[0][0]
        self.assertEqual((m["istasyon"]["id"], m["yedek"]["id"]), ("b", "a"))

    def test_en_ucuz_aciksa_penceredeki_ucuz(self):
        fiyat = {"a": 50.0, "b": 60.0}
        istasyonlar = [_ist("a", 110), _ist("b", 145)]
        self.assertEqual(_secilen(yakit.molalar(istasyonlar, 500, ARAC, 50)), ["b"])  # yolun doğal yeri
        self.assertEqual(_secilen(yakit.molalar(istasyonlar, 500, ARAC, 50, lambda s: fiyat[s["id"]])), ["a"])

    def test_lpg_yalnizca_otogazi_bilinen(self):
        liste = [_ist("yok", 1, False), _ist("bilinmiyor", 2, marka="Termo"), _ist("var", 3, True),
                 _ist("aday", 4, marka="Petrol Ofisi")]
        self.assertEqual([s["id"] for s in yakit.uygun(liste, "lpg")], ["var", "aday"])
        self.assertEqual(len(yakit.uygun(liste, "benzin")), 4)

    def test_lpg_once_kayitli_yoksa_aday_yedek_hep_kayitli(self):
        lpg = yakit.YakitAraci(yakitTipi="lpg", depoL=40, tuketimL100=8)
        # Menzil 150 km (yedek 175 km).
        self.assertEqual(_secilen(yakit.molalar([_ist("kayitli", 100, True), _ist("aday", 145)], 400, lpg, 50)),
                         ["kayitli"])
        m = yakit.molalar([_ist("aday", 140), _ist("aday2", 120), _ist("kayitli", 170, True)], 400, lpg, 50)[0][0]
        self.assertEqual((m["istasyon"]["id"], m["yedek"]["id"]), ("aday", "kayitli"))
        self.assertFalse(m["yedek_benzinle"])
        # Kayıtlı yedek LPG menzilinin dışında: ancak benzin deposu girildiyse gösterilir.
        liste = [_ist("aday", 140), _ist("uzak", 300, True)]
        self.assertIsNone(yakit.molalar(liste, 400, lpg, 50)[0][0]["yedek"])
        m = yakit.molalar(liste, 400, lpg.model_copy(update={"benzinDepoL": 40}), 50)[0][0]
        self.assertEqual((m["istasyon"]["id"], m["yedek"]["id"], m["yedek_benzinle"]), ("aday", "uzak", True))

    def test_lpg_benzin_yedegi_her_boslukta_yeniden_dolmaz(self):
        # LPG payıyla 240 km, benzin yedeği 200 km. 420 km'lik her boşluk 180 km benzin ister.
        lpg = yakit.YakitAraci(yakitTipi="lpg", depoL=30, tuketimL100=10, benzinDepoL=40)
        liste = [_ist(ad, km, True) for ad, km in (("a", 200), ("b", 620), ("c", 1040), ("d", 1460))]
        with self.assertRaises(yakit.Yetmiyor):
            yakit.molalar(liste, 1500, lpg, 100)
        sonuc = yakit.molalar(liste[:2], 700, lpg, 100)  # tek boşluk yedeğe sığar
        self.assertEqual(_secilen(sonuc), ["a", "b"])
        self.assertIn("440. km", sonuc[2])

    def test_lpg_yetmezse_benzin_deposu_hesaba_katilir(self):
        lpg = yakit.YakitAraci(yakitTipi="lpg", depoL=40, tuketimL100=8)
        liste = [_ist("uzak", 250, True)]
        with self.assertRaises(yakit.Yetmiyor):
            yakit.molalar(liste, 500, lpg, 50)
        # Benzin 40 L, yarısı: +250 km.
        sonuc = yakit.molalar(liste, 500, lpg.model_copy(update={"benzinDepoL": 40}), 50)
        self.assertEqual(_secilen(sonuc), ["uzak"])
        self.assertIn("benzine geçmen gerekebilir", sonuc[2])


class Dinlenme(unittest.TestCase):
    def test_135_dakikadan_uzun_aralik_bolunur(self):
        d = yakit.dinlenme_ekle([], 500, 360)
        self.assertEqual([m["yolKm"] for m in d], [167, 333])
        self.assertEqual(d[0]["dinlenme"]["dakika"], 15)

    def test_mola_zaten_varsa_eklenmez(self):
        duraklar = [{"id": "s", "tur": "sarj", "yolKm": 250}]
        self.assertEqual(yakit.dinlenme_ekle(duraklar, 500, 260), duraklar)


class Tesis(unittest.TestCase):
    TESIS = _ist("tesis", 180) | {"tur": "services", "name": None, "detour_km": 0.1}
    BENZINLIK = _ist("pompa", 165)

    def sec(self, sapmalar, tesisler=None):
        return yakit.tesis_sec([167], [self.TESIS] if tesisler is None else tesisler, [self.BENZINLIK],
                               lambda l: {s["id"]: (sapmalar[s["id"]], 1) for s in l if s["id"] in sapmalar})[0]

    def test_once_tesis_sonra_istasyon_sonra_yok(self):
        self.assertEqual(self.sec({})[0]["id"], "tesis")
        self.assertEqual(self.sec({"tesis": 25})[1], "istasyon")  # karşı şerit atlanır
        self.assertEqual(self.sec({}, [])[1], "istasyon")
        self.assertIsNone(self.sec({"tesis": 25, "pompa": 25}))
        self.assertEqual(yakit.tesis_sec([400], [self.TESIS], [self.BENZINLIK], lambda l: {}), [None])  # pencere dışı

    def test_mola_gercek_adla_ya_da_notla(self):
        d = yakit.dinlenme_ekle([], 334, 240, lambda km: [(self.TESIS, "tesis")])[0]
        self.assertEqual((d["ad"], d["yolKm"], d["dinlenme"]["yer"]), ("Dinlenme tesisi", 180, "tesis"))
        self.assertIsNone(yakit.dinlenme_ekle([], 334, 240, lambda km: [None])[0]["dinlenme"]["yer"])


class Il(unittest.TestCase):
    def test_plaka_eslemesi_81_il(self):
        self.assertEqual((len(il.ILLER), len(set(il.ILLER))), (81, 81))
        for plaka, ad in ((1, "Adana"), (6, "Ankara"), (33, "Mersin"), (34, "İstanbul"), (67, "Zonguldak"),
                          (81, "Düzce")):
            self.assertEqual(il.ILLER[plaka - 1], ad)
        # Fiyat tablosu il adını _sade ile eşler: büyük yazım aynı anahtarı vermeli.
        for ad in il.ILLER:
            self.assertEqual(yakit_fiyat._sade(il.buyuk(ad)), yakit_fiyat._sade(ad), ad)

    def test_nokta_poligon_delik_ve_yedek(self):
        kare = lambda a, b: [(a, a), (a, b), (b, b), (b, a), (a, a)]
        sinirlar = [{"il": "BOLU", "halkalar": [kare(40, 41), kare(40.4, 40.6)]}]
        self.assertEqual(il.il_bul(40.2, 40.2, sinirlar), "BOLU")
        self.assertIsNone(il.il_bul(40.5, 40.5, sinirlar))  # delik
        self.assertIsNone(il.il_bul(42, 40.5, sinirlar))
        liste = [{"lat": 40.2, "lon": 40.2}, {"lat": 42, "lon": 40}]
        osm_istasyon.il_ekle(liste, [{"lat": 42, "lon": 40.1, "city": "SİNOP"}], sinirlar)
        self.assertEqual([s["city"] for s in liste], ["BOLU", "SİNOP"])

    def test_sadelestirme_koseyi_tutar(self):
        self.assertEqual(il.sadelestir([(0, 0), (0, 0.5), (0, 1), (1, 1)]), [(0, 0), (0, 1), (1, 1)])


class Fiyat(unittest.TestCase):
    PETROL = {"statusCode": 200, "data": [
        {"YakitTipi": "Kurşunsuz Benzin 95 Oktan", "Il": "BOLU", "OrtalamaFiyat": 70.0,
         "GecerlilikTarihi": "2026-12-13T00:00:00Z", "Marka": "OPET PETROLCÜLÜK"},
        {"YakitTipi": "Kurşunsuz Benzin 95 Oktan", "Il": "BOLU", "OrtalamaFiyat": 74.0,
         "GecerlilikTarihi": "2026-12-13T00:00:00Z", "Marka": "SHELL"},
        {"YakitTipi": "Motorin", "Il": "BOLU", "OrtalamaFiyat": 80.0,
         "GecerlilikTarihi": "2026-12-13T00:00:00Z", "Marka": "SHELL"},
        {"YakitTipi": "Gazyağı", "Il": "BOLU", "OrtalamaFiyat": 60.0,
         "GecerlilikTarihi": "2026-12-13T00:00:00Z", "Marka": "SHELL"},
    ]}

    def tablo(self, bugun=date(2026, 12, 14)):
        return yakit_fiyat.tablo({"iller": {"14": {"petrol": yakit_fiyat.ayristir(self.PETROL)}}}, bugun)

    def test_ayristirma(self):
        satirlar = yakit_fiyat.ayristir(self.PETROL)
        self.assertEqual([s["urun"] for s in satirlar], ["benzin", "benzin", "dizel"])
        self.assertEqual(satirlar[0]["tarih"], "2026-12-13")
        self.assertEqual(yakit_fiyat.ayristir(None), [])
        self.assertEqual(yakit_fiyat.urun("Otogaz LPG"), "lpg")

    def test_il_marka_sonra_il_ortalamasi_sonra_yok(self):
        t = self.tablo()
        self.assertEqual(yakit_fiyat.bul(t, "BOLU", "Opet", "benzin")["fiyatTlL"], 70.0)
        ort = yakit_fiyat.bul(t, "BOLU", "Bilinmeyen", "hibrit")
        self.assertEqual((ort["fiyatTlL"], ort["fiyatKaynagi"]), (72.0, "il"))
        self.assertEqual(yakit_fiyat.bul(t, "DÜZCE", "Opet", "benzin"), {"fiyatTlL": None})
        self.assertEqual(yakit_fiyat.bul(t, "BOLU", "Opet", "lpg"), {"fiyatTlL": None})

    def test_eski_fiyat_gosterilmez(self):
        self.assertEqual(self.tablo(date(2027, 1, 14)), {})

    def test_il_gunde_bir_kez_sorulur_hatada_servis_durur(self):
        istekler = []

        def sahte(servis, govde):
            istekler.append(servis)
            if servis.startswith("lpg"):
                raise OSError("429")
            return self.PETROL

        with tempfile.TemporaryDirectory() as k, mock.patch.object(yakit_fiyat, "YOL", os.path.join(k, "f.json")):
            yakit_fiyat.cek([14, 34], date(2026, 12, 14), sahte)
            yakit_fiyat.cek([14, 34], date(2026, 12, 14), sahte)
            self.assertEqual(len(istekler), 3)  # iki petrol, bir lpg
            sirada = yakit_fiyat.siradaki_iller(yakit_fiyat.oku(), 81)
            self.assertEqual(sirada[-2:], [34, 14])
        self.assertGreaterEqual(yakit_fiyat.GUNLUK_IL * yakit_fiyat.ESKI_GUN, 81)


class Osm(unittest.TestCase):
    def test_istasyon_ve_il(self):
        s = osm_istasyon.istasyon("osm-n1", {"amenity": "fuel", "brand": "Opet", "fuel:lpg": "yes"}, 40.7, 31.6)
        self.assertEqual((s["name"], s["lpg"]), ("Opet", True))
        self.assertIsNone(osm_istasyon.istasyon("x", {"amenity": "fuel", "access": "private"}, 40, 30))
        d = osm_istasyon.dinlenme_yeri("osm-w1", {"highway": "services", "toilets": "yes"}, 40, 30)
        self.assertEqual((d["tur"], d["toilets"]), ("services", "yes"))
        self.assertIsNone(osm_istasyon.dinlenme_yeri("x", {"highway": "primary"}, 40, 30))
        osm_istasyon.il_ekle([s], [{"lat": 40.73, "lon": 31.61, "city": "BOLU"},
                                   {"lat": 41.0, "lon": 29.0, "city": "İSTANBUL"}])
        self.assertEqual(s["city"], "BOLU")


# Rota ~579 km, batıdan doğuya.
BENZINLIKLER = [_ist(f"y{km}", km, lpg=True) for km in (90, 100, 200, 300, 400, 500)]


class Api(unittest.TestCase):
    def setUp(self):
        sinir.sifirla()
        o = main.app.dependency_overrides
        o[main.istasyonlar] = lambda: ISTASYONLAR
        o[main.yakit_istasyonlari] = lambda: lambda: BENZINLIKLER
        o[main.yakit_fiyatlari] = lambda: {}
        o[main.dinlenme_yerleri] = lambda: lambda: []
        o[main.rota_servisi] = lambda: lambda *a: (UZUN_ROTA, 6 * 3600)
        o[main.simdi] = lambda: datetime(2026, 12, 14, 8, 0)
        o[main.fiyatlar] = lambda: {}
        o[main.hava_servisi] = lambda: lambda *a: 20.0
        o[main.sapma_servisi] = lambda: []
        o[main.otogaz_servisi] = lambda: lambda s: False
        o[main.gezi_servisi] = lambda: lambda *a: None
        self.addCleanup(o.clear)
        self.api = TestClient(main.app)

    def plan(self, yakit_araci, **ek):
        return self.api.post("/plan", json={**TERCIHLER, "yakit": yakit_araci, "cikisYuzde": 50, **ek})

    def test_yakit_plani(self):
        yanit = self.plan({"yakitTipi": "benzin", "depoL": 50, "tuketimL100": 6.5})
        self.assertEqual(yanit.status_code, 200, yanit.text)
        p = yanit.json()
        molalar = [d for d in p["duraklar"] if d["tur"] == "yakit"]
        self.assertEqual(len(molalar), 1)
        d = molalar[0]
        self.assertGreaterEqual(d["yakit"]["baslangicYuzde"], 20)
        self.assertIsNone(d["yakit"]["fiyatTlL"])
        self.assertIn("yedek", d)
        self.assertIsNone(p["yakitTutariTl"])
        self.assertIn("dinlenme", [x["tur"] for x in p["duraklar"]])  # 396 dk sürüş
        self.assertNotIn("sarj", json.dumps(p["duraklar"]))

    def test_lpg_dogrulama_en_cok_iki_istek(self):
        sorulan = []
        adaylar = [_ist(f"a{km}", km) for km in range(50, 560, 30)]
        main.app.dependency_overrides[main.yakit_istasyonlari] = lambda: lambda: adaylar
        main.app.dependency_overrides[main.otogaz_servisi] = lambda: lambda s: not sorulan.append(s["id"]) and len(sorulan) == 1
        p = self.plan({"yakitTipi": "lpg", "depoL": 30, "tuketimL100": 10}).json()
        durumlar = [d["yakit"]["lpg"] for d in p["duraklar"] if d["tur"] == "yakit"]
        self.assertGreater(len(durumlar), 2)
        self.assertEqual(len(sorulan), 2)
        self.assertEqual(durumlar[:2], ["google", "dogrulanmadi"])

    def test_google_adinda_otogaz_yalnizca_ayni_noktada(self):
        def dogrula(*yerler):
            with mock.patch.object(yol_ustu.google_api, "yakindaki_otogaz", return_value=list(yerler)):
                return yol_ustu.otogaz_dogrula({"lat": 40, "lon": 30})

        self.assertTrue(dogrula(("Opet - AYGAZ Otogaz", 40.0003, 30)))   # ~33 m
        self.assertFalse(dogrula(("Opet", 40.0003, 30)))
        self.assertFalse(dogrula(("Aygaz Otogaz", 40.0012, 30)))         # ~130 m: komşu ya da karşı yön

    def test_depo_yetmiyor(self):
        yanit = self.plan({"yakitTipi": "dizel", "depoL": 50, "tuketimL100": 6}, cikisYuzde=15)
        self.assertEqual(yanit.status_code, 422)
        self.assertEqual(yanit.json()["detail"]["kod"], "yakit-yetmiyor")

    def test_depo_ve_tuketim_zorunlu(self):
        self.assertEqual(self.plan({"yakitTipi": "benzin"}).status_code, 422)

    def test_onizleme_ve_yakit_bul(self):
        arac = {"yakitTipi": "benzin", "depoL": 50, "tuketimL100": 6.5}
        o = self.api.post("/rota-onizleme", json={"nereden": "İstanbul, Kadıköy", "nereye": "Antalya, Kaleiçi",
                                                  "yakit": arac, "cikisYuzde": 50}).json()
        self.assertEqual((o["yakitSayisi"], o["sarjSayisi"]), (1, 0))
        y = self.api.post("/yakindaki-yakit", json={"konum": [40.0, 29.0], "depoYuzde": 40, "yakit": arac}).json()
        self.assertEqual(y["istasyonlar"][0]["id"], "y90")
        self.assertTrue(y["istasyonlar"][0]["yeter"])


if __name__ == "__main__":
    unittest.main()
