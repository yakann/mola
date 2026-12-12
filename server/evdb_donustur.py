"""İndirilmiş EV Database sayfalarını uygulamanın araç alanlarına çevirir.

Araç sayfaları (data/evdb/) tam veri verir. Sayfası inmemiş araçlar ana listenin
kartlarından (data/evdb_liste.html.gz) özet veriyle gelir.

    python3 evdb_donustur.py   # internete çıkmaz; data/evdb-araclar.json yazar

Çıktı yalnızca server/data/ altında durur (git'e girmez): yazılı onay gelmeden yayınlanmaz.
Onay gelirse veri gösterilen her yerde aracın EV Database sayfasına bağlantı verilir, görsel kullanılmaz.
"""
import glob
import gzip
import html as html_modulu
import json
import os
import re
import time

import evdb_cek

CIKTI_YOLU = os.path.join(evdb_cek.DATA_DIR, "evdb-araclar.json")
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


LISTE_YOLU = os.path.join(evdb_cek.DATA_DIR, "evdb_liste.html.gz")
# Kartta otoyol tüketimi yok, genel verim var. Sayfası inen 51 araçta otoyol/verim oranı
# ortanca 1,085; araçların onda dokuzunda 1,12'nin altında.
OTOYOL_ORANI = 1.12
OZET_NOTU = "EV Database özet verisi: otoyol tüketimi genel verimden tahmin edildi."
SOKET_SINIFI = {"plug-type2-ccs": "CCS", "plug-type2-cdm": "CHAdeMO", "plug-type1-cdm": "CHAdeMO"}


def liste_donustur(html, tarih):
    """Ana listedeki kartlar. Kartta en yüksek DC gücü yok: ortalama güç yazılır ve
    "tahmini" diye işaretlenir, başka kaynak biliyorsa o geçerli olur."""
    araclar = []
    for kart in html.split('class="list-item"')[1:]:
        bul = lambda desen: (m := re.search(desen, kart)) and m[1]
        no, adres = bul(r'class="id hidden">(\d+)<'), bul(r'href="(/car/\d+/[^"]+)" class="title"')
        marka = bul(r'class="title"><span class="[^"]*">([^<]+)</span>')
        ad = bul(r'</span><span class="hidden">([^<]+)</span></a>')
        kwh = _sayi(bul(r'class="battery hidden">([^<]*)<'))
        verim = _sayi(bul(r'class="efficiency">([^<]*)<'))
        dc = _sayi(bul(r'class="fastcharge_speed hidden">([^<]*)<'))
        if not (no and adres and marka and ad and kwh and verim and dc):
            continue
        tuketim = round(verim * OTOYOL_ORANI / 10, 1)
        if not (10 <= kwh <= 250 and 8 <= tuketim <= 45 and 20 <= dc <= 500):
            continue
        yil_eki = bul(r"\((MY\d\d[^)]*)\)</span>")
        yil = bul(r'class="year_from hidden">(20\d\d)<')
        ac = bul(r'class="obc_(\d+)kw hidden"')
        a = {
            "id": f"evdb-{no}", "marka": html_modulu.unescape(marka),
            "ad": html_modulu.unescape(ad) + (f" ({yil_eki})" if yil_eki else ""),
            "bataryaKwh": kwh, "tuketimKwh100": tuketim, "maksDcKw": dc, "dcOrtKw": dc,
            "dcSoket": next((v for k, v in SOKET_SINIFI.items() if f'{k} hidden"' in kart), None),
            "acKw": int(ac) if ac else None,
            "isiPompasi": True if "Heat pump available" in kart else False if "Heat pump not available" in kart else None,
            # İşaret yoksa "yok" mu "bilinmiyor" mu belli değil: boş kalır.
            "onIsitma": True if 'class="battery-precon hidden"' in kart else None,
            "modelYili": int(yil) if yil else None,
            "satista": 'class="availability current"' in kart,
            "url": evdb_cek.SITE + adres, "dogrulama": tarih, "not": OZET_NOTU, "tahmini": ["maksDcKw"],
        }
        araclar.append({k: v for k, v in a.items() if v is not None})
    return araclar


def _tarih(yol):
    return time.strftime("%Y-%m-%d", time.localtime(os.path.getmtime(yol)))


def main():
    araclar = []
    for yol in glob.glob(os.path.join(evdb_cek.SAYFA_DIR, "*.html.gz")):
        no = int(os.path.basename(yol).split(".")[0])
        with gzip.open(yol, "rt", encoding="utf-8") as f:
            html = f.read()
        adres = re.search(r'<link rel="canonical" href="([^"]+)"', html)
        a = adres and donustur(evdb_cek.ayristir(html), no, adres[1], _tarih(yol))
        if a:
            araclar.append(a)
    tam = len(araclar)
    if os.path.exists(LISTE_YOLU):
        with gzip.open(LISTE_YOLU, "rt", encoding="utf-8") as f:
            inenler = {a["id"] for a in araclar}
            araclar += [a for a in liste_donustur(f.read(), _tarih(LISTE_YOLU)) if a["id"] not in inenler]
    # Aramada satıştakiler ve yeniler önce çıksın.
    araclar.sort(key=lambda a: (not a.get("satista"), -int(a["id"][5:])))
    with open(CIKTI_YOLU, "w", encoding="utf-8") as f:
        f.write("[\n" + ",\n".join(json.dumps(a, ensure_ascii=False) for a in araclar) + "\n]\n")
    print(f"{len(araclar)} araç ({tam} tam, {len(araclar) - tam} özet) {os.path.normpath(CIKTI_YOLU)} dosyasına yazıldı.")


if __name__ == "__main__":
    main()
