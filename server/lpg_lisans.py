"""EPDK LPG bayilik lisansları: dağıtıcı başına bir istek -> data/lpg_lisans.json (git'e girmez).

Kullanım (server/ klasöründe):
    python lpg_lisans.py                 # bekleyen dağıtıcıları çeker (varsayılan en çok 80 istek)
    python lpg_lisans.py --en-cok 4      # bugün yalnız 4 istek at (dağıtıcı listesi de bir istektir)

Servisler (apigateway.epdk.gov.tr, gövdeli GET): lpgDagiticiLisansiSorgula ve lpgBayilikLisansiSorgula.
İkisi de lisansDurumu ister; yalnız "ONAYLANDI" (yürürlükte) çekilir. Her dağıtıcı ESKI_GUN içinde bir kez.
Aralarında BEKLEME_SN beklenir; hata ya da boş yanıtta o gün durulur. EPDK'nın web arayüzü kazınmaz.

KVKK: lisans sahibi unvanı ve vergi no hiç okunmaz, diske yazılmaz. Yazılan: lisans no, durum,
dağıtıcı, il, ilçe, adres (parsel bilgisi atılmış). Ayrıntı: NOTLAR.md.
"""

import argparse
import json
import os
import re
import time
from datetime import date

from yakit_fiyat import _istek

YOL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "lpg_lisans.json")
DAGITICI, BAYI = "lpgDagiticiLisansiSorgula", "lpgBayilikLisansiSorgula"
YURURLUKTE = "ONAYLANDI"
ESKI_GUN = 7        # VARSAYIM: lisans verisi yavaş değişir; bundan taze çekilen dağıtıcı yeniden sorulmaz
BEKLEME_SN = 3
VARSAYILAN_ISTEK = 80   # 1 liste + 70 dağıtıcı bir günde sığar
# Büyük dağıtıcılar önce: kısmi çekimde kapsam en çok bunlardan gelir.
ONCE = ("aygaz", "petrol ofisi", "ipragaz", "likitgaz", "aytemiz", "total", "shell", "bp ", "türkiye petrolleri", "lukoil")


def _kucuk(m) -> str:
    return str(m or "").replace("İ", "i").replace("I", "ı").casefold()


def temiz_adres(adres) -> str:
    """Parsel bilgisi "( Ada:6687 , Pafta: - , Parsel:42 )" atılır, boşluklar toplanır."""
    return " ".join(re.sub(r"\(\s*Ada:.*?\)", " ", str(adres or "")).split())


def yururlukte(k: dict, bugun: date) -> bool:
    if k.get("lisansDurumu") != YURURLUKTE:
        return False
    try:
        return date.fromisoformat(str(k.get("bitisTarihi"))[:10]) >= bugun
    except ValueError:
        return False  # bitiş tarihi okunamayan lisans sayılmaz


def dagiticilar(yanit) -> dict:
    """{lisansNo: {"ad"}}; yalnız yürürlükte olan ve otogaz pazarlayan dağıtıcılar. Unvan şirket adıdır."""
    sonuc = {}
    for k in yanit if isinstance(yanit, list) else []:
        otogaz = (k.get("pazarlamaFaaliyeti") or {}).get("yurtIciOtogaz")
        if k.get("lisansDurumu") == YURURLUKTE and otogaz and k.get("lisansNo"):
            sonuc[k["lisansNo"]] = {"ad": k.get("lisansSahibiUnvani")}
    return sonuc


def sirala(d: dict) -> list[str]:
    def rank(no):
        ad = _kucuk(d[no].get("ad"))
        return next((i for i, a in enumerate(ONCE) if a in ad), len(ONCE))
    return sorted(d, key=lambda no: (d[no].get("cekildi") or "", rank(no), no))


