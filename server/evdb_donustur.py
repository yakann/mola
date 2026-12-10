"""İndirilmiş EV Database sayfalarını (data/evdb/) uygulamanın araç alanlarına çevirir.

    python3 evdb_donustur.py   # internete çıkmaz; app-mola/src/data/evdb-araclar.json yazar

Veri izinle kullanılıyor: gösterildiği her yerde aracın EV Database sayfasına bağlantı verilir,
görsel kullanılmaz.
"""
import glob
import gzip
import json
import os
import re
import time

import evdb_cek

APP_PATH = os.path.join(evdb_cek.DATA_DIR, "..", "..", "app-mola", "src", "data", "evdb-araclar.json")
DURUMLAR = {"otoyolIlik": "Highway - Mild Weather", "otoyolSoguk": "Highway - Cold Weather",
            "karmaIlik": "Combined - Mild Weather", "karmaSoguk": "Combined - Cold Weather",
            "sehirIlik": "City - Mild Weather", "sehirSoguk": "City - Cold Weather"}
YERLER = {"Left Side - Rear": "sol arka", "Right Side - Rear": "sağ arka", "Left Side - Front": "sol ön",
          "Right Side - Front": "sağ ön", "Front Side - Middle": "ön orta", "Front Side - Left": "ön sol",
          "Front Side - Right": "ön sağ", "Rear Side - Middle": "arka orta", "Rear Side - Left": "arka sol",
          "Rear Side - Right": "arka sağ"}


def _sayi(metin):
    """"175 kW DC" -> 175; "No Data" ya da "-" -> None."""
    m = re.match(r"\s*(\d+(?:\.\d+)?)", metin or "")
    return None if not m else float(m[1]) if "." in m[1] else int(m[1])


def _var(metin):
    return {"Yes": True, "No": False}.get((metin or "").split(",")[0])


def _tablo(satirlar):
    """["CCS (50 kW DC)", "50 kW †", "47 kW †", "55 min", ...] satırları."""
    sonuc = []
    for s in satirlar:
        guc = re.search(r"\((\d+(?:\.\d+)?) kW DC\)", s[0]) if len(s) >= 4 else None
        ort, dk = (_sayi(s[2]), re.fullmatch(r"(?:(\d+)h)?\s*(\d+)?\s*(?:min|m)?", s[3])) if guc else (None, None)
        if ort and dk:
            sonuc.append({"istasyonKw": round(float(guc[1])), "ortKw": ort,
                          "dk": int(dk[1] or 0) * 60 + int(dk[2] or 0)})
    return sonuc


def donustur(sayfa, no, url, tarih):
    # Eski araçların sayfasında başlıkların sonunda "Estimation" var.
    b = {k.removesuffix(" Estimation"): v for k, v in sayfa["bolumler"].items()}
    hizli, ev = b.get("Charging / Fast Charging", {}), b.get("Charging / Home / Destination", {})
    tuketim = {k: _sayi(b.get("Real Energy Consumption", {}).get(v)) for k, v in DURUMLAR.items()}
    menzil = {k: _sayi(b.get("Real Range", {}).get(v)) for k, v in DURUMLAR.items()}
    kwh = _sayi(b.get("Battery", {}).get("Useable Capacity"))
    dc = _sayi(hizli.get("Charge Power (max)"))
    otoyol = tuketim["otoyolIlik"]
    # Sunucunun kabul ettiği aralık (main.py, Arac).
    if not (kwh and dc and otoyol and 10 <= kwh <= 250 and 80 <= otoyol <= 450 and 20 <= dc <= 500):
        return None
    yil = re.search(r"\b(20\d\d)\b", sayfa["durum"])
    soket = hizli.get("Charge Port", "")
    a = {
        "id": f"evdb-{no}", "marka": sayfa["ad"].split()[0], "ad": sayfa["ad"],
        "bataryaKwh": kwh, "tuketimKwh100": round(otoyol / 10, 1), "maksDcKw": round(dc),
        "tuketimWh": {k: v for k, v in tuketim.items() if v},
        "menzilKm": {k: v for k, v in menzil.items() if v},
        "dcSoket": soket if soket in ("CCS", "CHAdeMO") else None,
        "dcOrtKw": _sayi(hizli.get("Charge Power (10-80%)")),
        "dcDk": next((_sayi(v) for k, v in hizli.items() if k.startswith("Charge Time")), None),
        "dcTablo": _tablo(sayfa["tablolar"].get("Fast Charging (10 -> 80%)", [])) or None,
        "acSoket": ev.get("Charge Port"), "acKw": _sayi(ev.get("Charge Power")),
        "soketYeri": YERLER.get(hizli.get("Port Location")),
        "isiPompasi": _var(b.get("Miscellaneous", {}).get("Heat pump (HP)")),
        "onIsitma": _var(b.get("Charging / Battery Preconditioning", {}).get("Preconditioning Possible")),
        "modelYili": int(yil[1]) if yil else None,
        "satista": sayfa["durum"].startswith("Available"),
        "url": url, "dogrulama": tarih,
    }
    return {k: v for k, v in a.items() if v is not None}


def main():
    araclar = []
    for yol in glob.glob(os.path.join(evdb_cek.SAYFA_DIR, "*.html.gz")):
        no = int(os.path.basename(yol).split(".")[0])
        with gzip.open(yol, "rt", encoding="utf-8") as f:
            html = f.read()
        adres = re.search(r'<link rel="canonical" href="([^"]+)"', html)
        tarih = time.strftime("%Y-%m-%d", time.localtime(os.path.getmtime(yol)))
        a = adres and donustur(evdb_cek.ayristir(html), no, adres[1], tarih)
        if a:
            araclar.append(a)
    araclar.sort(key=lambda a: int(a["id"][5:]))
    with open(APP_PATH, "w", encoding="utf-8") as f:
        f.write("[\n" + ",\n".join(json.dumps(a, ensure_ascii=False) for a in araclar) + "\n]\n")
    print(f"{len(araclar)} araç {os.path.normpath(APP_PATH)} dosyasına yazıldı.")


if __name__ == "__main__":
    main()
