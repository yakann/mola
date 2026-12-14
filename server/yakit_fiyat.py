"""EPDK akaryakıt ve otogaz fiyatları: il + dağıtıcı (marka) + ürün.

Kullanım (server/ klasöründe, günde bir):
    python yakit_fiyat.py              # sıradaki il: bir petrol ve bir LPG isteği
    python yakit_fiyat.py --il 7       # belirli il (plaka kodu), yine günde birer istek

İl servisleri il kodu istiyor ve EPDK'ya her servise günde en çok BİR istek atılıyor:
bu yüzden her çalıştırma bir ilin fiyatını yeniler, iller sırayla döner.
Sonuç data/yakit_fiyat.json (git'e girmez). Ayrıntı: NOTLAR.md.
"""

import argparse
import json
import os
import urllib.error
import urllib.request
from datetime import date, datetime

from fiyat import _sade

YOL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "yakit_fiyat.json")
KAPI = "https://apigateway.epdk.gov.tr/"
ESKI_GUN = 7  # VARSAYIM: bundan eski bülten fiyatı gösterilmez
# Önce büyük şehirler ve İstanbul–Antalya / İstanbul–Ankara yolları; kalanı plaka sırasıyla.
ILK_ILLER = [34, 7, 6, 41, 16, 3, 43, 26, 15, 11, 54, 35]
SIRA = ILK_ILLER + [k for k in range(1, 82) if k not in ILK_ILLER]


def urun(ad) -> str | None:
    """Bültendeki yakıt adı -> benzin | dizel | lpg; diğer ürünler None."""
    s = _sade(ad)
    if "otogaz" in s:
        return "lpg"
    if "benzin" in s and "95" in s:
        return "benzin"
    if s.startswith("motorin"):
        return "dizel"
    return None


def _al(kayit: dict, *adlar):
    kucuk = {k.lower(): v for k, v in kayit.items()}
    return next((kucuk[a] for a in adlar if kucuk.get(a) not in (None, "")), None)


def _tarih(metin) -> str | None:
    metin = str(metin or "")[:10]
    for bicim in ("%Y-%m-%d", "%d.%m.%Y"):
        try:
            return datetime.strptime(metin, bicim).date().isoformat()
        except ValueError:
            pass
    return None


def ayristir(yanit) -> list[dict]:
    """Yanıttan {il, marka, urun, fiyat, tarih} satırları.

    Petrol alan adları swagger örneğine göredir. LPG servisinin örneği yok: olası adlar
    denenir, ilk gerçek yanıtta doğrulanmalı (NOTLAR.md)."""
    if isinstance(yanit, dict):
        yanit = yanit.get("data")
    satirlar = []
    for k in yanit if isinstance(yanit, list) else []:
        u = urun(_al(k, "yakittipi", "yakit", "urun", "urunturu", "lpgturu", "tarifeturu"))
        il = _al(k, "il", "iladi")
        fiyat = _al(k, "ortalamafiyat", "fiyat", "tavanfiyat", "pompafiyati")
        tarih = _tarih(_al(k, "gecerliliktarihi", "yururluluktarihi", "tarih"))
        try:
            fiyat = float(str(fiyat).replace(",", "."))
        except ValueError:
            continue
        if u and il and fiyat > 0 and tarih:
            marka = _al(k, "marka", "dagitici", "dagiticiunvani", "firma", "lisanssahibi")
            satirlar.append({"il": il, "marka": marka, "urun": u, "fiyat": fiyat, "tarih": tarih})
    return satirlar


