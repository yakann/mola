"""Kalkış saati, hava, soğuk/ılık tüketim, şarj süresi, soket süzme. İnternete çıkılmaz."""

import os
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

from fastapi.testclient import TestClient

import hava
import hesap
import main
import sinir
import ortak
from test_main import ISTASYONLAR, TERCIHLER, UZUN_ROTA, _istasyon

TR = timezone(timedelta(hours=3))
SIMDI = datetime(2026, 12, 9, 8, 0, tzinfo=TR)


def arac(**ek):
    return main.Arac(**{"bataryaKwh": 77, "tuketimKwh100": 20, "maksDcKw": 150} | ek)


# Soğukta menzil kısalınca da yol tamamlanabilsin diye sık istasyonlu liste.
SIK = ISTASYONLAR + [_istasyon("erken", 31.15), _istasyon("ara", 32.5), _istasyon("gec", 34.6)]


def soketli(no, boylam, *soketler):
    return _istasyon(no, boylam) | {"sockets": [{"type": t, "current": "DC", "kw": kw} for t, kw in soketler],
                                    "max_dc_kw": max(kw for _, kw in soketler)}


class HesapTestleri(unittest.TestCase):
    def test_soguk_ilik_ve_arasi(self):
        a = arac(tuketimSogukKwh100=26)
        self.assertEqual(hesap.tuketim(a, -3), 26)
        self.assertEqual(hesap.tuketim(a, 10), 26)
        self.assertEqual(hesap.tuketim(a, 12.5), 23)
        self.assertEqual(hesap.tuketim(a, 15), 20)
        self.assertEqual(hesap.tuketim(a, 30), 20)

    def test_sicaklik_bilinmiyorsa_temkinli(self):
        self.assertEqual(hesap.tuketim(arac(tuketimSogukKwh100=26), None), 26)

    def test_soguk_tuketim_yoksa_kis_payi(self):
        self.assertEqual(hesap.tuketim(arac(), 0), 20 * hesap.KIS_PAYI)

    def test_sarj_gucu_arac_ortalamasi_ile_istasyonun_kucugu(self):
        a = arac(ortDcKw=110)
        self.assertEqual(hesap.sarj_gucu(a, 350), 110)
        self.assertEqual(hesap.sarj_gucu(a, 60), 60)
        self.assertEqual(hesap.sarj_gucu(arac(), 350), 150 * 0.65)
        self.assertEqual(hesap.sarj_dk(a, 350, 55), 30)

    def test_sure_tablosu_varsa_o_kullanilir(self):
        a = arac(ortDcKw=110, dcTablo=[{"istasyonKw": 50, "ortKw": 47}, {"istasyonKw": 150, "ortKw": 95},
                                       {"istasyonKw": 350, "ortKw": 110}])
        self.assertEqual(hesap.sarj_gucu(a, 180), 95)   # 350'lik satır bu istasyonda geçerli değil
        self.assertEqual(hesap.sarj_gucu(a, 400), 110)
        self.assertEqual(hesap.sarj_gucu(a, 40), 40)

    def test_soket_suzme(self):
        liste = [soketli("ccs", 30.0, ("DC_CCS", 180.0)), soketli("chademo", 30.1, ("DC_CHADEMO", 50.0)),
                 soketli("ikisi", 30.2, ("DC_CCS", 60.0), ("DC_CHADEMO", 180.0)), _istasyon("bilinmiyor", 30.3)]
        sonuc = {s["id"]: s["max_dc_kw"] for s in hesap.uygun_soketli(liste, "CCS")}
        self.assertEqual(sonuc, {"ccs": 180.0, "ikisi": 60.0, "bilinmiyor": 180.0})
        self.assertEqual([s["id"] for s in hesap.uygun_soketli(liste, "CHAdeMO")], ["chademo", "ikisi", "bilinmiyor"])
        self.assertEqual(hesap.uygun_soketli(liste, None), liste)


