"""EPDK LPG lisansı ve OSM eşleştirmesi: internetsiz, sahte yanıtla."""

import json
import os
import tempfile
import unittest
from datetime import date
from unittest import mock

import lpg_eslestir
import lpg_lisans
import yakit

BUGUN = date(2026, 12, 19)


def _bayi(no, il="ADANA", ilce="CEYHAN", adres="Altıocak Mahallesi İnönü Bulvarı  No:346/1/Z1 ( Ada:254 , Pafta: - , Parsel:24 )",
          durum="ONAYLANDI", bitis="2034-12-29T00:00:00Z"):
    return {"lisansNo": no, "lisansDurumu": durum, "bitisTarihi": bitis, "dagitimSirketi": "AYGAZ ANONİM ŞİRKETİ",
            "il": il, "ilce": ilce, "tesisAdresi": adres, "lisansSahibi": "AHMET YILMAZ", "vergiNo": "1234567890"}


def _dagitici(no, ad, otogaz=1, durum="ONAYLANDI"):
    return {"lisansNo": no, "lisansSahibiUnvani": ad, "lisansDurumu": durum, "pazarlamaFaaliyeti": {"yurtIciOtogaz": otogaz},
            "vergiNo": "999"}


class LisansCekme(unittest.TestCase):
    def test_yalniz_yururlukteki_ve_kisi_alani_yok(self):
        yanit = [_bayi("A"), _bayi("B", durum="IPTAL_EDILDI"), _bayi("C", bitis="2025-01-01T00:00:00Z")]
        bayiler = lpg_lisans.bayiler(yanit, "D1", BUGUN)
        self.assertEqual([b["no"] for b in bayiler], ["A"])
        self.assertEqual(set(bayiler[0]), {"no", "durum", "dagiticiNo", "dagitici", "il", "ilce", "adres"})
        self.assertNotIn("Ada", bayiler[0]["adres"])
        self.assertNotIn("YILMAZ", json.dumps(bayiler))
        self.assertNotIn("1234567890", json.dumps(bayiler))

    def test_dagitici_listesi_yalniz_otogaz_ve_yururlukte(self):
        yanit = [_dagitici("D1", "AYGAZ"), _dagitici("D2", "TÜP", otogaz=0), _dagitici("D3", "ESKİ", durum="SONLANDIRILDI")]
        self.assertEqual(lpg_lisans.dagiticilar(yanit), {"D1": {"ad": "AYGAZ"}})

    def _calistir(self, istek, en_cok, klasor, gun=BUGUN):
        with mock.patch.object(lpg_lisans, "YOL", os.path.join(klasor, "lpg_lisans.json")):
            return lpg_lisans.cek(gun, en_cok, istek=istek, bekle=lambda s: None)

    def test_istek_sayisi_sinirlanir_ve_dosyada_kisi_alani_yok(self):
        gelen = []

        def istek(servis, govde):
            gelen.append((servis, govde))
            if servis == lpg_lisans.DAGITICI:
                return [_dagitici("D1", "AYGAZ ANONİM ŞİRKETİ"), _dagitici("D2", "İPRAGAZ ANONİM ŞİRKETİ")]
            return [_bayi("B1")]

        with tempfile.TemporaryDirectory() as k:
            veri = self._calistir(istek, 2, k)  # liste + 1 dağıtıcı
            self.assertEqual(len(gelen), 2)
            self.assertEqual(gelen[1][1], {"dagiticiLisansNo": "D1", "lisansDurumu": ["ONAYLANDI"]})
            self.assertEqual(len(veri["lisanslar"]), 1)
            with open(os.path.join(k, "lpg_lisans.json"), encoding="utf-8") as f:
                self.assertNotIn("1234567890", f.read())
            # aynı gün ikinci çalıştırma: liste taze, D1 taze, yalnız D2 sorulur
            gelen.clear()
            self._calistir(istek, 5, k)
            self.assertEqual([g[1].get("dagiticiLisansNo") for g in gelen], ["D2"])

    def test_hata_olunca_durur(self):
        def istek(servis, govde):
            if servis == lpg_lisans.DAGITICI:
                return [_dagitici("D1", "AYGAZ"), _dagitici("D2", "X")]
            raise OSError("429")

        with tempfile.TemporaryDirectory() as k:
            veri = self._calistir(istek, 10, k)
            self.assertEqual(veri["lisanslar"], [])
            self.assertFalse(any(d.get("cekildi") for d in veri["dagiticilar"].values()))


def _ist(no, ilce, mahalle, cadde, kapi=None, lpg=None, marka="Opet", il="ADANA"):
    s = {"id": no, "name": no, "brand": marka, "lat": 37, "lon": 35, "lpg": lpg, "city": il,
         "ilce": ilce, "mahalle": mahalle, "cadde": cadde}
    return s | ({"no": kapi} if kapi else {})


