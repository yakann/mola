import os
import unittest
from unittest import mock

import evdb_cek

SAYFA = """
<table><tr><td>menü</td><td>sayılmaz</td></tr></table>
<main class="content" id="detail-page">
<header class="sub-header"><h1>Marka Model <span>(MY21)</span></h1>
<span>Discontinued (July 2021 - August 2024)</span></header>
<h2>Price</h2>
<table><tr><td><a href="/de"><span class="flag"></span> Germany</td><td>€43,900</td></tr></table>
<h2>Real Range <span>between 1 - 2 km</span></h2>
<table><tr><td>City - Cold Weather</td><td>410 km</td></tr></table>
<h2>Charging</h2>
<h3>Home / Destination</h3>
<table><tr><td>Charge Port</td><td>Type 2</td></tr></table>
<h3>Fast Charging</h3>
<table><td>Charge Port</td><td>CCS</td></tr>
<tr><td>Useable Capacity*</td><td>60.0
   kWh</td></tr></table>
<h2>Table</h2>
<table><tr><th>Point</th><th>Power</th><th>Time</th></tr>
<tr><td>Wall <span>(2.3 kW)</span></td><td>2.3 kW</td><td>30h</td></tr></table>
</main>
<table><tr><td>altlık</td><td>sayılmaz</td></tr></table>
"""


class AyristirTest(unittest.TestCase):
    def test_sayfadaki_tum_tablolar(self):
        a = evdb_cek.ayristir(SAYFA)
        self.assertEqual(a["ad"], "Marka Model (MY21)")
        self.assertEqual(a["durum"], "Discontinued (July 2021 - August 2024)")
        self.assertEqual(a["bolumler"], {
            "Price": {"Germany": "€43,900"},
            "Real Range": {"City - Cold Weather": "410 km"},
            "Charging / Home / Destination": {"Charge Port": "Type 2"},
            "Charging / Fast Charging": {"Charge Port": "CCS", "Useable Capacity": "60.0 kWh"},
        })
        self.assertEqual(a["tablolar"], {"Table": [["Point", "Power", "Time"],
                                                   ["Wall (2.3 kW)", "2.3 kW", "30h"]]})

    def test_ayni_anahtar_ustune_yazmaz(self):
        a = evdb_cek.ayristir('<main><h2>A</h2><table><tr><td>k</td><td>1</td></tr>'
                              '<tr><td>k</td><td>2</td></tr></table></main>')
        self.assertEqual(a["bolumler"]["A"], {"k": "1", "k (2)": "2"})

class IzinTest(unittest.TestCase):
    def test_yazili_izin_yoksa_istek_atilmadan_cikar(self):
        for ortam in ({}, {"EVDB_IZIN": "evet"}):
            with mock.patch.dict(os.environ, ortam, clear=True), mock.patch("urllib.request.urlopen") as ac, \
                    mock.patch("os.makedirs") as klasor, self.assertRaises(SystemExit) as c:
                evdb_cek.main()
            self.assertIn("EVDB_IZIN=yazili", str(c.exception.code))
            ac.assert_not_called()
            klasor.assert_not_called()


if __name__ == "__main__":
    unittest.main()