class PlanKurulumu(unittest.TestCase):
    def setUp(self):
        # Dinlenme molası test_yakit.py içinde sınanır; buradaki testler şarj duraklarına bakar.
        yama = mock.patch.object(main.yakit_plani, "EN_UZUN_SURUS_DK", 10**6)
        yama.start()
        self.addCleanup(yama.stop)
        sinir.sifirla()
        self.sicaklik = 20.0
        self.liste = ISTASYONLAR
        self.tablo = {}
        main.app.dependency_overrides[main.istasyonlar] = lambda: self.liste
        main.app.dependency_overrides[main.rota_servisi] = lambda: lambda bas, son: (UZUN_ROTA, 6 * 3600)
        main.app.dependency_overrides[main.simdi] = lambda: SIMDI
        main.app.dependency_overrides[main.fiyatlar] = lambda: self.tablo
        main.app.dependency_overrides[main.hava_servisi] = lambda: lambda *a: self.sicaklik
        main.app.dependency_overrides[main.sapma_servisi] = lambda: []
        self.addCleanup(main.app.dependency_overrides.clear)
        self.api = TestClient(main.app)

    def plan(self, **ek):
        return self.api.post("/plan", json=TERCIHLER | {"gorulecekYerler": False} | ek)


class PlanTestleri(PlanKurulumu):
    def test_cikis_yoksa_simdi(self):
        p = self.plan().json()
        self.assertEqual((p["cikisSaati"], p["cikis"]), ("08:00", "2026-12-09T08:00:00+03:00"))

    def test_gelecek_saat_mola_saatlerini_kaydirir(self):
        simdi = self.plan().json()
        yarin = self.plan(cikis="2026-12-10T09:30:00+03:00").json()
        self.assertEqual(yarin["cikisSaati"], "09:30")
        fark = lambda p: [int(d["varisSaati"][:2]) * 60 + int(d["varisSaati"][3:]) for d in p["duraklar"]]
        self.assertEqual([y - s for y, s in zip(fark(yarin), fark(simdi))], [90] * len(simdi["duraklar"]))

    def test_saat_dilimi_turkiyeye_cevrilir(self):
        self.assertEqual(self.plan(cikis="2026-12-10T05:00:00Z").json()["cikisSaati"], "08:00")
        # Dilimsiz saat Türkiye saati sayılır.
        self.assertEqual(self.plan(cikis="2026-12-10T08:00:00").json()["cikisSaati"], "08:00")

    def test_gecmis_saat_400(self):
        for cikis in ("2026-12-09T07:00:00+03:00", "2026-12-09T07:00:00Z"):
            yanit = self.plan(cikis=cikis)
            self.assertEqual(yanit.status_code, 400 if cikis.endswith("+03:00") else 200, yanit.text)
        self.assertEqual(self.api.post("/rota-onizleme", json={"nereden": "İstanbul, Kadıköy", "nereye": "Antalya",
                                                              "cikis": "2026-12-01T08:00:00+03:00"}).status_code, 400)

    def test_sogukta_ilk_mola_one_gelir_ve_not_doner(self):
        self.liste = SIK
        arac_ = {"bataryaKwh": 77, "tuketimKwh100": 20, "maksDcKw": 150, "tuketimSogukKwh100": 27}
        ilik = self.plan(arac=arac_).json()
        self.sicaklik = 2.4
        soguk = self.plan(arac=arac_).json()
        self.assertLess(soguk["duraklar"][0]["yolKm"], ilik["duraklar"][0]["yolKm"])
        self.assertEqual(soguk["hava"], {"sicaklikC": 2, "soguk": True, "menzilKm": 285, "molaOneAlindi": True})
        self.assertEqual(ilik["hava"]["soguk"], False)

    def test_on_isitma_yalniz_sogukta_ve_ozelligi_olan_aracta(self):
        a = {"bataryaKwh": 77, "tuketimKwh100": 20, "maksDcKw": 150, "onIsitma": True}
        self.liste, self.sicaklik = SIK, 3.0
        d = self.plan(arac=a).json()["duraklar"][0]
        varis = datetime.fromisoformat(f"2026-12-09T{d['varisSaati']}:00+03:00")
        self.assertEqual(datetime.fromisoformat(d["onIsitmaZamani"]), varis - timedelta(minutes=20))
        self.assertEqual(d["onIsitmaSaati"], (varis - timedelta(minutes=20)).strftime("%H:%M"))
        self.assertNotIn("onIsitmaSaati", self.plan(arac=a | {"onIsitma": False}).json()["duraklar"][0])
        self.sicaklik = 20.0
        self.assertNotIn("onIsitmaSaati", self.plan(arac=a).json()["duraklar"][0])

    def test_sarj_suresi_arac_ortalamasindan(self):
        a = {"bataryaKwh": 77, "tuketimKwh100": 20, "maksDcKw": 150, "ortDcKw": 50}
        s = self.plan(arac=a).json()["duraklar"][0]["sarj"]
        kwh = (s["bitisYuzde"] - s["baslangicYuzde"]) / 100 * 77
        self.assertAlmostEqual(s["dakika"], kwh / 50 * 60, delta=1)

    def test_aracin_almadigi_guc_icin_uzak_istasyon_secilmez(self):
        # İkisi de araç için yeterli: daha güçlü ama sapmalı olan değil, yol üstündeki.
        self.liste = [ISTASYONLAR[0], _istasyon("yolustu", 31.6, kw=120), _istasyon("guclu", 31.62, kw=350, enlem=40.012),
                      ISTASYONLAR[3], ISTASYONLAR[-1]]
        a = {"bataryaKwh": 77, "tuketimKwh100": 20, "maksDcKw": 150, "ortDcKw": 90}
        self.assertEqual(self.plan(arac=a).json()["duraklar"][0]["id"], "yolustu")

    def test_birkac_yuz_metre_sapma_icin_erken_durulmaz(self):
        self.liste = [ISTASYONLAR[0], _istasyon("erken", 31.2), _istasyon("ileride", 31.6, enlem=40.003),
                      ISTASYONLAR[3], ISTASYONLAR[-1]]
        self.assertEqual(self.plan().json()["duraklar"][0]["id"], "ileride")

    def test_ucuz_istasyon_one_alinir(self):
        self.liste = [ISTASYONLAR[0], _istasyon("pahali", 31.6) | {"brand": "P"},
                      _istasyon("ucuz", 31.58) | {"brand": "U"}, ISTASYONLAR[3], ISTASYONLAR[-1]]
        self.tablo = {"p": {"dcTlKwh": 15, "sonDogrulama": "2026-12-10"},
                      "u": {"dcTlKwh": 9, "sonDogrulama": "2026-12-10"}}
        self.assertEqual(self.plan().json()["duraklar"][0]["id"], "ucuz")

    def test_chademo_araci_ccs_istasyonuna_gonderilmez(self):
        self.liste = [ISTASYONLAR[0], soketli("ccs", 31.6, ("DC_CCS", 180.0)),
                      soketli("chademo", 31.5, ("DC_CHADEMO", 100.0)),
                      soketli("chademo2", 33.7, ("DC_CHADEMO", 100.0)), ISTASYONLAR[-1]]
        a = {"bataryaKwh": 77, "tuketimKwh100": 20, "maksDcKw": 100, "soket": "CHAdeMO"}
        self.assertEqual([d["id"] for d in self.plan(arac=a).json()["duraklar"]], ["chademo", "chademo2"])

    def test_onizleme_tahmini_varis(self):
        o = self.api.post("/rota-onizleme", json={"nereden": "İstanbul, Kadıköy", "nereye": "Antalya",
                                                  "cikis": "2026-12-10T08:00:00+03:00"}).json()
        self.assertRegex(o["varisSaati"], r"^\d\d:\d\d$")
        self.assertGreater(o["varisSaati"], "14:00")