def _lisans(no, adres, il="ADANA", ilce="Ceyhan"):
    return {"no": no, "durum": "ONAYLANDI", "dagiticiNo": "D1", "dagitici": "AYGAZ", "il": il, "ilce": ilce, "adres": adres}


class Eslestirme(unittest.TestCase):
    def test_adres_ayristirma(self):
        self.assertEqual(lpg_eslestir.epdk_adresi("Altıocak Mahallesi İnönü Bulvarı No:346/1/Z1"), ("altiocak", "inonu", "346"))
        self.assertEqual(lpg_eslestir.epdk_adresi("Yeni Mah. Sivas Caddesi No:8/A"), ("yeni", "sivas", "8"))
        self.assertIsNone(lpg_eslestir.epdk_adresi("Sivas yolu üzeri"))

    def test_tek_istasyon_ve_kapi_no_ile_eslesir(self):
        st = [_ist("a", "Ceyhan", "Altıocak Mahallesi", "İnönü Bulvarı", "346"), _ist("b", "Ceyhan", "Başka Mahallesi", "X Caddesi")]
        sonuc = lpg_eslestir.esle(st, [_lisans("L1", "Altıocak Mahallesi İnönü Bulvarı  No:346/1")])
        self.assertEqual((sonuc["eslesen"], st[0]["lpgKaynak"], st[0]["lpg"]), (1, "epdk", True))
        self.assertNotEqual(st[1]["lpgKaynak"], "epdk")

    def test_dusuk_guven_eslesmez(self):
        # iki aday, kapı no yok -> belirsiz
        iki = [_ist("a", "Ceyhan", "Altıocak Mahallesi", "İnönü Bulvarı"), _ist("b", "Ceyhan", "Altıocak Mahallesi", "İnönü Bulvarı")]
        lpg_eslestir.esle(iki, [_lisans("L1", "Altıocak Mahallesi İnönü Bulvarı  No:1")])
        self.assertTrue(all(s["lpgKaynak"] != "epdk" for s in iki))
        # kapı no farklı
        fark = [_ist("a", "Ceyhan", "Altıocak Mahallesi", "İnönü Bulvarı", "10")]
        lpg_eslestir.esle(fark, [_lisans("L1", "Altıocak Mahallesi İnönü Bulvarı  No:346")])
        self.assertNotEqual(fark[0]["lpgKaynak"], "epdk")
        # başka ilçe, adresi olmayan istasyon
        baska = [_ist("a", "Seyhan", "Altıocak Mahallesi", "İnönü Bulvarı"), {"id": "x", "city": "ADANA", "lpg": None, "brand": None}]
        self.assertEqual(lpg_eslestir.esle(baska, [_lisans("L1", "Altıocak Mahallesi İnönü Bulvarı  No:346")])["eslesen"], 0)

    def test_eslesmeyen_il_dagilimi_ve_osm_no_yi_gecer(self):
        st = [_ist("a", "Ceyhan", "Altıocak Mahallesi", "İnönü Bulvarı", lpg=False)]
        sonuc = lpg_eslestir.esle(st, [_lisans("L1", "Altıocak Mahallesi İnönü Bulvarı"),
                                       _lisans("L2", "Bilinmez", il="KARS", ilce="MERKEZ")])
        self.assertEqual(sonuc["eslesmeyenIl"], {"KARS": 1})
        self.assertIs(st[0]["lpg"], True)  # lisans, OSM'deki "fuel:lpg=no"yu geçer

    def test_kaynak_sirasi(self):
        st = [{"id": "o", "lpg": True, "brand": "Shell"}, {"id": "a", "lpg": None, "brand": "Aygaz"},
              {"id": "y", "lpg": None, "brand": "BP"}]
        lpg_eslestir.esle(st, [])
        self.assertEqual([s["lpgKaynak"] for s in st], ["osm", "aday", None])
        self.assertEqual([yakit.lpg_durumu(s) for s in st], ["osm", "dogrulanmadi", "dogrulanmadi"])
        self.assertEqual(yakit.lpg_durumu({"lpg": True, "lpgKaynak": "epdk"}), "epdk")
        self.assertEqual(yakit.lpg_durumu({"lpg": False, "lpgKaynak": "epdk"}), "dogrulanmadi")  # tutarsız kayıt


class PlanOnceligi(unittest.TestCase):
    def test_esit_durumda_epdk_kayitli_istasyon_secilir(self):
        arac = yakit.YakitAraci(yakitTipi="lpg", depoL=40, tuketimL100=8)

        def ist(no, kaynak):
            return {"id": no, "name": no, "brand": "Opet", "route_km": 145, "detour_km": 0.0, "lpg": True, "lpgKaynak": kaynak}

        for liste in ([ist("osm", "osm"), ist("epdk", "epdk")], [ist("epdk", "epdk"), ist("osm", "osm")]):
            self.assertEqual(yakit.molalar(liste, 400, arac, 50)[0][0]["istasyon"]["id"], "epdk")


if __name__ == "__main__":
    unittest.main()
