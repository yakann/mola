"""OpenStreetMap'ten akaryakıt istasyonları ve dinlenme yerleri: Geofabrik Türkiye dökümü ->
data/yakit_istasyonlari.json ve data/dinlenme_yerleri.json.

Kullanım (server/ klasöründe):
    curl -L -o data/osm/turkey-latest.osm.pbf https://download.geofabrik.de/europe/turkey-latest.osm.pbf
    python osm_istasyon.py

Veri © OpenStreetMap katkıcıları, ODbL 1.0 (https://www.openstreetmap.org/copyright).
Adres etiketleri (ilçe, mahalle, cadde, kapı no) EPDK LPG lisanslarıyla eşleştirmek için alınır.
Döküm ve çıktı git'e girmez. EPDK bayilik servisleri konum için kullanılamadı (NOTLAR.md).
"""

import json
import os
import time

import il
import lpg_eslestir
import lpg_lisans
from corridor import STATIONS_PATH

KLASOR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
PBF = os.path.join(KLASOR, "osm", "turkey-latest.osm.pbf")
CIKTI = os.path.join(KLASOR, "yakit_istasyonlari.json")
DINLENME_CIKTI = os.path.join(KLASOR, "dinlenme_yerleri.json")
IL_SINIRLARI = os.path.join(KLASOR, "il_sinirlari.json")
DINLENME_TURLERI = ("services", "rest_area")  # highway=*


def istasyon(kimlik: str, etiketler: dict, lat: float, lon: float) -> dict | None:
    """Halka açık akaryakıt istasyonu; değilse None. lpg: True, False ya da bilinmiyor (None)."""
    if etiketler.get("amenity") != "fuel" or etiketler.get("access") in ("private", "no"):
        return None
    lpg = etiketler.get("fuel:lpg")
    marka = etiketler.get("brand") or etiketler.get("operator")
    adres = {k: etiketler[e] for k, e in (("ilce", "addr:district"), ("mahalle", "addr:neighbourhood"),
                                          ("cadde", "addr:street"), ("no", "addr:housenumber")) if etiketler.get(e)}
    return {"id": kimlik, "name": etiketler.get("name") or marka, "brand": marka,
            "lat": round(lat, 6), "lon": round(lon, 6),
            "lpg": True if lpg == "yes" else False if lpg == "no" else None, **adres}


def dinlenme_yeri(kimlik: str, etiketler: dict, lat: float, lon: float) -> dict | None:
    """Otoyol tesisi ya da dinlenme alanı; değilse None. toilets ve amenity OSM'deki gibi (çoğunda boş)."""
    tur = etiketler.get("highway")
    if tur not in DINLENME_TURLERI or etiketler.get("access") in ("private", "no"):
        return None
    return {"id": kimlik, "name": etiketler.get("name"), "tur": tur, "lat": round(lat, 6), "lon": round(lon, 6),
            "toilets": etiketler.get("toilets"), "amenity": etiketler.get("amenity")}


def il_ekle(istasyonlar: list, noktalar: list, sinirlar: list = ()) -> None:
    """OSM'de il çoğu kayıtta yok: il sınırından bulunur.

    Sınır dışında kalırsa (ya da sınır yoksa) en yakın EPDK şarj istasyonunun ili yazılır."""
    kutular: dict = {}
    for n in noktalar:
        if n.get("city"):
            kutular.setdefault((int(n["lat"] * 4), int(n["lon"] * 4)), []).append(n)
    for s in istasyonlar:
        s["city"] = il.il_bul(s["lat"], s["lon"], sinirlar)
        if s["city"]:
            continue
        x, y = int(s["lat"] * 4), int(s["lon"] * 4)
        yakin = []
        for yaricap in range(1, 9):
            yakin = [n for i in range(x - yaricap, x + yaricap + 1) for j in range(y - yaricap, y + yaricap + 1)
                     for n in kutular.get((i, j), [])]
            if yakin:
                break
        s["city"] = (min(yakin, key=lambda n: (n["lat"] - s["lat"]) ** 2 + (0.77 * (n["lon"] - s["lon"])) ** 2)["city"]
                     if yakin else None)


def oku(pbf: str) -> tuple[list[dict], list[dict]]:
    """(akaryakıt istasyonları, dinlenme yerleri), dökümden tek geçişte. Alan çizilmişse merkezi.

    ponytail: ilişki (relation) olarak çizilmiş tesisler atlanır; sayıları azsa gerek yok."""
    import osmium  # yalnızca bu betik için gerekli; sunucu çalışırken gerekmez

    istasyonlar, dinlenme = [], []
    suzgec = osmium.filter.TagFilter(("amenity", "fuel"), *(("highway", t) for t in DINLENME_TURLERI))
    for o in osmium.FileProcessor(pbf).with_locations().with_filter(suzgec):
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
        etiketler = {e.k: e.v for e in o.tags}
        for liste, cevir in ((istasyonlar, istasyon), (dinlenme, dinlenme_yeri)):
            kayit = cevir(kimlik, etiketler, lat, lon)
            if kayit:
                liste.append(kayit)
    return istasyonlar, dinlenme


def _yaz(yol: str, ad: str, kayitlar: list) -> None:
    with open(yol, "w", encoding="utf-8") as f:
        json.dump({"generated_at": int(time.time()), "kaynak": "© OpenStreetMap katkıcıları (ODbL)",
                   "count": len(kayitlar), ad: kayitlar}, f, ensure_ascii=False)


def il_sinirlari() -> list[dict]:
    """Bir kez çıkarılır; yenilemek için dosyayı sil."""
    try:
        with open(IL_SINIRLARI, encoding="utf-8") as f:
            return json.load(f)["iller"]
    except OSError:
        sinirlar = il.cikar(PBF)
        _yaz(IL_SINIRLARI, "iller", sinirlar)
        return sinirlar


def main():
    istasyonlar, dinlenme = oku(PBF)
    sinirlar = il_sinirlari()
    with open(STATIONS_PATH, encoding="utf-8") as f:
        il_ekle(istasyonlar, json.load(f)["stations"], sinirlar)
    sonuc = lpg_eslestir.esle(istasyonlar, lpg_lisans.oku().get("lisanslar", []))
    print(f"LPG lisansı: {sonuc['lisans']} lisans, {sonuc['eslesen']} eşleşti ({sonuc['istasyon']} istasyon).")
    _yaz(CIKTI, "stations", istasyonlar)
    _yaz(DINLENME_CIKTI, "stations", dinlenme)
    print(f"{len(istasyonlar)} istasyon; {sum(s['lpg'] is True for s in istasyonlar)} tanesinde LPG etiketi 'yes'.")
    bulunan = sum(il.il_bul(s["lat"], s["lon"], sinirlar) is not None for s in istasyonlar)
    print(f"{len(sinirlar)} il sınırı; {bulunan} istasyonun ili sınırdan, kalanı en yakın şarj istasyonundan.")
    print(f"{len(dinlenme)} dinlenme yeri; {sum(bool(d['name']) for d in dinlenme)} tanesinin adı var.")


if __name__ == "__main__":
    main()