def bayiler(yanit, dagitici_no: str, bugun: date) -> list[dict]:
    """Bayilik yanıtından saklanacak alanlar. lisansSahibi ve vergiNo bilerek okunmaz."""
    return [{"no": k["lisansNo"], "durum": YURURLUKTE, "dagiticiNo": dagitici_no, "dagitici": k.get("dagitimSirketi"),
             "il": k.get("il"), "ilce": k.get("ilce"), "adres": temiz_adres(k.get("tesisAdresi"))}
            for k in yanit if isinstance(yanit, list) and isinstance(k, dict) and k.get("lisansNo")
            and yururlukte(k, bugun)]


def oku() -> dict:
    try:
        with open(YOL, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def yaz(veri: dict) -> None:
    os.makedirs(os.path.dirname(YOL), exist_ok=True)
    gecici = YOL + ".tmp"
    with open(gecici, "w", encoding="utf-8") as f:
        json.dump(veri, f, ensure_ascii=False)
    os.replace(gecici, YOL)


def kaydet(veri: dict, no: str, yanit, bugun: date) -> int:
    """Bir dağıtıcının lisanslarını (öncekilerin yerine) yazar; kaç bayi olduğunu döndürür."""
    yeni = bayiler(yanit, no, bugun)
    veri["lisanslar"] = [k for k in veri.get("lisanslar", []) if k["dagiticiNo"] != no] + yeni
    veri["dagiticilar"][no] |= {"cekildi": bugun.isoformat(), "bayi": len(yeni)}
    veri["guncelleme"] = bugun.isoformat()
    return len(yeni)


def cek(bugun: date, en_cok_istek: int, istek=_istek, bekle=time.sleep) -> dict:
    veri = oku()
    veri.setdefault("dagiticilar", {})
    veri.setdefault("lisanslar", [])
    kalan = en_cok_istek
    liste_tarihi = veri.get("listeTarihi")
    if not liste_tarihi or (bugun - date.fromisoformat(liste_tarihi)).days >= ESKI_GUN:
        if kalan < 1:
            return veri
        kalan -= 1
        try:
            yeni = dagiticilar(istek(DAGITICI, {"lisansDurumu": [YURURLUKTE]}))
        except (OSError, ValueError) as e:
            print(f"Dağıtıcı listesi alınamadı ({getattr(e, 'code', type(e).__name__)}); durduruldu.")
            return veri
        if not yeni:
            print("Dağıtıcı listesi boş geldi; durduruldu.")
            return veri
        eski = veri["dagiticilar"]
        veri["dagiticilar"] = {no: eski.get(no, {}) | ad for no, ad in yeni.items()}
        veri["lisanslar"] = [k for k in veri["lisanslar"] if k["dagiticiNo"] in yeni]
        veri["listeTarihi"] = bugun.isoformat()
        yaz(veri)
        print(f"{len(yeni)} yürürlükte dağıtıcı.")
        bekle(BEKLEME_SN)
    taze = lambda d: d.get("cekildi") and (bugun - date.fromisoformat(d["cekildi"])).days < ESKI_GUN
    for no in [n for n in sirala(veri["dagiticilar"]) if not taze(veri["dagiticilar"][n])]:
        if kalan < 1:
            break
        kalan -= 1
        try:
            yanit = istek(BAYI, {"dagiticiLisansNo": no, "lisansDurumu": [YURURLUKTE]})
        except (OSError, ValueError) as e:
            print(f"{no}: alınamadı ({getattr(e, 'code', type(e).__name__)}); durduruldu.")
            break
        if not isinstance(yanit, list):
            print(f"{no}: beklenmeyen yanıt ({type(yanit).__name__}); durduruldu.")
            break
        print(f"{no}: {kaydet(veri, no, yanit, bugun)} bayi")
        yaz(veri)
        bekle(BEKLEME_SN)
    return veri


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--en-cok", type=int, default=VARSAYILAN_ISTEK, help="bu çalıştırmada en çok kaç EPDK isteği")
    args = ap.parse_args()
    v = cek(date.today(), args.en_cok)
    bekleyen = [n for n, d in v["dagiticilar"].items() if not d.get("cekildi")]
    print(f"{len(v['lisanslar'])} lisans; {len(bekleyen)} dağıtıcı bekliyor.")