def oku() -> dict:
    try:
        with open(YOL, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def tablo(onbellek: dict, bugun: date) -> dict:
    """{(il, urun): {marka: (fiyat, tarih)}}; eski satırlar alınmaz."""
    sonuc: dict = {}
    for il in (onbellek.get("iller") or {}).values():
        for s in il.get("petrol", []) + il.get("lpg", []):
            if (bugun - date.fromisoformat(s["tarih"])).days <= ESKI_GUN:
                sonuc.setdefault((_sade(s["il"]), s["urun"]), {})[_sade(s["marka"])] = (s["fiyat"], s["tarih"])
    return sonuc


def bul(fiyatlar: dict, il, marka, yakit: str) -> dict:
    """İl + marka; o marka yoksa il ortalaması; il de yoksa fiyat None. Hibrit benzin fiyatıyla."""
    markalar = fiyatlar.get((_sade(il), "benzin" if yakit == "hibrit" else yakit))
    if not markalar:
        return {"fiyatTlL": None}
    ara = _sade(marka)
    kayit = next((v for m, v in markalar.items() if ara and m and (ara == m or ara in m or m in ara)), None)
    if kayit:
        return {"fiyatTlL": round(kayit[0], 2), "fiyatTarihi": kayit[1], "fiyatKaynagi": "marka"}
    return {"fiyatTlL": round(sum(v[0] for v in markalar.values()) / len(markalar), 2),
            "fiyatTarihi": min(v[1] for v in markalar.values()), "fiyatKaynagi": "il"}


def siradaki_il(onbellek: dict) -> int:
    """Hiç çekilmemiş il; hepsi çekildiyse en eskisi."""
    iller = onbellek.get("iller") or {}
    return min(SIRA, key=lambda k: (iller.get(str(k), {}).get("gun", ""), SIRA.index(k)))


def _istek(servis: str, govde: dict):
    r = urllib.request.Request(KAPI + servis, data=json.dumps(govde).encode(), method="GET",
                               headers={"Accept": "application/json", "Content-Type": "application/json",
                                        "User-Agent": "ev-yol-asistani/0.1"})
    with urllib.request.urlopen(r, timeout=120) as y:
        return json.loads(y.read().decode("utf-8-sig"))


def cek(plaka: int, bugun: date, istek=_istek) -> dict:
    """Her servise günde en çok bir istek; hata alınsa da o günün hakkı harcanmış sayılır."""
    onbellek = oku()
    sorulan = onbellek.setdefault("sorulan", {})
    govdeler = {"petrol": ("petrolPiyasasiIllereGoreAkaryakitFiyatlari", {"ilPlakaKodu": plaka}),
                "lpg": ("lpgPiyasasiIllereGoreFiyatlari",
                        {"ilPlakakodu": plaka, "yururlulukTarihi": bugun.strftime("%d.%m.%Y")})}
    for ad, (servis, govde) in govdeler.items():
        if sorulan.get(ad) == bugun.isoformat():
            print(f"{ad}: bugün zaten soruldu, atlanıyor.")
            continue
        sorulan[ad] = bugun.isoformat()
        _yaz(onbellek)
        try:
            yanit = istek(servis, govde)
        except (OSError, ValueError) as e:
            print(f"{ad}: alınamadı ({getattr(e, 'code', type(e).__name__)})")
            continue
        satirlar = ayristir(yanit)
        print(f"{ad}: {len(satirlar)} fiyat satırı")
        if satirlar:
            il = onbellek.setdefault("iller", {}).setdefault(str(plaka), {})
            il[ad], il["gun"] = satirlar, bugun.isoformat()
        else:
            # Alan adları tutmadıysa ham yanıt kaybolmasın: istek hakkı değerli.
            with open(YOL + f".{ad}.ham", "w", encoding="utf-8") as f:
                json.dump(yanit, f, ensure_ascii=False)
        _yaz(onbellek)
    return onbellek


def _yaz(onbellek: dict) -> None:
    os.makedirs(os.path.dirname(YOL), exist_ok=True)
    with open(YOL, "w", encoding="utf-8") as f:
        json.dump(onbellek, f, ensure_ascii=False)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--il", type=int, choices=range(1, 82), metavar="PLAKA")
    args = ap.parse_args()
    plaka = args.il or siradaki_il(oku())
    print(f"İl plaka kodu: {plaka}")
    cek(plaka, date.today())