class GucTestleri(PlanKurulumu):
    def duraklar(self, **ek):
        return [d["id"] for d in self.plan(**ek).json()["duraklar"]]

    def test_secilen_gucun_altindaki_istasyon_kullanilmaz(self):
        self.liste = [ISTASYONLAR[0], _istasyon("g120a", 31.6, kw=120), _istasyon("g200a", 31.5, kw=200),
                      _istasyon("g200b", 33.6, kw=200), ISTASYONLAR[-1]]
        self.assertEqual(self.duraklar(guc="180"), ["g200a", "g200b"])

    def test_yetmiyorsa_alt_secenek_nedeniyle_onerilir(self):
        # İkinci 180'lik istasyon yok; yolun devamı yalnızca 120'liklerle tamamlanıyor.
        self.liste = [ISTASYONLAR[0], _istasyon("a", 31.6, kw=200), _istasyon("b", 33.6, kw=120), ISTASYONLAR[-1]]
        y = self.plan(guc="180")
        self.assertEqual(y.status_code, 422, y.text)
        d = y.json()["detail"]
        self.assertEqual((d["kod"], d["oneri"]), ("guc-yetmiyor", "120"))
        self.assertIn("180 kW+", d["mesaj"])
        self.assertIn("km", d["mesaj"])
        self.assertIn("120 kW+ ile yol tamamlanıyor", d["mesaj"])
        self.assertEqual(self.duraklar(guc=d["oneri"]), ["a", "b"])

    def test_ise_yaramayan_secenek_atlanir(self):
        self.liste = [ISTASYONLAR[0], _istasyon("a", 31.6, kw=60), _istasyon("b", 33.6, kw=60), ISTASYONLAR[-1]]
        self.assertEqual(self.plan(guc="180").json()["detail"]["oneri"], "dc")

    def test_dc_hizli_yoksa_yavas_dcyi_de_kullanir(self):
        self.liste = [ISTASYONLAR[0], _istasyon("a", 31.6, kw=60), _istasyon("b", 33.6, kw=60), ISTASYONLAR[-1]]
        self.assertEqual(self.duraklar(), ["a", "b"])

    def test_ac_aracin_ac_gucuyle_hesaplanir(self):
        ac = lambda no, boylam: _istasyon(no, boylam) | {
            "max_dc_kw": 0, "sockets": [{"type": "AC_TYPE2", "current": "AC", "kw": 22}]}
        self.liste = [ISTASYONLAR[0], ac("a", 31.6), ac("b", 33.6), ISTASYONLAR[-1]]
        a = {"bataryaKwh": 77, "tuketimKwh100": 20, "maksDcKw": 150, "acKw": 11, "onIsitma": True}
        s = self.plan(guc="ac", arac=a).json()["duraklar"][0]["sarj"]
        kwh = (s["bitisYuzde"] - s["baslangicYuzde"]) / 100 * 77
        self.assertAlmostEqual(s["dakika"], kwh / 11 * 60, delta=1)
        self.assertEqual(s["kw"], 11)
        # DC seçiliyken bu yolda istasyon yok: AC önerilir ve uzun süreceği yazılır.
        d = self.plan(arac=a).json()["detail"]
        self.assertEqual(d["oneri"], "ac")
        self.assertIn("sa", d["mesaj"])

    def test_hicbiri_yetmiyorsa_eski_hata(self):
        self.liste = [ISTASYONLAR[0], ISTASYONLAR[-1]]
        y = self.plan(guc="180")
        self.assertEqual(y.status_code, 422)
        self.assertIsInstance(y.json()["detail"], str)


