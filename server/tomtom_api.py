"""TomTom Traffic Incidents: önümüzdeki yol çalışması, kapalı yol ve kaza.

Ayda 2.500 istek ücretsiz: aynı rota 15 dakikada en çok bir kez sorulur,
aylık sayaç dolunca hiç sorulmaz.
"""

import math
import os
import urllib.parse

from corridor import cumulative_km, point_to_route
from ortak import ServisYok, bellekten, istek, kotadan_al

URL = "https://api.tomtom.com/traffic/services/5/incidentDetails"
AYLIK_SINIR = 2500
BELLEK_SN = 15 * 60
ILERI_KM = 80
EN_BUYUK_ALAN_KM2 = 10_000  # TomTom'un kutu sınırı
ROTADA_KM = 0.15
TURLER = {1: "kaza", 8: "kapali", 9: "calisma"}
ALANLAR = "{incidents{geometry{type,coordinates},properties{id,iconCategory,delay,from,to,roadNumbers}}}"


def _kutu(parca: list) -> tuple[str, float]:
    lat = [p[0] for p in parca]
    lon = [p[1] for p in parca]
    g, k, b, d = min(lat) - 0.005, max(lat) + 0.005, min(lon) - 0.005, max(lon) + 0.005
    alan = (k - g) * 111 * (d - b) * 111 * math.cos(math.radians((g + k) / 2))
    return f"{b:.5f},{g:.5f},{d:.5f},{k:.5f}", alan


def _onumuzdeki_parca(noktalar: list, konum_km: float) -> list:
    toplamlar = cumulative_km(noktalar)
    ileri = ILERI_KM
    while True:
        parca = [p for p, t in zip(noktalar, toplamlar) if konum_km <= t <= konum_km + ileri]
        if len(parca) < 2:
            return noktalar[-2:]
        if _kutu(parca)[1] <= EN_BUYUK_ALAN_KM2 or ileri < 5:
            return parca
        ileri *= 0.8


def _sor(parca: list) -> list | None:
    anahtar = os.environ.get("TOMTOM_KEY")
    if not anahtar:
        return None
    q = urllib.parse.urlencode({"key": anahtar, "bbox": _kutu(parca)[0], "fields": ALANLAR, "language": "tr-TR",
                                "categoryFilter": ",".join(map(str, TURLER)), "timeValidityFilter": "present"})
    try:
        kotadan_al("tomtom", AYLIK_SINIR, "%Y-%m")
        return istek(f"{URL}?{q}").get("incidents", [])
    except ServisYok:
        return None  # sonuç gibi saklanır: hata da olsa 15 dk içinde yeniden sorulmaz


def uyarilar(noktalar: list, konum_km: float, rota_adi: str) -> list[dict]:
    """Rotanın üstündeki olaylar, yakından uzağa. Alınamazsa ServisYok."""
    parca = _onumuzdeki_parca(noktalar, konum_km)
    olaylar = bellekten(("trafik", rota_adi), BELLEK_SN, lambda: _sor(parca))
    if olaylar is None:
        raise ServisYok
    toplamlar = cumulative_km(parca)
    sonuc = []
    for o in olaylar:
        ozellik, sekil = o.get("properties") or {}, o.get("geometry") or {}
        tur = TURLER.get(ozellik.get("iconCategory"))
        koordinatlar = sekil.get("coordinates") or []
        if sekil.get("type") == "Point":
            koordinatlar = [koordinatlar]
        if not tur or not koordinatlar:
            continue
        # Rotayı yalnızca kesip geçen yan yol sayılmasın: en az iki noktası rotada olmalı.
        eslesen = [km for uzaklik, km in (point_to_route((c[1], c[0]), parca, toplamlar) for c in koordinatlar)
                   if uzaklik <= ROTADA_KM]
        if len(eslesen) < min(2, len(koordinatlar)):
            continue
        yer = " → ".join(x for x in (ozellik.get("from"), ozellik.get("to")) if x) \
            or ", ".join(ozellik.get("roadNumbers") or []) or "Yol üzerinde"
        gecikme = ozellik.get("delay")
        sonuc.append({"id": str(ozellik.get("id")), "tur": tur, "yer": yer, "ileriKm": round(min(eslesen)),
                      "gecikmeDk": round(gecikme / 60) if gecikme else None})
    return sorted(sonuc, key=lambda u: u["ileriKm"])
