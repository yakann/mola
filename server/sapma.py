"""Gerçek sapma: rotadan istasyona uğrayıp dönmek kaç dakika ve km fazla tutuyor.

Kuş uçuşu uzaklık bölünmüş yolda karşı şeritteki istasyonu "rota üstünde" gösterir.
Burada rota servisine sorulur: istasyondan önceki rota noktası (A) → istasyon → sonraki
rota noktası (B), doğrudan A → B ile karşılaştırılır. Birden çok istasyon tek istekte
zincirlenir (A1,S1,B1,A2,S2,B2…): plan başına istek sınırına sığar.
"""

import json
import math
import urllib.request

import google_api
from corridor import cumulative_km
from ortak import ServisYok, bellege, bellekte

PAY_KM = 5.0          # A ve B istasyonun rotadaki yerinden bu kadar önce ve sonra
ISTEK_SINIRI = 8      # bir plan (ya da bir yer açma) için en çok rota isteği
PARCA = 9             # istek başına istasyon: Google en çok 25 ara nokta alır (27 nokta / 3)
OSRM_URL = "https://router.project-osrm.org/route/v1/driving/"


def osrm_bacaklari(noktalar: list) -> list[tuple[float, float]]:
    """Ara noktalı rotanın bacakları: (sn, m). İstasyona yolun sağından yanaşılır (curb)."""
    yol = ";".join(f"{n['lon']:.5f},{n['lat']:.5f}" for n in noktalar)
    yonler = ";".join("" if n.get("yon") is None else f"{n['yon']},45" for n in noktalar)
    yanasma = ";".join("curb" if n.get("dur") else "unrestricted" for n in noktalar)
    r = urllib.request.Request(f"{OSRM_URL}{yol}?overview=false&bearings={yonler}&approaches={yanasma}",
                               headers={"User-Agent": "ev-yol-asistani/0.1"})
    with urllib.request.urlopen(r, timeout=30) as yanit:
        veri = json.loads(yanit.read().decode("utf-8"))
    return [(b["duration"], b["distance"]) for b in veri["routes"][0]["legs"]]


def servisler() -> list:
    """Denenme sırasıyla: anahtar varsa Google, sonra OSRM."""
    return ([google_api.bacaklar] if google_api.anahtar_var() else []) + [osrm_bacaklari]


def _yon(a, b) -> int:
    lat1, lat2 = math.radians(a[0]), math.radians(b[0])
    fark = math.radians(b[1] - a[1])
    x = math.sin(fark) * math.cos(lat2)
    y = math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(fark)
    return round(math.degrees(math.atan2(x, y))) % 360


def _rota_noktasi(noktalar: list, toplamlar: list, km: float) -> dict:
    """Rotanın km'deki noktası ve gidiş yönü."""
    i = next((i for i, t in enumerate(toplamlar) if t >= km), len(noktalar) - 1)
    j = min(i, len(noktalar) - 2)
    return {"lat": noktalar[i][0], "lon": noktalar[i][1], "yon": _yon(noktalar[j], noktalar[j + 1])}


def tek_istekte(servis_listesi: list, noktalar: list, yerler: list) -> dict:
    """{id: (sapma dk, fazladan km)}, tek rota isteğiyle: her yer için A → yer → B → A → B zinciri.
    Son bacak doğrudan yol; B → A dönüş bacağı kullanılmaz. En çok 5 yer (25 nokta)."""
    toplamlar = cumulative_km(noktalar)
    zincir = []
    for y in yerler[:5]:
        a = _rota_noktasi(noktalar, toplamlar, max(y["route_km"] - PAY_KM, 0))
        b = _rota_noktasi(noktalar, toplamlar, y["route_km"] + PAY_KM)
        zincir += [a, {"lat": y["lat"], "lon": y["lon"], "dur": True}, b, a, b]
    for servis in servis_listesi:
        try:
            u = servis(zincir)
            if len(u) != len(zincir) - 1:
                raise ValueError("eksik bacak")
        except (ServisYok, OSError, ValueError, KeyError, IndexError):
            continue
        return {y["id"]: (round(max(u[5 * i][0] + u[5 * i + 1][0] - u[5 * i + 3][0], 0) / 60),
                          max(u[5 * i][1] + u[5 * i + 1][1] - u[5 * i + 3][1], 0) / 1000)
                for i, y in enumerate(yerler[:5])}
    return {}


class Olcer:
    """Bir planın (ya da bir yer açmanın) sapma ölçümleri; istek sınırı burada tutulur."""

    def __init__(self, servis_listesi: list):
        self.servisler = list(servis_listesi)
        self.kalan = ISTEK_SINIRI

    def olc(self, noktalar: list, istasyonlar: list) -> dict:
        """{id: (sapma dk, fazladan km)}. Ölçülemeyen istasyon sözlükte yer almaz.

        noktalar: rota; istasyonlar: id, lat, lon, route_km (rotadaki yeri) taşır."""
        toplamlar = cumulative_km(noktalar)
        sonuc, sorulacak = {}, []
        for s in istasyonlar:
            a = _rota_noktasi(noktalar, toplamlar, max(s["route_km"] - PAY_KM, 0))
            b = _rota_noktasi(noktalar, toplamlar, s["route_km"] + PAY_KM)
            # Aynı istasyon ters yönde farklı sapma verir: anahtarda A ve B de var.
            ad = ("sapma", s["id"], a["lat"], a["lon"], b["lat"], b["lon"])
            bilinen = bellekte(ad)
            if bilinen:
                sonuc[s["id"]] = bilinen
            else:
                sorulacak.append((s["id"], ad, (a, {"lat": s["lat"], "lon": s["lon"], "dur": True}, b)))
        # Yarım parça da iki istek tutar: artan istasyon sonraki tura, yenilerle birlikte kalır.
        if len(sorulacak) > PARCA:
            del sorulacak[len(sorulacak) - len(sorulacak) % PARCA:]
        for i in range(0, len(sorulacak), PARCA):
            parca = sorulacak[i:i + PARCA]
            olculen = self._sor([uclu for _, _, uclu in parca])
            for (kimlik, ad, _), deger in zip(parca, olculen):
                bellege(ad, google_api.BELLEK_SN, deger)
                sonuc[kimlik] = deger
        return sonuc

    def _sor(self, uclular: list) -> list:
        ugrayan = [n for uclu in uclular for n in uclu]
        duz = [n for a, _, b in uclular for n in (a, b)]
        for servis in list(self.servisler):
            if self.kalan < 2:  # iki rota da aynı servisten gelmeli
                break
            try:
                self.kalan -= 1
                u = servis(ugrayan)
                self.kalan -= 1
                d = servis(duz)
                if len(u) != len(ugrayan) - 1 or len(d) != len(duz) - 1:
                    raise ValueError("eksik bacak")
            except (ServisYok, OSError, ValueError, KeyError, IndexError):
                self.servisler.remove(servis)  # bu planda bir daha deneme
                continue
            return [(round(max(u[3 * i][0] + u[3 * i + 1][0] - d[2 * i][0], 0) / 60),
                     max(u[3 * i][1] + u[3 * i + 1][1] - d[2 * i][1], 0) / 1000)
                    for i in range(len(uclular))]
        return []
