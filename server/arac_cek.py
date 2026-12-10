"""Open EV Data'dan araç listesini indirir ve uygulamanın alanlarına çevirir.

    python3 arac_cek.py          # data/ev_raw.json yoksa indirir, data/araclar.json yazar
                                 # ve uygulamanın kısa listesini (git'e girer) günceller
    python3 arac_cek.py --force  # yeniden indirir

Kaynak: https://github.com/open-ev-data/open-ev-data-dataset (CDLA-Permissive-2.0).
ev-database.org otomatik veri toplamayı yasakladığı için kullanılmıyor.
"""
import json
import os
import sys
import urllib.request

SURUM = "v1.24.0"
URL = ("https://github.com/open-ev-data/open-ev-data-dataset/releases/download/"
       f"{SURUM}/open-ev-data-{SURUM}.json")
DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
RAW_PATH = os.path.join(DATA_DIR, "ev_raw.json")
OUT_PATH = os.path.join(DATA_DIR, "araclar.json")
APP_PATH = os.path.join(DATA_DIR, "..", "..", "app-mola", "src", "data", "araclar.json")
APP_ALANLARI = ("id", "marka", "ad", "bataryaKwh", "tuketimKwh100", "maksDcKw", "modelYili", "satista",
                "dcSoket", "acKw", "soketYeri", "isiPompasi", "onIsitma")
SOKETLER = {"ccs1": "CCS", "ccs2": "CCS", "chademo": "CHAdeMO"}
KENAR, BOLGE = {"left": "sol", "right": "sağ", "front": "ön"}, {"rear": "arka", "front": "ön"}


def _soket(k):
    """(DC soket tipi, araçtaki yeri); veride yoksa None."""
    for p in k.get("charge_ports", []):
        tip = SOKETLER.get(p.get("connector"))
        if tip:
            yer = p.get("location") or {}
            kenar, bolge = KENAR.get(yer.get("side")), BOLGE.get(yer.get("position"))
            if kenar and bolge:
                return tip, "ön" if kenar == bolge else f"{kenar} {bolge}"
            return tip, None
    return None, None


def donustur(k):
    """Bir kaydı uygulamanın Arac biçimine çevirir; plan için veri yetmiyorsa None."""
    kwh = k.get("battery", {}).get("pack_capacity_kwh_net")
    dc = k.get("charging", {}).get("dc", {}).get("max_power_kw")
    menzil = next((r["range_km"] for r in k.get("range", {}).get("rated", [])
                   if r["cycle"] == "wltp"), None)
    if not (kwh and dc and menzil):
        return None
    # arac.ts menzildenTuketim ile aynı paylar: 1,15 şarj kaybı, 1,25 otoyol.
    tuketim = round(kwh / menzil * 100 * 1.15 * 1.25, 1)
    # Sunucudaki sınırlar (main.py, Arac).
    if not (10 <= kwh <= 250 and 8 <= tuketim <= 45 and 20 <= dc <= 500):
        return None
    adlar = [k["make"]["name"], k["model"]["name"],
             k.get("variant", {}).get("name"), k.get("trim", {}).get("name")]
    adlar = [a for a in adlar if a and a != "Base"]  # "Base" kullanıcıya bir şey söylemiyor
    kaynaklar = k.get("sources") or [{}]
    soket, yer = _soket(k)
    durum = k.get("availability", {}).get("status")
    return {
        "id": k["unique_code"],
        "marka": k["make"]["name"],
        "ad": f"{' '.join(adlar)} ({k['year']})",
        "bataryaKwh": kwh,
        "tuketimKwh100": tuketim,
        "maksDcKw": round(dc),
        "kaynak": kaynaklar[0].get("url"),
        "not": "Tüketim WLTP menzilinden hesaplandı.",
        "modelYili": k["year"],
        "satista": None if durum is None else durum == "production",
        "dcSoket": soket, "soketYeri": yer,
        "acKw": k.get("charging", {}).get("ac", {}).get("max_power_kw"),
        "isiPompasi": k.get("battery", {}).get("heat_pump"),
        "onIsitma": k.get("battery", {}).get("preconditioning", {}).get("supported"),
        "detay": k,
    }


def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    if "--force" in sys.argv or not os.path.exists(RAW_PATH):
        with urllib.request.urlopen(URL, timeout=120) as resp:
            govde = resp.read()
        json.loads(govde)  # bozuk yanıt önbelleğe girmesin
        with open(RAW_PATH, "wb") as f:
            f.write(govde)
    with open(RAW_PATH, encoding="utf-8") as f:
        ham = json.load(f)
    araclar = [a for a in map(donustur, ham["vehicles"]) if a]
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump({"kaynak": URL, "lisans": "CDLA-Permissive-2.0",
                   "uretim": ham["generated_at"], "araclar": araclar}, f, ensure_ascii=False)
    with open(APP_PATH, "w", encoding="utf-8") as f:
        satirlar = (json.dumps({x: a[x] for x in APP_ALANLARI if a[x] is not None}, ensure_ascii=False) for a in araclar)
        f.write("[\n" + ",\n".join(satirlar) + "\n]\n")
    print(f"{len(ham['vehicles'])} kayıt okundu, {len(araclar)} araç {OUT_PATH} dosyasına yazıldı.")


if __name__ == "__main__":
    main()
