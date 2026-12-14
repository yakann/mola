"""OpenStreetMap'ten akaryakıt istasyonları: Geofabrik Türkiye dökümü -> data/yakit_istasyonlari.json.

Kullanım (server/ klasöründe):
    curl -L -o data/osm/turkey-latest.osm.pbf https://download.geofabrik.de/europe/turkey-latest.osm.pbf
    python osm_istasyon.py

Veri © OpenStreetMap katkıcıları, ODbL 1.0 (https://www.openstreetmap.org/copyright).
Döküm ve çıktı git'e girmez. EPDK bayilik servisleri konum için kullanılamadı (NOTLAR.md).
"""

import json
import os
import time

from corridor import STATIONS_PATH

KLASOR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
PBF = os.path.join(KLASOR, "osm", "turkey-latest.osm.pbf")
CIKTI = os.path.join(KLASOR, "yakit_istasyonlari.json")


def istasyon(kimlik: str, etiketler: dict, lat: float, lon: float) -> dict | None:
    """Halka açık akaryakıt istasyonu; değilse None. lpg: True, False ya da bilinmiyor (None)."""
    if etiketler.get("amenity") != "fuel" or etiketler.get("access") in ("private", "no"):
        return None
    lpg = etiketler.get("fuel:lpg")
    marka = etiketler.get("brand") or etiketler.get("operator")
    return {"id": kimlik, "name": etiketler.get("name") or marka, "brand": marka,
            "lat": round(lat, 6), "lon": round(lon, 6),
            "lpg": True if lpg == "yes" else False if lpg == "no" else None}


def il_ekle(istasyonlar: list, noktalar: list) -> None:
    """OSM'de il çoğu kayıtta yok: en yakın EPDK şarj istasyonunun ili yazılır (il sınırında yanılabilir)."""
    kutular: dict = {}
    for n in noktalar:
        if n.get("city"):
            kutular.setdefault((int(n["lat"] * 4), int(n["lon"] * 4)), []).append(n)
    for s in istasyonlar:
        x, y = int(s["lat"] * 4), int(s["lon"] * 4)
        yakin = []
        for yaricap in range(1, 9):
            yakin = [n for i in range(x - yaricap, x + yaricap + 1) for j in range(y - yaricap, y + yaricap + 1)
                     for n in kutular.get((i, j), [])]
            if yakin:
                break
        s["city"] = (min(yakin, key=lambda n: (n["lat"] - s["lat"]) ** 2 + (0.77 * (n["lon"] - s["lon"])) ** 2)["city"]
                     if yakin else None)


def oku(pbf: str) -> list[dict]:
    import osmium  # yalnızca bu betik için gerekli; sunucu çalışırken gerekmez

    sonuc = []
    okuyucu = osmium.FileProcessor(pbf).with_locations().with_filter(osmium.filter.TagFilter(("amenity", "fuel")))
    for o in okuyucu:
        if o.is_node():
            kimlik, lat, lon = f"osm-n{o.id}", o.location.lat, o.location.lon
        elif o.is_way():
            noktalar = [(n.location.lat, n.location.lon) for n in o.nodes if n.location.valid()]
            if not noktalar:
                continue
            kimlik = f"osm-w{o.id}"
            lat, lon = (sum(p[i] for p in noktalar) / len(noktalar) for i in (0, 1))
        else:
            continue
        s = istasyon(kimlik, {e.k: e.v for e in o.tags}, lat, lon)
        if s:
            sonuc.append(s)
    return sonuc


def main():
    istasyonlar = oku(PBF)
    with open(STATIONS_PATH, encoding="utf-8") as f:
        il_ekle(istasyonlar, json.load(f)["stations"])
    with open(CIKTI, "w", encoding="utf-8") as f:
        json.dump({"generated_at": int(time.time()), "kaynak": "© OpenStreetMap katkıcıları (ODbL)",
                   "count": len(istasyonlar), "stations": istasyonlar}, f, ensure_ascii=False)
    print(f"{len(istasyonlar)} istasyon; {sum(s['lpg'] is True for s in istasyonlar)} tanesinde LPG etiketi 'yes'.")


if __name__ == "__main__":
    main()
