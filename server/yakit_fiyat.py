"""EPDK akaryakıt ve otogaz fiyatları: il + dağıtıcı (marka) + ürün.

Kullanım (server/ klasöründe, günde bir):
    python yakit_fiyat.py              # sıradaki 12 il: il başına bir petrol ve bir LPG isteği
    python yakit_fiyat.py --il 7       # yalnız bu il (plaka kodu)

İl servisleri il kodu istiyor. Günde 12 il çekilince 81 il, ESKI_GUN süresi içinde yenilenir.
Aynı il aynı gün ikinci kez sorulmaz. Bir serviste hata ya da boş yanıt gelirse o servise
o gün başka istek gitmez. Sonuç data/yakit_fiyat.json (git'e girmez). Ayrıntı: NOTLAR.md.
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
GUNLUK_IL = 12  # günde bu kadar il; ceil(81 / ESKI_GUN)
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


def siradaki_iller(onbellek: dict, adet: int) -> list[int]:
    """Hiç sorulmamış iller önce; sonra en eski sorulanlar."""
    iller = onbellek.get("iller") or {}
    return sorted(SIRA, key=lambda k: (max(iller.get(str(k), {}).get("soruldu", {}).values(), default=""), SIRA.index(k)))[:adet]


def _istek(servis: str, govde: dict):
    r = urllib.request.Request(KAPI + servis, data=json.dumps(govde).encode(), method="GET",
                               headers={"Accept": "application/json", "Content-Type": "application/json",
                                        "User-Agent": "ev-yol-asistani/0.1"})
    with urllib.request.urlopen(r, timeout=120) as y:
        return json.loads(y.read().decode("utf-8-sig"))


def cek(plakalar: list[int], bugun: date, istek=_istek) -> dict:
    onbellek = oku()
    durdu = onbellek.setdefault("durdu", {})  # servis -> hata gününde bir daha sorma
    gun = bugun.isoformat()
    for plaka in plakalar:
        govdeler = {"petrol": ("petrolPiyasasiIllereGoreAkaryakitFiyatlari", {"ilPlakaKodu": plaka}),
                    "lpg": ("lpgPiyasasiIllereGoreFiyatlari",
                            {"ilPlakakodu": plaka, "yururlulukTarihi": bugun.strftime("%d.%m.%Y")})}
        for ad, (servis, govde) in govdeler.items():
            il = onbellek.setdefault("iller", {}).setdefault(str(plaka), {})
            if durdu.get(ad) == gun or il.setdefault("soruldu", {}).get(ad) == gun:
                continue
            il["soruldu"][ad] = gun
            _yaz(onbellek)
            try:
                yanit = istek(servis, govde)
            except (OSError, ValueError) as e:
                print(f"{plaka} {ad}: alınamadı ({getattr(e, 'code', type(e).__name__)})")
                durdu[ad] = gun
                _yaz(onbellek)
                continue
            satirlar = ayristir(yanit)
            print(f"{plaka} {ad}: {len(satirlar)} fiyat satırı")
            if satirlar:
                il[ad] = satirlar
            else:
                # Kota dolmuş ya da alan adları tutmamış olabilir: ham yanıtı sakla, devam etme.
                durdu[ad] = gun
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
    plakalar = [args.il] if args.il else siradaki_iller(oku(), GUNLUK_IL)
    print(f"İl plaka kodları: {plakalar}")
    cek(plakalar, date.today())
