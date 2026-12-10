import unittest

import arac_cek

KAYIT = {
    "unique_code": "x:y:2024:z",
    "make": {"name": "Audi"}, "model": {"name": "A6 e-tron"}, "year": 2024,
    "trim": {"name": "Base"}, "variant": {"slug": "sportback", "name": "Sportback"},
    "battery": {"pack_capacity_kwh_net": 80.0},
    "charging": {"dc": {"max_power_kw": 270.0}},
    "range": {"rated": [{"cycle": "epa", "range_km": 400}, {"cycle": "wltp", "range_km": 500.0}]},
    "sources": [{"url": "https://www.audi.com"}],
}


class DonusturTest(unittest.TestCase):
    def test_uygulama_alanlari(self):
        a = arac_cek.donustur(KAYIT)
        self.assertEqual(a["ad"], "Audi A6 e-tron Sportback (2024)")
        self.assertEqual(a["marka"], "Audi")
        self.assertEqual((a["bataryaKwh"], a["maksDcKw"]), (80.0, 270))
        self.assertEqual(a["tuketimKwh100"], 23.0)  # 80/500*100 * 1,15 * 1,25
        self.assertEqual(a["detay"], KAYIT)          # hiçbir bilgi atılmaz

    def test_eksik_ya_da_sinir_disi_veri_elenir(self):
        for degisen in ({"charging": {"ac": {}}},
                        {"range": {"rated": [{"cycle": "epa", "range_km": 400}]}},
                        {"battery": {"pack_capacity_kwh_net": 5}}):
            self.assertIsNone(arac_cek.donustur({**KAYIT, **degisen}), degisen)


if __name__ == "__main__":
    unittest.main()
