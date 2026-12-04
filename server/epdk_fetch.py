"""EPDK şarj istasyonu verisini çeker, kotaya saygı göstererek önbelleğe alır
ve uygulamanın kullanacağı sade bir biçime çevirir.

Kullanım:
    python3 epdk_fetch.py                # gerekiyorsa çek, data/stations.json yaz
    python3 epdk_fetch.py --force        # önbelleği yok say (kotaya dikkat!)
    python3 epdk_fetch.py --show-keys    # ham kaydın alan adlarını göster

Yalnızca Python standart kütüphanesi kullanır.

NOT: EPDK yanıtının alan adları burada kesin olarak bilinmiyor. normalize()
bilinen/olası adları dener; ilk gerçek çekimden sonra --show-keys ile
alanlara bakıp FIELD_CANDIDATES listesini netleştirin.
"""

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request

EPDK_URL = "https://apigateway.epdk.gov.tr/sarjIstasyonlari/"
DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
RAW_PATH = os.path.join(DATA_DIR, "epdk_raw.json")
OUT_PATH = os.path.join(DATA_DIR, "stations.json")
MIN_AGE_SECONDS = 23 * 3600  # günde bir tam çekim: kotaya takılmamak için

# KVKK: işletmeci alanı kişi adı içerebilir, hiç saklamıyoruz.
DROP_KEYS = {"sarjistasyonuisletmecisi"}

FIELD_CANDIDATES = {
    "id": ["id", "istasyonId", "sarjIstasyonuId", "kod", "istasyonKodu"],
    "name": ["ad", "adi", "istasyonAdi", "sarjIstasyonuAdi", "name", "unvan"],
    "brand": ["marka", "markaAdi", "sarjAgiIsletmecisi", "operator", "lisansSahibi"],
    "lat": ["enlem", "latitude", "lat"],
    "lon": ["boylam", "longitude", "lon", "lng"],
    "city": ["il", "ilAdi", "sehir"],
    "district": ["ilce", "ilceAdi"],
    "address": ["adres", "acikAdres"],
}
SOCKET_LIST_KEYS = ["soketler", "soketListesi", "uniteler", "sarjUniteleri", "sockets"]
SOCKET_FIELDS = {
    "type": ["soketTipi", "tip", "soketTuru", "standart", "type"],
    "current": ["akimTipi", "acDc", "akim", "current"],
    "kw": ["guc", "gucKw", "soketGucu", "kw", "power"],
}


def _pick(record, candidates):
    lowered = {k.lower(): v for k, v in record.items()}
    for c in candidates:
        v = lowered.get(c.lower())
        if v not in (None, ""):
            return v
    return None


def _to_float(v):
    try:
        return float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        return None


def _records(payload):
    """Yanıttaki istasyon listesini bulur (liste kökte ya da bir alanın içinde)."""
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        for v in payload.values():
            if isinstance(v, list) and v and isinstance(v[0], dict):
                return v
            if isinstance(v, dict):
                inner = _records(v)
                if inner:
                    return inner
    return []


def normalize(record):
    lat = _to_float(_pick(record, FIELD_CANDIDATES["lat"]))
    lon = _to_float(_pick(record, FIELD_CANDIDATES["lon"]))
    if lat is None or lon is None or not (35 <= lat <= 43 and 25 <= lon <= 46):
        return None  # Türkiye sınırları dışında ya da konumsuz kayıt
    sockets = []
    raw_sockets = _pick(record, SOCKET_LIST_KEYS) or []
    if isinstance(raw_sockets, list):
        for s in raw_sockets:
            if not isinstance(s, dict):
                continue
            current = str(_pick(s, SOCKET_FIELDS["current"]) or "").upper()
            stype = str(_pick(s, SOCKET_FIELDS["type"]) or "")
            if not current:
                current = "DC" if any(t in stype.upper() for t in ("CCS", "CHADEMO", "DC")) else "AC"
            sockets.append({
                "type": stype or None,
                "current": "DC" if "DC" in current else "AC",
                "kw": _to_float(_pick(s, SOCKET_FIELDS["kw"])),
            })
    return {
        "id": str(_pick(record, FIELD_CANDIDATES["id"]) or f"{lat:.5f},{lon:.5f}"),
        "name": _pick(record, FIELD_CANDIDATES["name"]),
        "brand": _pick(record, FIELD_CANDIDATES["brand"]),
        "lat": lat,
        "lon": lon,
        "city": _pick(record, FIELD_CANDIDATES["city"]),
        "district": _pick(record, FIELD_CANDIDATES["district"]),
        "address": _pick(record, FIELD_CANDIDATES["address"]),
        "sockets": sockets,
        "max_dc_kw": max((s["kw"] or 0 for s in sockets if s["current"] == "DC"), default=0),
    }


def fetch(force=False):
    os.makedirs(DATA_DIR, exist_ok=True)
    if not force and os.path.exists(RAW_PATH):
        age = time.time() - os.path.getmtime(RAW_PATH)
        if age < MIN_AGE_SECONDS:
            print(f"Önbellek {age / 3600:.1f} saatlik, yeniden çekilmiyor.")
            with open(RAW_PATH, encoding="utf-8") as f:
                return json.load(f)
    req = urllib.request.Request(EPDK_URL, headers={"Accept": "application/json",
                                                    "User-Agent": "ev-yol-asistani/0.1"})
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        if e.code == 429:
            sys.exit("EPDK kotası doldu (429). Yarın tekrar deneyin; önbellek korunuyor.")
        raise
    tmp = RAW_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False)
    os.replace(tmp, RAW_PATH)  # yarım dosya kalmasın
    return payload


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--show-keys", action="store_true")
    args = ap.parse_args()

    payload = fetch(force=args.force)
    records = _records(payload)
    if args.show_keys and records:
        print("İlk kaydın alanları:", json.dumps(records[0], ensure_ascii=False, indent=2)[:3000])

    stations = []
    for r in records:
        r = {k: v for k, v in r.items() if k.lower() not in DROP_KEYS}
        st = normalize(r)
        if st:
            stations.append(st)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump({"generated_at": int(time.time()), "count": len(stations),
                   "stations": stations}, f, ensure_ascii=False)
    print(f"{len(records)} kayıt okundu, {len(stations)} istasyon {OUT_PATH} dosyasına yazıldı.")
    if records and not stations:
        print("Hiç istasyon çözümlenemedi: --show-keys ile alan adlarına bakın.")


if __name__ == "__main__":
    main()
