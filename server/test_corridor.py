"""İnternetsiz test: gerçek EPDK biçiminde sahte kayıtlar ve İstanbul-Ankara benzeri bir rota."""

import unittest

from corridor import stations_along
from epdk_fetch import _records, normalize, scrub


def _istasyon(no, ad, marka, enlem, boylam, adres, soketler, hizmet="HALKA_ACIK"):
    return {"sarjIstasyonuNo": no, "sarjIstasyonuAdi": ad, "marka": marka, "enlem": enlem,
            "boylam": boylam, "adres": adres, "hizmetSekli": hizmet, "soketler": soketler,
            "sarjAgiIsletmecisiUnvan": "[ŞİRKET UNVANI]", "sarjIstasyonuIsletmecisi": "[KİŞİ ADI]"}


def _soket(tipi, turu, guc):
    return {"soketNo": "SKT/0", "soketTipi": tipi, "soketTuru": turu, "soketGucu": guc}


FAKE_PAYLOAD = {"statusCode": 200, "errors": [], "data": [
    _istasyon("ŞRJ/1", "Bolu Dağı Tesisi", "A", 40.75, 31.60, "Örnek Caddesi No:1 Merkez / BOLU",
              [_soket("DC", "DC_CCS", "180"), _soket("AC", "AC_TYPE2", "22")]),
    _istasyon("ŞRJ/2", "Düzce AVM", "B", 40.84, 31.16, "Örnek Sokağı Kaynaşlı / DÜZCE",
              [_soket("AC", "AC_TYPE2", "22")]),
    _istasyon("ŞRJ/3", "Uzak İstasyon", "C", 41.50, 33.00, "adres eğik çizgisiz",
              [_soket("DC", "DC_CHADEMO", "120")]),
    _istasyon("ŞRJ/4", "Konumsuz", "X", None, None, "", []),
    _istasyon("ŞRJ/5", "Özel Otopark", "X", 40.80, 31.40, "Merkez / BOLU",
              [_soket("DC", "DC_CCS", "300")], hizmet="OZEL"),
]}

# Basit rota: İstanbul -> Düzce -> Bolu -> Ankara
ROUTE = [[41.01, 28.98], [40.84, 31.16], [40.75, 31.60], [39.93, 32.86]]


class Tests(unittest.TestCase):
    def setUp(self):
        self.stations = [s for s in (normalize(r) for r in _records(FAKE_PAYLOAD)) if s]

    def test_normalize(self):
        self.assertEqual(len(self.stations), 3)  # konumsuz ve özel istasyon elendi
        bolu = self.stations[0]
        self.assertEqual(bolu["id"], "ŞRJ/1")
        self.assertEqual((bolu["city"], bolu["district"]), ("BOLU", "Merkez"))
        self.assertEqual(bolu["sockets"][0], {"type": "DC_CCS", "current": "DC", "kw": 180.0})
        self.assertEqual(bolu["sockets"][1], {"type": "AC_TYPE2", "current": "AC", "kw": 22.0})
        self.assertEqual(bolu["max_dc_kw"], 180)
        self.assertEqual((self.stations[2]["city"], self.stations[2]["district"]), (None, None))

    def test_city_only_from_province_suffix(self):
        kayit = _istasyon("ŞRJ/9", "x", "x", 40.0, 30.0, "Cadde No:21/C ( Ada: - , Pafta: - )", [])
        self.assertIsNone(normalize(kayit)["city"])

    def test_personal_fields_never_kept(self):
        temiz = scrub(FAKE_PAYLOAD)
        self.assertNotIn("sarjIstasyonuIsletmecisi", temiz["data"][0])
        self.assertIn("sarjAgiIsletmecisiUnvan", temiz["data"][0])
        self.assertNotIn("[KİŞİ ADI]", str(self.stations))

    def test_corridor_order_and_filter(self):
        hits, total = stations_along(ROUTE, self.stations, max_km=3)
        self.assertEqual([h["name"] for h in hits], ["Düzce AVM", "Bolu Dağı Tesisi"])
        self.assertGreater(total, 300)
        self.assertLess(hits[0]["route_km"], hits[1]["route_km"])

    def test_dc_filter(self):
        hits, _ = stations_along(ROUTE, self.stations, max_km=3, dc_only=True, min_kw=150)
        self.assertEqual([h["name"] for h in hits], ["Bolu Dağı Tesisi"])


if __name__ == "__main__":
    unittest.main()
