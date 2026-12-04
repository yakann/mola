"""EPDK şarj istasyonu verisini çeker, kotaya saygı göstererek önbelleğe alır
ve uygulamanın kullanacağı sade bir biçime çevirir.

Kullanım:
    python epdk_fetch.py                # gerekiyorsa çek, data/stations.json yaz
    python epdk_fetch.py --force        # önbelleği yok say (kotaya dikkat!)
    python epdk_fetch.py --show-keys    # ham kaydın alan adlarını göster

Yalnızca Python standart kütüphanesi kullanır.

Alan adları 2026-12-04 tarihli gerçek yanıta göredir. Yanıtta fiyat ve
canlı doluluk alanı yok; il/ilçe ayrı alan değil, adresin sonundan okunuyor.
"""

import argparse
import json
import os
import re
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
    "id": ["sarjIstasyonuNo"],
    "name": ["sarjIstasyonuAdi"],
    "brand": ["marka"],
    "lat": ["enlem"],
    "lon": ["boylam"],
    "address": ["adres"],
    "service": ["hizmetSekli"],  # HALKA_ACIK ya da OZEL
}
SOCKET_LIST_KEYS = ["soketler"]
SOCKET_FIELDS = {
    "current": ["soketTipi"],  # AC ya da DC
    "type": ["soketTuru"],     # AC_TYPE2, DC_CCS, DC_CHADEMO
    "kw": ["soketGucu"],       # metin olarak kW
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
    """Yanıttaki istasyon listesi: {"data": [...]}; çıplak listeyi de kabul eder."""
    if isinstance(payload, dict):
        payload = payload.get("data")
    return payload if isinstance(payload, list) else []


def _il_ilce(address):
    """"... Mahallesi X Sokağı No:1 Çankaya / ANKARA" -> ("ANKARA", "Çankaya")."""
    head, sep, city = (address or "").rpartition("/")
    words = head.split()
    if not sep or not words or not re.fullmatch(r"[A-ZÇĞİÖŞÜÂÎÛ]+", city.strip()):
        return None, None
    return city.strip(), words[-1]


def normalize(record):
    if _pick(record, FIELD_CANDIDATES["service"]) == "OZEL":
        return None  # halka açık olmayan istasyon yolcuya önerilmez
    lat = _to_float(_pick(record, FIELD_CANDIDATES["lat"]))
    lon = _to_float(_pick(record, FIELD_CANDIDATES["lon"]))
    if lat is None or lon is None or not (35 <= lat <= 43 and 25 <= lon <= 46):
        return None  # Türkiye sınırları dışında ya da konumsuz kayıt
    sockets = []
    for s in _pick(record, SOCKET_LIST_KEYS) or []:
        current = str(_pick(s, SOCKET_FIELDS["current"]) or "").upper()
        sockets.append({
            "type": _pick(s, SOCKET_FIELDS["type"]),
            "current": "DC" if current == "DC" else "AC",
            "kw": _to_float(_pick(s, SOCKET_FIELDS["kw"])),
        })
    address = _pick(record, FIELD_CANDIDATES["address"])
    city, district = _il_ilce(address)
    return {
        "id": str(_pick(record, FIELD_CANDIDATES["id"]) or f"{lat:.5f},{lon:.5f}"),
        "name": _pick(record, FIELD_CANDIDATES["name"]),
        "brand": _pick(record, FIELD_CANDIDATES["brand"]),
        "lat": lat,
        "lon": lon,
        "city": city,
        "district": district,
        "address": address,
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
                return scrub(json.load(f))
    # Uç nokta GET + JSON gövde bekliyor ({} = filtresiz). Gövdesiz GET 400 döner.
    req = urllib.request.Request(EPDK_URL, data=b"{}", method="GET",
                                 headers={"Accept": "application/json",
                                          "Content-Type": "application/json",
                                          "User-Agent": "ev-yol-asistani/0.1"})
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            body = resp.read()
    except urllib.error.HTTPError as e:
        if e.code == 429:
            sys.exit("EPDK kotası doldu (429). Yarın tekrar deneyin; önbellek korunuyor.")
        raise
    try:
        payload = scrub(json.loads(body.decode("utf-8-sig")))
    except ValueError:
        # Kota değerli: çözümlenemeyen yanıtı da kaybetme.
        with open(RAW_PATH + ".bozuk", "wb") as f:
            f.write(body)
        sys.exit(f"Yanıt JSON olarak okunamadı; ham hali {RAW_PATH}.bozuk dosyasında.")
    tmp = RAW_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False)
    os.replace(tmp, RAW_PATH)  # yarım dosya kalmasın
    return payload


def scrub(value):
    """KVKK: işletmeci alanlarını (her derinlikte) diske yazmadan önce atar."""
    if isinstance(value, dict):
        return {k: scrub(v) for k, v in value.items() if not _is_personal(k)}
    if isinstance(value, list):
        return [scrub(v) for v in value]
    return value


def _is_personal(key):
    # Ağ işletmecisi (lisanslı şirket) kalır; istasyon işletmecisi kişi olabilir.
    k = key.lower().replace("_", "")
    return k in DROP_KEYS or "istasyonuisletmeci" in k or "istasyonisletmeci" in k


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
        st = normalize(r)
        if st:
            stations.append(st)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump({"generated_at": int(time.time()), "count": len(stations),
                   "stations": stations}, f, ensure_ascii=False)
    print(f"{len(records)} kayıt okundu, {len(stations)} halka açık istasyon {OUT_PATH} dosyasına yazıldı.")
    if records and not stations:
        print("Hiç istasyon çözümlenemedi: --show-keys ile alan adlarına bakın.")


if __name__ == "__main__":
    main()
