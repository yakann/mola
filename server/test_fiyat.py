"""Fiyat tablosu: elle düzenlenen dosyanın denetimi ve rota boyunca bilinen oranı."""

import json
import unittest
import warnings
from datetime import date

import fiyat


def satir(**alan):
    return {"marka": "x", "acTlKwh": None, "dcTlKwh": None, "sonDogrulama": None, **alan}


class FiyatTestleri(unittest.TestCase):
    def test_dosyadaki_satirlar_gecerli(self):
        with open(fiyat.FIYAT_YOLU, encoding="utf-8") as f:
            hatalar, uyarilar = fiyat.denetle(json.load(f)["operatorler"], date.today())
        self.assertEqual(hatalar, [])
        for u in uyarilar:
            warnings.warn(u)

    def test_sayi_ve_tarih_birlikte(self):
        bugun = date(2026, 12, 12)
        hatali = [satir(dcTlKwh=1.0), satir(sonDogrulama="2026-12-01"), satir(dcTlKwh="1", sonDogrulama="2026-12-01"),
                  satir(dcTlKwh=1.0, sonDogrulama="01.12.2026"), satir(dcTlKwh=1.0, sonDogrulama="2026-12-13")]
        for s in hatali:
            self.assertEqual(len(fiyat.denetle([s], bugun)[0]), 1, s)
        self.assertEqual(fiyat.denetle([satir(), satir(dcTlKwh=1.0, sonDogrulama="2026-10-13")], bugun), ([], []))
        hatalar, uyarilar = fiyat.denetle([satir(dcTlKwh=1.0, sonDogrulama="2026-10-12")], bugun)
        self.assertEqual((hatalar, len(uyarilar)), ([], 1))

    def test_bilinen_orani(self):
        tablo = {"a": {"dcTlKwh": 1.0, "sonDogrulama": "2026-12-01"}, "b": {"dcTlKwh": None, "sonDogrulama": None}}
        adaylar = [{"brand": "A"}, {"brand": "B"}, {"brand": "C"}]
        self.assertEqual(fiyat.durum(tablo, adaylar), {"tabloBos": False, "toplam": 3, "bilinen": 1})
        self.assertEqual(fiyat.durum(tablo, adaylar, ac=True)["bilinen"], 0)
        self.assertTrue(fiyat.durum({"b": tablo["b"]}, adaylar)["tabloBos"])


if __name__ == "__main__":
    unittest.main()
