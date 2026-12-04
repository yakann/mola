"""İnternetsiz test: sahte EPDK kayıtları ve İstanbul-Ankara benzeri bir rota."""

import unittest

from corridor import stations_along
from epdk_fetch import _records, normalize

FAKE_PAYLOAD = {"sonuc": [
    {"istasyonId": 1, "istasyonAdi": "Bolu Dağı Tesisi", "marka": "ZES", "enlem": "40.75", "boylam": "31.60",
     "il": "Bolu", "sarjIstasyonuIsletmecisi": "Ahmet Yılmaz",
     "soketler": [{"soketTipi": "CCS2", "akimTipi": "DC", "guc": "180"}, {"soketTipi": "Type 2", "akimTipi": "AC", "guc": "22"}]},
    {"istasyonId": 2, "istasyonAdi": "Düzce AVM", "marka": "Eşarj", "enlem": "40.84", "boylam": "31.16",
     "il": "Düzce", "soketler": [{"soketTipi": "Type 2", "akimTipi": "AC", "guc": "22"}]},
    {"istasyonId": 3, "istasyonAdi": "Uzak İstasyon", "marka": "Trugo", "enlem": "41.50", "boylam": "33.00",
     "il": "Kastamonu", "soketler": [{"soketTipi": "CCS2", "guc": "120"}]},
    {"istasyonId": 4, "istasyonAdi": "Konumsuz", "marka": "X", "enlem": "", "boylam": ""},
]}

# Basit rota: İstanbul -> Düzce -> Bolu -> Ankara
ROUTE = [[41.01, 28.98], [40.84, 31.16], [40.75, 31.60], [39.93, 32.86]]


class Tests(unittest.TestCase):
    def setUp(self):
        self.stations = [s for s in (normalize(r) for r in _records(FAKE_PAYLOAD)) if s]

    def test_normalize(self):
        self.assertEqual(len(self.stations), 3)  # konumsuz kayıt elendi
        bolu = self.stations[0]
        self.assertEqual(bolu["max_dc_kw"], 180)
        self.assertEqual(self.stations[2]["sockets"][0]["current"], "DC")  # CCS'ten çıkarıldı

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