class HavaTestleri(unittest.TestCase):
    def setUp(self):
        # Dinlenme molası test_yakit.py içinde sınanır; buradaki testler şarj duraklarına bakar.
        yama = mock.patch.object(main.yakit_plani, "EN_UZUN_SURUS_DK", 10**6)
        yama.start()
        self.addCleanup(yama.stop)
        sinir.sifirla()
        ortak.bellegi_bosalt()
        yama = mock.patch.object(ortak, "SAYAC_YOLU", os.path.join(self._tmp(), "sayac.json"))
        yama.start()
        self.addCleanup(yama.stop)

    def _tmp(self):
        import tempfile
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        return d.name

    def test_rotadaki_en_dusuk_sicaklik(self):
        cikis = datetime.now(TR) + timedelta(hours=2)
        saat = cikis.astimezone(timezone.utc).replace(minute=0, second=0, microsecond=0)

        def sahte(url, govde=None, basliklar=None):
            enlem = float(url.split("location.latitude=")[1].split("&")[0])
            return {"forecastHours": [{"interval": {"startTime": (saat + timedelta(hours=i)).strftime("%Y-%m-%dT%H:%M:%SZ")},
                                       "temperature": {"degrees": 12 - enlem % 10 - i * 0.1}} for i in range(-3, 12)]}

        with mock.patch.dict(os.environ, {"GOOGLE_SERVER_KEY": "x"}), mock.patch.object(hava, "istek", sahte):
            t = hava.rota_sicakligi([[41.0, 29.0], [39.0, 30.0], [37.0, 31.0]], cikis, 360)
        self.assertAlmostEqual(t, 12 - 9 - 0.4, delta=0.4)  # en soğuk: yolun ortası (39. enlem)

    def test_anahtar_yoksa_ya_da_cok_ilerideyse_bilinmiyor(self):
        with mock.patch.dict(os.environ, {"GOOGLE_SERVER_KEY": ""}):
            self.assertIsNone(hava.rota_sicakligi(UZUN_ROTA, datetime.now(TR), 360))
        with mock.patch.dict(os.environ, {"GOOGLE_SERVER_KEY": "x"}), mock.patch.object(hava, "istek") as istek:
            self.assertIsNone(hava.rota_sicakligi(UZUN_ROTA, datetime.now(TR) + timedelta(days=30), 360))
            istek.assert_not_called()


if __name__ == "__main__":
    unittest.main()
