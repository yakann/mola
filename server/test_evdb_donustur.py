import unittest

import evdb_donustur

SAYFA = {
    "ad": "Marka Model 60 (MY21)", "durum": "Available since July 2021",
    "bolumler": {
        "Battery": {"Useable Capacity": "60.0 kWh"},
        "Real Energy Consumption": {"Highway - Mild Weather": "180 Wh/km", "Highway - Cold Weather": "240 Wh/km",
                                    "Combined - Mild Weather": "150 Wh/km", "Combined - Cold Weather": "200 Wh/km",
                                    "City - Mild Weather": "No Data"},
        "Real Range": {"Highway - Mild Weather": "330 km", "Highway - Cold Weather": "250 km"},
        "Charging / Fast Charging": {"Charge Port": "CCS", "Port Location": "Right Side - Rear",
                                     "Charge Power (max)": "175 kW DC", "Charge Power (10-80%)": "110 kW DC",
                                     "Charge Time (45->360 km)": "24 min"},
        "Charging / Home / Destination": {"Charge Port": "Type 2", "Charge Power": "11 kW AC"},
        "Charging / Battery Preconditioning": {"Preconditioning Possible": "Yes"},
        "Miscellaneous": {"Heat pump (HP)": "No Data"},
    },
    "tablolar": {"Fast Charging (10 -> 80%)": [
        ["CCS"], ["Charging Point", "Max. Power", "Avg. Power", "Time", "Rate"],
        ["CCS (50 kW DC)", "50 kW †", "47 kW †", "55 min", "1 km/h"],
        ["CCS (350 kW DC)", "175 kW", "110 kW", "24 min", "1 km/h"]]},
}


class DonusturTest(unittest.TestCase):
    def test_hesap_alanlari(self):
        a = evdb_donustur.donustur(SAYFA, 7, "https://ev-database.org/car/7/x", "2026-12-10")
        self.assertEqual((a["id"], a["marka"], a["ad"]), ("evdb-7", "Marka", "Marka Model 60 (MY21)"))
        self.assertEqual((a["bataryaKwh"], a["tuketimKwh100"], a["maksDcKw"]), (60.0, 18.0, 175))
        self.assertEqual(a["tuketimWh"], {"otoyolIlik": 180, "otoyolSoguk": 240, "karmaIlik": 150, "karmaSoguk": 200})
        self.assertEqual(a["menzilKm"], {"otoyolIlik": 330, "otoyolSoguk": 250})
        self.assertEqual((a["dcSoket"], a["dcOrtKw"], a["dcDk"], a["acSoket"], a["acKw"]), ("CCS", 110, 24, "Type 2", 11))
        self.assertEqual(a["dcTablo"], [{"istasyonKw": 50, "ortKw": 47, "dk": 55}, {"istasyonKw": 350, "ortKw": 110, "dk": 24}])
        self.assertEqual((a["soketYeri"], a["onIsitma"], a["modelYili"], a["satista"]), ("sağ arka", True, 2021, True))
        self.assertNotIn("isiPompasi", a)  # "No Data" uydurulmaz

    def test_tahmin_diye_baslayan_bolum_de_okunur(self):
        b = dict(SAYFA["bolumler"])
        b["Real Energy Consumption Estimation"] = b.pop("Real Energy Consumption")
        a = evdb_donustur.donustur({**SAYFA, "bolumler": b}, 7, "u", "t")
        self.assertEqual(a["tuketimWh"]["otoyolSoguk"], 240)

    def test_hesap_icin_veri_yoksa_elenir(self):
        self.assertIsNone(evdb_donustur.donustur({**SAYFA, "bolumler": {}}, 7, "u", "t"))

KART = (' data-jplist-item> <a href="/car/9/Marka-Model" class="title"><span class="marka">Marka</span> '
        '<span class="model">Model 60 <span style=\'font-size: 13px;\'>(MY25)</span></span>'
        '<span class="hidden">Marka Model 60</span></a> <div class="availability current" data-tooltip="x">'
        '<span data-tooltip="Heat pump not available"></span> <span class="efficiency">175 Wh/km</span> '
        '<span class="battery hidden">60</span> <span class="fastcharge_speed hidden">110</span> '
        '<div class="hidden"> <span class="year_from hidden">2025</span><span class="id hidden">9</span>'
        '<span class="obc_11kw hidden"></span><span class="battery-precon hidden"></span>'
        '<span title="plug-type2-ccs" class="plug-type2-ccs hidden">Type 2 CCS</span> </div>')


class ListeTest(unittest.TestCase):
    def test_ozet_karti(self):
        [a] = evdb_donustur.liste_donustur('<div class="list-item"' + KART, "2026-12-10")
        self.assertEqual(a, {
            "id": "evdb-9", "marka": "Marka", "ad": "Marka Model 60 (MY25)", "bataryaKwh": 60,
            "tuketimKwh100": 19.6, "maksDcKw": 110, "dcOrtKw": 110, "dcSoket": "CCS", "acKw": 11,
            "isiPompasi": False, "onIsitma": True, "modelYili": 2025, "satista": True,
            "url": "https://ev-database.org/car/9/Marka-Model", "dogrulama": "2026-12-10",
            "not": evdb_donustur.OZET_NOTU, "tahmini": ["maksDcKw"]})

    def test_hizli_sarji_olmayan_elenir(self):
        kart = KART.replace('fastcharge_speed hidden">110', 'fastcharge_speed hidden">0')
        self.assertEqual(evdb_donustur.liste_donustur('<div class="list-item"' + kart, "t"), [])


if __name__ == "__main__":
    unittest.main()
